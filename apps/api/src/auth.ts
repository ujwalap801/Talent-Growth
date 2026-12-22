import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Body, Controller, Get, HttpCode, HttpException, Inject, Injectable, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient, TokenPurpose } from '@prisma/client';
import { argon2id, hash, verify } from 'argon2';
import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(12).max(128);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const onboarding = z.object({
  profession: z.string().trim().min(1).max(100),
  specialization: z.string().trim().max(100),
  yearsExperience: z.number().int().min(0).max(80),
  goal: z.string().trim().max(500),
  slug: z.string().min(3).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
const accessAge = 15 * 60 * 1000;
const refreshAge = 30 * 24 * 60 * 60 * 1000;
const authPath = '/api/v1/auth';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const opaque = () => randomBytes(32).toString('base64url');

function fail(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) fail(400, 'INVALID_INPUT', 'Check the submitted fields and try again.');
  return result.data;
}

function conflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class Accounts {
  private readonly db = new PrismaClient();
  private readonly origin = new URL(process.env.APP_ORIGIN ?? 'http://localhost:5173').origin;
  private readonly local = process.env.NODE_ENV !== 'production'
    && ['localhost', '127.0.0.1'].includes(new URL(this.origin).hostname);
  private readonly localEmail = this.local && process.env.AUTH_DEV_EMAIL === 'true';
  private readonly secret = process.env.JWT_ACCESS_SECRET || (this.local ? opaque() : undefined);
  private readonly dummyHash = hash(opaque(), { type: argon2id });

  async onApplicationShutdown() {
    await this.db.$disconnect();
  }

  mutation(req: Request) {
    if (req.get('origin') !== this.origin || req.get('x-talentgrowth-csrf') !== '1') {
      fail(403, 'INVALID_ORIGIN', 'Request origin could not be verified.');
    }
  }

  private assertMail() {
    if (!this.localEmail && !(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL)) {
      fail(503, 'EMAIL_UNAVAILABLE', 'Account email delivery is unavailable.');
    }
  }

  private jwtSecret() {
    if (!this.secret || this.secret.length < 32) fail(503, 'AUTH_UNAVAILABLE', 'Session signing is unavailable.');
    return this.secret;
  }

  private async issueEmail(tx: Prisma.TransactionClient, userId: string, purpose: TokenPurpose) {
    const value = opaque();
    await tx.verificationToken.create({
      data: {
        userId, purpose, tokenHash: digest(value),
        expiresAt: new Date(Date.now() + (purpose === 'VERIFY_EMAIL' ? 1440 : 30) * 60_000),
      },
    });
    return value;
  }

  private async deliver(address: string, purpose: TokenPurpose, value: string) {
    const verifying = purpose === 'VERIFY_EMAIL';
    const page = verifying ? 'verify-email' : 'reset-password';
    const link = `${this.origin}/${page}#token=${value}`;
    if (this.localEmail) {
      console.info(`[local email] ${link}`);
      return;
    }
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY ?? '', 'content-type': 'application/json' },
        body: JSON.stringify({
          sender: { email: process.env.BREVO_SENDER_EMAIL, name: process.env.BREVO_SENDER_NAME || 'TalentGrowth' },
          to: [{ email: address }],
          subject: verifying ? 'Verify your TalentGrowth email' : 'Reset your TalentGrowth password',
          textContent: verifying ? `Verify your email: ${link}` : `Reset your password: ${link}`,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) console.warn('Brevo declined an account email.');
      await response.body?.cancel();
    } catch {
      console.warn('Brevo account email request failed.');
    }
  }

  async register(data: { name: string; email: string; password: string }) {
    this.assertMail();
    const passwordHash = await hash(data.password, { type: argon2id });
    try {
      const value = await this.db.$transaction(async tx => {
        const user = await tx.user.create({ data: { email: data.email, name: data.name, passwordHash } });
        return this.issueEmail(tx, user.id, 'VERIFY_EMAIL');
      });
      await this.deliver(data.email, 'VERIFY_EMAIL', value);
    } catch (error) {
      if (!conflict(error)) throw error;
    }
    return { ok: true };
  }

  async requestEmail(address: string, purpose: TokenPurpose) {
    this.assertMail();
    const value = await this.db.$transaction(async tx => {
      const user = await tx.user.findUnique({ where: { email: address } });
      if (!user || user.status !== (purpose === 'VERIFY_EMAIL' ? 'PENDING' : 'ACTIVE')) return;
      if (purpose === 'RESET_PASSWORD' && !user.passwordHash) return;
      return this.issueEmail(tx, user.id, purpose);
    });
    if (value) await this.deliver(address, purpose, value);
    return { ok: true };
  }

  async redeem(value: string, purpose: TokenPurpose, newPassword?: string) {
    const passwordHash = newPassword ? await hash(newPassword, { type: argon2id }) : undefined;
    await this.db.$transaction(async tx => {
      const record = await tx.verificationToken.findUnique({ where: { tokenHash: digest(value) } });
      const now = new Date();
      if (!record || record.purpose !== purpose || record.consumedAt || record.expiresAt <= now) {
        fail(400, 'INVALID_TOKEN', 'This link is invalid or has expired.');
      }
      const eligible = purpose === 'VERIFY_EMAIL' ? 'PENDING' : 'ACTIVE';
      const changed = await tx.user.updateMany({
        where: { id: record.userId, status: eligible },
        data: purpose === 'VERIFY_EMAIL' ? { status: 'ACTIVE', emailVerifiedAt: now } : { passwordHash },
      });
      const used = await tx.verificationToken.updateMany({
        where: { id: record.id, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now },
      });
      if (!changed.count || !used.count) fail(400, 'INVALID_TOKEN', 'This link is invalid or has expired.');
      await tx.verificationToken.updateMany({
        where: { userId: record.userId, purpose, consumedAt: null }, data: { consumedAt: now },
      });
      if (purpose === 'RESET_PASSWORD') {
        await tx.refreshSession.updateMany({
          where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now },
        });
      }
    });
    return { ok: true };
  }

  private cookieOptions(path: string, maxAge?: number): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: !this.local, path, maxAge };
  }

  private setCookies(res: Response, userId: string, sessionId: string, refresh: string) {
    const signed = jwt.sign({ sid: sessionId }, this.jwtSecret(), {
      algorithm: 'HS256', issuer: 'talent-growth', audience: 'talent-growth-web',
      subject: userId, expiresIn: accessAge / 1000,
    });
    res.cookie('tg_access', signed, this.cookieOptions('/api/v1', accessAge));
    res.cookie('tg_refresh', refresh, this.cookieOptions(authPath, refreshAge));
  }

  private cookie(req: Request, name: string) {
    return req.get('cookie')?.split(';').map(part => part.trim())
      .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
  }

  private summary(user: { id: string; name: string; email: string; role: string; profile: { slug: string } | null }) {
    return { id: user.id, name: user.name, email: user.email, roles: ['professional', ...(user.role === 'PROFESSIONAL' ? [] : [user.role.toLowerCase()])], onboardingComplete: !!user.profile };
  }

  googleEnabled() {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  }

  private googleClient() {
    if (!this.googleEnabled()) fail(503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is unavailable.');
    return new OAuth2Client({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      redirectUri: this.origin + authPath + '/google/callback',
    });
  }

  googleStart(res: Response) {
    const client = this.googleClient();
    this.jwtSecret();
    const state = opaque();
    const verifier = opaque();
    const nonce = opaque();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    res.cookie('tg_google', [state, verifier, nonce].join('.'), this.cookieOptions(authPath + '/google/callback', 10 * 60_000));
    const redirect = new URL(client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      code_challenge: challenge,
      code_challenge_method: CodeChallengeMethod.S256,
    }));
    redirect.searchParams.set('nonce', nonce);
    res.redirect(redirect.href);
  }

  async googleCallback(req: Request, res: Response) {
    const flow = this.cookie(req, 'tg_google')?.split('.');
    res.clearCookie('tg_google', this.cookieOptions(authPath + '/google/callback'));
    try {
      const client = this.googleClient();
      this.jwtSecret();
      const code = req.query.code;
      const state = req.query.state;
      if (!flow || flow.length !== 3 || flow[0] !== state || typeof code !== 'string' || code.length > 2048) {
        throw new Error('Invalid authorization response');
      }
      const { tokens } = await client.getToken({ code, codeVerifier: flow[1] });
      if (!tokens.id_token) throw new Error('Missing identity token');
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID });
      const claims = ticket.getPayload();
      const validated = z.object({
        sub: z.string().min(1).max(255),
        email,
        email_verified: z.literal(true),
        nonce: z.literal(flow[2]),
        name: z.string().trim().max(100).optional(),
      }).parse(claims);
      const refresh = opaque();
      const session = await this.db.$transaction(async tx => {
        const identity = await tx.googleIdentity.findUnique({ where: { subject: validated.sub } });
        let userId = identity?.userId;
        if (!userId) {
          const account = await tx.user.create({
            data: {
              name: validated.name || 'TalentGrowth member', email: validated.email,
              status: 'ACTIVE', emailVerifiedAt: new Date(),
              googleIdentity: { create: { subject: validated.sub } },
            },
          });
          userId = account.id;
        }
        const locked = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM User WHERE id = ${userId} FOR UPDATE`;
        if (locked[0]?.status !== 'ACTIVE') throw new Error('Account unavailable');
        const profile = await tx.professionalProfile.findUnique({ where: { userId }, select: { userId: true } });
        const created = await this.createSession(tx, userId, refresh);
        return { ...created, onboardingComplete: !!profile };
      });
      this.setCookies(res, session.userId, session.id, refresh);
      res.redirect(this.origin + (session.onboardingComplete ? '/app/dashboard' : '/onboarding'));
    } catch {
      res.redirect(this.origin + '/login?google=failed');
    }
  }

  private createSession(tx: Prisma.TransactionClient, userId: string, value: string) {
    return tx.refreshSession.create({
      data: { userId, familyId: randomUUID(), tokenHash: digest(value), expiresAt: new Date(Date.now() + refreshAge) },
    });
  }


  async login(address: string, passwordValue: string, res: Response) {
    this.jwtSecret();
    const user = await this.db.user.findUnique({ where: { email: address }, include: { profile: true } });
    const valid = await verify(user?.passwordHash ?? await this.dummyHash, passwordValue);
    if (!valid || !user || user.status !== 'ACTIVE') fail(401, 'INVALID_LOGIN', 'Check your credentials and verify your email.');
    const value = opaque();
    const session = await this.db.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ passwordHash: string | null; status: string }[]>`
        SELECT passwordHash, status FROM User WHERE id = ${user.id} FOR UPDATE
      `;
      if (locked[0]?.status !== 'ACTIVE' || locked[0].passwordHash !== user.passwordHash) {
        fail(401, 'INVALID_LOGIN', 'Sign in again.');
      }
      return this.createSession(tx, user.id, value);
    });
    this.setCookies(res, user.id, session.id, value);
    return this.summary(user);
  }

  async refresh(req: Request, res: Response) {
    this.jwtSecret();
    const value = this.cookie(req, 'tg_refresh');
    if (!value) fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    const next = opaque();
    const current = await this.db.refreshSession.findUnique({ where: { tokenHash: digest(value) } });
    if (!current) fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    const replacement = await this.db.$transaction(async tx => {
      const now = new Date();
      const users = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM User WHERE id = ${current.userId} FOR UPDATE`;
      if (users[0]?.status !== 'ACTIVE' || current.expiresAt <= now) return;
      const changed = await tx.refreshSession.updateMany({
        where: { id: current.id, revokedAt: null }, data: { revokedAt: now },
      });
      if (!changed.count) {
        await tx.refreshSession.updateMany({ where: { familyId: current.familyId, revokedAt: null }, data: { revokedAt: now } });
        return;
      }
      return tx.refreshSession.create({
        data: { userId: current.userId, familyId: current.familyId, tokenHash: digest(next), expiresAt: current.expiresAt },
      });
    });
    if (!replacement) fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    this.setCookies(res, replacement.userId, replacement.id, next);
    return { ok: true };
  }

  async logout(req: Request, res: Response) {
    const value = this.cookie(req, 'tg_refresh');
    const session = value ? await this.db.refreshSession.findUnique({ where: { tokenHash: digest(value) } }) : null;
    if (session) {
      await this.db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${session.userId} FOR UPDATE`;
        await tx.refreshSession.updateMany({ where: { familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      });
    }
    res.clearCookie('tg_access', this.cookieOptions('/api/v1'));
    res.clearCookie('tg_refresh', this.cookieOptions(authPath));
    return { ok: true };
  }

  private async current(req: Request) {
    const signed = this.cookie(req, 'tg_access');
    if (!signed) fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    const secret = this.jwtSecret();
    let claims: string | jwt.JwtPayload;
    try {
      claims = jwt.verify(signed, secret, { algorithms: ['HS256'], issuer: 'talent-growth', audience: 'talent-growth-web' });
    } catch {
      fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    }
    if (typeof claims === 'string' || typeof claims.sid !== 'string' || !claims.sub) {
      fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    }
    const session = await this.db.refreshSession.findFirst({
      where: { id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: 'ACTIVE' } },
      include: { user: { include: { profile: true } } },
    });
    if (!session) fail(401, 'SESSION_EXPIRED', 'Sign in again.');
    return session.user;
  }

  async me(req: Request) {
    return this.summary(await this.current(req));
  }

  async slugAvailability(req: Request, value: unknown) {
    const user = await this.current(req);
    const slug = parse(onboarding.shape.slug, value);
    const existing = await this.db.professionalProfile.findUnique({ where: { slug }, select: { userId: true } });
    return { available: !existing || existing.userId === user.id };
  }

  async saveProfile(req: Request, data: z.infer<typeof onboarding>) {
    const user = await this.current(req);
    try {
      await this.db.professionalProfile.upsert({
        where: { userId: user.id }, create: { userId: user.id, ...data }, update: data,
      });
    } catch (error) {
      if (conflict(error)) fail(409, 'SLUG_TAKEN', 'That portfolio slug is already in use.');
      throw error;
    }
    return { ...this.summary(user), onboardingComplete: true };
  }
}

@UseGuards(ThrottlerGuard)
@Controller('api/v1/auth')
export class AuthController {
  constructor(@Inject(Accounts) private readonly accounts: Accounts) {}

  @Get('providers')
  providers() {
    return { google: this.accounts.googleEnabled() };
  }

  @Get('google')
  google(@Res() res: Response) {
    this.accounts.googleStart(res);
  }

  @Get('google/callback')
  googleCallback(@Req() req: Request, @Res() res: Response) {
    return this.accounts.googleCallback(req, res);
  }

  @Post('register')
  async register(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.accounts.register(parse(z.object({ name: z.string().trim().min(1).max(100), email, password }), body));
  }

  @Post('verify-email')
  @HttpCode(200)
  verify(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.accounts.redeem(parse(z.object({ token }), body).token, 'VERIFY_EMAIL');
  }

  @Post('resend-verification')
  @HttpCode(200)
  resend(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.accounts.requestEmail(parse(z.object({ email }), body).email, 'VERIFY_EMAIL');
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgot(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.accounts.requestEmail(parse(z.object({ email }), body).email, 'RESET_PASSWORD');
  }

  @Post('reset-password')
  @HttpCode(200)
  reset(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    const data = parse(z.object({ token, newPassword: password }), body);
    return this.accounts.redeem(data.token, 'RESET_PASSWORD', data.newPassword);
  }

  @Post('login')
  @HttpCode(200)
  login(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    this.accounts.mutation(req);
    const data = parse(z.object({ email, password: z.string().min(1).max(128) }), body);
    return this.accounts.login(data.email, data.password, res);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.accounts.mutation(req);
    return this.accounts.refresh(req, res);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.accounts.mutation(req);
    return this.accounts.logout(req, res);
  }

  @Get('me')
  me(@Req() req: Request) {
    return this.accounts.me(req);
  }
}

@Controller('api/v1/me/profile')
export class ProfileController {
  constructor(@Inject(Accounts) private readonly accounts: Accounts) {}

  @Get('slug-availability')
  slugAvailability(@Req() req: Request, @Query('slug') slug: unknown) {
    return this.accounts.slugAvailability(req, slug);
  }

  @Patch()
  save(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.accounts.saveProfile(req, parse(onboarding, body));
  }
}

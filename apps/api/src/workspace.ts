import { Body, Controller, Delete, Get, Header, HttpCode, HttpException, Inject, Injectable, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PrismaClient } from '@prisma/client';
import { verify } from 'argon2';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Accounts } from './auth';

const lines = z.array(z.string().trim().min(1).max(200)).max(20);
const details = z.object({
  headline: z.string().trim().max(160),
  bio: z.string().trim().max(2000),
  experience: lines, education: lines, certifications: lines, achievements: lines,
  links: z.array(z.string().max(300).url().refine(url => /^https?:\/\//i.test(url))).max(10),
});
const preference = z.object({ emailUpdates: z.boolean() });
const skillInput = z.object({ name: z.string().trim().min(1).max(100) });
const closeInput = z.object({ confirmation: z.literal('DELETE'), password: z.string().min(1).max(128) });
const reviewedSkills = z.object({
  approve: z.literal(true),
  decisions: z.array(z.object({ index: z.number().int().nonnegative(), action: z.enum(['accept', 'edit', 'reject']), name: z.string().optional() })),
  draft: z.object({ objective: z.string(), approach: z.string(), outcome: z.string() }),
});
const suggestions = z.object({ skills: z.array(z.object({ name: z.string(), page: z.number() })) });

function reject(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) reject(400, 'INVALID_INPUT', 'Check the fields and try again.');
  return result.data;
}

@Injectable()
export class ProfessionalWorkspace {
  private readonly db = new PrismaClient();

  async onApplicationShutdown() {
    await this.db.$disconnect();
  }

  async profile(userId: string) {
    const profile = await this.db.professionalProfile.findUnique({
      where: { userId },
      select: { profession: true, specialization: true, yearsExperience: true, goal: true, slug: true, details: true },
    });
    if (!profile) reject(409, 'ONBOARDING_REQUIRED', 'Complete onboarding to edit your professional profile.');
    return profile;
  }

  async updateProfile(userId: string, body: unknown) {
    const input = parse(details, body);
    const changed = await this.db.professionalProfile.updateMany({ where: { userId }, data: { details: input } });
    if (!changed.count) reject(409, 'ONBOARDING_REQUIRED', 'Complete onboarding to edit your professional profile.');
    return this.profile(userId);
  }

  private async analyses(ownerId: string) {
    return this.db.evidenceAnalysis.findMany({
      where: { status: 'SUCCEEDED', evidence: { consentAt: { not: null }, project: { ownerId, status: 'DRAFT' } } },
      select: { id: true, result: true, review: true, evidence: { select: { project: { select: { id: true, title: true } } } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async skills(ownerId: string) {
    const [analyses, manual] = await Promise.all([
      this.analyses(ownerId),
      this.db.manualSkill.findMany({ where: { ownerId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    const extracted = analyses.flatMap(job => {
      const result = suggestions.safeParse(job.result);
      const review = reviewedSkills.safeParse(job.review);
      if (!result.success) return [];
      return result.data.skills.flatMap((skill, index) => {
        const decision = review.success ? review.data.decisions.find(item => item.index === index) : undefined;
        if (decision?.action === 'reject') return [];
        return [{
          name: decision?.action === 'edit' ? decision.name ?? skill.name : skill.name,
          status: decision?.action === 'accept' ? 'EVIDENCE_BACKED' : 'AI_SUGGESTED',
          reviewPending: !review.success,
          project: job.evidence.project, jobId: job.id, page: skill.page,
        }];
      });
    });
    return { manual, extracted };
  }

  async addSkill(ownerId: string, body: unknown) {
    const { name } = parse(skillInput, body);
    const normalizedName = name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
    if (normalizedName.length > 191) reject(400, 'INVALID_SKILL', 'Use a shorter skill name.');
    return this.db.$transaction(async tx => {
      await tx.manualSkill.createMany({ data: { ownerId, name, normalizedName }, skipDuplicates: true });
      return tx.manualSkill.findUniqueOrThrow({
        where: { ownerId_normalizedName: { ownerId, normalizedName } }, select: { id: true, name: true },
      });
    });
  }

  async removeSkill(ownerId: string, id: string) {
    await this.db.manualSkill.deleteMany({ where: { ownerId, id } });
  }

  async feedback(ownerId: string) {
    const [profile, analyses] = await Promise.all([
      this.db.professionalProfile.findUnique({ where: { userId: ownerId }, select: { details: true, specialization: true, goal: true } }),
      this.analyses(ownerId),
    ]);
    const personal = details.safeParse(profile?.details);
    const candidates = analyses.flatMap(job => {
      const review = reviewedSkills.safeParse(job.review);
      return review.success ? [{ ...job, reviewed: review.data }] : [];
    });
    const latest = candidates[0];
    const approved = latest?.reviewed;
    const caseStudy = approved?.draft;
    const hasAnySkills = approved?.decisions.some(item => item.action === 'accept') ?? false;
    const criteria = [
      { label: 'Profile completeness', weight: 20, met: !!(personal.success && personal.data.headline && personal.data.bio && profile?.specialization),
        action: 'Add a headline, biography, and specialization.', href: '/app/profile' },
      { label: 'Project documentation', weight: 25, met: !!(caseStudy?.objective && caseStudy.approach),
        action: 'Approve a case study with an objective and approach.', href: '/app/projects' },
      { label: 'Evidence coverage', weight: 30, met: hasAnySkills,
        action: 'Review suggestions and accept skills supported by the source.', href: '/app/skills' },
      { label: 'Documented outcomes', weight: 15, met: !!caseStudy?.outcome,
        action: 'Describe an observed outcome and add a measure if your source supports it.', href: latest ? '/app/analysis/' + latest.id : '/app/projects' },
      { label: 'Clarity', weight: 10, met: !!(personal.success && personal.data.headline && personal.data.headline.length <= 100),
        action: 'Use a concise headline of 100 characters or fewer.', href: '/app/profile' },
    ];
    return { rubricVersion: 'workspace-checklist-v1', score: criteria.reduce((sum, criterion) => sum + (criterion.met ? criterion.weight : 0), 0), criteria };
  }

  async settings(ownerId: string) {
    const account = await this.db.user.findUniqueOrThrow({
      where: { id: ownerId }, select: { email: true, emailUpdates: true },
    });
    const active = await this.db.refreshSession.findMany({
      where: { userId: ownerId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, expiresAt: true }, orderBy: { expiresAt: 'desc' },
    });
    return { ...account, sessions: active };
  }

  async preferences(ownerId: string, body: unknown) {
    const data = parse(preference, body);
    return this.db.user.update({ where: { id: ownerId }, data, select: { emailUpdates: true } });
  }

  async revoke(ownerId: string, id: string) {
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${ownerId} FOR UPDATE`;
      const session = await tx.refreshSession.findFirst({ where: { id, userId: ownerId }, select: { familyId: true } });
      if (session) {
        await tx.refreshSession.updateMany({ where: { userId: ownerId, familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
  }

  async export(ownerId: string) {
    const account = await this.db.user.findUniqueOrThrow({
      where: { id: ownerId },
      select: {
        name: true, email: true, emailUpdates: true, createdAt: true,
        profile: { select: { profession: true, specialization: true, yearsExperience: true, goal: true, slug: true, details: true } },
        manualSkills: { select: { name: true } },
        projects: { select: {
          title: true, description: true, role: true, startDate: true, endDate: true, challenge: true,
          approach: true, tools: true, outcome: true, externalUrl: true, status: true,
          evidence: { select: { originalName: true, mime: true, consentAt: true, createdAt: true } },
        } },
      },
    });
    return { exportedAt: new Date(), account };
  }

  async close(ownerId: string, body: unknown) {
    const { password } = parse(closeInput, body);
    const user = await this.db.user.findUnique({ where: { id: ownerId }, select: { passwordHash: true, role: true } });
    if (user?.role === 'SUPER_ADMIN') reject(409, 'ROLE_PROTECTED', 'Transfer super administrator access before closing this account.');
    if (!user?.passwordHash || !(await verify(user.passwordHash, password))) {
      reject(403, 'PASSWORD_REQUIRED', 'Enter your current account password.');
    }
    await this.db.$transaction(async tx => {
      const closed = await tx.user.updateMany({
        where: { id: ownerId, status: 'ACTIVE', role: { not: 'SUPER_ADMIN' }, passwordHash: user.passwordHash },
        data: { status: 'DELETED', passwordHash: null, emailUpdates: false },
      });
      if (!closed.count) reject(409, 'ACCOUNT_CHANGED', 'Your account changed. Sign in again to continue.');
      await tx.refreshSession.updateMany({ where: { userId: ownerId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.verificationToken.deleteMany({ where: { userId: ownerId } });
      await tx.$queryRaw`SELECT userId FROM ProfessionalProfile WHERE userId = ${ownerId} FOR UPDATE`;
      await tx.portfolioPublication.deleteMany({ where: { userId: ownerId } });
    });
  }
}

@Controller('api/v1/me')
@UseGuards(ThrottlerGuard)
export class WorkspaceController {
  constructor(
    @Inject(ProfessionalWorkspace) private readonly workspace: ProfessionalWorkspace,
    @Inject(Accounts) private readonly accounts: Accounts,
  ) {}

  @Header('Cache-Control', 'no-store')
  @Get('profile/details')
  async profile(@Req() req: Request) {
    return this.workspace.profile((await this.accounts.me(req)).id);
  }

  @Patch('profile/details')
  async updateProfile(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.workspace.updateProfile((await this.accounts.me(req)).id, body);
  }

  @Header('Cache-Control', 'no-store')
  @Get('skills')
  async skills(@Req() req: Request) {
    return this.workspace.skills((await this.accounts.me(req)).id);
  }

  @Post('skills/manual')
  async addSkill(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.workspace.addSkill((await this.accounts.me(req)).id, body);
  }

  @Delete('skills/manual/:id')
  @HttpCode(204)
  async removeSkill(@Req() req: Request, @Param('id') id: string) {
    this.accounts.mutation(req);
    await this.workspace.removeSkill((await this.accounts.me(req)).id, id);
  }

  @Header('Cache-Control', 'no-store')
  @Get('portfolio-feedback')
  async feedback(@Req() req: Request) {
    return this.workspace.feedback((await this.accounts.me(req)).id);
  }

  @Header('Cache-Control', 'no-store')
  @Get('settings')
  async settings(@Req() req: Request) {
    return this.workspace.settings((await this.accounts.me(req)).id);
  }

  @Patch('settings/preferences')
  async preferences(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.workspace.preferences((await this.accounts.me(req)).id, body);
  }

  @Delete('settings/sessions/:id')
  @HttpCode(204)
  async revoke(@Req() req: Request, @Param('id') id: string) {
    this.accounts.mutation(req);
    await this.workspace.revoke((await this.accounts.me(req)).id, id);
  }

  @Header('Cache-Control', 'no-store')
  @Post('settings/export')
  @HttpCode(200)
  async export(@Req() req: Request) {
    this.accounts.mutation(req);
    return this.workspace.export((await this.accounts.me(req)).id);
  }

  @Post('settings/close-account')
  @HttpCode(200)
  async close(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() body: unknown) {
    this.accounts.mutation(req);
    await this.workspace.close((await this.accounts.me(req)).id, body);
    return this.accounts.logout(req, res);
  }
}

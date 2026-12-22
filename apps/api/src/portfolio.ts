import { createHash } from 'node:crypto';
import { Body, Controller, Delete, Get, Header, HttpCode, HttpException, Inject, Injectable, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { Accounts } from './auth';

const sections = ['skills', 'case-study'] as const;
const options = z.object({
  analysisId: z.string().uuid(),
  theme: z.enum(['editorial', 'paper', 'forest']),
  includeIntroduction: z.boolean().optional(),
  firstSection: z.enum(sections),
});
const publishOptions = options.extend({ previewToken: z.string().regex(/^[a-f0-9]{64}$/) });
const draft = z.object({
  objective: z.string(), challenge: z.string(), approach: z.string(), contribution: z.string(),
  outcome: z.string(), learnings: z.string(),
});
const approvedReview = z.object({
  approve: z.literal(true),
  draft,
  decisions: z.array(z.object({ index: z.number().int().nonnegative(), action: z.enum(['accept', 'edit', 'reject']) })),
});
const introductionFields = z.object({ headline: z.string().max(160), bio: z.string().max(2000) });
const original = z.object({ skills: z.array(z.object({ name: z.string() })) });
type Options = z.infer<typeof options>;
const fingerprint = (content: object) => createHash('sha256').update(JSON.stringify(content)).digest('hex');
const readCommitted = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

function reject(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

@Injectable()
export class Portfolios {
  private readonly db = new PrismaClient();

  async onApplicationShutdown() {
    await this.db.$disconnect();
  }

  private async content(tx: Prisma.TransactionClient, ownerId: string, input: Options) {
    if (await tx.moderationHold.findUnique({ where: { analysisId: input.analysisId }, select: { analysisId: true } })) {
      reject(409, 'MODERATION_HOLD', 'This case study is unavailable for publication.');
    }
    const analysis = await tx.evidenceAnalysis.findFirst({
      where: {
        id: input.analysisId, status: 'SUCCEEDED', publicationHold: null,
        evidence: { consentAt: { not: null }, project: { ownerId, status: 'DRAFT' } },
      },
      select: {
        review: true, result: true,
        evidence: { select: { project: { select: { title: true } } } },
      },
    });
    const review = approvedReview.safeParse(analysis?.review);
    const result = original.safeParse(analysis?.result);
    if (!analysis || !review.success || !result.success) reject(409, 'APPROVAL_REQUIRED', 'Approve the case study review before continuing.');
    const profile = await tx.professionalProfile.findUnique({
      where: { userId: ownerId }, select: { slug: true, profession: true, specialization: true, details: true, user: { select: { name: true, status: true } } },
    });
    if (!profile || profile.user.status !== 'ACTIVE') reject(409, 'PROFILE_REQUIRED', 'Complete onboarding before publishing.');
    const introduction = input.includeIntroduction ? introductionFields.safeParse(profile.details) : null;
    const accepted = new Set(review.data.decisions.filter(item => item.action === 'accept').map(item => item.index));
    return {
      slug: profile.slug, name: profile.user.name, profession: profile.profession, specialization: profile.specialization,
      title: analysis.evidence.project.title, caseStudy: review.data.draft, theme: input.theme, firstSection: input.firstSection,
      ...(introduction?.success ? { introduction: introduction.data } : {}),
      skills: result.data.skills.filter((_, index) => accepted.has(index)).map(skill => skill.name),
    };
  }

  async settings(ownerId: string) {
    const [profile, analyses, publication] = await Promise.all([
      this.db.professionalProfile.findUnique({ where: { userId: ownerId }, select: { slug: true } }),
      this.db.evidenceAnalysis.findMany({
        where: { status: 'SUCCEEDED', publicationHold: null, evidence: { consentAt: { not: null }, project: { ownerId, status: 'DRAFT' } } },
        select: { id: true, review: true, evidence: { select: { project: { select: { title: true } } } } },
        orderBy: { updatedAt: 'desc' },
      }),
      this.db.portfolioPublication.findFirst({
        where: { userId: ownerId, analysis: { evidence: { project: { status: 'DRAFT' } } } },
        select: { analysisId: true, snapshot: true, publishedAt: true },
      }),
    ]);
    return {
      slug: profile?.slug ?? null,
      choices: analyses.flatMap(item => approvedReview.safeParse(item.review).success
        ? [{ id: item.id, title: item.evidence.project.title }] : []),
      publication,
    };
  }

  async preview(ownerId: string, input: Options) {
    const snapshot = await this.db.$transaction(tx => this.content(tx, ownerId, input), readCommitted);
    return { ...snapshot, previewToken: fingerprint(snapshot) };
  }

  publish(ownerId: string, input: z.infer<typeof publishOptions>) {
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT userId FROM ProfessionalProfile WHERE userId = ${ownerId} FOR UPDATE`;
      const source = await tx.$queryRaw<{ id: string }[]>`
        SELECT p.id FROM Project p
        JOIN ProjectEvidence e ON e.projectId = p.id
        JOIN EvidenceAnalysis a ON a.evidenceId = e.id
        WHERE a.id = ${input.analysisId} AND p.ownerId = ${ownerId} FOR UPDATE
      `;
      if (!source.length) reject(409, 'APPROVAL_REQUIRED', 'Approve the case study review before continuing.');
      const snapshot = await this.content(tx, ownerId, input);
      if (fingerprint(snapshot) !== input.previewToken) reject(409, 'PREVIEW_CHANGED', 'The portfolio changed. Preview it again before publishing.');
      const publishedAt = new Date();
      return tx.portfolioPublication.upsert({
        where: { userId: ownerId },
        create: { userId: ownerId, analysisId: input.analysisId, snapshot, publishedAt },
        update: { analysisId: input.analysisId, snapshot, publishedAt },
        select: { analysisId: true, snapshot: true, publishedAt: true },
      });
    }, readCommitted);
  }

  async unpublish(ownerId: string) {
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT userId FROM ProfessionalProfile WHERE userId = ${ownerId} FOR UPDATE`;
      await tx.portfolioPublication.deleteMany({ where: { userId: ownerId } });
    });
  }

  async publicBySlug(slug: string) {
    const result = await this.db.portfolioPublication.findFirst({
      where: {
        profile: { slug, user: { status: 'ACTIVE' } },
        analysis: { evidence: { consentAt: { not: null }, project: { status: 'DRAFT' } } },
      },
      select: { snapshot: true },
    });
    if (!result) reject(404, 'PORTFOLIO_NOT_FOUND', 'This portfolio is unavailable.');
    return result.snapshot;
  }
}

@Controller('api/v1')
@UseGuards(ThrottlerGuard)
export class PortfolioController {
  constructor(@Inject(Portfolios) private readonly portfolios: Portfolios, @Inject(Accounts) private readonly accounts: Accounts) {}

  @Get('portfolio')
  @Header('Cache-Control', 'no-store')
  async settings(@Req() req: Request) {
    return this.portfolios.settings((await this.accounts.me(req)).id);
  }

  @Post('portfolio/preview')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async preview(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.portfolios.preview((await this.accounts.me(req)).id, this.options(body));
  }

  @Post('portfolio/publish')
  @HttpCode(200)
  async publish(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    const input = publishOptions.safeParse(body);
    if (!input.success) reject(400, 'INVALID_PORTFOLIO', 'Preview the portfolio before publishing.');
    return this.portfolios.publish((await this.accounts.me(req)).id, input.data);
  }

  @Delete('portfolio/publication')
  @HttpCode(204)
  async unpublish(@Req() req: Request) {
    this.accounts.mutation(req);
    await this.portfolios.unpublish((await this.accounts.me(req)).id);
  }

  @Get('public/portfolios/:slug')
  @Header('Cache-Control', 'no-store')
  publicPortfolio(@Param('slug') slug: string) {
    if (!/^[a-z0-9-]{3,64}$/.test(slug)) reject(404, 'PORTFOLIO_NOT_FOUND', 'This portfolio is unavailable.');
    return this.portfolios.publicBySlug(slug);
  }

  private options(body: unknown) {
    const parsed = options.safeParse(body);
    if (!parsed.success) reject(400, 'INVALID_PORTFOLIO', 'Choose an approved case study and layout.');
    return parsed.data;
  }
}

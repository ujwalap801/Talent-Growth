import { createHash } from 'node:crypto';
import { Controller, Get, HttpCode, HttpException, Inject, Injectable, Param, Patch, Post, Req, Body, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, PrismaClient } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import type { Request } from 'express';
import { z } from 'zod';
import { Accounts } from './auth';
import { fixtureAdapter, generateDocumentReview } from './ai-provider';
import { EvidenceProcessingError, extractPdfText } from './pdf-evidence';

const fixtureHash = '478be851f82172c93068cb91efbbf4b8844dde6c6e4b2004e4f68025394bf089';
const maxAttempts = 3;
const leaseMs = 120_000;
const consentRevoked = 'Consent was revoked or the project was archived.';
const draftSchema = z.object({
  objective: z.string().trim().min(1).max(2000),
  challenge: z.string().trim().max(2000),
  approach: z.string().trim().min(1).max(2000),
  contribution: z.string().trim().max(2000),
  outcome: z.string().trim().max(2000),
  learnings: z.string().trim().max(2000),
});
const analysisSchema = z.object({
  skills: z.array(z.object({ name: z.string(), page: z.number().int().positive(), excerpt: z.string().min(1) })),
  draft: draftSchema,
});
const reviewSchema = z.object({
  decisions: z.array(z.object({ index: z.number().int().nonnegative(), action: z.enum(['accept', 'edit', 'reject']),
    name: z.string().trim().min(1).max(120).optional() })).max(10),
  draft: draftSchema,
  approve: z.boolean(),
}).superRefine((review, ctx) => {
  for (const decision of review.decisions) {
    if (decision.action === 'edit' && !decision.name) {
      ctx.addIssue({ code: 'custom', message: 'Edited skills require a name.' });
    }
  }
});
const jobFields = {
  id: true, evidenceId: true, status: true, attempt: true, error: true, result: true, review: true,
  evidence: { select: { originalName: true, projectId: true } },
} satisfies Prisma.EvidenceAnalysisSelect;

function reject(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

function mockAnalysis() {
  return analysisSchema.parse({
    skills: [
      { name: 'Lesson planning', page: 1, excerpt: 'Compare water samples and record qualitative observations.' },
      { name: 'Procedural instruction', page: 1, excerpt: 'Label sample jars, measure water clarity, and check readings with a partner.' },
    ],
    draft: {
      objective: 'Compare water samples and record qualitative observations.',
      challenge: '',
      approach: 'Label sample jars, measure water clarity, and check readings with a partner.',
      contribution: '',
      outcome: 'The class assembled a shared field log of sample observations.',
      learnings: '',
    },
  });
}

type Dispatch = { id: string; attempt: number };

@Injectable()
export class Analysis {
  private readonly db = new PrismaClient();
  private readonly adapter = fixtureAdapter();
  private queue?: Queue<Dispatch>;
  private worker?: Worker<Dispatch>;
  private timer?: NodeJS.Timeout;
  private cycle?: Promise<void>;

  onModuleInit() {
    if (!this.adapter) return;
    const url = new URL(process.env.REDIS_URL ?? 'redis://127.0.0.1:6380');
    const connection = {
      host: url.hostname, port: Number(url.port || 6379),
      username: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      db: Number(url.pathname.slice(1) || 0),
      tls: url.protocol === 'rediss:' ? {} : undefined,
      maxRetriesPerRequest: null,
    };
    this.queue = new Queue<Dispatch>('talentgrowth-evidence-v1', {
      connection: { ...connection, maxRetriesPerRequest: 1, enableOfflineQueue: false },
    });
    this.worker = new Worker<Dispatch>('talentgrowth-evidence-v1', job => this.process(job.data), { connection, concurrency: 2 });
    this.queue.on('error', () => {});
    this.worker.on('error', () => {});
    this.timer = setInterval(() => {
      if (!this.cycle) {
        this.cycle = this.dispatch().catch(() => {
          // The durable MySQL queue is polled again on the next cycle.
        }).finally(() => { this.cycle = undefined; });
      }
    }, 2000);
    this.timer.unref();
  }

  async onApplicationShutdown() {
    clearInterval(this.timer);
    await this.cycle;
    await this.worker?.close();
    await this.queue?.close();
    await this.db.$disconnect();
  }

  private async dispatch() {
    const expired = { status: 'PROCESSING' as const, updatedAt: { lt: new Date(Date.now() - leaseMs) } };
    await this.db.evidenceAnalysis.updateMany({
      where: { ...expired, attempt: { gte: maxAttempts } },
      data: { status: 'FAILED', error: 'The worker did not complete analysis.' },
    });
    await this.db.evidenceAnalysis.updateMany({
      where: { ...expired, attempt: { lt: maxAttempts } },
      data: { status: 'QUEUED', attempt: { increment: 1 } },
    });
    const pending = await this.db.evidenceAnalysis.findMany({
      where: { status: 'QUEUED' }, select: { id: true, attempt: true }, orderBy: { updatedAt: 'asc' }, take: 50,
    });
    for (const job of pending) {
      await this.queue?.add('analyze', job, {
        jobId: job.id + '-' + job.attempt, removeOnComplete: true, removeOnFail: true,
      });
    }
  }

  private async source(tx: Prisma.TransactionClient, ownerId: string, projectId: string, evidenceId: string) {
    const projects = await tx.$queryRaw<{ status: string }[]>`
      SELECT status FROM Project WHERE id = ${projectId} AND ownerId = ${ownerId} FOR UPDATE
    `;
    if (!projects.length) reject(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    if (projects[0].status !== 'DRAFT') reject(409, 'PROJECT_NOT_DRAFT', 'Only drafts can be analyzed or reviewed.');
    const evidence = await tx.projectEvidence.findFirst({ where: { id: evidenceId, projectId }, select: { consentAt: true } });
    if (!evidence) reject(404, 'EVIDENCE_NOT_FOUND', 'Evidence not found.');
    if (!evidence.consentAt) reject(409, 'CONSENT_REQUIRED', 'Grant consent before starting analysis.');
  }

  async start(ownerId: string, projectId: string, evidenceId: string, retry = false, documentConsent = false) {
    if (!this.adapter) reject(503, 'ANALYSIS_DISABLED', 'Local fixture analysis is unavailable.');
    return this.db.$transaction(async tx => {
      await this.source(tx, ownerId, projectId, evidenceId);
      const existing = await tx.evidenceAnalysis.findUnique({ where: { evidenceId }, select: jobFields });
      if (existing && !retry) return existing;
      if (retry) {
        if (!existing || existing.status !== 'FAILED' || existing.attempt >= maxAttempts) {
          reject(409, 'RETRY_UNAVAILABLE', 'This analysis cannot be retried.');
        }
        return tx.evidenceAnalysis.update({
          where: { id: existing.id }, data: { status: 'QUEUED', attempt: { increment: 1 }, error: null },
          select: jobFields,
        });
      }
      if (this.adapter !== 'mock' && !documentConsent) {
        reject(409, 'DOCUMENT_CONSENT_REQUIRED', 'Confirm that extracted PDF text may be shared with the configured AI provider.');
      }
      return tx.evidenceAnalysis.create({ data: { evidenceId, documentConsent }, select: jobFields });
    });
  }

  async read(ownerId: string, id: string) {
    const record = await this.db.evidenceAnalysis.findFirst({
      where: { id, evidence: { consentAt: { not: null }, project: { ownerId, status: 'DRAFT' } } },
      select: jobFields,
    });
    if (!record) reject(404, 'ANALYSIS_NOT_FOUND', 'Analysis not found. Check that consent is still enabled.');
    return record;
  }

  async review(ownerId: string, id: string, body: unknown) {
    const input = reviewSchema.safeParse(body);
    if (!input.success) reject(400, 'INVALID_REVIEW', 'Check the review fields.');
    return this.db.$transaction(async tx => {
      const record = await tx.evidenceAnalysis.findFirst({
        where: { id, evidence: { project: { ownerId } } }, select: jobFields,
      });
      if (!record) reject(404, 'ANALYSIS_NOT_FOUND', 'Analysis not found.');
      await this.source(tx, ownerId, record.evidence.projectId, record.evidenceId);
      const result = analysisSchema.safeParse(record.result);
      if (record.status !== 'SUCCEEDED' || !result.success) reject(409, 'REVIEW_UNAVAILABLE', 'Analysis is not ready.');
      const indices = new Set(input.data.decisions.map(decision => decision.index));
      if (indices.size !== input.data.decisions.length || [...indices].some(index => index >= result.data.skills.length)
        || (input.data.approve && indices.size !== result.data.skills.length)) {
        reject(400, 'INVALID_DECISIONS', 'Review each skill once before approving.');
      }
      return tx.evidenceAnalysis.update({
        where: { id }, data: { review: input.data }, select: jobFields,
      });
    });
  }

  private async process({ id, attempt }: Dispatch) {
    const claim = await this.db.evidenceAnalysis.updateMany({
      where: { id, attempt, status: 'QUEUED' }, data: { status: 'PROCESSING' },
    });
    if (!claim.count) return;
    try {
      const row = await this.db.evidenceAnalysis.findUnique({
        where: { id }, select: { evidenceId: true, documentConsent: true, evidence: {
          select: { mime: true, projectId: true, project: { select: { ownerId: true } } },
        } },
      });
      if (!row) return;
      if (row.evidence.mime !== 'application/pdf') {
        throw new EvidenceProcessingError('AI analysis currently supports text-based PDFs.');
      }
      const asset = await this.db.$transaction(async tx => {
        await this.source(tx, row.evidence.project.ownerId, row.evidence.projectId, row.evidenceId);
        return tx.evidenceAsset.findUnique({ where: { evidenceId: row.evidenceId }, select: { bytes: true } });
      });
      if (!asset) throw new EvidenceProcessingError('The private PDF is unavailable.');
      const adapter = this.adapter;
      if (!adapter) throw new EvidenceProcessingError('AI analysis is disabled.');
      let result;
      if (adapter === 'mock') {
        if (createHash('sha256').update(asset.bytes).digest('hex') !== fixtureHash) {
          throw new EvidenceProcessingError('Mock analysis supports only the bundled synthetic lesson-plan PDF.');
        }
        result = mockAnalysis();
      } else {
        if (!row.documentConsent) throw new EvidenceProcessingError('Upload a new copy and explicitly allow sending PDF text for this analysis.');
        const document = await extractPdfText(asset.bytes);
        await this.db.$transaction(tx => this.source(tx, row.evidence.project.ownerId, row.evidence.projectId, row.evidenceId));
        result = await generateDocumentReview(adapter, document);
      }
      await this.db.$transaction(async tx => {
        await this.source(tx, row.evidence.project.ownerId, row.evidence.projectId, row.evidenceId);
        await tx.evidenceAnalysis.updateMany({
          where: { id, attempt, status: 'PROCESSING' }, data: { status: 'SUCCEEDED', result },
        });
      });
    } catch (error) {
      await this.db.evidenceAnalysis.updateMany({
        where: { id, attempt, status: 'PROCESSING' },
        data: { status: 'FAILED', error: error instanceof HttpException ? consentRevoked : error instanceof EvidenceProcessingError ? error.message : 'The AI provider could not complete the review. Check the model, quota, or document and retry.' },
      });
    }
  }
}

@Controller('api/v1')
@UseGuards(ThrottlerGuard)
export class AnalysisController {
  constructor(@Inject(Analysis) private readonly analysis: Analysis, @Inject(Accounts) private readonly accounts: Accounts) {}

  @Post('projects/:projectId/evidence/:evidenceId/analyze')
  @HttpCode(202)
  async start(@Req() req: Request, @Param('projectId') projectId: string, @Param('evidenceId') evidenceId: string, @Body() body: unknown) {
    this.accounts.mutation(req);
    const input = z.object({ documentConsent: z.boolean().optional() }).safeParse(body ?? {});
    if (!input.success) reject(400, 'INVALID_CONSENT', 'Check the analysis consent fields.');
    return this.analysis.start((await this.accounts.me(req)).id, projectId, evidenceId, false, input.data.documentConsent);
  }

  @Get('ai/jobs/:id')
  async read(@Req() req: Request, @Param('id') id: string) {
    return this.analysis.read((await this.accounts.me(req)).id, id);
  }

  @Post('ai/jobs/:id/retry')
  @HttpCode(202)
  async retry(@Req() req: Request, @Param('id') id: string) {
    this.accounts.mutation(req);
    const owner = (await this.accounts.me(req)).id;
    const job = await this.analysis.read(owner, id);
    return this.analysis.start(owner, job.evidence.projectId, job.evidenceId, true);
  }

  @Patch('ai/jobs/:id/review')
  async review(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.analysis.review((await this.accounts.me(req)).id, id, body);
  }
}

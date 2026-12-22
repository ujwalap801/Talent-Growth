import { Body, Controller, Get, Header, HttpCode, HttpException, Inject, Injectable, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, PrismaClient, UserRole } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { Accounts } from './auth';
import { fixtureAdapter, fixtureLabel } from './ai-provider';

const userFields = { id: true, name: true, email: true, role: true, status: true, createdAt: true } satisfies Prisma.UserSelect;
const reason = z.string().trim().min(5).max(250);
const userAction = z.object({
  action: z.enum(['suspend', 'reactivate', 'revoke-sessions', 'grant-admin', 'remove-admin']),
  reason,
});
const taxonomyItem = z.object({
  kind: z.enum(['INDUSTRY', 'PROFESSION', 'SPECIALIZATION', 'SKILL_CATEGORY', 'SKILL', 'SYNONYM', 'PROJECT_FIELD']),
  name: z.string().trim().min(1).max(100),
  active: z.boolean(),
});
const reportInput = z.object({
  reason: z.enum(['PRIVACY', 'COPYRIGHT', 'MISLEADING', 'OTHER']),
  target: z.enum(['PORTFOLIO', 'CASE_STUDY']),
  details: z.string().trim().min(5).max(1500),
});
const reportResolution = z.object({ action: z.enum(['dismiss', 'unpublish']), reason });
const readCommitted = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted };

function reject(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) reject(400, 'INVALID_INPUT', 'Check the fields and try again.');
  return parsed.data;
}

function isAdmin(role: UserRole) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

@Injectable()
export class Administration {
  private readonly db = new PrismaClient();

  async onApplicationShutdown() {
    await this.db.$disconnect();
  }

  async role(id: string) {
    const user = await this.db.user.findUnique({ where: { id }, select: { status: true, role: true } });
    if (user?.status !== 'ACTIVE' || !isAdmin(user.role)) reject(403, 'ADMIN_REQUIRED', 'Administrator access required.');
    return user.role;
  }

  private mutate<T>(actorId: string, task: (tx: Prisma.TransactionClient, role: UserRole) => Promise<T>) {
    return this.db.$transaction(async tx => {
      const [actor] = await tx.$queryRaw<{ role: UserRole; status: string }[]>`
        SELECT role, status FROM User WHERE id = ${actorId} FOR UPDATE
      `;
      if (actor?.status !== 'ACTIVE' || !isAdmin(actor.role)) reject(403, 'ADMIN_REQUIRED', 'Administrator access required.');
      return task(tx, actor.role);
    }, readCommitted);
  }

  private audit(tx: Prisma.TransactionClient, actorId: string, action: string, target: string, note: string) {
    return tx.adminAudit.create({ data: { actorId, action, target, note } });
  }

  async overview() {
    const [users, projects, openReports, queued, processing] = await Promise.all([
      this.db.user.count({ where: { status: { not: 'DELETED' } } }),
      this.db.project.count(),
      this.db.portfolioReport.count({ where: { status: 'OPEN' } }),
      this.db.evidenceAnalysis.count({ where: { status: 'QUEUED' } }),
      this.db.evidenceAnalysis.count({ where: { status: 'PROCESSING' } }),
    ]);
    return { users, projects, openReports, queued, processing };
  }

  users(query: string) {
    if (query.length > 254) reject(400, 'INVALID_SEARCH', 'Search by name or email.');
    return this.db.user.findMany({
      where: query ? { OR: [{ name: { contains: query } }, { email: { contains: query } }] } : undefined,
      select: userFields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
    });
  }

  changeUser(actorId: string, id: string, body: unknown) {
    const input = parse(userAction, body);
    if (id === actorId) reject(409, 'SELF_ACTION', 'Use account settings for your own account.');
    return this.mutate(actorId, async (tx, role) => {
      const [user] = await tx.$queryRaw<{ role: UserRole; status: string }[]>`
        SELECT role, status FROM User WHERE id = ${id} FOR UPDATE
      `;
      if (!user || user.status === 'DELETED') reject(404, 'USER_NOT_FOUND', 'Account is unavailable.');
      if (user.role === 'SUPER_ADMIN' || (user.role === 'ADMIN' && role !== 'SUPER_ADMIN')) {
        reject(403, 'ROLE_PROTECTED', 'This administrator account is protected.');
      }
      const roleChange = input.action === 'grant-admin' || input.action === 'remove-admin';
      if (roleChange && role !== 'SUPER_ADMIN') reject(403, 'SUPER_ADMIN_REQUIRED', 'Super administrator access required.');
      if ((input.action === 'suspend' && user.status !== 'ACTIVE')
        || (input.action === 'reactivate' && user.status !== 'SUSPENDED')
        || (input.action === 'grant-admin' && user.status !== 'ACTIVE')) {
        reject(409, 'INVALID_STATUS', 'This action is unavailable for the current account status.');
      }
      const data: Prisma.UserUpdateInput = {};
      if (input.action === 'suspend') data.status = 'SUSPENDED';
      if (input.action === 'reactivate') data.status = 'ACTIVE';
      if (roleChange) data.role = input.action === 'grant-admin' ? 'ADMIN' : 'PROFESSIONAL';

      if (input.action !== 'reactivate') {
        await tx.refreshSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      if (input.action === 'suspend') {
        await tx.$queryRaw`SELECT userId FROM ProfessionalProfile WHERE userId = ${id} FOR UPDATE`;
        await tx.portfolioPublication.deleteMany({ where: { userId: id } });
        await tx.verificationToken.deleteMany({ where: { userId: id, consumedAt: null } });
      }
      const updated = Object.keys(data).length
        ? await tx.user.update({ where: { id }, data, select: userFields })
        : await tx.user.findUniqueOrThrow({ where: { id }, select: userFields });
      await this.audit(tx, actorId, 'USER_' + input.action.toUpperCase().replaceAll('-', '_'), id, input.reason);
      return updated;
    });
  }

  taxonomy() {
    return this.db.taxonomyEntry.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }], take: 100 });
  }

  async saveTaxonomy(actorId: string, body: unknown, id?: string) {
    const input = parse(taxonomyItem, body);
    const normalizedName = input.name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
    if (normalizedName.length > 191) reject(400, 'INVALID_NAME', 'Choose a shorter taxonomy name.');
    try {
      return await this.mutate(actorId, async tx => {
        const data = { ...input, normalizedName };
        const entry = id
          ? await tx.taxonomyEntry.update({ where: { id }, data })
          : await tx.taxonomyEntry.create({ data });
        await this.audit(tx, actorId, id ? 'TAXONOMY_UPDATED' : 'TAXONOMY_CREATED', entry.id, entry.active ? 'Active' : 'Archived');
        return entry;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') reject(409, 'DUPLICATE_ENTRY', 'An entry with that name and type exists.');
        if (error.code === 'P2025') reject(404, 'ENTRY_NOT_FOUND', 'Taxonomy entry not found.');
      }
      throw error;
    }
  }

  async submitReport(slug: string, body: unknown) {
    const input = parse(reportInput, body);
    const publication = await this.db.portfolioPublication.findFirst({
      where: {
        profile: { slug, user: { status: 'ACTIVE' } },
        analysis: { evidence: { consentAt: { not: null }, project: { status: 'DRAFT' } } },
      },
      select: { userId: true, publishedAt: true, analysisId: true },
    });
    if (!publication) reject(404, 'PORTFOLIO_NOT_FOUND', 'This portfolio is unavailable.');
    await this.db.portfolioReport.create({
      data: { ...input, slug, ownerId: publication.userId, publicationAt: publication.publishedAt, analysisId: publication.analysisId },
    });
    return { ok: true };
  }

  reports() {
    return this.db.portfolioReport.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 100 });
  }

  resolveReport(actorId: string, id: string, body: unknown) {
    const input = parse(reportResolution, body);
    return this.mutate(actorId, async tx => {
      const report = await tx.portfolioReport.findUnique({ where: { id } });
      if (!report) reject(404, 'REPORT_NOT_FOUND', 'Report not found.');
      const resolved = await tx.portfolioReport.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: input.action === 'dismiss' ? 'DISMISSED' : 'UNPUBLISHED', resolution: input.reason, resolvedAt: new Date() },
      });
      if (!resolved.count) reject(409, 'REPORT_RESOLVED', 'This report has already been resolved.');
      if (input.action === 'unpublish') {
        await tx.$queryRaw`SELECT userId FROM ProfessionalProfile WHERE userId = ${report.ownerId} FOR UPDATE`;
        const removed = await tx.portfolioPublication.deleteMany({
          where: { userId: report.ownerId, publishedAt: report.publicationAt, analysisId: report.analysisId },
        });
        if (!removed.count) reject(409, 'PUBLICATION_CHANGED', 'The reported publication changed. Review the current publication before acting.');
        await tx.moderationHold.upsert({
          where: { analysisId: report.analysisId }, create: { analysisId: report.analysisId, reportId: id }, update: { reportId: id },
        });
      }
      await this.audit(tx, actorId, input.action === 'dismiss' ? 'REPORT_DISMISSED' : 'REPORT_UNPUBLISHED', id, input.reason);
      return { ok: true };
    });
  }

  async ai() {

    const [counts, jobs] = await Promise.all([
      this.db.evidenceAnalysis.groupBy({ by: ['status'], _count: { _all: true } }),
      this.db.evidenceAnalysis.findMany({
        select: { id: true, status: true, attempt: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' }, take: 50,
      }),
    ]);
    return {
      adapter: fixtureLabel(),
      counts: Object.fromEntries(counts.map(group => [group.status, group._count._all])),
      jobs,
    };
  }

  retry(actorId: string, id: string, body: unknown) {
    const input = parse(z.object({ reason }), body);
    if (!fixtureAdapter()) {
      reject(503, 'ANALYSIS_DISABLED', 'Analysis is unavailable.');
    }
    return this.mutate(actorId, async tx => {
      const changed = await tx.evidenceAnalysis.updateMany({
        where: {
          id, status: 'FAILED', attempt: { lt: 3 },
          evidence: { consentAt: { not: null }, project: { status: 'DRAFT', owner: { status: 'ACTIVE' } } },
        },
        data: { status: 'QUEUED', attempt: { increment: 1 }, error: null },
      });
      if (!changed.count) reject(409, 'RETRY_UNAVAILABLE', 'This job is unavailable for retry.');
      await this.audit(tx, actorId, 'AI_JOB_RETRIED', id, input.reason);
      return { ok: true };
    });
  }

  audits() {
    return this.db.adminAudit.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 });
  }
}

@Controller('api/v1/admin')
@UseGuards(ThrottlerGuard)
export class AdminController {
  constructor(@Inject(Administration) private readonly admin: Administration, @Inject(Accounts) private readonly accounts: Accounts) {}

  private async owner(req: Request, write = false) {
    if (write) this.accounts.mutation(req);
    const id = (await this.accounts.me(req)).id;
    return { id, role: await this.admin.role(id) };
  }

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  async overview(@Req() req: Request) {
    const actor = await this.owner(req);
    return { ...await this.admin.overview(), role: actor.role };
  }

  @Get('users')
  @Header('Cache-Control', 'no-store')
  async users(@Req() req: Request, @Query('q') query?: string) {
    await this.owner(req);
    return this.admin.users(typeof query === 'string' ? query.trim() : '');
  }

  @Patch('users/:id')
  async changeUser(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.admin.changeUser((await this.owner(req, true)).id, id, body);
  }

  @Get('taxonomy')
  @Header('Cache-Control', 'no-store')
  async taxonomy(@Req() req: Request) {
    await this.owner(req);
    return this.admin.taxonomy();
  }

  @Post('taxonomy')
  async createTaxonomy(@Req() req: Request, @Body() body: unknown) {
    return this.admin.saveTaxonomy((await this.owner(req, true)).id, body);
  }

  @Patch('taxonomy/:id')
  async updateTaxonomy(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.admin.saveTaxonomy((await this.owner(req, true)).id, body, id);
  }

  @Get('reports')
  @Header('Cache-Control', 'no-store')
  async reports(@Req() req: Request) {
    await this.owner(req);
    return this.admin.reports();
  }

  @Patch('reports/:id')
  async resolveReport(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.admin.resolveReport((await this.owner(req, true)).id, id, body);
  }

  @Get('ai')
  @Header('Cache-Control', 'no-store')
  async ai(@Req() req: Request) {
    await this.owner(req);
    return this.admin.ai();
  }

  @Post('ai/:id/retry')
  @HttpCode(202)
  async retry(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.admin.retry((await this.owner(req, true)).id, id, body);
  }

  @Get('audit')
  @Header('Cache-Control', 'no-store')
  async audit(@Req() req: Request) {
    await this.owner(req);
    return this.admin.audits();
  }
}

@Controller('api/v1/public/portfolios')
@UseGuards(ThrottlerGuard)
export class PublicReportController {
  constructor(@Inject(Administration) private readonly admin: Administration, @Inject(Accounts) private readonly accounts: Accounts) {}

  @Post(':slug/reports')
  async report(@Req() req: Request, @Param('slug') slug: string, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.admin.submitReport(slug, body);
  }
}

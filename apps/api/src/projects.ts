import {
  Body, CanActivate, Controller, Delete, ExecutionContext, Get, HttpCode, HttpException, Inject, Injectable, Param, Patch, Post,
  Req, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { Accounts } from './auth';

const shortText = z.string().trim().max(160);
const notes = z.string().trim().max(5000);
const projectInput = z.object({
  title: shortText.min(1),
  description: notes,
  role: shortText,
  startDate: z.string().date().nullable(),
  endDate: z.string().date().nullable(),
  challenge: notes,
  approach: notes,
  tools: notes,
  outcome: notes,
  externalUrl: z.string().max(2048).url().refine(value => /^https?:\/\//i.test(value)).nullable(),
}).refine(data => !data.startDate || !data.endDate || data.startDate <= data.endDate);
const evidenceFields = {
  id: true, originalName: true, mime: true, sizeBytes: true, state: true, consentAt: true, createdAt: true,
} satisfies Prisma.ProjectEvidenceSelect;
const projectFields = {
  id: true, title: true, description: true, role: true, startDate: true, endDate: true, challenge: true,
  approach: true, tools: true, outcome: true, externalUrl: true, status: true, updatedAt: true,
} satisfies Prisma.ProjectSelect;
const maxFileBytes = 10 * 1024 * 1024;
type UploadedEvidence = { originalname: string; buffer: Buffer; size: number };

function reject(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}

function projectData(body: unknown) {
  const parsed = projectInput.safeParse(body);
  if (!parsed.success) reject(400, 'INVALID_PROJECT', 'Check the project fields, dates, and link.');
  return {
    ...parsed.data,
    startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
    endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
  };
}

function inspectFile(file?: UploadedEvidence) {
  if (!file || !file.size || file.size > maxFileBytes) {
    reject(400, 'INVALID_FILE', 'Choose a PDF, JPEG, or PNG file up to 10 MB.');
  }
  const name = file.originalname.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!name || name.length > 255) reject(400, 'INVALID_FILENAME', 'Choose a file with a shorter name.');
  const extension = name.split('.').at(-1)?.toLowerCase();
  const bytes = file.buffer;
  if (extension === 'pdf' && bytes.subarray(0, 5).toString('ascii') === '%PDF-') return { name, mime: 'application/pdf' };
  if (extension === 'png' && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { name, mime: 'image/png' };
  if ((extension === 'jpg' || extension === 'jpeg') && bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { name, mime: 'image/jpeg' };
  reject(400, 'INVALID_FILE_TYPE', 'The file contents must match a PDF, JPEG, or PNG extension.');
}

@Injectable()
export class Projects {
  private readonly db = new PrismaClient();

  async onApplicationShutdown() {
    await this.db.$disconnect();
  }

  list(ownerId: string) {
    return this.db.project.findMany({
      where: { ownerId }, select: projectFields, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
  }

  async read(ownerId: string, id: string) {
    const project = await this.db.project.findFirst({
      where: { id, ownerId },
      select: { ...projectFields, evidence: { select: evidenceFields, orderBy: { createdAt: 'desc' } } },
    });
    if (!project) reject(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    return project;
  }

  create(ownerId: string, body: unknown) {
    return this.db.project.create({ data: { ownerId, ...projectData(body) }, select: projectFields });
  }

  async update(ownerId: string, id: string, body: unknown) {
    const data = projectData(body);
    await this.db.$transaction(async tx => {
      await this.lockDraft(tx, ownerId, id);
      await tx.project.update({ where: { id }, data });
    });
    return this.read(ownerId, id);
  }

  async archive(ownerId: string, id: string) {
    const result = await this.db.project.updateMany({
      where: { id, ownerId, status: 'DRAFT' }, data: { status: 'ARCHIVED' },
    });
    if (!result.count) {
      const project = await this.read(ownerId, id);
      if (project.status !== 'ARCHIVED') reject(409, 'PROJECT_NOT_DRAFT', 'Only draft projects can be archived.');
    }
    return this.read(ownerId, id);
  }

  private async lockDraft(tx: Prisma.TransactionClient, ownerId: string, id: string) {
    const projects = await tx.$queryRaw<{ status: string }[]>`
      SELECT status FROM Project WHERE id = ${id} AND ownerId = ${ownerId} FOR UPDATE
    `;
    if (!projects.length) reject(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    if (projects[0].status !== 'DRAFT') reject(409, 'PROJECT_NOT_DRAFT', 'Only draft projects can be edited.');
  }

  async upload(ownerId: string, projectId: string, file?: UploadedEvidence) {
    if (process.env.NODE_ENV === 'production' || process.env.EVIDENCE_DEV_STORAGE !== 'true') {
      reject(503, 'STORAGE_UNAVAILABLE', 'Evidence storage is unavailable.');
    }
    const { name, mime } = inspectFile(file);
    if (!file) reject(400, 'INVALID_FILE', 'Choose an evidence file.');
    return this.db.$transaction(async tx => {
      await this.lockDraft(tx, ownerId, projectId);
      const count = await tx.projectEvidence.count({ where: { projectId } });
      if (count >= 10) reject(409, 'EVIDENCE_LIMIT', 'A project can hold up to 10 evidence files.');
      return tx.projectEvidence.create({
        data: { projectId, originalName: name, mime, sizeBytes: file.size,
          asset: { create: { bytes: Uint8Array.from(file.buffer) } } },
        select: evidenceFields,
      });
    });
  }

  async consent(ownerId: string, projectId: string, evidenceId: string, body: unknown) {
    const parsed = z.object({ consent: z.boolean() }).safeParse(body);
    if (!parsed.success) reject(400, 'INVALID_CONSENT', 'Choose whether to grant AI processing consent.');
    const consentAt = parsed.data.consent ? new Date() : null;
    return this.db.$transaction(async tx => {
      await this.lockDraft(tx, ownerId, projectId);
      const changed = await tx.projectEvidence.updateMany({ where: { id: evidenceId, projectId }, data: { consentAt } });
      if (!changed.count) reject(404, 'EVIDENCE_NOT_FOUND', 'Evidence not found.');
      if (!consentAt) await tx.evidenceAnalysis.deleteMany({ where: { evidenceId } });
      return tx.projectEvidence.findUniqueOrThrow({ where: { id: evidenceId }, select: evidenceFields });
    });
  }

  async remove(ownerId: string, projectId: string, evidenceId: string) {
    await this.db.$transaction(async tx => {
      const projects = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM Project WHERE id = ${projectId} AND ownerId = ${ownerId} FOR UPDATE
      `;
      if (!projects.length) reject(404, 'PROJECT_NOT_FOUND', 'Project not found.');
      await tx.projectEvidence.deleteMany({ where: { id: evidenceId, projectId } });
    });
  }
}

type UploadRequest = Request & { evidenceOwnerId: string };

@Injectable()
export class EvidenceUploadGuard implements CanActivate {
  constructor(@Inject(Accounts) private readonly accounts: Accounts) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<UploadRequest>();
    this.accounts.mutation(req);
    req.evidenceOwnerId = (await this.accounts.me(req)).id;
    return true;
  }
}

@Controller('api/v1/projects')
@UseGuards(ThrottlerGuard)
export class ProjectsController {
  constructor(
    @Inject(Projects) private readonly projects: Projects,
    @Inject(Accounts) private readonly accounts: Accounts,
  ) {}

  @Get()
  async list(@Req() req: Request) {
    return this.projects.list((await this.accounts.me(req)).id);
  }

  @Post()
  async create(@Req() req: Request, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.projects.create((await this.accounts.me(req)).id, body);
  }

  @Get(':id')
  async read(@Req() req: Request, @Param('id') id: string) {
    return this.projects.read((await this.accounts.me(req)).id, id);
  }

  @Patch(':id')
  async update(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.projects.update((await this.accounts.me(req)).id, id, body);
  }

  @Post(':id/archive')
  @HttpCode(200)
  async archive(@Req() req: Request, @Param('id') id: string) {
    this.accounts.mutation(req);
    return this.projects.archive((await this.accounts.me(req)).id, id);
  }

  @Post(':id/evidence')
  @UseGuards(EvidenceUploadGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: maxFileBytes, files: 1, fields: 0 } }))
  async upload(@Req() req: UploadRequest, @Param('id') id: string, @UploadedFile() file?: UploadedEvidence) {
    return this.projects.upload(req.evidenceOwnerId, id, file);
  }

  @Patch(':id/evidence/:evidenceId/consent')
  async consent(@Req() req: Request, @Param('id') id: string, @Param('evidenceId') evidenceId: string, @Body() body: unknown) {
    this.accounts.mutation(req);
    return this.projects.consent((await this.accounts.me(req)).id, id, evidenceId, body);
  }

  @Delete(':id/evidence/:evidenceId')
  @HttpCode(204)
  async remove(@Req() req: Request, @Param('id') id: string, @Param('evidenceId') evidenceId: string) {
    this.accounts.mutation(req);
    await this.projects.remove((await this.accounts.me(req)).id, id, evidenceId);
  }
}

import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HealthController, Infrastructure } from './health';

import { Accounts, AuthController, ProfileController } from './auth';
import { ThrottlerModule } from '@nestjs/throttler';
import { Analysis, AnalysisController } from './analysis';
import { Portfolios, PortfolioController } from './portfolio';
import { ProfessionalWorkspace, WorkspaceController } from './workspace';
import { AdminController, Administration, PublicReportController } from './admin';
import { EvidenceUploadGuard, Projects, ProjectsController } from './projects';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 15 }])],
  controllers: [HealthController, AuthController, ProfileController, ProjectsController, AnalysisController, PortfolioController, WorkspaceController, AdminController, PublicReportController],
  providers: [Infrastructure, Accounts, Projects, EvidenceUploadGuard, Analysis, Portfolios, ProfessionalWorkspace, Administration],
})
class AppModule {}

async function bootstrap() {
  const envFile = resolve(__dirname, '../../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const appOrigin = new URL(process.env.APP_ORIGIN ?? 'http://localhost:5173');
  const apiOrigin = new URL(process.env.API_ORIGIN ?? 'http://localhost:3000');
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: appOrigin.origin, credentials: true });
  app.enableShutdownHooks();
  await app.listen(Number(apiOrigin.port || 3000), '127.0.0.1');
}

void bootstrap().catch(() => {
  console.error('TalentGrowth API failed to start.');
  process.exitCode = 1;
});

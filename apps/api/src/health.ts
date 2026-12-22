import {
  Controller, Get, Inject, Injectable, OnApplicationShutdown, ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

@Injectable()
export class Infrastructure implements OnApplicationShutdown {
  private readonly db = new PrismaClient();
  private readonly redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6380', {
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 2000,
    commandTimeout: 2000,
    retryStrategy: () => 1000,
  });

  async readiness() {
    const [mysql, redis] = await Promise.allSettled([
      this.db.$queryRaw`SELECT 1`,
      this.checkRedis(),
    ]);
    return { mysql: mysql.status === 'fulfilled', redis: redis.status === 'fulfilled' };
  }

  private async checkRedis() {
    if (this.redis.status === 'wait') await this.redis.connect();
    if (await this.redis.ping() !== 'PONG') throw new Error('Redis unavailable');
  }

  async onApplicationShutdown() {
    this.redis.disconnect();
    await this.db.$disconnect();
  }
}

@Controller('health')
export class HealthController {
  constructor(@Inject(Infrastructure) private readonly infrastructure: Infrastructure) {}

  @Get()
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    const checks = await this.infrastructure.readiness();
    if (!checks.mysql || !checks.redis) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ready', checks };
  }
}

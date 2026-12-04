import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';

interface RateLimitBucket {
  count: number;
  expiresAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly generalLimit: number;
  private readonly generalWindowMs: number;
  private readonly loginLimit: number;
  private readonly loginWindowMs: number;
  private requestsSinceCleanup = 0;

  constructor(config: ConfigService) {
    this.generalLimit = this.readPositiveInteger(config, 'RATE_LIMIT_MAX', 60);
    this.generalWindowMs = this.readPositiveInteger(
      config,
      'RATE_LIMIT_WINDOW_MS',
      60_000,
    );
    this.loginLimit = this.readPositiveInteger(
      config,
      'LOGIN_RATE_LIMIT_MAX',
      5,
    );
    this.loginWindowMs = this.readPositiveInteger(
      config,
      'LOGIN_RATE_LIMIT_WINDOW_MS',
      60_000,
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const routePath =
      typeof request.route?.path === 'string'
        ? `${request.baseUrl}${request.route.path}`
        : request.path;
    const isLogin = request.method === 'POST' && routePath === '/auth/login';
    const limit = isLogin ? this.loginLimit : this.generalLimit;
    const windowMs = isLogin ? this.loginWindowMs : this.generalWindowMs;
    const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const key = `${ip}:${request.method}:${routePath}`;
    const now = Date.now();

    let bucket = this.buckets.get(key);
    if (!bucket || now >= bucket.expiresAt) {
      bucket = { count: 0, expiresAt: now + windowMs };
      this.buckets.set(key, bucket);
    }

    this.cleanupExpiredBuckets(now);
    if (bucket.count >= limit) {
      response.setHeader(
        'Retry-After',
        Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
      );
      throw new HttpException(
        'Too many requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    bucket.count += 1;
    return true;
  }

  private readPositiveInteger(
    config: ConfigService,
    name: string,
    defaultValue: number,
  ): number {
    const value = config.get<string>(name);
    if (value === undefined || value.trim() === '') {
      return defaultValue;
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
  }

  private cleanupExpiredBuckets(now: number): void {
    this.requestsSinceCleanup += 1;
    if (this.requestsSinceCleanup < 256) {
      return;
    }

    this.requestsSinceCleanup = 0;
    for (const [key, bucket] of this.buckets) {
      if (now >= bucket.expiresAt) {
        this.buckets.delete(key);
      }
    }
  }
}

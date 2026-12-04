import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication } from '@nestjs/common';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { RateLimitGuard } from './rate-limit.guard';

@Controller('probe')
class RateLimitProbeController {
  @Get()
  get(): string {
    return 'ok';
  }
}

const login = jest.fn();

async function createApp(
  config: Record<string, string>,
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({
    controllers: [AuthController, RateLimitProbeController],
    providers: [
      { provide: AuthService, useValue: { login } },
      {
        provide: ConfigService,
        useValue: { get: (name: string) => config[name] },
      },
      { provide: APP_GUARD, useClass: RateLimitGuard },
    ],
  }).compile();

  const app = module.createNestApplication();
  await app.init();
  return app;
}

describe('RateLimitGuard', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    login.mockReset().mockResolvedValue({ access_token: 'test-token' });
    app = await createApp({});
  });

  afterEach(async () => {
    await app.close();
  });

  it('rechaza el sexto login antes de invocar la autenticación', async () => {
    const dateNow = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'user@example.com', password: 'wrong' });
      }

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'user@example.com', password: 'wrong' })
        .expect(429)
        .expect('Retry-After', '60');

      expect(login).toHaveBeenCalledTimes(5);
    } finally {
      dateNow.mockRestore();
    }
  });

  it('permite otro login cuando vence la ventana', async () => {
    let now = 1_000;
    const dateNow = jest.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'user@example.com', password: 'wrong' });
      }
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'user@example.com', password: 'wrong' })
        .expect(429);

      now += 60_000;
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'user@example.com', password: 'wrong' })
        .expect(201);
      expect(login).toHaveBeenCalledTimes(6);
    } finally {
      dateNow.mockRestore();
    }
  });

  it('aplica el límite general por ruta', async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await request(app.getHttpServer()).get('/probe').expect(200);
    }

    await request(app.getHttpServer()).get('/probe').expect(429);
  });

  it('lee el límite del login desde la configuración', async () => {
    await app.close();
    app = await createApp({
      LOGIN_RATE_LIMIT_MAX: '1',
      LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
    });

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'user@example.com', password: 'wrong' });
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'user@example.com', password: 'wrong' })
      .expect(429);
    expect(login).toHaveBeenCalledTimes(1);
  });
});

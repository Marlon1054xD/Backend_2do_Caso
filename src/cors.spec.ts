import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureCors, parseCorsAllowedOrigins } from './cors';

@Controller()
class CorsProbeController {
  @Get()
  get(): string {
    return 'ok';
  }
}

@Module({ controllers: [CorsProbeController] })
class CorsProbeModule {}

describe('CORS configuration', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [CorsProbeModule],
    }).compile();
    app = module.createNestApplication();
    configureCors(app, parseCorsAllowedOrigins('http://localhost:5173'));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows the configured origin, methods, and headers in preflight', async () => {
    const response = await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(response.headers['access-control-allow-methods']).toBe(
      'GET,POST,PATCH,OPTIONS',
    );
    expect(response.headers['access-control-allow-headers']).toBe(
      'Authorization,Content-Type',
    );
  });

  it('does not grant CORS access to an unlisted origin', async () => {
    const response = await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'http://untrusted.example')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('continues serving requests without an Origin header', async () => {
    await request(app.getHttpServer()).get('/').expect(200, 'ok');
  });
});

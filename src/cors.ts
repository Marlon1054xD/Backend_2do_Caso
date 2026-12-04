import { INestApplication } from '@nestjs/common';

export function parseCorsAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function configureCors(
  app: Pick<INestApplication, 'enableCors'>,
  allowedOrigins: string[],
): void {
  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });
}

export function allowsCorsOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
): boolean {
  return !origin || allowedOrigins.includes(origin);
}

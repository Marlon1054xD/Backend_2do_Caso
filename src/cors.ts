export function parseCorsAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function allowsCorsOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
): boolean {
  return !origin || allowedOrigins.includes(origin);
}

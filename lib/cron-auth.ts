import "server-only";

/** Valida el header que Vercel Cron manda automáticamente: `Authorization: Bearer $CRON_SECRET`. */
export function autorizadoParaCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

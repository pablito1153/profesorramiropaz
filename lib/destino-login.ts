/**
 * A dónde puede volver el login del alumno después de autenticarse: el inicio
 * o alguna de sus secciones. Cualquier otra cosa (otra vertical, un dominio
 * externo, un `//host` que el navegador tomaría como absoluto) cae al inicio.
 */
const SECCIONES = ["/entrenamientos", "/nutricion"];

export function destinoLogin(next: unknown): string {
  if (typeof next !== "string" || next === "/") return "/";
  const permitido = SECCIONES.some((raiz) => next === raiz || next.startsWith(`${raiz}/`));
  return permitido ? next : "/";
}

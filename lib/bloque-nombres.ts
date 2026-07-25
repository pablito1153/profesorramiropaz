/**
 * Vocabulario fijo de nombres de bloque que pidió Rami, cada uno con su
 * color de referencia (coordina con las carpetas/fibrones que usa en
 * papel). El color es puramente derivado del nombre — no se persiste en
 * ningún lado — así que aplica igual a bloques viejos, plantillas
 * guardadas antes de este cambio, etc., sin necesitar ninguna migración.
 */
export type OpcionBloque = { nombre: string; color: string | null };

export const OTRO = "Otro";

export const OPCIONES_BLOQUE: OpcionBloque[] = [
  { nombre: "Movilidad", color: "#f4f4f5" },
  { nombre: "Activación", color: "#3b82f6" },
  { nombre: "Bloque 1", color: "#a855f7" },
  { nombre: "Bloque 2", color: "#f97316" },
  { nombre: "Bloque 3", color: "#38bdf8" },
  { nombre: "Bloque 4", color: "#22c55e" },
  { nombre: "Bloque 5", color: "#eab308" },
  { nombre: "Recovery o elongación", color: null },
  { nombre: "Fuerza", color: "#ef4444" },
  { nombre: "Potencia", color: "#f97316" },
  { nombre: "Aeróbico", color: "#ec4899" },
];

/** Color de referencia para un nombre de bloque, o null si es "Otro"/un nombre libre. */
export function colorDeBloque(nombre: string): string | null {
  return OPCIONES_BLOQUE.find((o) => o.nombre === nombre)?.color ?? null;
}

/** Si `nombre` no es ninguna de las opciones fijas, es un nombre libre ("Otro"). */
export function esNombreLibre(nombre: string): boolean {
  return !OPCIONES_BLOQUE.some((o) => o.nombre === nombre);
}

/**
 * Nombre para un bloque recién creado: la primera opción fija que todavía
 * no esté usada en el día (en el orden de arriba, que sigue más o menos el
 * orden real de una rutina: entrada en calor, bloques principales, cierre).
 * Si ya están todas usadas, cae a un nombre libre.
 */
export function nombreParaBloqueNuevo(nombresExistentes: string[]): string {
  const usados = new Set(nombresExistentes.map((n) => n.toLowerCase()));
  const disponible = OPCIONES_BLOQUE.find((o) => !usados.has(o.nombre.toLowerCase()));
  return disponible?.nombre ?? "Bloque nuevo";
}

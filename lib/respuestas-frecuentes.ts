/**
 * Respuestas frecuentes del profe: frases cortas, propias de cada admin, que se
 * insertan en los cuadros de respuesta. Lo de acá es puro (sin base); las
 * consultas están en lib/respuestas-frecuentes-datos.ts.
 */

/** Mismo tope que el CHECK de `respuestas_frecuentes.texto`. */
export const LARGO_MAXIMO_RESPUESTA = 300;

export type RespuestaFrecuente = {
  id: string;
  texto: string;
  orden: number;
  creadaEn: string;
};

/** Recorta y valida: null si queda vacía o se pasa del tope (no se corta en silencio: el texto es del profe). */
export function normalizarRespuesta(texto: string): string | null {
  const limpio = texto.trim();
  if (limpio.length === 0 || Array.from(limpio).length > LARGO_MAXIMO_RESPUESTA) return null;
  return limpio;
}

/** Por `orden`; los empates por antigüedad (y por id, para que sea estable). */
export function ordenarRespuestas(lista: RespuestaFrecuente[]): RespuestaFrecuente[] {
  return [...lista].sort(
    (a, b) => a.orden - b.orden || a.creadaEn.localeCompare(b.creadaEn) || a.id.localeCompare(b.id),
  );
}

/**
 * Sube o baja una frase un lugar y devuelve la lista con `orden` renumerado
 * 0..n-1 (así los empates viejos desaparecen). En el borde, o con un id que no
 * está, devuelve la lista ordenada igual.
 */
export function moverRespuesta(
  lista: RespuestaFrecuente[],
  id: string,
  direccion: "arriba" | "abajo",
): RespuestaFrecuente[] {
  const ordenada = ordenarRespuestas(lista);
  const desde = ordenada.findIndex((r) => r.id === id);
  const hasta = direccion === "arriba" ? desde - 1 : desde + 1;
  if (desde === -1 || hasta < 0 || hasta >= ordenada.length) return ordenada;
  const copia = [...ordenada];
  [copia[desde], copia[hasta]] = [copia[hasta], copia[desde]];
  return copia.map((r, i) => ({ ...r, orden: i }));
}

/** El `orden` de una frase nueva: al final. */
export function ordenSiguiente(lista: RespuestaFrecuente[]): number {
  return lista.reduce((max, r) => Math.max(max, r.orden + 1), 0);
}

/**
 * Agrega la frase al texto que el profe ya venía escribiendo, sin enviarla:
 * en una línea nueva si ya había algo. Si no entra en `maximo`, deja el texto igual.
 */
export function insertarFrase(textoActual: string, frase: string, maximo: number): string {
  const base = textoActual.replace(/\s+$/, "");
  const nuevo = base ? `${base}\n${frase}` : frase;
  return Array.from(nuevo).length > maximo ? textoActual : nuevo;
}

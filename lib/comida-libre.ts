import type { ComidaAgenda } from "./nutricion-agenda";

/** Mismo tope que el `check` de `nutricion_agenda.texto_libre`: si se cambia uno hay que cambiar el otro. */
export const LARGO_MAXIMO_TEXTO_LIBRE = 80;

export type TextoLibreValidado = { ok: true; texto: string } | { ok: false; error: string };

/**
 * Limpia y valida lo que el alumno escribe como comida que no es receta. Se usa
 * en el cliente (para habilitar "Guardar") y de nuevo en la acción del servidor,
 * que es la que manda: el cliente nunca es la única validación.
 */
export function validarTextoLibre(valor: unknown): TextoLibreValidado {
  if (typeof valor !== "string") return { ok: false, error: "Escribí qué comiste." };
  const texto = valor.replace(/\s+/g, " ").trim();
  if (texto.length === 0) return { ok: false, error: "Escribí qué comiste." };
  if (texto.length > LARGO_MAXIMO_TEXTO_LIBRE) {
    return { ok: false, error: `Usá hasta ${LARGO_MAXIMO_TEXTO_LIBRE} caracteres.` };
  }
  return { ok: true, texto };
}

type ComidaConNombre = Pick<ComidaAgenda, "receta" | "textoLibre">;

/** Una comida que el alumno escribió a mano. Sin receta y sin texto no cuenta: es una receta que ya no está. */
export function esComidaLibre(comida: ComidaConNombre): boolean {
  return comida.receta === null && comida.textoLibre !== null;
}

/** Lo que se lee en pantalla para una comida, sea receta, texto libre o receta que ya no existe. */
export function nombreDeComida(comida: ComidaConNombre): string {
  return comida.receta?.nombre ?? comida.textoLibre ?? "Receta ya no disponible";
}

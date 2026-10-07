import type { ValorSerie } from "@/app/entrenamientos/CampoCargaSerie";
import type { Ficha } from "@/lib/fichas";
import type { EjecucionEnCurso, ResultadoBloque } from "@/lib/bloques-cronometrados";

/** Esfuerzo, comentario y ficha rápida de un ejercicio. `ficha` es opcional: un borrador viejo no la tiene. */
export type DetalleEjercicio = { rpe: number | null; comentario: string; ficha?: Ficha | null };

export type BorradorSesion = {
  valores: Record<string, ValorSerie>;
  detalleEjercicio: Record<string, DetalleEjercicio>;
  comentarioSesion: string;
  /**
   * AMRAP/EMOM, por id de bloque: el reloj en curso (sobrevive a recargar la
   * página a mitad del bloque) y el resultado ya cargado. Opcionales: un
   * borrador de antes de esta función no los tiene.
   */
  ejecuciones?: Record<string, EjecucionEnCurso>;
  resultadosBloque?: Record<string, ResultadoBloque>;
  /** Instante (epoch ms) en que el alumno tocó "Empezar"; sobrevive a recargar. Opcional por los borradores viejos. */
  inicioMs?: number | null;
  /** Lo que llevaba el cronómetro (ms) si quedó en pausa; null o ausente = corriendo. Opcional por los borradores viejos. */
  pausadoMs?: number | null;
};

function claveBorrador(diaId: string): string {
  return `entrenamiento-borrador:${diaId}`;
}

/**
 * Lo que el alumno va tipeando al registrar un día, guardado en localStorage
 * para sobrevivir a cerrar el navegador o cambiar de pestaña (a Nutrición,
 * por ej.) a mitad de carga. Por `diaId`: cada día es de un solo alumno, así
 * que nunca se mezcla con otra cuenta en el mismo celular.
 *
 * Cada función envuelta en try/catch: en modo privado o con el storage
 * lleno, el navegador puede tirar al leer/escribir — el registro tiene que
 * seguir funcionando igual, sólo sin recordar nada entre visitas.
 */
export function leerBorradorSesion(diaId: string): BorradorSesion | null {
  try {
    const guardado = window.localStorage.getItem(claveBorrador(diaId));
    return guardado ? (JSON.parse(guardado) as BorradorSesion) : null;
  } catch {
    return null;
  }
}

export function guardarBorradorSesion(diaId: string, borrador: BorradorSesion): void {
  try {
    window.localStorage.setItem(claveBorrador(diaId), JSON.stringify(borrador));
  } catch {
    // Sin espacio o storage bloqueado: el registro sigue andando, solo no se recuerda.
  }
}

/** Se llama al terminar el entrenamiento con éxito: la próxima vez que este día se entrene (la semana que viene) arranca limpio, no con lo viejo. */
export function borrarBorradorSesion(diaId: string): void {
  try {
    window.localStorage.removeItem(claveBorrador(diaId));
  } catch {
    // No importa: si falla acá, el próximo guardado exitoso lo vuelve a intentar.
  }
}

import type { BloquePlanificado, MediaEjercicio } from "@/lib/rutinas";

export type Ejercicio = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  media: MediaEjercicio[];
};

/**
 * Una tarjeta del borrador. `id` es el de `rutina_ejercicios`: null significa
 * que todavía no existe en la base. `clave` es la key de React — para las
 * guardadas es su propio id, para las nuevas una clave local que sobrevive a
 * los reordenamientos.
 */
export type EjercicioBorrador = {
  id: string | null;
  clave: string;
  ejercicioId: string;
  nombre: string;
  series: number;
  repeticiones: number;
  observaciones: string | null;
};

export type BloqueBorrador = {
  id: string | null;
  clave: string;
  nombre: string;
  ejercicios: EjercicioBorrador[];
};

export const SERIES_POR_DEFECTO = 4;
export const REPETICIONES_POR_DEFECTO = 10;

let contadorClaves = 0;
/** Clave local para elementos que todavía no tienen id en la base. */
export function nuevaClave(prefijo: string): string {
  contadorClaves += 1;
  return `${prefijo}-local-${contadorClaves}`;
}

export function bloquesDesdePlan(bloques: BloquePlanificado[]): BloqueBorrador[] {
  return bloques
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((b) => ({
      id: b.id,
      clave: b.id,
      nombre: b.nombre,
      ejercicios: b.ejercicios
        .slice()
        .sort((a, c) => a.orden - c.orden)
        .map((e) => ({
          id: e.id,
          clave: e.id,
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: e.observaciones,
        })),
    }));
}

/** Payload que viaja al server action (y de ahí al RPC). Sin `clave`: es sólo de React. */
export function serializarBorrador(bloques: BloqueBorrador[]) {
  return bloques.map((b) => ({
    id: b.id,
    nombre: b.nombre,
    ejercicios: b.ejercicios.map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
    })),
  }));
}

/** Comparación estructural para saber si hay cambios sin guardar. */
export function mismoContenido(a: BloqueBorrador[], b: BloqueBorrador[]): boolean {
  return JSON.stringify(serializarBorrador(a)) === JSON.stringify(serializarBorrador(b));
}

export const NOMBRES_BLOQUE_SUGERIDOS = ["Activación", "Movilidad", "Bloque 1", "Bloque 2", "Bloque 3"];

/** Nombre para un bloque recién creado por arrastre, evitando repetir los que ya están. */
export function nombreParaBloqueNuevo(existentes: BloqueBorrador[]): string {
  const usados = new Set(existentes.map((b) => b.nombre.toLowerCase()));
  for (let i = 1; i < 30; i++) {
    const candidato = `Bloque ${i}`;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
  return `Bloque ${existentes.length + 1}`;
}

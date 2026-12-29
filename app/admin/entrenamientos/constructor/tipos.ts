import type { BloquePlanificado, MediaEjercicio } from "@/lib/rutinas";
import { nombreParaBloqueNuevo as nombreParaBloqueNuevoFijo } from "@/lib/bloque-nombres";
import { parsearRepeticiones, type TipoMedida, type UnidadTiempo } from "@/lib/repeticiones";
import {
  AMRAP_MINUTOS_POR_DEFECTO,
  CONFIG_NORMAL,
  EMOM_VUELTAS_POR_DEFECTO,
  esCronometrada,
  normalizarConfig,
  type ConfigModalidad,
  type Modalidad,
} from "@/lib/bloques-cronometrados";
import type { EjercicioPlantilla, Plantilla } from "@/lib/plantillas-admin";
import type { EjercicioPlantillaDia, PlantillaDia } from "@/lib/plantillas-dia-admin";

export type Ejercicio = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  media: MediaEjercicio[];
  /** Lo que el profe repite siempre para este ejercicio; se copia a `observaciones` al agregarlo a un día (ver `nuevoDesdeCatalogo` en `EditorBloques`). */
  comentarioDefault: string | null;
};

/**
 * Un ejercicio del catálogo completo, que además sabe cuándo se creó — de ahí
 * sale la sección "Nuevos" del cajón. Las listas cortas (recientes, ya
 * entrenados) salen de funciones SQL que no devuelven `created_at` y no lo
 * necesitan, así que quedan como `Ejercicio` a secas.
 */
export type EjercicioCatalogo = Ejercicio & { creadoEn: string };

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
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  /** Sólo aplica con `tipoMedida: "tiempo"`: si el número son segundos o minutos. */
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  /** El objetivo es hacer las que salgan; el número por serie se guarda pero no se muestra. */
  alFallo: boolean;
  /** true si va alternado con el ejercicio anterior del bloque (biserie/triserie). Ver lib/agrupamiento.ts. */
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  /** Descanso entre series en segundos; null = el de siempre (1:30). Ver lib/descanso.ts. */
  descansoSegundos: number | null;
  /** Repeticiones que suma (o resta) por semana al copiar el día o la semana hacia adelante; 0 = igual. Ver lib/repeticiones.ts. */
  progresionSemanal: number;
  /** Drop set: repeticiones de cada bajada ("8-6-10"), iguales en todas las series; null = no es. Ver lib/drop-set.ts. */
  bajadas: string | null;
};

export type BloqueBorrador = {
  id: string | null;
  clave: string;
  nombre: string;
  /** "normal", "amrap" o "emom", con sus parámetros (ver lib/bloques-cronometrados.ts). */
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: EjercicioBorrador[];
};

/**
 * Un ejercicio dentro de un bloque cronometrado es UNA serie con UN valor y
 * sin "al fallo"; en AMRAP además no hay agrupados (en EMOM, agrupado quiere
 * decir "mismo minuto"). Es la misma normalización que hace el RPC al
 * guardar, aplicada antes para que el constructor y la vista previa muestren
 * exactamente lo que se va a guardar.
 */
export function ejercicioParaModalidad<T extends EjercicioBorrador>(ejercicio: T, modalidad: Modalidad): T {
  if (!esCronometrada(modalidad)) return ejercicio;
  const primero = parsearRepeticiones(ejercicio.repeticiones)[0] ?? 0;
  return {
    ...ejercicio,
    series: 1,
    repeticiones: String(primero > 0 ? primero : REPETICIONES_POR_DEFECTO),
    alFallo: false,
    agrupadoConAnterior: modalidad === "amrap" ? false : ejercicio.agrupadoConAnterior,
    seguidoConAnterior: false,
    descansoSegundos: null,
    progresionSemanal: 0,
    bajadas: null,
  };
}

/**
 * Cambia la modalidad de un bloque. Al pasar a AMRAP/EMOM arranca con valores
 * razonables (12 minutos, 4 vueltas) y adapta sus ejercicios. Volver a
 * "normal" no les devuelve las series que tenían: el profe las ajusta como
 * siempre.
 */
export function conModalidad(bloque: BloqueBorrador, modalidad: Modalidad): BloqueBorrador {
  const config = normalizarConfig({
    modalidad,
    duracionSegundos: bloque.duracionSegundos ?? AMRAP_MINUTOS_POR_DEFECTO * 60,
    vueltas: bloque.vueltas ?? EMOM_VUELTAS_POR_DEFECTO,
  });
  return {
    ...bloque,
    ...config,
    ejercicios: bloque.ejercicios.map((e) => ejercicioParaModalidad(e, modalidad)),
  };
}

/** Un bloque nuevo del borrador: siempre arranca normal, la modalidad se elige después. */
export function nuevoBloque(nombre: string, ejercicios: EjercicioBorrador[] = []): BloqueBorrador {
  return { id: null, clave: nuevaClave("bloque"), nombre, ...CONFIG_NORMAL, ejercicios };
}

/** La parte de modalidad de un bloque, lista para validar o mandar. */
export function configDeBloque(bloque: Pick<BloqueBorrador, "modalidad" | "duracionSegundos" | "vueltas">): ConfigModalidad {
  return normalizarConfig({ modalidad: bloque.modalidad, duracionSegundos: bloque.duracionSegundos, vueltas: bloque.vueltas });
}

export const SERIES_POR_DEFECTO = 4;
export const REPETICIONES_POR_DEFECTO = "10";
export const POR_LADO_POR_DEFECTO = false;
export const TIPO_MEDIDA_POR_DEFECTO: TipoMedida = "repeticiones";
export const UNIDAD_TIEMPO_POR_DEFECTO: UnidadTiempo = "segundos";
export const SIN_PESO_POR_DEFECTO = false;
export const AL_FALLO_POR_DEFECTO = false;
export const AGRUPADO_POR_DEFECTO = false;

let contadorClaves = 0;
/** Clave local para elementos que todavía no tienen id en la base. */
export function nuevaClave(prefijo: string): string {
  contadorClaves += 1;
  return `${prefijo}-local-${contadorClaves}`;
}

/**
 * Un borrador recuperado del disco trae claves locales (`ej-local-3`) de una
 * sesión anterior, y el contador arranca de cero al recargar: sin esto, la
 * próxima tarjeta nueva podría repetir una clave y React mezclaría las dos.
 */
export function reservarClaves(bloques: BloqueBorrador[]): void {
  const usadas = [bloques.map((b) => b.clave), ...bloques.map((b) => b.ejercicios.map((e) => e.clave))].flat();
  for (const clave of usadas) {
    const n = Number(/-local-(\d+)$/.exec(clave)?.[1]);
    if (Number.isFinite(n) && n > contadorClaves) contadorClaves = n;
  }
}

export function bloquesDesdePlan(bloques: BloquePlanificado[]): BloqueBorrador[] {
  return bloques
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((b) => ({
      id: b.id,
      clave: b.id,
      nombre: b.nombre,
      ...configDeBloque(b),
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
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
          unidadTiempo: e.unidadTiempo,
          sinPeso: e.sinPeso,
          alFallo: e.alFallo,
          agrupadoConAnterior: e.agrupadoConAnterior,
          seguidoConAnterior: e.seguidoConAnterior ?? false,
          descansoSegundos: e.descansoSegundos,
          progresionSemanal: e.progresionSemanal ?? 0,
          bajadas: e.bajadas ?? null,
        })),
    }));
}

/**
 * Ejercicio de plantilla → tarjeta del borrador. `id: null` en todo: una
 * plantilla se COPIA, nunca se referencia. Eso es lo que hace que aplicarla en
 * la rutina de un alumno, o abrirla en el editor para partir de ella, no
 * puedan tocar la plantilla original — no queda ningún hilo hasta ella. Las
 * observaciones sí viajan: son parte del bloque/día que se guardó como
 * plantilla, así que aplicarla tiene que traérselas también.
 */
function ejercicioDesdePlantilla(e: EjercicioPlantilla | EjercicioPlantillaDia): EjercicioBorrador {
  return {
    id: null,
    clave: nuevaClave("ej"),
    ejercicioId: e.ejercicioId,
    nombre: e.nombre,
    series: e.series,
    repeticiones: e.repeticiones,
    observaciones: e.observaciones,
    porLado: e.porLado,
    tipoMedida: e.tipoMedida,
    unidadTiempo: e.unidadTiempo,
    sinPeso: e.sinPeso,
    alFallo: e.alFallo,
    agrupadoConAnterior: e.agrupadoConAnterior,
    seguidoConAnterior: e.seguidoConAnterior ?? false,
    descansoSegundos: e.descansoSegundos,
    // Las plantillas no guardan la progresión: es de la planificación de un alumno.
    progresionSemanal: 0,
    bajadas: e.bajadas ?? null,
  };
}

/** Una plantilla de bloque entra al borrador como un único bloque, con su nombre. */
export function bloquesDesdePlantilla(plantilla: Plantilla): BloqueBorrador[] {
  return [
    {
      id: null,
      clave: nuevaClave("bloque"),
      nombre: plantilla.nombre,
      ...configDeBloque(plantilla),
      ejercicios: plantilla.ejercicios.map(ejercicioDesdePlantilla),
    },
  ];
}

/** Una plantilla de día entra como todos sus bloques, preservando nombre y orden. */
export function bloquesDesdePlantillaDia(plantilla: PlantillaDia): BloqueBorrador[] {
  return plantilla.bloques.map((b) => ({
    id: null,
    clave: nuevaClave("bloque"),
    nombre: b.nombre,
    ...configDeBloque(b),
    ejercicios: b.ejercicios.map(ejercicioDesdePlantilla),
  }));
}

/**
 * Completa las fotos/videos de demostración leyéndolos del catálogo. Del lado
 * del admin la media nunca viaja con el plan —ni en el borrador que se está
 * editando ni en lo que devuelve `obtenerRutinaAlumno`, que la omite a
 * propósito para no arrastrar joins por todo el calendario—, así que la vista
 * previa la tiene que ir a buscar. Es lo mismo que hace el editor para su
 * botón de demo, en un solo lugar: si cada pantalla se acordara por su cuenta,
 * alcanza con que una se olvide para que el alumno "de mentira" vea un día sin
 * videos que el alumno real sí tiene.
 */
export function conMediaDelCatalogo(plan: BloquePlanificado[], catalogo: Ejercicio[]): BloquePlanificado[] {
  const mediaPorEjercicio = new Map(catalogo.map((e) => [e.id, e.media]));

  return plan.map((bloque) => ({
    ...bloque,
    ejercicios: bloque.ejercicios.map((e) => ({ ...e, media: mediaPorEjercicio.get(e.ejercicioId) ?? [] })),
  }));
}

/**
 * El borrador que se está editando, en la forma que consume la vista del
 * alumno (`BloquePlanificado[]`). Es el camino inverso de `bloquesDesdePlan`,
 * y sirve para previsualizar el día **sin guardarlo**: lo que se ve es el
 * borrador de este momento, cambios sin confirmar incluidos.
 *
 * Las claves locales hacen de `id` en lo que todavía no existe en la base:
 * la vista previa sólo las usa como key de React y para nombrar sus inputs,
 * nunca las manda a ningún lado.
 */
export function bloquesParaVistaPrevia(bloques: BloqueBorrador[]): BloquePlanificado[] {
  return bloques.map((bloque, indiceBloque) => ({
    id: bloque.id ?? bloque.clave,
    nombre: bloque.nombre,
    orden: indiceBloque + 1,
    ...configDeBloque(bloque),
    ejercicios: bloque.ejercicios.map((original) => ejercicioParaModalidad(original, bloque.modalidad)).map((e, indice) => ({
      id: e.id ?? e.clave,
      ejercicioId: e.ejercicioId,
      nombre: e.nombre,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: indice + 1,
      observaciones: e.observaciones,
      // La pone `conMediaDelCatalogo`, que es por donde pasa la vista previa.
      media: [],
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo: e.alFallo,
      // El primero de un bloque nunca queda agrupado con el anterior (no hay
      // anterior): mismo saneo que hace el RPC al guardar, para que la vista
      // previa no muestre una biserie que el guardado va a deshacer.
      agrupadoConAnterior: indice === 0 ? false : e.agrupadoConAnterior,
      seguidoConAnterior: indice > 0 && e.agrupadoConAnterior && (e.seguidoConAnterior ?? false),
      descansoSegundos: e.descansoSegundos,
      bajadas: e.bajadas,
    })),
  }));
}

/** Payload que viaja al server action (y de ahí al RPC). Sin `clave`: es sólo de React. */
export function serializarBorrador(bloques: BloqueBorrador[]) {
  return bloques.map((b) => ({
    id: b.id,
    nombre: b.nombre,
    ...configDeBloque(b),
    ejercicios: b.ejercicios.map((original) => ejercicioParaModalidad(original, b.modalidad)).map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo: e.alFallo,
      agrupadoConAnterior: e.agrupadoConAnterior,
      seguidoConAnterior: e.seguidoConAnterior ?? false,
      descansoSegundos: e.descansoSegundos,
      progresionSemanal: e.progresionSemanal,
      bajadas: e.bajadas,
    })),
  }));
}

/** Comparación estructural para saber si hay cambios sin guardar. */
export function mismoContenido(a: BloqueBorrador[], b: BloqueBorrador[]): boolean {
  return JSON.stringify(serializarBorrador(a)) === JSON.stringify(serializarBorrador(b));
}

/** Nombre para un bloque recién creado (por el botón o por arrastre): la primera opción fija libre. */
export function nombreParaBloqueNuevo(existentes: BloqueBorrador[]): string {
  return nombreParaBloqueNuevoFijo(existentes.map((b) => b.nombre));
}

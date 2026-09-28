import "server-only";
import { createClient } from "./supabase/server";
import type { Alumno } from "./alumnos";
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp, inicioDeDiaArgentinaISO, numeroSemanaActiva } from "./fecha";
import type { TipoMedida, UnidadTiempo } from "./repeticiones";
import { mejorPeso, pesoDeFila, recordsPorSesion } from "./progreso";
import {
  COLUMNAS_SESION_BLOQUES,
  mapearSesionBloque,
  type BloqueRegistrado,
  type FilaSesionBloque,
  type Modalidad,
} from "./bloques-cronometrados";

export type MediaEjercicio = { id: string; tipo: "imagen" | "youtube"; url: string };

export type EjercicioPlanificado = {
  id: string; // rutina_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  media: MediaEjercicio[];
  /** Objetivo por lado (el alumno lo hace de los dos lados) en vez de bilateral. */
  porLado: boolean;
  /** "repeticiones" (default) o "tiempo" — en ese caso `repeticiones` son tiempo en `unidadTiempo`. */
  tipoMedida: TipoMedida;
  /** Sólo aplica con `tipoMedida: "tiempo"`: si el número son segundos (default) o minutos. */
  unidadTiempo: UnidadTiempo;
  /** true si no aplica registrar kilos (ej. saltos) — la columna de kg queda deshabilitada. */
  sinPeso: boolean;
  /** true si el objetivo es hacer las que salgan: el número por serie deja de mostrarse. */
  alFallo: boolean;
  /** true si este ejercicio se hace alternado con el anterior del bloque (biserie/triserie). Ver lib/agrupamiento.ts. */
  agrupadoConAnterior: boolean;
  /** Descanso entre series en segundos, o null = el de siempre (1:30). Sólo lo usa el temporizador al marcar una serie. */
  descansoSegundos: number | null;
};

export type BloquePlanificado = {
  id: string; // rutina_bloque id
  nombre: string;
  orden: number;
  /** "normal" (series y repeticiones de siempre), "amrap" o "emom". Ver lib/bloques-cronometrados.ts. */
  modalidad: Modalidad;
  /** AMRAP: duración total en segundos. null en las otras modalidades. */
  duracionSegundos: number | null;
  /** EMOM: vueltas del ciclo. null en las otras modalidades. */
  vueltas: number | null;
  ejercicios: EjercicioPlanificado[];
};

/** `peso` null = no lo cargó (desde 2026-09-24; antes un vacío quedaba como 0). */
export type SerieRegistrada = { numeroSerie: number; peso: number | null; repeticiones: number };

export type EjercicioRegistrado = {
  rutinaEjercicioId: string | null;
  ejercicioId: string;
  nombre: string;
  series: SerieRegistrada[];
  rpe: number | null;
  comentario: string | null;
  /** Copiado de sesion_ejercicios al momento de guardar — no se re-lee de rutina_ejercicios (ver Global Constraints). */
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
};

export type SesionRegistrada = {
  fecha: string;
  comentario: string | null;
  /** Lo que tardó el alumno, según su cronómetro. null: no lo usó, o la sesión es de antes de que existiera. */
  duracionSegundos: number | null;
  ejercicios: EjercicioRegistrado[];
  /** Resultados de los bloques AMRAP/EMOM del día (vacío si no tenía o no los registró). */
  bloques: BloqueRegistrado[];
  /** Ids de ejercicio (catálogo) en los que ese día superó su mejor peso anterior. Ver lib/progreso.ts. */
  records: string[];
};

export type EstadoSemana = "pasada" | "activa" | "futura";

export type EntrenamientoDia = {
  id: string; // entrenamiento_dias id
  numeroDia: number;
  nombre: string | null;
  bloques: BloquePlanificado[];
  sesion: SesionRegistrada | null;
};

export type EntrenamientoSemana = {
  numeroSemana: number;
  /** Relativo a hoy. Ya no bloquea nada (cualquier semana del período se puede completar): sirve para señalar en cuál está parado el alumno hoy. */
  estado: EstadoSemana;
  dias: EntrenamientoDia[];
};

export type PlanAlumno = {
  semanas: EntrenamientoSemana[];
  sesionesEsteMes: number;
  /**
   * Meta de entrenamientos para el mes calendario actual, a partir de
   * `entrenamientosPorSemana` que carga el profe (ver `lib/alumnos.ts`) o, si
   * no lo cargó, de los días por semana que tenga el plan; `null` solo si
   * todavía no hay plan. Reemplaza a la vieja "racha de semanas": con el
   * modelo semana/día (sin fecha calendario asignada) una racha por fecha no
   * tiene sentido, pero una meta mensual sí.
   */
  metaEsteMes: number | null;
  /** true si el alumno todavía no tiene `periodo_inicio` cargado: sin eso no hay semana activa que calcular, el plan no está operable. */
  requierePeriodoInicio: boolean;
  /**
   * Último resultado de cada AMRAP/EMOM que hizo, por firma (ver firmaBloque):
   * para mostrar "La última vez" al volver a hacer el mismo bloque, aunque sea
   * de otra semana o de un período anterior.
   */
  ultimosBloques: Record<string, { fecha: string; bloque: BloqueRegistrado }>;
};

function estadoDeSemana(numeroSemana: number, semanaActiva: number): EstadoSemana {
  if (numeroSemana < semanaActiva) return "pasada";
  if (numeroSemana === semanaActiva) return "activa";
  return "futura";
}

/** Días del mes calendario que contiene `fecha` (28-31). */
function diasEnElMes(fecha: Date): number {
  return new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0).getDate();
}

/** Cliente de Supabase, sólo para resolver URLs públicas de las imágenes. */
type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;

const SELECT_BLOQUES =
  "id, dia_id, nombre, orden, modalidad, duracion_segundos, vueltas, rutina_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, descanso_segundos, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))";

const SELECT_SESIONES = `dia_id, comentario, duracion_segundos, created_at,sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones)), sesion_bloques(${COLUMNAS_SESION_BLOQUES})`;

type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  unidad_tiempo: UnidadTiempo;
  sin_peso: boolean;
  al_fallo: boolean;
  agrupado_con_anterior: boolean;
  descanso_segundos: number | null;
  ejercicio_id: string;
  ejercicios:
    | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }
    | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }[]
    | null;
};

type BloqueRow = {
  id: string;
  dia_id: string;
  nombre: string;
  orden: number;
  modalidad: Modalidad;
  duracion_segundos: number | null;
  vueltas: number | null;
  rutina_ejercicios: EjercicioRow[] | null;
};

type SesionRow = {
  dia_id: string;
  comentario: string | null;
  duracion_segundos: number | null;
  created_at: string;
  sesion_ejercicios: {
    ejercicio_id: string;
    rutina_ejercicio_id: string | null;
    rpe: number | null;
    comentario: string | null;
    por_lado: boolean;
    tipo_medida: TipoMedida;
    unidad_tiempo: UnidadTiempo;
    sin_peso: boolean;
    al_fallo: boolean;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
    sesion_series: { numero_serie: number; peso: number | string | null; repeticiones: number }[] | null;
  }[];
  sesion_bloques: FilaSesionBloque[] | null;
};

type DiaRow = { id: string; numero_semana: number; numero_dia: number; nombre: string | null };

/** Bloques con sus ejercicios, agrupados por día. Lo comparten el plan vigente y los períodos archivados. */
function agruparBloquesPorDia(filas: unknown[], supabase: ClienteSupabase): Map<string, BloquePlanificado[]> {
  const porDia = new Map<string, BloquePlanificado[]>();
  for (const row of filas) {
    const r = row as BloqueRow;
    const ejercicios: EjercicioPlanificado[] = (r.rutina_ejercicios ?? [])
      .map((re) => {
        const ejercicio = Array.isArray(re.ejercicios) ? re.ejercicios[0] : re.ejercicios;
        return {
          id: re.id,
          ejercicioId: re.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: re.series,
          repeticiones: re.repeticiones,
          orden: re.orden,
          observaciones: re.observaciones,
          porLado: re.por_lado,
          tipoMedida: re.tipo_medida,
          unidadTiempo: re.unidad_tiempo,
          sinPeso: re.sin_peso,
          alFallo: re.al_fallo,
          agrupadoConAnterior: re.agrupado_con_anterior,
          descansoSegundos: re.descanso_segundos ?? null,
          media: (ejercicio?.ejercicio_media ?? []).map((m) => ({
            id: m.id,
            tipo: m.tipo,
            url:
              m.tipo === "imagen"
                ? (supabase?.storage.from("ejercicio-media").getPublicUrl(m.valor).data.publicUrl ?? "")
                : m.valor,
          })),
        };
      })
      .sort((a, b) => a.orden - b.orden);

    const lista = porDia.get(r.dia_id) ?? [];
    lista.push({
      id: r.id,
      nombre: r.nombre,
      orden: r.orden,
      modalidad: r.modalidad ?? "normal",
      duracionSegundos: r.duracion_segundos,
      vueltas: r.vueltas,
      ejercicios,
    });
    porDia.set(r.dia_id, lista);
  }
  return porDia;
}

/** Lo que el alumno registró, por día. */
function agruparSesionesPorDia(filas: unknown[]): Map<string, SesionRegistrada> {
  const porDia = new Map<string, SesionRegistrada>();
  for (const row of filas as SesionRow[]) {
    porDia.set(row.dia_id, {
      fecha: fechaISODesdeTimestamp(row.created_at),
      comentario: row.comentario,
      duracionSegundos: row.duracion_segundos,
      ejercicios: (row.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
          series: (se.sesion_series ?? [])
            .map((ss) => ({ numeroSerie: ss.numero_serie, peso: pesoDeFila(ss.peso), repeticiones: ss.repeticiones }))
            .sort((a, b) => a.numeroSerie - b.numeroSerie),
        };
      }),
      bloques: (row.sesion_bloques ?? []).map(mapearSesionBloque).sort((a, b) => a.orden - b.orden),
      records: [],
    });
  }

  // Récords: las filas vienen de la más vieja a la más nueva (ver las
  // consultas), que es el orden que necesita recordsPorSesion.
  const records = recordsPorSesion(
    [...porDia.entries()].map(([clave, sesion]) => ({ clave, ejercicios: sesion.ejercicios })),
  );
  for (const [clave, ids] of records) {
    const sesion = porDia.get(clave);
    if (sesion) sesion.records = [...ids];
  }
  return porDia;
}

/**
 * Días agrupados en semanas, ordenados. `semanaActiva` sólo define el `estado`
 * de cada semana; en un período archivado no hay semana en curso y se pasa 0,
 * con lo que todas quedan como "pasada".
 */
function armarSemanas(
  filas: DiaRow[],
  bloquesPorDia: Map<string, BloquePlanificado[]>,
  sesionPorDia: Map<string, SesionRegistrada>,
  semanaActiva: number,
): EntrenamientoSemana[] {
  const porNumero = new Map<number, EntrenamientoDia[]>();
  for (const row of filas) {
    const dia: EntrenamientoDia = {
      id: row.id,
      numeroDia: row.numero_dia,
      nombre: row.nombre,
      bloques: bloquesPorDia.get(row.id) ?? [],
      sesion: sesionPorDia.get(row.id) ?? null,
    };
    const lista = porNumero.get(row.numero_semana) ?? [];
    lista.push(dia);
    porNumero.set(row.numero_semana, lista);
  }

  return [...porNumero.entries()]
    .sort(([a], [b]) => a - b)
    .map(([numeroSemana, dias]) => ({
      numeroSemana,
      estado: estadoDeSemana(numeroSemana, semanaActiva),
      dias: dias.sort((a, b) => a.numeroDia - b.numeroDia),
    }));
}

/**
 * Plan completo del alumno: todas sus semanas y días, con el plan de
 * ejercicios y, si ya la completó, la sesión registrada de cada uno. Cualquier
 * día del período se puede completar cuando el alumno pueda (las semanas
 * pasadas y futuras ya no bloquean); lo único cerrado es un día que ya tiene
 * sesión. `periodo_inicio` sigue haciendo falta para saber qué semana es la
 * que está en curso hoy.
 */
export async function getPlanAlumno(alumno: Alumno | null): Promise<PlanAlumno> {
  const vacio: PlanAlumno = {
    semanas: [],
    sesionesEsteMes: 0,
    metaEsteMes: null,
    requierePeriodoInicio: false,
    ultimosBloques: {},
  };
  const supabase = alumno ? await createClient() : null;
  if (!alumno || !supabase) return vacio;

  if (!alumno.periodoInicio) {
    return { ...vacio, requierePeriodoInicio: true };
  }
  const semanaActivaNum = numeroSemanaActiva(alumno.periodoInicio, hoyArgentina());

  const [{ data: diaRows }, { data: bloqueRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("entrenamiento_dias")
      .select("id, numero_semana, numero_dia, nombre")
      .eq("alumno_id", alumno.id)
      // Los días de períodos ya cerrados no son parte del plan: se miran desde
      // el historial (ver getPeriodosArchivadosAlumno).
      .is("periodo_archivado_id", null)
      .order("numero_semana", { ascending: true })
      .order("numero_dia", { ascending: true }),
    supabase
      .from("rutina_bloques")
      .select(SELECT_BLOQUES)
      .eq("alumno_id", alumno.id)
      .order("orden", { ascending: true })
      .order("orden", { referencedTable: "rutina_ejercicios", ascending: true }),
    supabase.from("sesiones").select(SELECT_SESIONES).eq("alumno_id", alumno.id).order("created_at", { ascending: true }),
  ]);

  const bloquesPorDia = agruparBloquesPorDia(bloqueRows ?? [], supabase);
  const sesionPorDia = agruparSesionesPorDia(sesionRows ?? []);

  // El contador del mes cuenta TODAS las sesiones del mes calendario, incluso
  // las de días que quedaron en un período ya archivado: el alumno entrenó igual.
  const inicioMesISO = (() => {
    const hoy = hoyArgentina();
    return hoy.getFullYear() + "-" + String(hoy.getMonth() + 1).padStart(2, "0") + "-01";
  })();
  const sesionesEsteMes = ((sesionRows ?? []) as SesionRow[]).filter(
    (row) => fechaISODesdeTimestamp(row.created_at) >= inicioMesISO,
  ).length;

  const semanas = armarSemanas((diaRows ?? []) as DiaRow[], bloquesPorDia, sesionPorDia, semanaActivaNum);

  // Si el profe no cargó `entrenamientos_por_semana`, la deducimos del plan que
  // ya armó: la semana más cargada dice cuántos días por semana entrena. Así el
  // contador mensual aparece igual, sin depender de que cargue un dato extra.
  const porSemana =
    alumno.entrenamientosPorSemana ?? (semanas.length > 0 ? Math.max(...semanas.map((s) => s.dias.length)) : 0);
  const metaEsteMes = porSemana > 0 ? Math.round((porSemana * diasEnElMes(hoyArgentina())) / 7) : null;

  // Vienen de la más vieja a la más nueva: la última escritura por firma gana.
  const ultimosBloques: PlanAlumno["ultimosBloques"] = {};
  for (const row of (sesionRows ?? []) as SesionRow[]) {
    for (const fila of row.sesion_bloques ?? []) {
      ultimosBloques[fila.firma] = { fecha: fechaISODesdeTimestamp(row.created_at), bloque: mapearSesionBloque(fila) };
    }
  }

  return { semanas, sesionesEsteMes, metaEsteMes, requierePeriodoInicio: false, ultimosBloques };
}

export type PeriodoArchivadoAlumno = {
  id: string;
  numero: number;
  inicio: string | null;
  fin: string | null;
  mensaje: string | null;
  semanas: EntrenamientoSemana[];
};

/**
 * Los períodos ya cerrados del alumno, del más nuevo al más viejo, con sus
 * semanas, días y lo que registró en cada uno. Es lo mismo que `getPlanAlumno`
 * pero mirando para atrás: se usa en /entrenamientos/historial.
 *
 * Las tres consultas van juntas y se agrupan en memoria en vez de pedir una
 * tanda por período: son pocos períodos y pocos días, y así no crece el número
 * de viajes a la base con cada período nuevo.
 */
export async function getPeriodosArchivadosAlumno(alumnoId: string): Promise<PeriodoArchivadoAlumno[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data: periodoRows } = await supabase
    .from("periodos_archivados")
    .select("id, numero, inicio, fin, mensaje")
    .eq("alumno_id", alumnoId)
    .order("numero", { ascending: false });

  const periodos = (periodoRows ?? []) as {
    id: string;
    numero: number;
    inicio: string | null;
    fin: string | null;
    mensaje: string | null;
  }[];
  if (periodos.length === 0) return [];

  const [{ data: diaRows }, { data: bloqueRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("entrenamiento_dias")
      .select("id, numero_semana, numero_dia, nombre, periodo_archivado_id")
      .eq("alumno_id", alumnoId)
      .in(
        "periodo_archivado_id",
        periodos.map((p) => p.id),
      )
      .order("numero_semana", { ascending: true })
      .order("numero_dia", { ascending: true }),
    supabase
      .from("rutina_bloques")
      .select(SELECT_BLOQUES)
      .eq("alumno_id", alumnoId)
      .order("orden", { ascending: true })
      .order("orden", { referencedTable: "rutina_ejercicios", ascending: true }),
    supabase.from("sesiones").select(SELECT_SESIONES).eq("alumno_id", alumnoId).order("created_at", { ascending: true }),
  ]);

  const bloquesPorDia = agruparBloquesPorDia(bloqueRows ?? [], supabase);
  const sesionPorDia = agruparSesionesPorDia(sesionRows ?? []);

  const diasPorPeriodo = new Map<string, DiaRow[]>();
  for (const row of (diaRows ?? []) as (DiaRow & { periodo_archivado_id: string })[]) {
    const lista = diasPorPeriodo.get(row.periodo_archivado_id) ?? [];
    lista.push(row);
    diasPorPeriodo.set(row.periodo_archivado_id, lista);
  }

  return periodos.map((p) => ({
    id: p.id,
    numero: p.numero,
    inicio: p.inicio,
    fin: p.fin,
    mensaje: p.mensaje,
    // Semana activa 0: en un período cerrado ninguna semana está en curso.
    semanas: armarSemanas(diasPorPeriodo.get(p.id) ?? [], bloquesPorDia, sesionPorDia, 0),
  }));
}

export type EstadoDiaCalendario = "completado" | "descanso";

export type DiaCalendario = {
  fecha: string; // "YYYY-MM-DD"
  estado: EstadoDiaCalendario;
};

export type CalendarioActividadData = {
  hoyISO: string;
  dias: DiaCalendario[];
};

/**
 * Calendario tipo "heatmap" de los últimos 3 meses calendario completos
 * (contando el actual, hasta su último día aunque todavía no haya llegado).
 * Ya no distingue "incompleto" (había plan, no se hizo): sin fecha
 * planificada por día, esa distinción no existe más — sólo si ese día real
 * el alumno completó algún entrenamiento o no.
 */
export async function getCalendarioActividad(alumnoId: string): Promise<CalendarioActividadData> {
  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);

  const supabase = await createClient();
  if (!supabase) return { hoyISO, dias: [] };

  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1);
  const finDeMesActual = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
  const manana = new Date(hoy);
  manana.setDate(manana.getDate() + 1);

  // Límites como instantes reales del día calendario en Argentina (no
  // `desde.toISOString()`/`hoy.getTime()`: esos tratarían la medianoche de
  // `desde`/`hoy` como medianoche en el huso del servidor —UTC en Vercel—,
  // corriendo el límite 3hs y excluyendo sesiones cargadas de noche "hoy"
  // en Argentina). El límite superior es excluyente y es el inicio de
  // mañana, así entra cualquier instante de hoy sin importar la hora.
  const { data: sesionRows } = await supabase
    .from("sesiones")
    .select("created_at")
    .eq("alumno_id", alumnoId)
    .gte("created_at", inicioDeDiaArgentinaISO(desde))
    .lt("created_at", inicioDeDiaArgentinaISO(manana));

  const fechasConSesion = new Set<string>(
    (sesionRows ?? []).map((r: { created_at: string }) => fechaISODesdeTimestamp(r.created_at)),
  );

  const dias: DiaCalendario[] = [];
  const cursor = new Date(desde);
  while (cursor <= finDeMesActual) {
    const fecha = fechaISO(cursor);
    dias.push({ fecha, estado: fechasConSesion.has(fecha) ? "completado" : "descanso" });
    cursor.setDate(cursor.getDate() + 1);
  }
  return { hoyISO, dias };
}

export type UltimoRegistroEjercicio = {
  fecha: string;
  series: SerieHistorial[];
  /** Mejor peso que cargó alguna vez en este ejercicio (para avisar récord mientras entrena), o null. */
  mejorPeso: number | null;
};

/**
 * Para cada ejercicio de `ejercicioIds`, el registro más reciente que el
 * alumno cargó (en cualquier semana/día), si existe. Ya no hay "antes de
 * hoy": como un día pendiente nunca tiene sesión propia todavía, no hay
 * ambigüedad que evitar con un corte de fecha.
 */
export async function getUltimosRegistros(
  alumnoId: string,
  ejercicioIds: string[],
): Promise<Record<string, UltimoRegistroEjercicio>> {
  const resultado: Record<string, UltimoRegistroEjercicio> = {};
  if (ejercicioIds.length === 0) return resultado;

  const supabase = await createClient();
  if (!supabase) return resultado;

  const { data } = await supabase
    .from("sesiones")
    .select("created_at, sesion_ejercicios(ejercicio_id, sesion_series(numero_serie, peso, repeticiones))")
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });

  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      sesion_series: { numero_serie: number; peso: number | string | null; repeticiones: number }[] | null;
    }[];
  };

  // Se recorren todas las sesiones (no se corta en la primera): además del
  // último registro hace falta el mejor peso histórico de cada ejercicio.
  const idsBuscados = new Set(ejercicioIds);
  const mejores = new Map<string, number>();
  for (const row of (data ?? []) as Row[]) {
    for (const se of row.sesion_ejercicios ?? []) {
      if (!idsBuscados.has(se.ejercicio_id)) continue;
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: pesoDeFila(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;
      const mejorDelDia = mejorPeso(series);
      if (mejorDelDia !== null) mejores.set(se.ejercicio_id, Math.max(mejorDelDia, mejores.get(se.ejercicio_id) ?? 0));
      if (!resultado[se.ejercicio_id]) {
        resultado[se.ejercicio_id] = { fecha: fechaISODesdeTimestamp(row.created_at), series, mejorPeso: null };
      }
    }
  }
  for (const [ejercicioId, registro] of Object.entries(resultado)) {
    registro.mejorPeso = mejores.get(ejercicioId) ?? null;
  }

  return resultado;
}

export type SerieHistorial = { numeroSerie: number; peso: number | null; repeticiones: number };
export type SesionHistorial = {
  fecha: string;
  series: SerieHistorial[];
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
};
export type HistorialEjercicio = {
  ejercicioId: string;
  nombre: string;
  /** null si nunca cargó un peso en este ejercicio. */
  mejorPeso: number | null;
  sesiones: SesionHistorial[];
};

/**
 * Historial completo del alumno: para cada ejercicio que alguna vez
 * registró, todas sus sesiones con peso/repeticiones por serie, más
 * recientes primero. Se usa en /entrenamientos/historial.
 */
export async function getHistorialEjercicios(alumnoId: string): Promise<HistorialEjercicio[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("sesiones")
    .select(
      "created_at, sesion_ejercicios(ejercicio_id, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });

  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      unidad_tiempo: UnidadTiempo;
      sin_peso: boolean;
      al_fallo: boolean;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number | string | null; repeticiones: number }[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
    const fecha = fechaISODesdeTimestamp(row.created_at);
    for (const se of row.sesion_ejercicios ?? []) {
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: pesoDeFila(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;

      const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
      const nombre = ejercicio?.nombre ?? "Ejercicio";
      const maxSerie = mejorPeso(series);

      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({
          fecha,
          series,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
        });
        if (maxSerie !== null) entrada.mejorPeso = Math.max(entrada.mejorPeso ?? 0, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{
          fecha,
          series,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
        }],
        });
      }
    }
  }

  // Las sesiones ya vienen ordenadas por fecha desc (orden del query); el
  // orden de los ejercicios queda determinado por la fecha de su sesión más reciente.
  return Array.from(porEjercicio.values());
}

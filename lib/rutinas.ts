import "server-only";
import { createClient } from "./supabase/server";
import type { Alumno } from "./alumnos";
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp, inicioDeDiaArgentinaISO } from "./fecha";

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
};

export type BloquePlanificado = {
  id: string; // rutina_bloque id
  nombre: string;
  orden: number;
  ejercicios: EjercicioPlanificado[];
};

export type SerieRegistrada = { numeroSerie: number; peso: number; repeticiones: number };

export type EjercicioRegistrado = {
  rutinaEjercicioId: string | null;
  ejercicioId: string;
  nombre: string;
  series: SerieRegistrada[];
  rpe: number | null;
  comentario: string | null;
};

export type SesionRegistrada = { fecha: string; comentario: string | null; ejercicios: EjercicioRegistrado[] };

export type EntrenamientoDia = {
  id: string; // entrenamiento_dias id
  numeroDia: number;
  nombre: string | null;
  bloques: BloquePlanificado[];
  sesion: SesionRegistrada | null;
};

export type EntrenamientoSemana = {
  numeroSemana: number;
  dias: EntrenamientoDia[];
};

export type PlanAlumno = {
  semanas: EntrenamientoSemana[];
  rachaActual: number;
  sesionesEsteMes: number;
};

/** Racha de días completados en fechas reales consecutivas (hacia atrás desde hoy), usando cuándo se completó cada sesión (created_at), no la posición semana/día del plan. Hoy es la excepción: un hueco hoy no corta la racha porque todavía puede entrenar. */
function calcularRacha(hoy: Date, fechasConSesion: Set<string>): number {
  let racha = 0;
  const cursor = new Date(hoy);
  for (let i = 0; i < 365; i++) {
    const esHoy = i === 0;
    const fecha = fechaISO(cursor);
    if (fechasConSesion.has(fecha)) racha++;
    else if (!esHoy) break;
    cursor.setDate(cursor.getDate() - 1);
  }
  return racha;
}

/**
 * Plan completo del alumno: todas sus semanas y días (visibles desde el
 * inicio, sin gating secuencial), con el plan de ejercicios y, si ya lo
 * completó, la sesión registrada de cada uno. Reemplaza a
 * `getResumenEntrenamiento`/`getSemana`/`getDetalleSemana`: ya no hay "la
 * semana de hoy", el alumno navega su plan entero de una.
 */
export async function getPlanAlumno(alumno: Alumno | null): Promise<PlanAlumno> {
  const vacio: PlanAlumno = { semanas: [], rachaActual: 0, sesionesEsteMes: 0 };
  const supabase = alumno ? await createClient() : null;
  if (!alumno || !supabase) return vacio;

  const [{ data: diaRows }, { data: bloqueRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("entrenamiento_dias")
      .select("id, numero_semana, numero_dia, nombre")
      .eq("alumno_id", alumno.id)
      .order("numero_semana", { ascending: true })
      .order("numero_dia", { ascending: true }),
    supabase
      .from("rutina_bloques")
      .select(
        "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))",
      )
      .eq("alumno_id", alumno.id)
      .order("orden", { ascending: true })
      .order("orden", { referencedTable: "rutina_ejercicios", ascending: true }),
    supabase
      .from("sesiones")
      .select(
        "dia_id, comentario, created_at, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
      .eq("alumno_id", alumno.id)
      .order("created_at", { ascending: true }),
  ]);

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios:
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }[]
      | null;
  };

  const bloquesPorDia = new Map<string, BloquePlanificado[]>();
  for (const row of bloqueRows ?? []) {
    const r = row as {
      id: string;
      dia_id: string;
      nombre: string;
      orden: number;
      rutina_ejercicios: EjercicioRow[] | null;
    };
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
          media: (ejercicio?.ejercicio_media ?? []).map((m) => ({
            id: m.id,
            tipo: m.tipo,
            url:
              m.tipo === "imagen"
                ? supabase.storage.from("ejercicio-media").getPublicUrl(m.valor).data.publicUrl
                : m.valor,
          })),
        };
      })
      .sort((a, b) => a.orden - b.orden);

    const lista = bloquesPorDia.get(r.dia_id) ?? [];
    lista.push({ id: r.id, nombre: r.nombre, orden: r.orden, ejercicios });
    bloquesPorDia.set(r.dia_id, lista);
  }

  type SesionRow = {
    dia_id: string;
    comentario: string | null;
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const sesionPorDia = new Map<string, SesionRegistrada>();
  const fechasConSesion = new Set<string>();
  const inicioMesISO = (() => {
    const hoy = hoyArgentina();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-01`;
  })();
  let sesionesEsteMes = 0;

  for (const row of (sesionRows ?? []) as SesionRow[]) {
    const fecha = fechaISODesdeTimestamp(row.created_at);
    fechasConSesion.add(fecha);
    if (fecha >= inicioMesISO) sesionesEsteMes++;

    sesionPorDia.set(row.dia_id, {
      fecha,
      comentario: row.comentario,
      ejercicios: (row.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          series: (se.sesion_series ?? [])
            .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
            .sort((a, b) => a.numeroSerie - b.numeroSerie),
        };
      }),
    });
  }

  const semanasPorNumero = new Map<number, EntrenamientoDia[]>();
  for (const row of (diaRows ?? []) as { id: string; numero_semana: number; numero_dia: number; nombre: string | null }[]) {
    const dia: EntrenamientoDia = {
      id: row.id,
      numeroDia: row.numero_dia,
      nombre: row.nombre,
      bloques: bloquesPorDia.get(row.id) ?? [],
      sesion: sesionPorDia.get(row.id) ?? null,
    };
    const lista = semanasPorNumero.get(row.numero_semana) ?? [];
    lista.push(dia);
    semanasPorNumero.set(row.numero_semana, lista);
  }

  const semanas: EntrenamientoSemana[] = [...semanasPorNumero.entries()]
    .sort(([a], [b]) => a - b)
    .map(([numeroSemana, dias]) => ({ numeroSemana, dias: dias.sort((a, b) => a.numeroDia - b.numeroDia) }));

  const rachaActual = calcularRacha(hoyArgentina(), fechasConSesion);

  return { semanas, rachaActual, sesionesEsteMes };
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

export type UltimoRegistroEjercicio = { fecha: string; series: SerieHistorial[] };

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
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const idsBuscados = new Set(ejercicioIds);
  for (const row of (data ?? []) as Row[]) {
    for (const se of row.sesion_ejercicios ?? []) {
      if (!idsBuscados.has(se.ejercicio_id) || resultado[se.ejercicio_id]) continue;
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;
      resultado[se.ejercicio_id] = { fecha: fechaISODesdeTimestamp(row.created_at), series };
    }
    if (Object.keys(resultado).length === idsBuscados.size) break;
  }

  return resultado;
}

export type SerieHistorial = { numeroSerie: number; peso: number; repeticiones: number };
export type SesionHistorial = { fecha: string; series: SerieHistorial[] };
export type HistorialEjercicio = {
  ejercicioId: string;
  nombre: string;
  mejorPeso: number;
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
      "created_at, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });

  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
    const fecha = fechaISODesdeTimestamp(row.created_at);
    for (const se of row.sesion_ejercicios ?? []) {
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;

      const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
      const nombre = ejercicio?.nombre ?? "Ejercicio";
      const maxSerie = Math.max(...series.map((s) => s.peso));

      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({ fecha, series });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha, series }],
        });
      }
    }
  }

  // Las sesiones ya vienen ordenadas por fecha desc (orden del query); el
  // orden de los ejercicios queda determinado por la fecha de su sesión más reciente.
  return Array.from(porEjercicio.values());
}

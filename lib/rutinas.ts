import "server-only";
import { createClient } from "./supabase/server";
import type { Alumno } from "./alumnos";

export type EstadoDia = "completado" | "hoy" | "pendiente" | "incompleto" | "sin-sesion" | "bloqueado";

export type DiaEntrenamiento = {
  fecha: string; // "YYYY-MM-DD"
  diaSemana: string; // "LUN"
  numero: number; // 16
  estado: EstadoDia;
};

export type Desafio = {
  id: string;
  texto: string;
  completado: boolean;
};

export type ResumenEntrenamiento = {
  hoyISO: string;
  record: { ejercicio: string; peso: number; fecha: string | null } | null;
  semana: DiaEntrenamiento[];
  sesionesEstaSemana: number;
  sesionesEsteMes: number;
  rachaActual: number;
  desafios: Desafio[];
};

export type MediaEjercicio = { id: string; tipo: "imagen" | "youtube"; url: string };

export type EjercicioPlanificado = {
  id: string; // rutina_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  repeticiones: number;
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

export type DetalleSemana = {
  planPorFecha: Record<string, BloquePlanificado[]>;
  sesionesPorFecha: Record<string, SesionRegistrada>;
};

const NOMBRES_DIA = ["DOM", "LUN", "MAR", "MIE", "JUE", "VIE", "SAB"];

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function inicioDeSemana(referencia: Date): Date {
  const d = new Date(referencia);
  d.setDate(referencia.getDate() - referencia.getDay());
  return d;
}

function fechasDeLaSemana(referencia: Date): Date[] {
  const inicio = inicioDeSemana(referencia);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    return d;
  });
}

/** Un día está bloqueado si cae fuera del período de acceso vigente del alumno (o no tiene período asignado aún, en cuyo caso nunca bloquea). */
function estaBloqueado(fecha: string, periodoInicio: string | null, periodoFin: string | null): boolean {
  if (periodoInicio && fecha < periodoInicio) return true;
  if (periodoFin && fecha > periodoFin) return true;
  return false;
}

function construirSemana(
  fechas: Date[],
  hoyISO: string,
  fechasPlanificadas: Set<string>,
  fechasConSesion: Set<string>,
  periodoInicio: string | null,
  periodoFin: string | null,
): DiaEntrenamiento[] {
  return fechas.map((d, i) => {
    const fecha = fechaISO(d);
    const tienePlan = fechasPlanificadas.has(fecha);

    let estado: EstadoDia;
    if (estaBloqueado(fecha, periodoInicio, periodoFin)) estado = "bloqueado";
    else if (!tienePlan) estado = "sin-sesion";
    else if (fechasConSesion.has(fecha)) estado = "completado";
    else if (fecha === hoyISO) estado = "hoy";
    else if (fecha < hoyISO) estado = "incompleto"; // ya pasó, tenía plan, no se registró sesión
    else estado = "pendiente"; // todavía no llega, no se puede juzgar

    return { fecha, diaSemana: NOMBRES_DIA[i], numero: d.getDate(), estado };
  });
}

/** Racha de entrenamientos: fechas planificadas consecutivas (hacia atrás desde hoy) con sesión registrada. */
function calcularRacha(hoy: Date, fechasPlanificadas: Set<string>, fechasConSesion: Set<string>): number {
  let racha = 0;
  const cursor = new Date(hoy);
  for (let i = 0; i < 90; i++) {
    const esHoy = i === 0;
    const fecha = fechaISO(cursor);
    if (fechasPlanificadas.has(fecha)) {
      const hecho = fechasConSesion.has(fecha);
      if (hecho) racha++;
      else if (!esHoy) break; // fecha planificada sin sesión: se cortó la racha (hoy es la excepción, todavía puede entrenar)
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return racha;
}

function resumenDemo(): ResumenEntrenamiento {
  const hoy = new Date();
  const hoyISO = fechaISO(hoy);
  const DIAS_DE_ENTRENO = new Set([1, 3, 5]);
  const hace12Dias = new Date(hoy);
  hace12Dias.setDate(hace12Dias.getDate() - 12);

  const semana: DiaEntrenamiento[] = fechasDeLaSemana(hoy).map((d, i) => {
    const fecha = fechaISO(d);
    const esDiaDeEntreno = DIAS_DE_ENTRENO.has(i);

    let estado: EstadoDia;
    if (!esDiaDeEntreno) estado = "sin-sesion";
    else if (fecha === hoyISO) estado = "hoy";
    else if (i < hoy.getDay()) estado = "completado";
    else estado = "pendiente";

    return { fecha, diaSemana: NOMBRES_DIA[i], numero: d.getDate(), estado };
  });

  const sesionesEstaSemana = semana.filter((d) => d.estado === "completado").length;

  return {
    hoyISO,
    record: { ejercicio: "Sentadilla", peso: 100, fecha: fechaISO(hace12Dias) },
    semana,
    sesionesEstaSemana,
    sesionesEsteMes: 6,
    rachaActual: 3,
    desafios: [
      { id: "5-entrenamientos", texto: "Completar 5 entrenamientos", completado: true },
      { id: "10-seguidos", texto: "Completar 10 entrenamientos seguidos", completado: false },
    ],
  };
}

/** Resumen de entrenamiento del alumno actual, calculado a partir de rutina_ejercicios/sesiones reales. */
export async function getResumenEntrenamiento(alumno: Alumno | null): Promise<ResumenEntrenamiento> {
  const supabase = alumno ? await createClient() : null;
  if (!alumno || !supabase) return resumenDemo();

  const alumnoId = alumno.id;
  const hoy = new Date();
  const hoyISO = fechaISO(hoy);
  const inicioMesISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-01`;
  const desde90 = new Date(hoy);
  desde90.setDate(desde90.getDate() - 90);
  const finSemana = fechasDeLaSemana(hoy).at(-1)!;

  const [{ data: planRows }, { data: sesionRows }, { data: recordRows }] = await Promise.all([
    supabase
      .from("rutina_ejercicios")
      .select("fecha")
      .eq("alumno_id", alumnoId)
      .gte("fecha", fechaISO(desde90))
      .lte("fecha", fechaISO(finSemana)),
    supabase
      .from("sesiones")
      .select("fecha")
      .eq("alumno_id", alumnoId)
      .gte("fecha", fechaISO(desde90))
      .lte("fecha", hoyISO),
    supabase
      .from("records_por_alumno")
      .select("ejercicio, ejercicio_id, peso_maximo")
      .eq("alumno_id", alumnoId)
      .order("peso_maximo", { ascending: false })
      .limit(1),
  ]);

  const fechasPlanificadas = new Set<string>((planRows ?? []).map((r: { fecha: string }) => r.fecha));
  const fechasConSesion = new Set<string>((sesionRows ?? []).map((r: { fecha: string }) => r.fecha));

  const semana = construirSemana(
    fechasDeLaSemana(hoy),
    hoyISO,
    fechasPlanificadas,
    fechasConSesion,
    alumno.periodoInicio,
    alumno.periodoFin,
  );

  const sesionesEstaSemana = semana.filter((d) => fechasConSesion.has(d.fecha)).length;
  const sesionesEsteMes = [...fechasConSesion].filter((f) => f >= inicioMesISO).length;
  const rachaActual = calcularRacha(hoy, fechasPlanificadas, fechasConSesion);

  const primerRecord = recordRows?.[0] as
    | { ejercicio: string; ejercicio_id: string; peso_maximo: number }
    | undefined;

  let fechaRecord: string | null = null;
  if (primerRecord) {
    // La vista records_por_alumno solo agrega el peso máximo; para saber
    // cuándo se logró hay que volver a la sesión que lo compone. Cada
    // filtro sobre un embed va a un solo nivel de profundidad desde
    // sesion_ejercicios (la tabla raíz de esta consulta): PostgREST no
    // garantiza filtrar bien un embed anidado a dos niveles (ej.
    // sesion_ejercicios.sesiones.alumno_id), así que evitamos esa forma.
    const { data: fechaRows } = await supabase
      .from("sesion_ejercicios")
      .select("sesiones!inner(alumno_id, fecha), sesion_series!inner(peso)")
      .eq("ejercicio_id", primerRecord.ejercicio_id)
      .eq("sesiones.alumno_id", alumnoId)
      .eq("sesion_series.peso", primerRecord.peso_maximo)
      .limit(1);

    type FilaFecha = { sesiones: { fecha: string } | { fecha: string }[] };
    const fila = fechaRows?.[0] as FilaFecha | undefined;
    if (fila) {
      const sesionInfo = Array.isArray(fila.sesiones) ? fila.sesiones[0] : fila.sesiones;
      fechaRecord = sesionInfo?.fecha ?? null;
    }
  }

  const record = primerRecord
    ? { ejercicio: primerRecord.ejercicio, peso: Number(primerRecord.peso_maximo), fecha: fechaRecord }
    : null;

  const desafios: Desafio[] = [
    { id: "5-entrenamientos", texto: "Completar 5 entrenamientos", completado: sesionesEsteMes >= 5 },
    { id: "10-seguidos", texto: "Completar 10 entrenamientos seguidos", completado: rachaActual >= 10 },
  ];

  return { hoyISO, record, semana, sesionesEstaSemana, sesionesEsteMes, rachaActual, desafios };
}

export type EstadoDiaCalendario = "completado" | "incompleto" | "descanso";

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
 * (contando el actual: en julio muestra desde el 1 de mayo hasta el 31 de
 * julio, aunque todavía no haya llegado). Para cada día pasado dice si el
 * alumno entrenó (había plan y se registró sesión), no entrenó (había
 * plan y no hay sesión) o era descanso (no había plan cargado ese día).
 * Hoy y los días futuros del mes en curso nunca se marcan "incompleto"
 * (el día no terminó / no llegó todavía) — la UI marca cuál es hoy con un
 * borde aparte, no con un color de estado distinto.
 */
export async function getCalendarioActividad(alumnoId: string): Promise<CalendarioActividadData> {
  const hoy = new Date();
  const hoyISO = fechaISO(hoy);

  const supabase = await createClient();
  if (!supabase) return { hoyISO, dias: [] };

  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1);
  const finDeMesActual = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);

  const [{ data: planRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("rutina_ejercicios")
      .select("fecha")
      .eq("alumno_id", alumnoId)
      .gte("fecha", fechaISO(desde))
      .lte("fecha", hoyISO),
    supabase
      .from("sesiones")
      .select("fecha")
      .eq("alumno_id", alumnoId)
      .gte("fecha", fechaISO(desde))
      .lte("fecha", hoyISO),
  ]);

  const fechasPlanificadas = new Set<string>((planRows ?? []).map((r: { fecha: string }) => r.fecha));
  const fechasConSesion = new Set<string>((sesionRows ?? []).map((r: { fecha: string }) => r.fecha));

  const dias: DiaCalendario[] = [];
  const cursor = new Date(desde);
  while (cursor <= finDeMesActual) {
    const fecha = fechaISO(cursor);
    let estado: EstadoDiaCalendario;
    if (fecha >= hoyISO) {
      // Hoy y el futuro: todavía no se puede juzgar como "incompleto".
      estado = fechasConSesion.has(fecha) ? "completado" : "descanso";
    } else if (!fechasPlanificadas.has(fecha)) {
      estado = "descanso";
    } else if (fechasConSesion.has(fecha)) {
      estado = "completado";
    } else {
      estado = "incompleto";
    }
    dias.push({ fecha, estado });
    cursor.setDate(cursor.getDate() + 1);
  }
  return { hoyISO, dias };
}

/**
 * Tira de 7 días (con estado) para la semana que contiene `fechaReferencia`.
 * A diferencia de `getResumenEntrenamiento` (siempre la semana real de hoy,
 * para las métricas generales), esta se usa para navegar a otras semanas
 * sin recalcular récord/racha/mes.
 */
export async function getSemana(
  alumnoId: string,
  fechaReferencia: string,
  periodoInicio: string | null,
  periodoFin: string | null,
): Promise<DiaEntrenamiento[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const referencia = parsearFecha(fechaReferencia);
  const fechas = fechasDeLaSemana(referencia);
  const hoyISO = fechaISO(new Date());
  const inicio = fechaISO(fechas[0]);
  const fin = fechaISO(fechas[6]);

  const [{ data: planRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("rutina_ejercicios")
      .select("fecha")
      .eq("alumno_id", alumnoId)
      .gte("fecha", inicio)
      .lte("fecha", fin),
    supabase.from("sesiones").select("fecha").eq("alumno_id", alumnoId).gte("fecha", inicio).lte("fecha", fin),
  ]);

  const fechasPlanificadas = new Set<string>((planRows ?? []).map((r: { fecha: string }) => r.fecha));
  const fechasConSesion = new Set<string>((sesionRows ?? []).map((r: { fecha: string }) => r.fecha));

  return construirSemana(fechas, hoyISO, fechasPlanificadas, fechasConSesion, periodoInicio, periodoFin);
}

/**
 * Plan de ejercicios (por fecha puntual) y sesiones ya registradas para las
 * fechas dadas. Se usa para mostrar/editar el detalle de un día en el
 * dashboard del alumno.
 */
export async function getDetalleSemana(alumnoId: string, fechas: string[]): Promise<DetalleSemana> {
  const supabase = await createClient();
  if (!supabase) return { planPorFecha: {}, sesionesPorFecha: {} };

  const [{ data: planRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("rutina_bloques")
      .select(
        "id, fecha, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))",
      )
      .eq("alumno_id", alumnoId)
      .in("fecha", fechas)
      .order("orden", { ascending: true })
      .order("orden", { referencedTable: "rutina_ejercicios", ascending: true }),
    supabase
      .from("sesiones")
      .select(
        "fecha, comentario, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
      .eq("alumno_id", alumnoId)
      .in("fecha", fechas),
  ]);

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: number;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios:
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }[]
      | null;
  };

  const planPorFecha: Record<string, BloquePlanificado[]> = {};
  for (const row of planRows ?? []) {
    const r = row as {
      id: string;
      fecha: string;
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

    (planPorFecha[r.fecha] ??= []).push({ id: r.id, nombre: r.nombre, orden: r.orden, ejercicios });
  }

  const sesionesPorFecha: Record<string, SesionRegistrada> = {};
  for (const row of sesionRows ?? []) {
    const s = row as {
      fecha: string;
      comentario: string | null;
      sesion_ejercicios: {
        ejercicio_id: string;
        rutina_ejercicio_id: string | null;
        rpe: number | null;
        comentario: string | null;
        ejercicios: { nombre: string } | { nombre: string }[] | null;
        sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
      }[];
    };

    sesionesPorFecha[s.fecha] = {
      fecha: s.fecha,
      comentario: s.comentario,
      ejercicios: (s.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          series: (se.sesion_series ?? [])
            .map((ss) => ({
              numeroSerie: ss.numero_serie,
              peso: Number(ss.peso),
              repeticiones: ss.repeticiones,
            }))
            .sort((a, b) => a.numeroSerie - b.numeroSerie),
        };
      }),
    };
  }

  return { planPorFecha, sesionesPorFecha };
}

export type UltimoRegistroEjercicio = { fecha: string; series: SerieHistorial[] };

/**
 * Para cada ejercicio de `ejercicioIds`, el registro más reciente que el
 * alumno cargó *antes* de `antesDeFecha` (típicamente "hoy"), si existe. Se
 * usa para mostrarle al alumno su récord de la vez anterior mientras
 * entrena, sin tener que ir al historial completo.
 */
export async function getUltimosRegistros(
  alumnoId: string,
  ejercicioIds: string[],
  antesDeFecha: string,
): Promise<Record<string, UltimoRegistroEjercicio>> {
  const resultado: Record<string, UltimoRegistroEjercicio> = {};
  if (ejercicioIds.length === 0) return resultado;

  const supabase = await createClient();
  if (!supabase) return resultado;

  const { data } = await supabase
    .from("sesiones")
    .select(
      "fecha, sesion_ejercicios(ejercicio_id, sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .lt("fecha", antesDeFecha)
    .order("fecha", { ascending: false });

  type Row = {
    fecha: string;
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
      resultado[se.ejercicio_id] = { fecha: row.fecha, series };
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
      "fecha, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: false });

  type Row = {
    fecha: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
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
        entrada.sesiones.push({ fecha: row.fecha, series });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha: row.fecha, series }],
        });
      }
    }
  }

  // Las sesiones ya vienen ordenadas por fecha desc (orden del query); el
  // orden de los ejercicios queda determinado por la fecha de su sesión más reciente.
  return Array.from(porEjercicio.values());
}

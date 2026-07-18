import "server-only";
import { createClient } from "./supabase/server";

export type EstadoDia = "completado" | "hoy" | "pendiente" | "sin-sesion";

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
  record: { ejercicio: string; peso: number } | null;
  semana: DiaEntrenamiento[];
  sesionesEstaSemana: number;
  sesionesEsteMes: number;
  rachaActual: number;
  desafios: Desafio[];
};

export type MediaEjercicio = { id: string; tipo: "imagen" | "video"; url: string };

export type EjercicioPlanificado = {
  id: string; // rutina_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  repeticiones: number;
  orden: number;
  media: MediaEjercicio[];
};

export type SerieRegistrada = { numeroSerie: number; peso: number; repeticiones: number };

export type EjercicioRegistrado = {
  rutinaEjercicioId: string | null;
  ejercicioId: string;
  nombre: string;
  series: SerieRegistrada[];
};

export type SesionRegistrada = { fecha: string; ejercicios: EjercicioRegistrado[] };

export type DetalleSemana = {
  planPorFecha: Record<string, EjercicioPlanificado[]>;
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

function construirSemana(
  fechas: Date[],
  hoyISO: string,
  fechasPlanificadas: Set<string>,
  fechasConSesion: Set<string>,
): DiaEntrenamiento[] {
  return fechas.map((d, i) => {
    const fecha = fechaISO(d);
    const tienePlan = fechasPlanificadas.has(fecha);

    let estado: EstadoDia;
    if (!tienePlan) estado = "sin-sesion";
    else if (fechasConSesion.has(fecha)) estado = "completado";
    else if (fecha === hoyISO) estado = "hoy";
    else estado = "pendiente";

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
    record: { ejercicio: "Sentadilla", peso: 100 },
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
export async function getResumenEntrenamiento(alumnoId: string | null): Promise<ResumenEntrenamiento> {
  const supabase = alumnoId ? await createClient() : null;
  if (!alumnoId || !supabase) return resumenDemo();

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
      .select("ejercicio, peso_maximo")
      .eq("alumno_id", alumnoId)
      .order("peso_maximo", { ascending: false })
      .limit(1),
  ]);

  const fechasPlanificadas = new Set<string>((planRows ?? []).map((r: { fecha: string }) => r.fecha));
  const fechasConSesion = new Set<string>((sesionRows ?? []).map((r: { fecha: string }) => r.fecha));

  const semana = construirSemana(fechasDeLaSemana(hoy), hoyISO, fechasPlanificadas, fechasConSesion);

  const sesionesEstaSemana = semana.filter((d) => fechasConSesion.has(d.fecha)).length;
  const sesionesEsteMes = [...fechasConSesion].filter((f) => f >= inicioMesISO).length;
  const rachaActual = calcularRacha(hoy, fechasPlanificadas, fechasConSesion);

  const primerRecord = recordRows?.[0] as { ejercicio: string; peso_maximo: number } | undefined;
  const record = primerRecord ? { ejercicio: primerRecord.ejercicio, peso: Number(primerRecord.peso_maximo) } : null;

  const desafios: Desafio[] = [
    { id: "5-entrenamientos", texto: "Completar 5 entrenamientos", completado: sesionesEsteMes >= 5 },
    { id: "10-seguidos", texto: "Completar 10 entrenamientos seguidos", completado: rachaActual >= 10 },
  ];

  return { hoyISO, record, semana, sesionesEstaSemana, sesionesEsteMes, rachaActual, desafios };
}

/**
 * Tira de 7 días (con estado) para la semana que contiene `fechaReferencia`.
 * A diferencia de `getResumenEntrenamiento` (siempre la semana real de hoy,
 * para las métricas generales), esta se usa para navegar a otras semanas
 * sin recalcular récord/racha/mes.
 */
export async function getSemana(alumnoId: string, fechaReferencia: string): Promise<DiaEntrenamiento[]> {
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

  return construirSemana(fechas, hoyISO, fechasPlanificadas, fechasConSesion);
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
      .from("rutina_ejercicios")
      .select(
        "id, fecha, series, repeticiones, orden, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, storage_path))",
      )
      .eq("alumno_id", alumnoId)
      .in("fecha", fechas)
      .order("orden", { ascending: true }),
    supabase
      .from("sesiones")
      .select(
        "fecha, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
      .eq("alumno_id", alumnoId)
      .in("fecha", fechas),
  ]);

  const planPorFecha: Record<string, EjercicioPlanificado[]> = {};
  for (const row of planRows ?? []) {
    const r = row as {
      id: string;
      fecha: string;
      series: number;
      repeticiones: number;
      orden: number;
      ejercicio_id: string;
      ejercicios:
        | {
            nombre: string;
            ejercicio_media: { id: string; tipo: "imagen" | "video"; storage_path: string }[] | null;
          }
        | {
            nombre: string;
            ejercicio_media: { id: string; tipo: "imagen" | "video"; storage_path: string }[] | null;
          }[]
        | null;
    };
    const ejercicio = Array.isArray(r.ejercicios) ? r.ejercicios[0] : r.ejercicios;
    (planPorFecha[r.fecha] ??= []).push({
      id: r.id,
      ejercicioId: r.ejercicio_id,
      nombre: ejercicio?.nombre ?? "Ejercicio",
      series: r.series,
      repeticiones: r.repeticiones,
      orden: r.orden,
      media: (ejercicio?.ejercicio_media ?? []).map((m) => ({
        id: m.id,
        tipo: m.tipo,
        url: supabase.storage.from("ejercicio-media").getPublicUrl(m.storage_path).data.publicUrl,
      })),
    });
  }

  const sesionesPorFecha: Record<string, SesionRegistrada> = {};
  for (const row of sesionRows ?? []) {
    const s = row as {
      fecha: string;
      sesion_ejercicios: {
        ejercicio_id: string;
        rutina_ejercicio_id: string | null;
        ejercicios: { nombre: string } | { nombre: string }[] | null;
        sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
      }[];
    };

    sesionesPorFecha[s.fecha] = {
      fecha: s.fecha,
      ejercicios: (s.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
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

import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp, inicioDeDiaArgentinaISO } from "./fecha";

export type PuntoMensual = { mes: string; cantidad: number };
export type RankingAlumno = { nombre: string; cantidad: number };
export type EjercicioTop = { nombre: string; cantidad: number };

export type Estadisticas = {
  alumnosTotal: number;
  alumnosActivos: number;
  alumnosNuevosEsteMes: number;
  antropometriasEsteMes: number;
  entrenamientosEsteMes: number;
  turnosDisponiblesProximos: number;
  antropometriasPorMes: PuntoMensual[];
  entrenamientosPorMes: PuntoMensual[];
  rankingConstancia: RankingAlumno[];
  ejerciciosTop: EjercicioTop[];
};

const NOMBRES_MES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function claveMes(fecha: string): string {
  return fecha.slice(0, 7); // "YYYY-MM"
}

/** Últimos `n` meses (incluyendo el actual), como claves "YYYY-MM" en orden cronológico. */
function ultimosMeses(hoy: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}

function etiquetaMes(claveMes: string): string {
  const [, mes] = claveMes.split("-").map(Number);
  return NOMBRES_MES_CORTO[mes - 1];
}

function contarPorMes(fechas: string[], meses: string[]): PuntoMensual[] {
  const conteo = new Map<string, number>();
  for (const f of fechas) conteo.set(claveMes(f), (conteo.get(claveMes(f)) ?? 0) + 1);
  return meses.map((m) => ({ mes: etiquetaMes(m), cantidad: conteo.get(m) ?? 0 }));
}

/**
 * Estadísticas del panel de admin: todo calculado a partir de datos reales
 * (alumnos, turnos, sesiones), nada mockeado. Devuelve null si Supabase no
 * está configurado.
 *
 * Las cuentas de prueba del equipo (`alumnos.es_prueba`) no cuentan: se
 * filtran en memoria a partir de sus ids (son dos o tres), así los números
 * reflejan sólo a los alumnos reales.
 */
export async function obtenerEstadisticas(): Promise<Estadisticas | null> {
  if (!supabaseAdmin) return null;

  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);
  const inicioMesISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-01`;
  const desde30 = new Date(hoy);
  desde30.setDate(desde30.getDate() - 30);
  const meses = ultimosMeses(hoy, 6);
  const desde6Meses = new Date(hoy.getFullYear(), hoy.getMonth() - 5, 1);
  const desde6MesesISO = fechaISO(desde6Meses);

  const [
    { count: alumnosTotal },
    { data: alumnos },
    { data: sesionesRecientes },
    { data: turnosHistorial },
    { data: sesionesHistorial },
    { count: turnosDisponiblesProximos },
    { data: sesionEjercicios },
  ] = await Promise.all([
    supabaseAdmin.from("alumnos").select("*", { count: "exact", head: true }).eq("es_prueba", false).eq("solo_antropometria", false),
    supabaseAdmin.from("alumnos").select("id, created_at, es_prueba, solo_antropometria"),
    supabaseAdmin
      .from("sesiones")
      .select("alumno_id, created_at, alumnos(nombre)")
      .gte("created_at", inicioDeDiaArgentinaISO(desde30)),
    supabaseAdmin
      .from("turnos_antropometria")
      .select("fecha")
      .eq("estado", "reservado")
      .gte("fecha", desde6MesesISO)
      .lte("fecha", hoyISO),
    supabaseAdmin.from("sesiones").select("alumno_id, created_at").gte("created_at", inicioDeDiaArgentinaISO(desde6Meses)),
    supabaseAdmin
      .from("turnos_antropometria")
      .select("*", { count: "exact", head: true })
      .eq("estado", "disponible")
      .gte("fecha", hoyISO),
    supabaseAdmin.from("sesion_ejercicios").select("ejercicio_id, ejercicios(nombre), sesiones(alumno_id)"),
  ]);

  const deprueba = new Set(
    ((alumnos ?? []) as { id: string; es_prueba: boolean }[]).filter((a) => a.es_prueba).map((a) => a.id),
  );
  const esReal = (alumnoId: string | undefined) => !alumnoId || !deprueba.has(alumnoId);
  const sesionesRecientesReales = ((sesionesRecientes ?? []) as { alumno_id: string }[]).filter((s) => esReal(s.alumno_id));

  const alumnosActivos = new Set(sesionesRecientesReales.map((s) => s.alumno_id)).size;
  const alumnosNuevosEsteMes = ((alumnos ?? []) as { created_at: string; es_prueba: boolean; solo_antropometria: boolean }[]).filter(
    (a) => !a.es_prueba && !a.solo_antropometria && a.created_at >= inicioMesISO,
  ).length;

  const antropometriasPorMes = contarPorMes(
    (turnosHistorial ?? []).map((t: { fecha: string }) => t.fecha),
    meses,
  );
  const entrenamientosPorMes = contarPorMes(
    ((sesionesHistorial ?? []) as { alumno_id: string; created_at: string }[])
      .filter((s) => esReal(s.alumno_id))
      .map((s) => fechaISODesdeTimestamp(s.created_at)),
    meses,
  );

  const antropometriasEsteMes = antropometriasPorMes.at(-1)?.cantidad ?? 0;
  const entrenamientosEsteMes = entrenamientosPorMes.at(-1)?.cantidad ?? 0;

  const conteoAlumno = new Map<string, { nombre: string; cantidad: number }>();
  for (const row of sesionesRecientesReales) {
    const s = row as { alumno_id: string; alumnos: { nombre: string } | { nombre: string }[] | null };
    const alumno = Array.isArray(s.alumnos) ? s.alumnos[0] : s.alumnos;
    const nombre = alumno?.nombre ?? "Alumno";
    const actual = conteoAlumno.get(s.alumno_id) ?? { nombre, cantidad: 0 };
    actual.cantidad += 1;
    conteoAlumno.set(s.alumno_id, actual);
  }
  const rankingConstancia = [...conteoAlumno.values()]
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 5);

  const conteoEjercicio = new Map<string, number>();
  for (const row of sesionEjercicios ?? []) {
    const se = row as {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesiones: { alumno_id: string } | { alumno_id: string }[] | null;
    };
    const sesion = Array.isArray(se.sesiones) ? se.sesiones[0] : se.sesiones;
    if (!esReal(sesion?.alumno_id)) continue;
    const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
    const nombre = ejercicio?.nombre ?? "Ejercicio";
    conteoEjercicio.set(nombre, (conteoEjercicio.get(nombre) ?? 0) + 1);
  }
  const ejerciciosTop = [...conteoEjercicio.entries()]
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 5);

  return {
    alumnosTotal: alumnosTotal ?? 0,
    alumnosActivos,
    alumnosNuevosEsteMes,
    antropometriasEsteMes,
    entrenamientosEsteMes,
    turnosDisponiblesProximos: turnosDisponiblesProximos ?? 0,
    antropometriasPorMes,
    entrenamientosPorMes,
    rankingConstancia,
    ejerciciosTop,
  };
}

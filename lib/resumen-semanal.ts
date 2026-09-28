/**
 * Semana del alumno: resumen de lunes a domingo y la lista de días que mezcla
 * rutinas completadas y actividades extra. Todo sobre fechas "YYYY-MM-DD" de
 * Argentina, para reusarlo el día que haya gráficos de carga semanal.
 */
import { fechaISO } from "./fecha";

function parsear(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

/** El lunes de la semana de `fecha`. */
export function inicioDeSemana(fecha: string): string {
  const d = parsear(fecha);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return fechaISO(d);
}

export type ResumenSemana = {
  desde: string;
  hasta: string;
  entrenamientos: number;
  actividades: number;
  minutosActividad: number;
};

export function resumenSemana(
  datos: { fechasSesiones: string[]; actividades: { fecha: string; duracionMinutos: number }[] },
  hoyISO: string,
): ResumenSemana {
  const desde = inicioDeSemana(hoyISO);
  const fin = parsear(desde);
  fin.setDate(fin.getDate() + 6);
  const hasta = fechaISO(fin);
  const enSemana = (fecha: string) => fecha >= desde && fecha <= hasta;
  const actividades = datos.actividades.filter((a) => enSemana(a.fecha));
  return {
    desde,
    hasta,
    entrenamientos: datos.fechasSesiones.filter(enSemana).length,
    actividades: actividades.length,
    minutosActividad: actividades.reduce((total, a) => total + a.duracionMinutos, 0),
  };
}

export type DiaMezclado<S, A> = { fecha: string; sesiones: S[]; actividades: A[] };

/** Días con alguna rutina o actividad, del más reciente al más viejo. */
export function mezclarPorDia<S extends { fecha: string }, A extends { fecha: string }>(
  sesiones: S[],
  actividades: A[],
): DiaMezclado<S, A>[] {
  const dias = new Map<string, DiaMezclado<S, A>>();
  const dia = (fecha: string) => dias.get(fecha) ?? dias.set(fecha, { fecha, sesiones: [], actividades: [] }).get(fecha)!;
  for (const s of sesiones) dia(s.fecha).sesiones.push(s);
  for (const a of actividades) dia(a.fecha).actividades.push(a);
  return [...dias.values()].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

/** "Hoy", "Ayer" o "Lun 28 sep", leyendo la fecha como día calendario (sin huso). */
export function nombreDiaRelativo(fecha: string, hoyISO: string): string {
  const d = parsear(fecha);
  const dias = Math.round((parsear(hoyISO).getTime() - d.getTime()) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

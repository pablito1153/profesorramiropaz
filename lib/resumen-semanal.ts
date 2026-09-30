/**
 * Semana del alumno: resumen de lunes a domingo y el nombre relativo de un
 * día ("Hoy", "Ayer"). Todo sobre fechas "YYYY-MM-DD" de Argentina. La mezcla
 * de rutinas y actividades por día vive en lib/historial-actividad.ts.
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

/** "Hoy", "Ayer" o "Lun 28 sep", leyendo la fecha como día calendario (sin huso). */
export function nombreDiaRelativo(fecha: string, hoyISO: string): string {
  const d = parsear(fecha);
  const dias = Math.round((parsear(hoyISO).getTime() - d.getTime()) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

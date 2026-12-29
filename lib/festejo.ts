/** Lo que se cuenta al terminar un entrenamiento: qué se completó, cuánto falta y los números del día. */
import { formatearDuracion } from "./cronometro-sesion";
import { primerNombre } from "./inicio";
import { formatearVolumen, resumenSesion } from "./progreso";
import type { EntrenamientoDia, EntrenamientoSemana, SesionRegistrada } from "./rutinas";

export type Cifra = { valor: string; etiqueta: string };

function buscarDia(semanas: EntrenamientoSemana[], diaId: string): EntrenamientoDia | null {
  return semanas.flatMap((s) => s.dias).find((d) => d.id === diaId) ?? null;
}

/** Si ese día no tenía sesión en el plan anterior y en el nuevo sí: acaba de terminarlo. */
export function acabaDeTerminar(antes: EntrenamientoSemana[], ahora: EntrenamientoSemana[], diaId: string | null): boolean {
  if (!diaId) return false;
  const previo = buscarDia(antes, diaId);
  return Boolean(previo && !previo.sesion && buscarDia(ahora, diaId)?.sesion);
}

export type AvanceFestejo = {
  titulo: string;
  detalle: string;
  numeroSemana: number;
  hechos: number;
  total: number;
};

/** El título del festejo y cómo viene la semana de ese día. `null` si el día no está en el plan. */
export function avanceFestejo(semanas: EntrenamientoSemana[], diaId: string): AvanceFestejo | null {
  const semana = semanas.find((s) => s.dias.some((d) => d.id === diaId));
  if (!semana) return null;
  const hechos = semana.dias.filter((d) => d.sesion).length;
  const total = semana.dias.length;
  const base = { numeroSemana: semana.numeroSemana, hechos, total };
  if (semanas.every((s) => s.dias.every((d) => d.sesion))) {
    return { ...base, titulo: "¡Período completo!", detalle: "Terminaste todos los días de este período." };
  }
  if (hechos === total) {
    return { ...base, titulo: "¡Semana completa!", detalle: `Cerraste la semana ${semana.numeroSemana}.` };
  }
  const faltan = total - hechos;
  return {
    ...base,
    titulo: "¡Día terminado!",
    detalle: `Te ${faltan === 1 ? "queda 1 día" : `quedan ${faltan} días`} para cerrar la semana ${semana.numeroSemana}.`,
  };
}

/** Los números del día. Sólo lo que hay: sin kilos cargados o sin cronómetro, ese dato no aparece. */
export function cifrasDeSesion(sesion: SesionRegistrada, conEsfuerzo = false): Cifra[] {
  const resumen = resumenSesion(sesion.ejercicios, new Set(sesion.records));
  const cifras: Cifra[] = [];
  if (sesion.duracionSegundos !== null) cifras.push({ valor: formatearDuracion(sesion.duracionSegundos), etiqueta: "de entrenamiento" });
  if (resumen.series > 0) cifras.push({ valor: String(resumen.series), etiqueta: resumen.series === 1 ? "serie" : "series" });
  if (resumen.seriesConPeso > 0 && resumen.volumenKg > 0) cifras.push({ valor: formatearVolumen(resumen.volumenKg), etiqueta: "movidos" });
  if (conEsfuerzo && resumen.rpePromedio !== null) cifras.push({ valor: String(resumen.rpePromedio).replace(".", ","), etiqueta: "esfuerzo promedio" });
  return cifras;
}

/** Hasta cuántas letras entran en el arco de un disco sin quedar chicas. */
const LARGO_EN_DISCO = 22;

/** Lo que llevan escrito los discos del festejo: el nombre completo o, si no entra, sólo el primero. Null si no hay nombre. */
export function nombreEnDisco(nombre: string | null | undefined): string | null {
  const limpio = nombre?.trim().replace(/\s+/g, " ") ?? "";
  const entero = limpio.length <= LARGO_EN_DISCO && !limpio.includes("@");
  const elegido = entero ? limpio : primerNombre(limpio).slice(0, LARGO_EN_DISCO);
  return elegido ? elegido.toLocaleUpperCase("es") : null;
}

/** Los ejercicios en los que ese día superó su mejor peso. */
export function recordsDeSesion(sesion: SesionRegistrada): string[] {
  return resumenSesion(sesion.ejercicios, new Set(sesion.records)).records;
}

import { fechaCorta, fechaCortaConAnio, fechaISO, numeroSemanaActiva } from "./fecha";

export type FilaPlan = { etiqueta: string; valor: string };

/**
 * El bloque "Tu plan actual" del perfil del alumno: fechas del período, en
 * qué semana va y la meta por semana que cargó el profe. Todo de sólo
 * lectura; sin período cargado no hay nada que mostrar.
 */
export function resumenPlan(
  plan: {
    periodoInicio: string | null;
    periodoFin: string | null;
    cantidadSemanas: number | null;
    entrenamientosPorSemana: number | null;
  },
  hoy: Date,
): { hayPeriodo: boolean; filas: FilaPlan[] } {
  const { periodoInicio: inicio, periodoFin: fin } = plan;
  if (!inicio || !fin) return { hayPeriodo: false, filas: [] };

  const filas: FilaPlan[] = [
    { etiqueta: "Período", valor: `${fechaCortaConAnio(inicio)} al ${fechaCortaConAnio(fin)}` },
  ];

  const hoyISO = fechaISO(hoy);
  const semanas = plan.cantidadSemanas ?? semanasEntre(inicio, fin);
  const semanaActual =
    hoyISO < inicio
      ? `Empieza el ${fechaCorta(inicio)}`
      : hoyISO > fin
        ? `Terminó el ${fechaCorta(fin)}`
        : `Semana ${Math.min(numeroSemanaActiva(inicio, hoy), semanas)} de ${semanas}`;
  filas.push({ etiqueta: "Semana actual", valor: semanaActual });

  if (plan.entrenamientosPorSemana) {
    const n = plan.entrenamientosPorSemana;
    filas.push({ etiqueta: "Por semana", valor: `${n} ${n === 1 ? "entrenamiento" : "entrenamientos"}` });
  }

  return { hayPeriodo: true, filas };
}

/** Semanas de un período por sus fechas (ambas inclusive), redondeando: 14/09 al 11/10 son 28 días, 4 semanas. */
function semanasEntre(inicio: string, fin: string): number {
  const [ai, mi, di] = inicio.split("-").map(Number);
  const [af, mf, df] = fin.split("-").map(Number);
  const dias = Math.round((new Date(af, mf - 1, df).getTime() - new Date(ai, mi - 1, di).getTime()) / 86_400_000) + 1;
  return Math.max(1, Math.round(dias / 7));
}

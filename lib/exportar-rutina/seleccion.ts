import type { Alcance } from "./tipos";

/**
 * Qué días entran en la exportación según lo que eligió el admin en el panel.
 * Puro: el panel sólo lo llama, y acá se prueba.
 */

export type DiaSeleccionable = { id: string; numeroSemana: number; numeroDia: number };

export function semanasDe(dias: DiaSeleccionable[]): number[] {
  return [...new Set(dias.map((d) => d.numeroSemana))].sort((a, b) => a - b);
}

function enOrden<T extends DiaSeleccionable>(dias: T[]): T[] {
  return [...dias].sort((a, b) => a.numeroSemana - b.numeroSemana || a.numeroDia - b.numeroDia);
}

export function diasParaExportar(args: {
  alcance: Alcance;
  dias: DiaSeleccionable[];
  /** Día abierto en la ficha. */
  diaActualId: string | null;
  /** Semana elegida en el panel (alcance "semana"). */
  semana: number | null;
  /** Tildados a mano (alcance "personalizado"). */
  marcados: ReadonlySet<string>;
}): string[] {
  const { alcance, dias, diaActualId, semana, marcados } = args;
  const ordenados = enOrden(dias);
  switch (alcance) {
    case "dia":
      return ordenados.filter((d) => d.id === diaActualId).map((d) => d.id);
    case "semana":
      return ordenados.filter((d) => d.numeroSemana === semana).map((d) => d.id);
    case "periodo":
      return ordenados.map((d) => d.id);
    case "personalizado":
      return ordenados.filter((d) => marcados.has(d.id)).map((d) => d.id);
  }
}

/** Tilda o destilda una semana entera en la selección personalizada. */
export function alternarSemana(dias: DiaSeleccionable[], semana: number, marcados: ReadonlySet<string>): Set<string> {
  const ids = dias.filter((d) => d.numeroSemana === semana).map((d) => d.id);
  const todos = ids.length > 0 && ids.every((id) => marcados.has(id));
  const siguiente = new Set(marcados);
  for (const id of ids) {
    if (todos) siguiente.delete(id);
    else siguiente.add(id);
  }
  return siguiente;
}

/** Semana elegida por defecto: la del día abierto, y si no hay, la primera. */
export function semanaInicial(dias: DiaSeleccionable[], diaActualId: string | null): number | null {
  const actual = dias.find((d) => d.id === diaActualId);
  return actual?.numeroSemana ?? semanasDe(dias)[0] ?? null;
}

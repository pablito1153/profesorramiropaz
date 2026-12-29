import type { EstadoPeriodo } from "@/lib/rutina-admin";

export type Alumno = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
  /** Semanas del período actual; null si nunca se le cargó uno. */
  cantidadSemanas: number | null;
  esPrueba: boolean;
  /** Sin acceso a la app (lib/alumnos-control.ts): `email` llega vacío. Cuenta como alumno real en todos los filtros. */
  esControl: boolean;
  /** Paciente de antropometría con acceso a la app, sin plan: vive sólo en su filtro. */
  soloAntropometria: boolean;
};

/** La confirmación de borrar un alumno, igual desde la lista que desde la ficha. */
export function confirmacionEliminarAlumno(nombre: string) {
  return {
    title: "¿Eliminar alumno?",
    description: `Se borra la cuenta de "${nombre}" con su rutina, historial, conversación y fotos. Sus cuotas quedan en Finanzas. No se puede deshacer: si sólo dejó de venir, mejor darlo de baja.`,
    confirmLabel: "Eliminar",
  };
}

export const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Inactivo", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-emerald-500/15 text-emerald-500" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

/**
 * Los chips de la toolbar. Ojo con dos nociones distintas que conviven:
 * `alumno.activo` es si la cuenta está dada de alta, y `estadoPeriodo` es en qué
 * anda su período de acceso. `"todos"` significa "cuentas dadas de alta" (que es
 * lo que la pantalla mostraba antes de tener filtros) y `"baja"` es su
 * complemento; los otros tres filtran por período dentro de las dadas de alta.
 */
export type Filtro = "todos" | "proximo" | "vencido" | "sin-periodo" | "baja" | "antropometria" | "prueba";

export const FILTROS: { valor: Filtro; label: string }[] = [
  { valor: "todos", label: "Todos" },
  { valor: "proximo", label: "Vence pronto" },
  { valor: "vencido", label: "Vencidos" },
  { valor: "sin-periodo", label: "Sin período" },
  { valor: "baja", label: "Dados de baja" },
  { valor: "antropometria", label: "Antropometría" },
  { valor: "prueba", label: "Alumnos de prueba" },
];

export function pasaElFiltro(alumno: Alumno, filtro: Filtro): boolean {
  // Las cuentas de prueba viven aparte de todo: no aparecen en ningún filtro
  // salvo el suyo. Si sólo se las sacara de "Todos" seguirían ensuciando
  // "Vence pronto" y "Vencidos", que es justo donde el profe mira para decidir
  // a quién renovarle — y ahí confundirlas con alumnos reales cuesta caro.
  if (alumno.esPrueba) return filtro === "prueba";
  if (filtro === "prueba") return false;

  // Los pacientes de antropometría no pagan cuota ni tienen rutina: tampoco se
  // mezclan. Dejan de estar acá solos cuando se les asigna un período.
  if (alumno.soloAntropometria) return filtro === "antropometria";
  if (filtro === "antropometria") return false;

  if (filtro === "baja") return !alumno.activo;
  if (!alumno.activo) return false;
  if (filtro === "todos") return true;
  return alumno.estadoPeriodo === filtro;
}

export type ColumnaOrden = "nombre" | "vencimiento" | "actividad";

export type Orden = { columna: ColumnaOrden; asc: boolean };

/** Nombre A→Z: ver el spec del 2026-08-12 sobre por qué no es por urgencia. */
export const ORDEN_INICIAL: Orden = { columna: "nombre", asc: true };

/**
 * Parte la lista visible (ya filtrada, buscada y ordenada) en los fijados del
 * admin — arriba, en el orden en que los dejó arrastrando — y el resto, que
 * conserva el orden por columna. Un fijado que el filtro esconde no aparece.
 */
export function separarFijados(visibles: Alumno[], idsFijados: string[]): { fijados: Alumno[]; resto: Alumno[] } {
  const porId = new Map(visibles.map((a) => [a.id, a]));
  const fijados = idsFijados.flatMap((id) => porId.get(id) ?? []);
  const enFijados = new Set(fijados.map((a) => a.id));
  return { fijados, resto: visibles.filter((a) => !enFijados.has(a.id)) };
}

/**
 * El orden completo de los fijados después de arrastrar entre los visibles:
 * cada lugar que ocupaba un visible lo toma el siguiente del orden nuevo, y los
 * que la búsqueda o el filtro esconden se quedan donde estaban. Así se puede
 * reordenar con un filtro puesto sin desordenar lo que no se ve.
 */
export function reordenarVisibles(todos: string[], visiblesEnOrden: string[]): string[] {
  const visibles = new Set(visiblesEnOrden);
  let siguiente = 0;
  return todos.map((id) => (visibles.has(id) ? visiblesEnOrden[siguiente++] : id));
}

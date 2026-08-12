import type { EstadoPeriodo } from "@/lib/rutina-admin";

export type Alumno = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
  esPrueba: boolean;
};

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
export type Filtro = "todos" | "proximo" | "vencido" | "sin-periodo" | "baja" | "prueba";

export const FILTROS: { valor: Filtro; label: string }[] = [
  { valor: "todos", label: "Todos" },
  { valor: "proximo", label: "Vence pronto" },
  { valor: "vencido", label: "Vencidos" },
  { valor: "sin-periodo", label: "Sin período" },
  { valor: "baja", label: "Dados de baja" },
  { valor: "prueba", label: "Alumnos de prueba" },
];

export function pasaElFiltro(alumno: Alumno, filtro: Filtro): boolean {
  // Las cuentas de prueba viven aparte de todo: no aparecen en ningún filtro
  // salvo el suyo. Si sólo se las sacara de "Todos" seguirían ensuciando
  // "Vence pronto" y "Vencidos", que es justo donde el profe mira para decidir
  // a quién renovarle — y ahí confundirlas con alumnos reales cuesta caro.
  if (alumno.esPrueba) return filtro === "prueba";
  if (filtro === "prueba") return false;

  if (filtro === "baja") return !alumno.activo;
  if (!alumno.activo) return false;
  if (filtro === "todos") return true;
  return alumno.estadoPeriodo === filtro;
}

export type ColumnaOrden = "nombre" | "vencimiento" | "actividad";

export type Orden = { columna: ColumnaOrden; asc: boolean };

/** Nombre A→Z: ver el spec del 2026-08-12 sobre por qué no es por urgencia. */
export const ORDEN_INICIAL: Orden = { columna: "nombre", asc: true };

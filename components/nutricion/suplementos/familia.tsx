import { createElement } from "react";
import { HeartPulse, Package, Pill, Zap, type LucideIcon } from "lucide-react";
import { normalizarTexto } from "@/lib/texto";

/**
 * Ícono y nombre corto de cada familia de suplementos de la nutricionista.
 * Las categorías son texto libre del admin, así que se reconocen por palabra
 * clave; lo desconocido cae en la pastilla y conserva su nombre completo.
 */
const FAMILIAS: { claves: string[]; icono: LucideIcon; corto: string }[] = [
  { claves: ["rendimiento"], icono: Zap, corto: "Rendimiento" },
  { claves: ["clinic"], icono: HeartPulse, corto: "Clínicos" },
  { claves: ["alimento", "deportiv"], icono: Package, corto: "Alimentos deportivos" },
];

function familia(categoria: string) {
  const normalizada = normalizarTexto(categoria);
  return FAMILIAS.find((f) => f.claves.some((clave) => normalizada.includes(clave)));
}

/** El ícono de la familia. Componente (y no una función que devuelve uno) para no crear componentes durante el render. */
export function IconoFamilia({ categoria, className }: { categoria: string; className?: string }) {
  return createElement(familia(categoria)?.icono ?? Pill, { className, "aria-hidden": true });
}

/** "Suplementos para el rendimiento" → "Rendimiento", para chips y filtros. */
export function nombreCortoFamilia(categoria: string): string {
  return familia(categoria)?.corto ?? categoria;
}

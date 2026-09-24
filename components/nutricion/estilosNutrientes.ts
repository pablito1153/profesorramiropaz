import { Apple, Beef, Leaf, Nut, Wheat, type LucideIcon } from "lucide-react";
import type { IdNutriente } from "@/lib/nutrientes";

/**
 * Ícono y color de cada nutriente. Los tres del plato repiten sus colores
 * (ámbar hidratos, rojo claro proteínas, verde verduras y frutas) y grasas va
 * en gris, como en los platos de la nutricionista. Clases completas y
 * literales para que Tailwind las genere.
 */
export const ESTILO_NUTRIENTE: Record<IdNutriente, { icono: LucideIcon; circulo: string; chip: string }> = {
  hidratos: {
    icono: Wheat,
    circulo: "bg-ambar-light/15 text-ambar-light",
    chip: "border-ambar-light/30 bg-ambar-light/10",
  },
  proteinas: {
    icono: Beef,
    circulo: "bg-blue-light/15 text-blue-light",
    chip: "border-blue-light/30 bg-blue-light/10",
  },
  grasas: {
    icono: Nut,
    circulo: "bg-slate-400/20 text-slate-300",
    chip: "border-slate-400/30 bg-slate-400/10",
  },
  fibra: {
    icono: Leaf,
    circulo: "bg-violet-500/20 text-violet-300",
    chip: "border-violet-400/30 bg-violet-500/10",
  },
  vitaminas: {
    icono: Apple,
    circulo: "bg-verde/30 text-verde-light",
    chip: "border-verde-light/30 bg-verde-light/10",
  },
};

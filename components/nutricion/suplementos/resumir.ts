import { partirFichaSuplemento, resumenFicha } from "@/lib/ficha-suplemento";
import type { TipNutricion } from "@/lib/nutricion-tips";
import type { SuplementoResumido } from "./TarjetaSuplemento";

/** Lo que necesita una tarjeta de la guía. Una ficha sin slug no tiene página: queda afuera. */
export function resumirFichas(tips: TipNutricion[]): SuplementoResumido[] {
  return tips.flatMap((tip) =>
    tip.slug
      ? [
          {
            slug: tip.slug,
            titulo: tip.titulo,
            categoria: tip.categoria,
            resumen: resumenFicha(partirFichaSuplemento(tip.contenido).intro),
            imagenUrl: tip.imagenUrl,
          },
        ]
      : [],
  );
}

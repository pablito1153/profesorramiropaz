import { UtensilsCrossed } from "lucide-react";

/** Momentos del día con ícono propio en public/comidas/<slug>.svg. */
const CON_ICONO = new Set(["desayuno", "colacion", "almuerzo", "merienda", "cena"]);

/**
 * Ícono de cada momento del día en la Agenda, por slug de
 * `nutricion_categorias`. Los SVG se usan como máscara teñida con el color de
 * texto de quien los contiene (`bg-current`, mismo recurso que `SiluetaPose`):
 * así toman los tokens de la app en vez del negro del archivo. Una categoría
 * que el admin agregue más adelante cae en un ícono genérico en vez de quedar
 * sin nada.
 */
export function IconoCategoria({ slug, className = "" }: { slug: string; className?: string }) {
  if (!CON_ICONO.has(slug)) return <UtensilsCrossed className={className} aria-hidden />;

  const mascara = `url(/comidas/${slug}.svg)`;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{
        maskImage: mascara,
        WebkitMaskImage: mascara,
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
        maskSize: "contain",
        WebkitMaskSize: "contain",
      }}
    />
  );
}

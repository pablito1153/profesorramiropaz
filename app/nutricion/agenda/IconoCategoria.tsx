import { Apple, Coffee, Moon, Sun, Utensils, UtensilsCrossed } from "lucide-react";

/**
 * Ícono de cada momento del día en la Agenda, por slug de
 * `nutricion_categorias`. Una categoría que el admin agregue más adelante
 * cae en un ícono genérico en vez de quedar sin nada.
 */
export function IconoCategoria({ slug, className }: { slug: string; className?: string }) {
  const props = { className, "aria-hidden": true } as const;
  switch (slug) {
    case "desayuno":
      return <Sun {...props} />;
    case "colacion":
      return <Apple {...props} />;
    case "almuerzo":
      return <Utensils {...props} />;
    case "merienda":
      return <Coffee {...props} />;
    case "cena":
      return <Moon {...props} />;
    default:
      return <UtensilsCrossed {...props} />;
  }
}

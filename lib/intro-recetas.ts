/**
 * Texto de la nutricionista que encabeza cada tipo de receta (documento final,
 * 2026-09-30). Se muestra al elegir la categoría en el explorador de recetas.
 * La intro de almuerzos está sólo en Descenso de peso (pide cereales
 * integrales, que en Masa muscular no aplica): `objetivos` limita a cuáles va;
 * sin `objetivos`, va en todos y también en el listado general.
 */

export type IntroRecetas = {
  parrafos: string[];
  destacado?: { titulo: string; texto: string };
  objetivos?: string[];
};

const DESAYUNOS: IntroRecetas = {
  parrafos: [
    "Estas recetas son opciones prácticas para variar tus desayunos y/o meriendas. Las cantidades son orientativas y pueden adaptarse a tus necesidades.",
  ],
  destacado: {
    titulo: "TIP: ¡Variá tus elecciones!",
    texto:
      "Si desayunaste un omelette con queso, para la merienda elegí una opción diferente, como yogur con frutas. Así podrás incorporar diferentes alimentos y nutrientes a lo largo del día.",
  },
};

const ALMUERZOS: IntroRecetas = {
  parrafos: [
    "¡Variá tus elecciones! Alterná las fuentes de proteínas, hidratos de carbono y vegetales durante la semana para lograr una alimentación más variada y completa.",
  ],
  destacado: {
    titulo: "RECORDÁ",
    texto:
      "Siempre que sea posible, consumí frutas y verduras con cáscara, elegí cereales integrales y retirá la grasa visible de las carnes.",
  },
  objetivos: ["descenso-de-peso"],
};

const COLACIONES: IntroRecetas = {
  parrafos: [
    "Los snacks son opciones prácticas para incorporar entre las comidas principales cuando sea necesario.",
    "No son obligatorios. Podés incluirlos según tu hambre, necesidades, nivel de actividad física y organización diaria.",
    "Las cantidades son orientativas y pueden adaptarse según cada persona y su objetivo.",
  ],
};

const POR_CATEGORIA: Record<string, IntroRecetas> = {
  desayuno: DESAYUNOS,
  merienda: DESAYUNOS,
  almuerzo: ALMUERZOS,
  cena: ALMUERZOS,
  colacion: COLACIONES,
};

/** La intro de una categoría para ese objetivo (o para el listado general, sin objetivo); null si no hay. */
export function introDeRecetas(categoriaSlug: string, objetivo?: string): IntroRecetas | null {
  const intro = POR_CATEGORIA[categoriaSlug];
  if (!intro) return null;
  if (intro.objetivos && (!objetivo || !intro.objetivos.includes(objetivo))) return null;
  return intro;
}

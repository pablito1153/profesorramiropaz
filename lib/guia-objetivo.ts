/**
 * "En qué consiste" cada objetivo de Nutrición: textos de la nutricionista de
 * la app (2026-09-24). Fijos por slug, igual que el plato
 * (lib/plato-objetivo.ts): los objetivos son datos de semilla. Los tips de
 * cada objetivo, en cambio, viven en la base (sección "objetivo" de
 * `nutricion_tips`) y se editan desde el admin.
 *
 * Cada párrafo es un renglón, con el formato de lib/texto-tip.ts.
 */
export const EXPLICACION_OBJETIVO: Record<string, string> = {
  "descenso-de-peso": [
    "En este objetivo buscamos reducir la grasa corporal intentando preservar la masa muscular. Para lograrlo, es necesario generar un déficit calórico, es decir, consumir menos energía de la que el cuerpo utiliza.",
    "Esto no significa eliminar alimentos ni pasar hambre. El objetivo es cuidar las porciones, mejorar la calidad de las elecciones y lograr una alimentación que genere saciedad y pueda mantenerse el tiempo que consideres adecuado.",
  ].join("\n"),
  "ganar-masa-muscular": [
    "En este objetivo buscamos favorecer el aumento de la masa muscular. Para lograrlo, generalmente es necesario acompañar el entrenamiento de fuerza con un superávit calórico, es decir, consumir más energía de la que el cuerpo utiliza.",
    "Esto no significa comer grandes cantidades de cualquier alimento ni comer hasta sentirse excesivamente lleno. La idea es aumentar el aporte de energía de manera progresiva, mediante una alimentación variada y suficiente que acompañe el entrenamiento y permita evaluar los cambios a lo largo del tiempo.",
  ].join("\n"),
  mantenimiento: [
    "En este objetivo buscamos mantener la composición corporal alcanzada y sostener hábitos de alimentación que acompañen el entrenamiento y el bienestar general.",
    "Para lograrlo, buscamos un equilibrio energético, es decir, que la energía que consumimos a través de los alimentos sea similar a la que nuestro cuerpo utiliza.",
    "La idea es encontrar un equilibrio entre alimentación y actividad física que pueda sostenerse en el tiempo, disfrutando de una alimentación variada y sin restricciones innecesarias.",
  ].join("\n"),
};

/** null para Suplementación u objetivos sin explicación cargada. */
export function explicacionDeObjetivo(slug: string): string | null {
  return EXPLICACION_OBJETIVO[slug] ?? null;
}

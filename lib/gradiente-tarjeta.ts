/**
 * Clase de `background-image` con el gradiente radial de marca (crimson)
 * usado en tarjetas compactas — hoy los bloques de entrenamiento
 * (RegistrarEntrenamiento, PlanSoloLectura). Variantes curadas (posición y
 * color siguen la paleta del sitio, no cualquier valor sirve), una por
 * "semilla" — se pasa un id estable (ej. `bloque.id`) y no `Math.random()`:
 * estos componentes son de cliente, y un valor aleatorio en cada render
 * desincroniza el render de servidor del de hidratación (React tira warning
 * y puede parpadear). El hash da variedad visual entre tarjetas sin ese
 * problema, y es estable mientras no cambie el id.
 *
 * A diferencia del patrón usado en las tarjetas de objetivo de Nutrición
 * (BibliotecaNutricion.tsx, un <span> absoluto con opacity aparte), acá el
 * gradiente va directo como fondo del elemento: un <details> oculta todos
 * sus hijos salvo <summary> mientras está cerrado, así que un <span> hijo
 * con el gradiente desaparecía al plegar el bloque. Como fondo del propio
 * elemento, se ve esté abierto o cerrado.
 */
// Un solo color y alfa para las ocho — mezclar crimson y coral (colores con
// luminosidad muy distinta) a alfas distintas es justo lo que hacía que
// algunos bloques se vieran bien marcados y otros casi invisibles. Cinco de
// las ocho quedan centradas (a esta forma de barra ancha y baja, una esquina
// deja la mitad de la tarjeta plana) y sólo tres van hacia un borde, para
// que el centro salga más seguido que la punta sin perder del todo la
// variedad entre tarjetas.
const VARIANTES_GRADIENTE = [
  "bg-[radial-gradient(circle_at_50%_50%,rgb(201_23_37_/_24%),transparent_58%)]",
  "bg-[radial-gradient(circle_at_35%_40%,rgb(201_23_37_/_24%),transparent_58%)]",
  "bg-[radial-gradient(circle_at_65%_60%,rgb(201_23_37_/_24%),transparent_58%)]",
  "bg-[radial-gradient(circle_at_50%_25%,rgb(201_23_37_/_24%),transparent_60%)]",
  "bg-[radial-gradient(circle_at_45%_75%,rgb(201_23_37_/_24%),transparent_60%)]",
  "bg-[radial-gradient(circle_at_90%_10%,rgb(201_23_37_/_24%),transparent_55%)]",
  "bg-[radial-gradient(circle_at_10%_90%,rgb(201_23_37_/_24%),transparent_55%)]",
  "bg-[radial-gradient(circle_at_20%_20%,rgb(201_23_37_/_24%),transparent_58%)]",
] as const;

export function claseGradienteTarjeta(semilla: string): string {
  let hash = 0;
  for (let i = 0; i < semilla.length; i++) hash = (hash * 31 + semilla.charCodeAt(i)) | 0;
  return VARIANTES_GRADIENTE[Math.abs(hash) % VARIANTES_GRADIENTE.length];
}

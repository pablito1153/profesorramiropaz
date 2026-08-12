/** Descripción en palabras de cada nivel de RPE (esfuerzo percibido), 1 a 10. */
export const DESCRIPCION_RPE: Record<number, string> = {
  1: "Muy fácil",
  2: "Fácil",
  3: "Leve",
  4: "Moderado",
  5: "Algo exigente",
  6: "Exigente",
  7: "Difícil",
  8: "Muy difícil",
  9: "Casi al máximo",
  10: "Máximo esfuerzo",
};

type OjosAbiertos = { tipo: "abierto"; radio: number };
type OjosCansados = { tipo: "cansado"; izquierdo: string; derecho: string };

export type CaraNivel = {
  /** Color del trazo (círculo, ojos y boca) — nada de relleno, ver CaraRpe. */
  color: string;
  ojos: OjosAbiertos | OjosCansados;
  boca: string;
};

/**
 * Cara de cada nivel de RPE, de feliz/enérgico (1, fácil) a cansado (10,
 * máximo esfuerzo): la sonrisa se achata y los ojos se van cerrando hasta
 * terminar en una boca abierta jadeando.
 *
 * El color del trazo arranca en azul (1), llega a verde en el 5 y de ahí en
 * más hace el semáforo clásico verde → amarillo → rojo hasta el 10. La mitad
 * de abajo va en azul y no en verde para que "fácil" se distinga de un
 * vistazo de "justo": con toda la escala en semáforo, el 2 y el 5 quedaban
 * demasiado parecidos. Es un pedido puntual para este gauge — la única
 * excepción de color fuera de la paleta roja de marca, junto con el verde de
 * WhatsApp (ver DESIGN.md).
 *
 * Estos colores también son la base del tinte de fila en el control del admin
 * (ver `colorTinteRpe`). Si se retoca alguno, rehacer la cuenta de contraste
 * que está documentada ahí.
 */
export const CARA_RPE: Record<number, CaraNivel> = {
  1: { color: "#3b82f6", ojos: { tipo: "abierto", radio: 4.5 }, boca: "M 28 56 Q 50 80 72 56" },
  2: { color: "#3f9ad9", ojos: { tipo: "abierto", radio: 4.2 }, boca: "M 29 57 Q 50 76 71 57" },
  3: { color: "#3bb0b4", ojos: { tipo: "abierto", radio: 4 }, boca: "M 30 58 Q 50 72 70 58" },
  4: { color: "#30bd88", ojos: { tipo: "abierto", radio: 3.8 }, boca: "M 31 59 Q 50 68 69 59" },
  5: { color: "#22c55e", ojos: { tipo: "abierto", radio: 3.5 }, boca: "M 33 60 Q 50 65 67 60" },
  6: { color: "#6cc23c", ojos: { tipo: "abierto", radio: 3.2 }, boca: "M 34 62 L 66 62" },
  7: {
    color: "#a8bd26",
    ojos: { tipo: "cansado", izquierdo: "M 30 40 Q 35 43 40 40", derecho: "M 60 40 Q 65 43 70 40" },
    boca: "M 44 60 Q 50 56 56 60 Q 50 64 44 60 Z",
  },
  8: {
    color: "#eab308",
    ojos: { tipo: "cansado", izquierdo: "M 30 41 Q 35 45 40 41", derecho: "M 60 41 Q 65 45 70 41" },
    boca: "M 42 60 Q 50 53 58 60 Q 50 67 42 60 Z",
  },
  9: {
    color: "#ee8a25",
    ojos: { tipo: "cansado", izquierdo: "M 30 42 Q 35 47 40 42", derecho: "M 60 42 Q 65 47 70 42" },
    boca: "M 40 60 Q 50 50 60 60 Q 50 70 40 60 Z",
  },
  10: {
    color: "#ef4444",
    ojos: { tipo: "cansado", izquierdo: "M 30 43 Q 35 49 40 43", derecho: "M 60 43 Q 65 49 70 43" },
    boca: "M 38 60 Q 50 47 62 60 Q 50 73 38 60 Z",
  },
};

/**
 * Fondo de la fila de un ejercicio en el control del admin: el color del RPE
 * al 40% sobre `surface-high`. Vive acá y no inline en el JSX para que ese 40%
 * (elegido por contraste) se toque en un solo lugar.
 *
 * A esa opacidad el texto tiene que ser `ink` o `body`: `muted` cae a ~2.2:1 y
 * deja de leerse. Con la escala actual el peor caso es el amarillo del 8, que
 * da 4.4:1 contra `body` — el resto pasa el 4.5:1. Ver el spec del 2026-08-12.
 */
export function colorTinteRpe(valor: number): string | undefined {
  const cara = CARA_RPE[valor];
  if (!cara) return undefined;
  return `color-mix(in srgb, ${cara.color} 40%, var(--color-surface-high))`;
}

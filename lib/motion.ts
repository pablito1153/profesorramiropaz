/** Curvas y tiempos compartidos para que toda la interfaz tenga el mismo ritmo. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

export const MOTION_DURATION = {
  press: 0.13,
  overlay: 0.15,
  fast: 0.16,
  layout: 0.18,
  base: 0.2,
  panel: 0.25,
} as const;

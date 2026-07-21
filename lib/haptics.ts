/** Vibración corta en los taps clave (confirmar turno, guardar entrenamiento, desafío cumplido). No-op si el dispositivo no soporta la Vibration API (desktop, iOS Safari). */
export function vibrar(patron: number | number[] = 15): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(patron);
  }
}

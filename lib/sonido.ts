/**
 * Sonidos cortos de la app (reloj de AMRAP/EMOM, descanso entre series,
 * cronómetro de una serie por tiempo), generados con Web Audio: sin archivos
 * de sonido. Todo es "si se puede": sin soporte, con el audio bloqueado o con
 * el iPhone en silencio, simplemente no suena y el reloj sigue funcionando.
 *
 * Un solo `AudioContext` para toda la app. Safari sólo deja sonar audio que
 * arrancó un toque del usuario, así que `prepararSonido` se llama desde esos
 * toques (Empezar, marcar una serie, abrir el cronómetro) y los sonidos
 * posteriores reusan ese contexto ya habilitado.
 */

let contexto: AudioContext | null = null;

export function prepararSonido(): void {
  if (typeof window === "undefined") return;
  try {
    const Constructor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Constructor) return;
    contexto ??= new Constructor();
    if (contexto.state === "suspended") void contexto.resume().catch(() => {});
  } catch {
    contexto = null;
  }
}

/** Un pitido: `frecuencia` en Hz, `duracionMs` de largo, `demoraSeg` para encadenar varios. */
export function pitido(frecuencia = 880, duracionMs = 150, volumen = 0.25, demoraSeg = 0): void {
  // Si nadie lo preparó todavía, se intenta igual: en desktop suele alcanzar.
  if (!contexto) prepararSonido();
  if (!contexto) return;
  try {
    const inicio = contexto.currentTime + demoraSeg;
    const fin = inicio + duracionMs / 1000;
    const oscilador = contexto.createOscillator();
    const ganancia = contexto.createGain();
    oscilador.type = "sine";
    oscilador.frequency.value = frecuencia;
    // Envolvente corta (ataque y caída): sin esto arranca y corta con un "clic".
    ganancia.gain.setValueAtTime(0.0001, inicio);
    ganancia.gain.exponentialRampToValueAtTime(volumen, inicio + 0.01);
    ganancia.gain.exponentialRampToValueAtTime(0.0001, fin);
    oscilador.connect(ganancia).connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(fin + 0.02);
  } catch {
    // Sin audio: el reloj sigue igual.
  }
}

/** La alarma de fin del cronómetro de una serie: tres pitidos seguidos. */
export function sonarAlarma(): void {
  [0, 0.22, 0.44].forEach((demora) => pitido(880, 150, 0.35, demora));
}

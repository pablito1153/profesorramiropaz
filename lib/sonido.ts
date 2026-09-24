/**
 * Pitidos cortos para el reloj de AMRAP/EMOM, generados con Web Audio (sin
 * archivos de sonido). Todo es "si se puede": sin soporte, con el audio
 * bloqueado o con el iPhone en silencio, simplemente no suena y el reloj
 * sigue funcionando igual.
 *
 * Los navegadores (Safari sobre todo) sólo dejan sonar audio que arrancó un
 * toque del usuario: por eso `prepararSonido` se llama desde el botón de
 * "Empezar" y los pitidos posteriores reusan ese mismo contexto.
 */

let contexto: AudioContext | null = null;

export function prepararSonido(): void {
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

/** Un pitido: `frecuencia` en Hz, `duracionMs` de largo. */
export function pitido(frecuencia = 880, duracionMs = 150, volumen = 0.25): void {
  if (!contexto) return;
  try {
    const inicio = contexto.currentTime;
    const fin = inicio + duracionMs / 1000;
    const oscilador = contexto.createOscillator();
    const ganancia = contexto.createGain();
    oscilador.type = "sine";
    oscilador.frequency.value = frecuencia;
    // Rampa de salida para que no haga "clic" al cortar.
    ganancia.gain.setValueAtTime(volumen, inicio);
    ganancia.gain.exponentialRampToValueAtTime(0.0001, fin);
    oscilador.connect(ganancia).connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(fin + 0.02);
  } catch {
    // Sin audio: el reloj sigue igual.
  }
}

/**
 * Alarma sonora para cuando el cronómetro llega a cero: tres beeps generados
 * con Web Audio, sin ningún archivo de audio de por medio (no hay asset que
 * cargar ni licencia que pisar).
 *
 * Un `AudioContext` nuevo por llamada, y no uno global reusado: el cronómetro
 * puede sonar una sola vez en toda la sesión, así que no vale la pena
 * mantener uno abierto de arranque. Se cierra solo, un toque después del
 * último beep.
 *
 * No-op envuelto en try/catch: si el navegador no tiene `AudioContext` (muy
 * viejo) o el audio está bloqueado (autoplay, iOS sin interacción previa), el
 * cronómetro sigue funcionando igual — el aviso sonoro es un extra, no algo
 * de lo que dependa cargar la serie.
 */
export function sonarAlarma(): void {
  if (typeof window === "undefined") return;
  const Contexto = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext })
    .webkitAudioContext;
  if (!Contexto) return;

  try {
    const contexto = new Contexto();
    const ahora = contexto.currentTime;
    const DURACION_BEEP = 0.15;

    [0, 0.22, 0.44].forEach((demora) => {
      const oscilador = contexto.createOscillator();
      const volumen = contexto.createGain();
      oscilador.type = "sine";
      oscilador.frequency.value = 880;
      // Envolvente corta (ataque y caída) en vez de un volumen fijo: sin esto
      // el beep arranca y corta en seco, con un "click" audible.
      volumen.gain.setValueAtTime(0.0001, ahora + demora);
      volumen.gain.exponentialRampToValueAtTime(0.35, ahora + demora + 0.01);
      volumen.gain.exponentialRampToValueAtTime(0.0001, ahora + demora + DURACION_BEEP);
      oscilador.connect(volumen).connect(contexto.destination);
      oscilador.start(ahora + demora);
      oscilador.stop(ahora + demora + DURACION_BEEP);
    });

    setTimeout(() => void contexto.close(), 800);
  } catch {
    // Sin alarma: no rompe nada, ver comentario de arriba.
  }
}

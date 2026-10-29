"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BITRATE_AUDIO,
  DURACION_MAXIMA_AUDIO_SEGUNDOS,
  ErrorAudio,
  MILISEGUNDOS_MINIMOS_AUDIO,
  TAMANO_MAXIMO_AUDIO_BYTES,
  elegirFormatoAudio,
  segundosDeGrabacion,
  type AudioGrabado,
  type FormatoAudio,
} from "@/lib/grabar-audio";

export type EstadoGrabadora = "inactiva" | "pidiendo" | "grabando" | "lista";

type Sesion = {
  grabador: MediaRecorder;
  flujo: MediaStream;
  formato: FormatoAudio;
  partes: Blob[];
  inicio: number;
  /** Al parar: a quién avisarle con el resultado (null = se descarta). */
  alParar: ((audio: AudioGrabado | null) => void) | null;
  /** Se canceló: se tira sin avisar nada. */
  descartar: boolean;
};

/**
 * Graba un audio con el micrófono. `iniciar` pide permiso y arranca; `enviar`
 * para y devuelve lo grabado; `cancelar` lo tira. Al llegar al minuto para
 * solo y queda "lista" para escucharlo y mandarlo (o tirarlo).
 */
export function useGrabadora() {
  const [estado, setEstado] = useState<EstadoGrabadora>("inactiva");
  const [segundos, setSegundos] = useState(0);
  const [audio, setAudio] = useState<AudioGrabado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sesion = useRef<Sesion | null>(null);

  const soltarMicrofono = useCallback(() => {
    sesion.current?.flujo.getTracks().forEach((t) => t.stop());
  }, []);

  /** Para la grabación y resuelve con el audio (o null si era muy corto o hubo un problema). */
  const parar = useCallback((): Promise<AudioGrabado | null> => {
    const actual = sesion.current;
    if (!actual || actual.grabador.state === "inactive") return Promise.resolve(null);
    return new Promise((resolver) => {
      actual.alParar = resolver;
      actual.grabador.stop();
    });
  }, []);

  const iniciar = useCallback(async () => {
    if (sesion.current) return;
    setError(null);
    setAudio(null);
    const formato =
      typeof MediaRecorder === "undefined" ? null : elegirFormatoAudio((mime) => MediaRecorder.isTypeSupported(mime));
    if (!formato || !navigator.mediaDevices?.getUserMedia) {
      setError(new ErrorAudio("sin_soporte").message);
      return;
    }
    setEstado("pidiendo");
    let flujo: MediaStream;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setEstado("inactiva");
      setError(new ErrorAudio("permiso").message);
      return;
    }
    const grabador = new MediaRecorder(flujo, { mimeType: formato.mime, audioBitsPerSecond: BITRATE_AUDIO });
    const nueva: Sesion = { grabador, flujo, formato, partes: [], inicio: Date.now(), alParar: null, descartar: false };
    sesion.current = nueva;
    grabador.ondataavailable = (e) => {
      if (e.data.size > 0) nueva.partes.push(e.data);
    };
    grabador.onstop = () => {
      const duracion = Date.now() - nueva.inicio;
      nueva.flujo.getTracks().forEach((t) => t.stop());
      sesion.current = null;
      if (nueva.descartar) {
        nueva.alParar?.(null);
        setEstado("inactiva");
        return;
      }
      const blob = new Blob(nueva.partes, { type: formato.tipo });
      let resultado: AudioGrabado | null = null;
      if (duracion < MILISEGUNDOS_MINIMOS_AUDIO || blob.size === 0) setError(new ErrorAudio("corto").message);
      else if (blob.size > TAMANO_MAXIMO_AUDIO_BYTES) setError(new ErrorAudio("tamano").message);
      else resultado = { blob, segundos: segundosDeGrabacion(duracion), formato };
      if (nueva.alParar) {
        nueva.alParar(resultado);
      } else if (resultado) {
        // Paró solo (llegó al minuto): queda para escucharlo antes de mandarlo.
        setAudio(resultado);
        setEstado("lista");
        return;
      }
      setEstado("inactiva");
    };
    grabador.start(250);
    setSegundos(0);
    setEstado("grabando");
  }, []);

  // El reloj de la grabación, y el corte al minuto.
  useEffect(() => {
    if (estado !== "grabando") return;
    const reloj = setInterval(() => {
      const actual = sesion.current;
      if (!actual) return;
      const transcurrido = (Date.now() - actual.inicio) / 1000;
      setSegundos(transcurrido);
      if (transcurrido >= DURACION_MAXIMA_AUDIO_SEGUNDOS && actual.grabador.state === "recording") actual.grabador.stop();
    }, 200);
    return () => clearInterval(reloj);
  }, [estado]);

  // Si se cierra el chat grabando, se suelta el micrófono.
  useEffect(() => () => soltarMicrofono(), [soltarMicrofono]);

  /** Lo grabado (parando si hace falta), y la grabadora vuelve a cero. */
  const tomar = useCallback(async (): Promise<AudioGrabado | null> => {
    if (estado === "lista") {
      const listo = audio;
      setAudio(null);
      setEstado("inactiva");
      return listo;
    }
    return parar();
  }, [estado, audio, parar]);

  const cancelar = useCallback(() => {
    setAudio(null);
    setError(null);
    const actual = sesion.current;
    if (actual && actual.grabador.state !== "inactive") {
      actual.descartar = true;
      actual.grabador.stop();
    } else {
      setEstado("inactiva");
    }
  }, []);

  return { estado, segundos, audio, error, iniciar, tomar, cancelar, limpiarError: () => setError(null) };
}

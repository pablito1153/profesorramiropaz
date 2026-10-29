import { describe, expect, it } from "vitest";
import {
  DURACION_MAXIMA_AUDIO_SEGUNDOS,
  elegirFormatoAudio,
  formatearDuracionAudio,
  rutaAudio,
  segundosDeGrabacion,
} from "./grabar-audio";

describe("elegirFormatoAudio", () => {
  it("prefiere mp4/AAC si el navegador lo graba", () => {
    expect(elegirFormatoAudio(() => true)?.extension).toBe("m4a");
  });

  it("cae a webm/opus en Chrome viejo o Firefox", () => {
    const formato = elegirFormatoAudio((mime) => mime.startsWith("audio/webm"));
    expect(formato).toMatchObject({ tipo: "audio/webm", extension: "webm", mime: "audio/webm;codecs=opus" });
  });

  it("null si no graba nada", () => {
    expect(elegirFormatoAudio(() => false)).toBeNull();
  });
});

describe("rutaAudio", () => {
  it("va a la carpeta del alumno con su extensión", () => {
    expect(rutaAudio("a", "b", "webm")).toBe("a/b.webm");
  });
});

describe("segundosDeGrabacion", () => {
  it("redondea hacia arriba", () => {
    expect(segundosDeGrabacion(7200)).toBe(8);
    expect(segundosDeGrabacion(7000)).toBe(7);
  });

  it("nunca baja de 1 ni pasa del máximo", () => {
    expect(segundosDeGrabacion(0)).toBe(1);
    expect(segundosDeGrabacion(NaN)).toBe(1);
    expect(segundosDeGrabacion(95_000)).toBe(DURACION_MAXIMA_AUDIO_SEGUNDOS);
  });
});

describe("formatearDuracionAudio", () => {
  it("minutos y segundos con dos cifras", () => {
    expect(formatearDuracionAudio(7)).toBe("0:07");
    expect(formatearDuracionAudio(60)).toBe("1:00");
    expect(formatearDuracionAudio(12.9)).toBe("0:12");
  });
});

import { describe, expect, it } from "vitest";
import { esSinResponder } from "./sin-responder";
import type { Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

const AHORA = new Date("2026-10-07T12:00:00Z").getTime();
const DIA = "dia-1";

const conv = (alumno: string | null, profe: string | null): Conversacion => ({
  id: "c",
  diaId: DIA,
  ultimoMensajeAt: alumno ?? profe ?? "2026-10-06T00:00:00Z",
  ultimoDelAlumnoAt: alumno,
  ultimoDelProfeAt: profe,
  leidaAlumnoAt: null,
  leidaProfeAt: null,
});

function entreno(
  extra: { cuerpo?: string | null; fichas?: boolean; creadaEn?: string; leida?: boolean } = {},
): Notificacion {
  return {
    id: "n",
    tipo: "entrenamiento_completado",
    alumnoId: "a",
    titulo: "t",
    cuerpo: extra.cuerpo ?? null,
    datos: {
      sesionId: "s",
      diaId: DIA,
      numeroSemana: 1,
      numeroDia: 1,
      nombreDia: null,
      duracionSegundos: null,
      fichas: extra.fichas ? [{ nombre: "Sentadilla", ficha: "muy_pesado" }] : [],
      hayDolor: false,
    },
    leida: extra.leida ?? false,
    creadaEn: extra.creadaEn ?? "2026-10-06T10:00:00Z",
  };
}

function mensaje(creadaEn = "2026-10-06T10:00:00Z"): Notificacion {
  return {
    id: "m",
    tipo: "mensaje_alumno",
    alumnoId: "a",
    titulo: "t",
    cuerpo: "hola",
    datos: { conversacionId: "c", diaId: DIA, numeroSemana: 1, numeroDia: 1, nombreDia: null },
    leida: false,
    creadaEn,
  };
}

describe("esSinResponder: conversación del alumno", () => {
  it("el alumno escribió y el profe nunca", () =>
    expect(esSinResponder(mensaje(), { [DIA]: conv("2026-10-06T10:00:00Z", null) }, AHORA)).toBe(true));
  it("el profe contestó después", () =>
    expect(esSinResponder(mensaje(), { [DIA]: conv("2026-10-06T10:00:00Z", "2026-10-06T11:00:00Z") }, AHORA)).toBe(
      false,
    ));
  it("el alumno volvió a escribir después del profe", () =>
    expect(esSinResponder(mensaje(), { [DIA]: conv("2026-10-06T12:00:00Z", "2026-10-06T11:00:00Z") }, AHORA)).toBe(
      true,
    ));
  it("sin conversación reciente cuenta (recién llegó); vencida, no", () => {
    expect(esSinResponder(mensaje(), {}, AHORA)).toBe(true);
    expect(esSinResponder(mensaje("2026-09-01T00:00:00Z"), {}, AHORA)).toBe(false);
  });
  it("conversación sin mensajes del alumno no es deuda", () =>
    expect(esSinResponder(mensaje(), { [DIA]: conv(null, "2026-10-06T11:00:00Z") }, AHORA)).toBe(false));
  it("estar leída no la saca", () => {
    const leida = { ...mensaje(), leida: true };
    expect(esSinResponder(leida, { [DIA]: conv("2026-10-06T10:00:00Z", null) }, AHORA)).toBe(true);
  });
});

describe("esSinResponder: entrenamiento completado", () => {
  it("sin comentario ni ficha, nunca", () => expect(esSinResponder(entreno(), {}, AHORA)).toBe(false));
  it("con comentario y sin respuesta del profe", () => {
    expect(esSinResponder(entreno({ cuerpo: "me costó" }), {}, AHORA)).toBe(true);
    expect(esSinResponder(entreno({ cuerpo: "me costó" }), { [DIA]: conv(null, null) }, AHORA)).toBe(true);
  });
  it("con ficha sola también", () => expect(esSinResponder(entreno({ fichas: true }), {}, AHORA)).toBe(true));
  it("el profe escribió después de la notificación: respondido", () =>
    expect(esSinResponder(entreno({ cuerpo: "x" }), { [DIA]: conv(null, "2026-10-06T10:30:00Z") }, AHORA)).toBe(
      false,
    ));
  it("un mensaje del profe anterior a la notificación no cuenta", () =>
    expect(esSinResponder(entreno({ cuerpo: "x" }), { [DIA]: conv(null, "2026-10-06T09:00:00Z") }, AHORA)).toBe(
      true,
    ));
  it("vieja y sin conversación (vencida): no", () =>
    expect(esSinResponder(entreno({ cuerpo: "x", creadaEn: "2026-09-01T00:00:00Z" }), {}, AHORA)).toBe(false));
  it("leída sigue sin responder", () =>
    expect(esSinResponder(entreno({ cuerpo: "x", leida: true }), {}, AHORA)).toBe(true));
});

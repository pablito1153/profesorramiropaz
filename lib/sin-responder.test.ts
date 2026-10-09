import { describe, expect, it } from "vitest";
import { conversacionesPorAlumno, esSinResponder } from "./sin-responder";
import type { Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

const conv = (alumno: string | null, profe: string | null): Conversacion => ({
  id: "c",
  alumnoId: "a",
  ultimoMensajeAt: alumno ?? profe ?? "2026-10-06T00:00:00Z",
  ultimoDelAlumnoAt: alumno,
  ultimoDelProfeAt: profe,
  leidaAlumnoAt: null,
  leidaProfeAt: null,
});

function entreno(extra: { cuerpo?: string | null; fichas?: boolean; creadaEn?: string } = {}): Notificacion {
  return {
    id: "n",
    tipo: "entrenamiento_completado",
    alumnoId: "a",
    titulo: "t",
    cuerpo: extra.cuerpo ?? null,
    datos: {
      sesionId: "s",
      diaId: "d",
      numeroSemana: 1,
      numeroDia: 1,
      nombreDia: null,
      duracionSegundos: null,
      fichas: extra.fichas ? [{ nombre: "Sentadilla", ficha: "muy_pesado" }] : [],
      hayDolor: false,
    },
    leida: false,
    creadaEn: extra.creadaEn ?? "2026-10-06T10:00:00Z",
  };
}

function mensaje(): Notificacion {
  return {
    id: "n",
    tipo: "mensaje_alumno",
    alumnoId: "a",
    titulo: "t",
    cuerpo: "hola",
    datos: { conversacionId: "c", diaId: null, numeroSemana: null, numeroDia: null, nombreDia: null },
    leida: true,
    creadaEn: "2026-10-06T10:00:00Z",
  };
}

describe("esSinResponder", () => {
  it("entrenamiento sin comentario ni ficha no se debe", () => {
    expect(esSinResponder(entreno(), {})).toBe(false);
  });

  it("entrenamiento con comentario: se debe hasta que el profe escribe después", () => {
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), {})).toBe(true);
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), { a: conv(null, "2026-10-06T09:00:00Z") })).toBe(true);
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), { a: conv(null, "2026-10-06T11:00:00Z") })).toBe(false);
  });

  it("mensaje: se debe si lo último es del alumno, aunque esté leída", () => {
    expect(esSinResponder(mensaje(), { a: conv("2026-10-06T10:00:00Z", null) })).toBe(true);
    expect(esSinResponder(mensaje(), { a: conv("2026-10-06T10:00:00Z", "2026-10-06T11:00:00Z") })).toBe(false);
    expect(esSinResponder(mensaje(), {})).toBe(false);
  });
});

describe("conversacionesPorAlumno", () => {
  it("lo respondido acá cuenta como último del profe", () => {
    const porAlumno = conversacionesPorAlumno([conv("2026-10-06T10:00:00Z", null)], { a: "2026-10-06T12:00:00Z" });
    expect(porAlumno.a?.ultimoDelProfeAt).toBe("2026-10-06T12:00:00Z");
    expect(porAlumno.a?.ultimoDelAlumnoAt).toBe("2026-10-06T10:00:00Z");
  });
});

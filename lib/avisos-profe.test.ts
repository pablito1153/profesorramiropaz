import { describe, expect, it } from "vitest";
import {
  anclasSinLeer,
  armarAvisosDelProfe,
  etiquetaDelDia,
  textoDelAviso,
} from "./avisos-profe";
import type { Conversacion, MensajeConversacion } from "./conversaciones";

function conversacion(cambios: Partial<Conversacion> = {}): Conversacion {
  return {
    id: "c1",
    diaId: "d1",
    ultimoMensajeAt: "2026-10-06T12:00:00Z",
    ultimoDelAlumnoAt: null,
    ultimoDelProfeAt: "2026-10-06T12:00:00Z",
    leidaAlumnoAt: null,
    leidaProfeAt: null,
    ...cambios,
  };
}

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return {
    id: "m1",
    diaId: "d1",
    autor: "profe",
    texto: "Bajá un poco",
    creadoEn: "2026-10-06T12:00:00Z",
    rutinaEjercicioId: null,
    rutinaBloqueId: null,
    ejercicioIdAncla: null,
    pesoSugerido: null,
    videoPath: null,
    ...cambios,
  };
}

describe("etiquetaDelDia", () => {
  it("arma Semana X · Día Y", () => {
    expect(etiquetaDelDia({ id: "d1", numeroSemana: 2, numeroDia: 1 })).toBe("Semana 2 · Día 1");
  });
  it("si el día ya no existe no rompe", () => {
    expect(etiquetaDelDia(undefined)).toBe("un día de tu rutina");
  });
});

describe("textoDelAviso", () => {
  it("usa el nombre del profe si lo hay", () => {
    expect(textoDelAviso("Rami", "Semana 2 · Día 1")).toBe("Rami te respondió sobre Semana 2 · Día 1");
  });
  it("sin nombre dice Tu profe", () => {
    expect(textoDelAviso(null, "Semana 2 · Día 1")).toBe("Tu profe te respondió sobre Semana 2 · Día 1");
    expect(textoDelAviso("  ", "x")).toBe("Tu profe te respondió sobre x");
  });
});

describe("armarAvisosDelProfe", () => {
  const dias = [
    { id: "d1", numeroSemana: 2, numeroDia: 1 },
    { id: "d2", numeroSemana: 1, numeroDia: 3 },
  ];

  it("solo las conversaciones con algo sin leer, la más reciente primero", () => {
    const avisos = armarAvisosDelProfe(
      [
        conversacion({ id: "c1", diaId: "d1", ultimoDelProfeAt: "2026-10-05T10:00:00Z" }),
        conversacion({ id: "c2", diaId: "d2", ultimoDelProfeAt: "2026-10-06T10:00:00Z" }),
        conversacion({
          id: "c3",
          diaId: "d3",
          ultimoDelProfeAt: "2026-10-04T10:00:00Z",
          leidaAlumnoAt: "2026-10-04T11:00:00Z",
        }),
      ],
      dias,
    );
    expect(avisos.map((a) => a.diaId)).toEqual(["d2", "d1"]);
    expect(avisos[0].etiqueta).toBe("Semana 1 · Día 3");
  });

  it("un día inexistente no rompe y queda al final con la etiqueta genérica", () => {
    const avisos = armarAvisosDelProfe([conversacion({ diaId: "borrado" })], dias);
    expect(avisos).toEqual([
      { diaId: "borrado", etiqueta: "un día de tu rutina", ultimoAt: "2026-10-06T12:00:00Z" },
    ]);
  });

  it("sin nada sin leer devuelve vacío", () => {
    expect(armarAvisosDelProfe([], dias)).toEqual([]);
    expect(
      armarAvisosDelProfe([conversacion({ leidaAlumnoAt: "2026-10-07T00:00:00Z" })], dias),
    ).toEqual([]);
  });
});

describe("anclasSinLeer", () => {
  it("junta los ejercicios y bloques con respuesta del profe posterior a la última lectura", () => {
    const set = anclasSinLeer(
      [
        mensaje({ id: "a", rutinaEjercicioId: "e1", creadoEn: "2026-10-06T12:00:00Z" }),
        mensaje({ id: "b", rutinaBloqueId: "b1", creadoEn: "2026-10-06T13:00:00Z" }),
        mensaje({ id: "c", rutinaEjercicioId: "e2", creadoEn: "2026-10-01T13:00:00Z" }),
        mensaje({ id: "d", autor: "alumno", rutinaEjercicioId: "e3", creadoEn: "2026-10-06T14:00:00Z" }),
        mensaje({ id: "e", creadoEn: "2026-10-06T15:00:00Z" }),
      ],
      "2026-10-05T00:00:00Z",
    );
    expect([...set].sort()).toEqual(["b1", "e1"]);
  });

  it("si nunca leyó, cuenta todo lo del profe", () => {
    const set = anclasSinLeer([mensaje({ rutinaEjercicioId: "e1" })], null);
    expect([...set]).toEqual(["e1"]);
  });
});

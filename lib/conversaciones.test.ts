import { describe, expect, it } from "vitest";
import {
  agregarMensaje,
  mapearConversacion,
  mapearMensaje,
  mensajeDeError,
  tieneSinLeer,
  type FilaConversacion,
  type FilaMensaje,
  type MensajeConversacion,
} from "./conversaciones";

function filaMensaje(cambios: Partial<FilaMensaje> = {}): FilaMensaje {
  return {
    id: "m1",
    conversacion_id: "c1",
    alumno_id: "a1",
    dia_id: "d1",
    autor: "alumno",
    autor_admin_id: null,
    texto: "¿Va con barra?",
    created_at: "2026-10-05T12:00:00Z",
    ...cambios,
  };
}

function filaConversacion(cambios: Partial<FilaConversacion> = {}): FilaConversacion {
  return {
    id: "c1",
    alumno_id: "a1",
    dia_id: "d1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: null,
    ...cambios,
  };
}

describe("mapearMensaje", () => {
  it("pasa la fila a camelCase", () => {
    expect(mapearMensaje(filaMensaje())).toEqual({
      id: "m1",
      diaId: "d1",
      autor: "alumno",
      texto: "¿Va con barra?",
      creadoEn: "2026-10-05T12:00:00Z",
    });
  });

  it("descarta un autor desconocido", () => {
    expect(mapearMensaje(filaMensaje({ autor: "otro" }))).toBeNull();
  });
});

describe("tieneSinLeer", () => {
  it("el alumno tiene algo sin leer si el profe escribió después de su última lectura", () => {
    const c = mapearConversacion(
      filaConversacion({ ultimo_del_profe_at: "2026-10-05T13:00:00Z", leida_alumno_at: "2026-10-05T12:00:00Z" }),
    );
    expect(tieneSinLeer(c, "alumno")).toBe(true);
    expect(tieneSinLeer(c, "profe")).toBe(false);
  });

  it("sin lectura previa, cualquier mensaje del otro lado cuenta", () => {
    const c = mapearConversacion(filaConversacion({ ultimo_del_alumno_at: "2026-10-05T12:00:00Z" }));
    expect(tieneSinLeer(c, "profe")).toBe(true);
  });

  it("leído después del último mensaje: nada pendiente", () => {
    const c = mapearConversacion(
      filaConversacion({ ultimo_del_profe_at: "2026-10-05T12:00:00Z", leida_alumno_at: "2026-10-05T12:00:00Z" }),
    );
    expect(tieneSinLeer(c, "alumno")).toBe(false);
  });
});

describe("agregarMensaje", () => {
  const a: MensajeConversacion = { id: "a", diaId: "d1", autor: "alumno", texto: "1", creadoEn: "2026-10-05T12:00:00Z" };
  const b: MensajeConversacion = { id: "b", diaId: "d1", autor: "profe", texto: "2", creadoEn: "2026-10-05T12:01:00Z" };

  it("agrega en orden de llegada aunque lleguen desordenados", () => {
    expect(agregarMensaje([b], a).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("no duplica (el propio envío y el evento de Realtime)", () => {
    const lista = [a];
    expect(agregarMensaje(lista, a)).toBe(lista);
  });
});

describe("mensajeDeError", () => {
  it("traduce los errores de la base a algo que se entiende", () => {
    expect(mensajeDeError("ritmo_limitado")).toMatch(/unos segundos/);
    expect(mensajeDeError("fuera_de_periodo")).toMatch(/período/);
    expect(mensajeDeError("no_es_responsable")).toMatch(/responsable/);
    expect(mensajeDeError("algo raro")).toMatch(/No se pudo mandar/);
  });
});

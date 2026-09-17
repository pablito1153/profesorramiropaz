import { describe, expect, it } from "vitest";
import { extraerYoutubeId, mapearFilaEjercicio } from "./ejercicios-admin";

/**
 * La categoría dejó de ser una columna de texto y ahora viene de un join, que
 * PostgREST devuelve como objeto o como array de uno según la relación. Estos
 * tests fijan que las dos formas se lean igual y que un ejercicio huérfano
 * (sin categoría) siga siendo válido — hoy son 407 de 977.
 */
function fila(extra: Record<string, unknown> = {}) {
  return {
    id: "ej-1",
    nombre: "Sentadilla",
    favorito: false,
    created_at: "2026-08-03T12:00:00.000Z",
    comentario_default: null,
    categorias: null,
    ejercicio_media: null,
    ...extra,
  } as never;
}

describe("mapearFilaEjercicio", () => {
  it("lee la categoría cuando viene como objeto", () => {
    const e = mapearFilaEjercicio(fila({ categorias: { id: "cat-1", nombre: "CORE" } }));
    expect(e.categoriaId).toBe("cat-1");
    expect(e.categoria).toBe("CORE");
  });

  it("lee la categoría cuando viene como array de uno", () => {
    const e = mapearFilaEjercicio(fila({ categorias: [{ id: "cat-1", nombre: "CORE" }] }));
    expect(e.categoriaId).toBe("cat-1");
    expect(e.categoria).toBe("CORE");
  });

  it("deja el ejercicio huérfano en null y no lo descarta", () => {
    const e = mapearFilaEjercicio(fila({ categorias: null }));
    expect(e.categoriaId).toBeNull();
    expect(e.categoria).toBeNull();
    expect(e.nombre).toBe("Sentadilla");
  });

  it("ordena la media por orden y deja la URL de YouTube tal cual", () => {
    const e = mapearFilaEjercicio(
      fila({
        ejercicio_media: [
          { id: "m2", tipo: "youtube", valor: "bbbbbbbbbbb", orden: 2 },
          { id: "m1", tipo: "youtube", valor: "aaaaaaaaaaa", orden: 1 },
        ],
      }),
    );
    expect(e.media.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(e.media[0].url).toBe("aaaaaaaaaaa");
  });

  it("sin media devuelve una lista vacía", () => {
    expect(mapearFilaEjercicio(fila()).media).toEqual([]);
  });

  it("trae la fecha de alta, que es la que ordena la planilla", () => {
    expect(mapearFilaEjercicio(fila()).creadoEn).toBe("2026-08-03T12:00:00.000Z");
  });

  it("trae el comentario por defecto", () => {
    expect(mapearFilaEjercicio(fila({ comentario_default: "Bajar lento" })).comentarioDefault).toBe("Bajar lento");
    expect(mapearFilaEjercicio(fila()).comentarioDefault).toBeNull();
  });
});

describe("extraerYoutubeId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("saca el id de %s", (url, esperado) => {
    expect(extraerYoutubeId(url)).toBe(esperado);
  });

  it("devuelve null si no es un link de YouTube", () => {
    expect(extraerYoutubeId("https://vimeo.com/12345")).toBeNull();
    expect(extraerYoutubeId("cualquier cosa")).toBeNull();
  });
});

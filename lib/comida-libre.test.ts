import { describe, expect, it } from "vitest";
import { LARGO_MAXIMO_TEXTO_LIBRE, esComidaLibre, nombreDeComida, validarTextoLibre } from "./comida-libre";

describe("validarTextoLibre", () => {
  it("devuelve el texto sin espacios de los costados", () => {
    expect(validarTextoLibre("  Milanesas con ensalada  ")).toEqual({ ok: true, texto: "Milanesas con ensalada" });
  });

  it("junta los espacios y saltos de línea repetidos del medio en uno solo", () => {
    expect(validarTextoLibre("Milanesas   con\nensalada")).toEqual({ ok: true, texto: "Milanesas con ensalada" });
  });

  it("rechaza un texto vacío o de puros espacios", () => {
    expect(validarTextoLibre("")).toEqual({ ok: false, error: "Escribí qué comiste." });
    expect(validarTextoLibre("   \n ")).toEqual({ ok: false, error: "Escribí qué comiste." });
  });

  it("acepta justo el largo máximo y rechaza uno más", () => {
    const justo = "a".repeat(LARGO_MAXIMO_TEXTO_LIBRE);
    expect(validarTextoLibre(justo)).toEqual({ ok: true, texto: justo });
    const resultado = validarTextoLibre(`${justo}a`);
    expect(resultado.ok).toBe(false);
  });

  it("cuenta el largo después de limpiar los espacios", () => {
    const justo = "a".repeat(LARGO_MAXIMO_TEXTO_LIBRE);
    expect(validarTextoLibre(`   ${justo}   `)).toEqual({ ok: true, texto: justo });
  });

  it("rechaza lo que no es texto", () => {
    expect(validarTextoLibre(undefined)).toEqual({ ok: false, error: "Escribí qué comiste." });
    expect(validarTextoLibre(42)).toEqual({ ok: false, error: "Escribí qué comiste." });
  });
});

describe("nombreDeComida / esComidaLibre", () => {
  const base = { id: "1", fecha: "2026-10-01", categoriaId: "c", creadoEn: "2026-10-01T12:00:00Z" };
  const receta = { id: "r", slug: "tortilla", nombre: "Tortilla", imagenUrl: null, etiquetas: [] };

  it("una comida con receta muestra el nombre de la receta", () => {
    const comida = { ...base, receta, textoLibre: null };
    expect(nombreDeComida(comida)).toBe("Tortilla");
    expect(esComidaLibre(comida)).toBe(false);
  });

  it("una comida libre muestra su texto", () => {
    const comida = { ...base, receta: null, textoLibre: "Milanesas con ensalada" };
    expect(nombreDeComida(comida)).toBe("Milanesas con ensalada");
    expect(esComidaLibre(comida)).toBe(true);
  });

  it("sin receta ni texto es una receta que ya no está disponible, no una comida libre", () => {
    const comida = { ...base, receta: null, textoLibre: null };
    expect(nombreDeComida(comida)).toBe("Receta ya no disponible");
    expect(esComidaLibre(comida)).toBe(false);
  });
});

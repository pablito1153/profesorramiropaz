import { describe, expect, it } from "vitest";
import { comidaDeLaHora, nombreSinObjetivo, objetivoDeMedicion, recetasDe } from "./recetas-recomendadas";

describe("comidaDeLaHora", () => {
  it.each([
    ["05:00", "desayuno"],
    ["10:59", "desayuno"],
    ["11:00", "almuerzo"],
    ["15:30", "merienda"],
    ["19:30", "cena"],
    ["23:59", "cena"],
    ["00:10", "cena"],
    ["04:59", "cena"],
  ])("%s → %s", (hora, slug) => expect(comidaDeLaHora(hora)).toBe(slug));
});

describe("objetivoDeMedicion", () => {
  const objetivos = ["descenso-de-peso", "ganar-masa-muscular", "mantenimiento"].map((slug) => ({ slug }));
  it.each([
    [50, "ganar-masa-muscular"],
    [65, "mantenimiento"],
    [80, "descenso-de-peso"],
    [100, "descenso-de-peso"],
  ])("%s kg con 1,70 m → %s", (pesoKg, slug) => {
    expect(objetivoDeMedicion({ pesoKg, alturaCm: 170 }, objetivos)?.slug).toBe(slug);
  });
  it("null si el catálogo no lo tiene", () => {
    expect(objetivoDeMedicion({ pesoKg: 65, alturaCm: 170 }, [])).toBeNull();
  });
});

describe("recetasDe", () => {
  const receta = (id: string, objetivos: string[], categorias: string[]) => ({
    id,
    objetivos: objetivos.map((o) => ({ id: o })),
    categorias: categorias.map((c) => ({ id: c })),
  });
  it("pide el objetivo y la comida a la vez, sin cambiar el orden", () => {
    const recetas = [receta("a", ["o1"], ["c1", "c2"]), receta("b", ["o2"], ["c1"]), receta("c", ["o1", "o2"], ["c1"]), receta("d", ["o1"], ["c2"])];
    expect(recetasDe(recetas, "o1", "c1").map((r) => r.id)).toEqual(["a", "c"]);
  });
});

describe("nombreSinObjetivo", () => {
  it("saca sólo la cola con ese objetivo", () => {
    expect(nombreSinObjetivo("Wok completo · Mantenimiento", "Mantenimiento")).toBe("Wok completo");
    expect(nombreSinObjetivo("Wok completo · Mantenimiento", "Descenso de peso")).toBe("Wok completo · Mantenimiento");
    expect(nombreSinObjetivo("Pan · queso", "Mantenimiento")).toBe("Pan · queso");
  });
});

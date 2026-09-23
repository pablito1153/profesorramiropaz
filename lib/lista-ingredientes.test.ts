import { describe, expect, it } from "vitest";
import type { IngredienteReceta } from "./ingredientes";
import { juntarIngredientes, type RecetaConIngredientes } from "./lista-ingredientes";

let n = 0;
const ing = (
  nombre: string,
  cantidad: number | null = null,
  unidad: IngredienteReceta["unidad"] = null,
): IngredienteReceta => ({ id: `i${n}`, nombre, orden: ++n, cantidad, unidad });
const receta = (id: string, nombre: string, ingredientes: IngredienteReceta[]): RecetaConIngredientes => ({
  id,
  nombre,
  ingredientes,
});
const mapa = (...recetas: RecetaConIngredientes[]) => new Map(recetas.map((r) => [r.id, r]));

describe("juntarIngredientes", () => {
  it("suma una receta repetida como dos porciones", () => {
    const { items } = juntarIngredientes(
      ["a", "a"],
      mapa(receta("a", "Pollo con arroz", [ing("Pechuga de pollo", 150, "g")])),
    );
    expect(items).toEqual([
      { clave: "pechuga de pollo", nombre: "Pechuga de pollo", cantidad: "300 g", comidas: 2, recetas: ["Pollo con arroz"] },
    ]);
  });

  it("junta nombres con distinta mayúscula, tilde o espacios y pasa a kg desde 1000 g", () => {
    const { items } = juntarIngredientes(
      ["a", "b"],
      mapa(receta("a", "A", [ing("Limón", 300, "g")]), receta("b", "B", [ing(" limon ", 0.8, "kg")])),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ nombre: "Limón", cantidad: "1,1 kg", comidas: 2, recetas: ["A", "B"] });
  });

  it("junta ml con l", () => {
    const { items } = juntarIngredientes(
      ["a", "b"],
      mapa(receta("a", "A", [ing("Leche", 250, "ml")]), receta("b", "B", [ing("Leche", 1, "l")])),
    );
    expect(items[0].cantidad).toBe("1,25 l");
  });

  it("muestra juntas unidades incompatibles, a gusto y sin cantidad", () => {
    const { items } = juntarIngredientes(
      ["a", "b", "c", "d"],
      mapa(
        receta("a", "A", [ing("Avena", 40, "g")]),
        receta("b", "B", [ing("Avena", 1, "taza")]),
        receta("c", "C", [ing("Avena", null, "a_gusto")]),
        receta("d", "D", [ing("Avena")]),
      ),
    );
    expect(items[0].cantidad).toBe("40 g + 1 taza + a gusto + sin cantidad");
  });

  it("sin ninguna cantidad devuelve null y redondea bien los decimales", () => {
    const { items } = juntarIngredientes(
      ["a", "b"],
      mapa(receta("a", "A", [ing("Sal"), ing("Leche", 0.1, "taza")]), receta("b", "B", [ing("Leche", 0.2, "taza")])),
    );
    expect(items.find((i) => i.nombre === "Sal")?.cantidad).toBeNull();
    expect(items.find((i) => i.nombre === "Leche")?.cantidad).toBe("0,3 tazas");
  });

  it("un ingrediente repetido dentro de la misma receta suma pero cuenta una sola comida", () => {
    const { items } = juntarIngredientes(["a"], mapa(receta("a", "A", [ing("Huevo", 1, "unidad"), ing("huevo", 2, "unidad")])));
    expect(items[0]).toMatchObject({ cantidad: "3 unid.", comidas: 1 });
  });

  it("cuenta aparte las comidas cuya receta ya no está y ordena alfabéticamente", () => {
    const res = juntarIngredientes(["x", null, "a"], mapa(receta("a", "A", [ing("Tomate"), ing("Arroz", 60, "g")])));
    expect(res.comidasSinReceta).toBe(2);
    expect(res.items.map((i) => i.nombre)).toEqual(["Arroz", "Tomate"]);
  });
});

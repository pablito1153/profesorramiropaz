import { describe, expect, it } from "vitest";
import { filtrarRecetas, opcionesDeFiltro, TODOS } from "./filtro-recetas";

type Item = { id: string; nombre: string; orden: number };
const obj = (id: string, orden: number): Item => ({ id, nombre: id, orden });
const eti = (id: string, orden: number): Item => ({ id, nombre: id, orden });

const DESCENSO = obj("descenso", 1);
const MASA = obj("masa", 2);
const MANTENIMIENTO = obj("mantenimiento", 4);
const PROTEINA = eti("alta-proteina", 1);
const CALORIAS = eti("bajas-calorias", 2);
const FACIL = eti("facil", 4);

const receta = (nombre: string, objetivos: Item[], etiquetas: Item[]) => ({ id: nombre, nombre, objetivos, etiquetas });

const RECETAS = [
  receta("Omelette de claras", [DESCENSO, MASA], [PROTEINA, CALORIAS]),
  receta("Bowl de arroz y pollo", [MASA], [PROTEINA, FACIL]),
  receta("Ensalada tibia", [DESCENSO], [CALORIAS]),
  receta("Tostadas con palta", [MANTENIMIENTO], [FACIL]),
];

describe("opcionesDeFiltro", () => {
  it("los objetivos salen de las recetas, ordenados y sin repetir", () => {
    const { objetivos } = opcionesDeFiltro(RECETAS, TODOS);
    expect(objetivos.map((o) => o.id)).toEqual(["descenso", "masa", "mantenimiento"]);
  });

  it("sin objetivo elegido, las etiquetas son las de todas las recetas", () => {
    const { etiquetas } = opcionesDeFiltro(RECETAS, TODOS);
    expect(etiquetas.map((e) => e.id)).toEqual(["alta-proteina", "bajas-calorias", "facil"]);
  });

  it("con objetivo elegido, sólo quedan las etiquetas que tienen recetas de ese objetivo", () => {
    const { etiquetas } = opcionesDeFiltro(RECETAS, "descenso");
    expect(etiquetas.map((e) => e.id)).toEqual(["alta-proteina", "bajas-calorias"]);
  });

  it("un objetivo sin recetas no aparece", () => {
    const { objetivos } = opcionesDeFiltro(RECETAS, TODOS);
    expect(objetivos.some((o) => o.id === "suplementacion")).toBe(false);
  });
});

describe("filtrarRecetas", () => {
  const nombres = (r: { nombre: string }[]) => r.map((x) => x.nombre);

  it("sin filtros devuelve todas", () => {
    expect(nombres(filtrarRecetas(RECETAS, { objetivo: TODOS, etiqueta: TODOS, busqueda: "" }))).toHaveLength(4);
  });

  it("filtra por objetivo", () => {
    expect(nombres(filtrarRecetas(RECETAS, { objetivo: "masa", etiqueta: TODOS, busqueda: "" }))).toEqual([
      "Omelette de claras",
      "Bowl de arroz y pollo",
    ]);
  });

  it("objetivo y etiqueta se combinan", () => {
    expect(
      nombres(filtrarRecetas(RECETAS, { objetivo: "descenso", etiqueta: "bajas-calorias", busqueda: "" })),
    ).toEqual(["Omelette de claras", "Ensalada tibia"]);
    expect(nombres(filtrarRecetas(RECETAS, { objetivo: "masa", etiqueta: "facil", busqueda: "" }))).toEqual([
      "Bowl de arroz y pollo",
    ]);
  });

  it("una etiqueta que no existe para el objetivo elegido se ignora (vuelve a 'todas')", () => {
    expect(
      nombres(filtrarRecetas(RECETAS, { objetivo: "mantenimiento", etiqueta: "alta-proteina", busqueda: "" })),
    ).toEqual(["Tostadas con palta"]);
  });

  it("la búsqueda ignora mayúsculas y tildes y también mira las etiquetas", () => {
    expect(nombres(filtrarRecetas(RECETAS, { objetivo: TODOS, etiqueta: TODOS, busqueda: "ENSALADA" }))).toEqual([
      "Ensalada tibia",
    ]);
    expect(nombres(filtrarRecetas(RECETAS, { objetivo: "masa", etiqueta: TODOS, busqueda: "facil" }))).toEqual([
      "Bowl de arroz y pollo",
    ]);
  });
});

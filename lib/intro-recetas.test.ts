import { describe, expect, it } from "vitest";
import { introDeRecetas } from "./intro-recetas";

describe("introDeRecetas", () => {
  it("desayuno y merienda comparten intro, en todos los objetivos y en el listado general", () => {
    expect(introDeRecetas("desayuno", "ganar-masa-muscular")).toBe(introDeRecetas("merienda", "mantenimiento"));
    expect(introDeRecetas("desayuno")).not.toBeNull();
  });

  it("la de almuerzos va sólo en Descenso de peso", () => {
    expect(introDeRecetas("almuerzo", "descenso-de-peso")?.destacado?.titulo).toBe("RECORDÁ");
    expect(introDeRecetas("cena", "descenso-de-peso")).not.toBeNull();
    expect(introDeRecetas("almuerzo", "ganar-masa-muscular")).toBeNull();
    expect(introDeRecetas("almuerzo")).toBeNull();
  });

  it("colaciones tiene intro; una categoría desconocida, no", () => {
    expect(introDeRecetas("colacion", "mantenimiento")?.parrafos).toHaveLength(3);
    expect(introDeRecetas("otra")).toBeNull();
  });
});

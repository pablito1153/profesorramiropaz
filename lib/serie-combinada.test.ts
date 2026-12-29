import { describe, expect, it } from "vitest";
import { nombreCombinado, objetivoCombinado, renglonesDeSerie, type EjercicioDeSerie } from "./serie-combinada";

function ej(id: string, cambios: Partial<EjercicioDeSerie> = {}): EjercicioDeSerie {
  return {
    id,
    nombre: id,
    series: 3,
    repeticiones: "10",
    porLado: false,
    tipoMedida: "repeticiones",
    unidadTiempo: "segundos",
    alFallo: false,
    ...cambios,
  };
}

describe("serie combinada", () => {
  it("junta nombres y objetivos: 10 bolitas + 10 crunch", () => {
    const grupo = [ej("Bolitas"), ej("Crunch")];
    expect(nombreCombinado(grupo)).toBe("Bolitas + Crunch");
    expect(objetivoCombinado(grupo, 1)).toBe("10 + 10");
  });

  it("usa las repeticiones de esa serie cuando varían", () => {
    expect(objetivoCombinado([ej("a", { repeticiones: "12-10-8" }), ej("b", { repeticiones: "15" })], 3)).toBe("8 + 15");
  });

  it("respeta por lado, tiempo y al fallo", () => {
    const grupo = [
      ej("a", { porLado: true }),
      ej("b", { tipoMedida: "tiempo", repeticiones: "30" }),
      ej("c", { alFallo: true }),
    ];
    expect(objetivoCombinado(grupo, 1)).toBe("10 c/lado + 30s + al fallo");
  });

  it("con distinta cantidad de series, la última la hace el que tiene más", () => {
    const grupo = [ej("a", { series: 4 }), ej("b", { series: 3 })];
    expect(objetivoCombinado(grupo, 4)).toBe("10");
    expect(renglonesDeSerie(grupo, 4).map((r) => r.clave)).toEqual(["a-4"]);
  });

  it("los campos se llaman igual que los de un ejercicio suelto o un drop set", () => {
    const grupo = [ej("a"), ej("b", { bajadas: "8-6" })];
    expect(renglonesDeSerie(grupo, 2).map((r) => r.clave)).toEqual(["a-2", "b-2-b1", "b-2-b2"]);
  });
});

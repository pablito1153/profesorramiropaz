import { describe, expect, it } from "vitest";
import { descansoAlMarcar, ejercicioHecho, ejercicioQueSigue, serieQueSigue, unidadQueSigue, unidadesDe, vueltasDe } from "./recorrido-sesion";
import { SERIE_VACIA } from "./registro-serie";

const ej = (id: string, series = 3, extra: { agrupadoConAnterior?: boolean; descansoSegundos?: number | null } = {}) => ({
  id,
  series,
  agrupadoConAnterior: false,
  descansoSegundos: null as number | null,
  ...extra,
});
const hechas = (...claves: string[]) => Object.fromEntries(claves.map((c) => [c, { ...SERIE_VACIA, completa: "1" }]));

describe("unidadesDe", () => {
  it("separa ejercicios sueltos, biseries y bloques con reloj", () => {
    const unidades = unidadesDe([
      { id: "b1", modalidad: "normal", ejercicios: [ej("a"), ej("b"), ej("c", 3, { agrupadoConAnterior: true })] },
      { id: "vacio", modalidad: "normal", ejercicios: [] },
      { id: "b2", modalidad: "amrap", ejercicios: [ej("d"), ej("e")] },
    ]);
    expect(unidades.map((u) => [u.id, u.tipo, u.ejercicios.length])).toEqual([
      ["a", "series", 1],
      ["b", "series", 2],
      ["b2", "reloj", 2],
    ]);
  });
});

describe("qué sigue", () => {
  it("la primera serie sin marcar", () => {
    expect(serieQueSigue(ej("a"), hechas("a-1"))).toBe(2);
    expect(serieQueSigue(ej("a"), hechas("a-1", "a-3"))).toBe(2);
    expect(serieQueSigue(ej("a", 1), hechas("a-1"))).toBeNull();
    expect(ejercicioHecho(ej("a", 1), hechas("a-1"))).toBe(true);
  });
  it("en una biserie se alterna", () => {
    const grupo = [ej("a"), ej("b")];
    expect(ejercicioQueSigue(grupo, {})?.id).toBe("a");
    expect(ejercicioQueSigue(grupo, hechas("a-1"))?.id).toBe("b");
    expect(ejercicioQueSigue(grupo, hechas("a-1", "b-1"))?.id).toBe("a");
    expect(ejercicioQueSigue([ej("a", 1), ej("b", 1)], hechas("a-1", "b-1"))).toBeNull();
  });
  it("la próxima unidad sin terminar, y si no, la que quedó atrás", () => {
    const unidades = unidadesDe([{ id: "b1", modalidad: "normal", ejercicios: [ej("a"), ej("b"), ej("c")] }]);
    const lista = new Set(["b"]);
    expect(unidadQueSigue(unidades, "a", (u) => lista.has(u.id))?.id).toBe("c");
    expect(unidadQueSigue(unidades, "c", (u) => lista.has(u.id))?.id).toBe("a");
    expect(unidadQueSigue(unidades, "c", () => true)).toBeNull();
    expect(unidadQueSigue(unidades, null, () => false)?.id).toBe("a");
  });
});

describe("vueltasDe", () => {
  it("cuenta el grupo vuelta por vuelta y conserva la letra de cada uno", () => {
    const vueltas = vueltasDe([ej("a", 3), ej("b", 1), ej("c", 2)], hechas("a-1", "b-1", "c-1", "a-2"));
    expect(vueltas.map((v) => v.pasos.map((p) => p.letra).join(""))).toEqual(["ABC", "AC", "A"]);
    expect(vueltas.map((v) => v.hecha)).toEqual([true, false, false]);
  });
});

describe("descansoAlMarcar", () => {
  it("un ejercicio suelto descansa siempre: lo que puso el profe o 1:30", () => {
    expect(descansoAlMarcar([ej("a", 3, { descansoSegundos: 45 })], 1, hechas("a-1"))).toBe(45);
    expect(descansoAlMarcar([ej("a")], 1, hechas("a-1"))).toBe(90);
  });
  it("una biserie descansa recién al cerrar la vuelta", () => {
    const grupo = [ej("a", 3, { descansoSegundos: 120 }), ej("b", 2)];
    expect(descansoAlMarcar(grupo, 1, hechas("a-1"))).toBeNull();
    expect(descansoAlMarcar(grupo, 1, hechas("a-1", "b-1"))).toBe(120);
    expect(descansoAlMarcar(grupo, 3, hechas("a-3"))).toBe(120);
  });
});

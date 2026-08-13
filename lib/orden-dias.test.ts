import { describe, expect, it } from "vitest";
import { MAX_DIAS_POR_SEMANA, moverDiaEnLista, type DiaOrdenable } from "./orden-dias";

function dia(id: string, numeroSemana: number, numeroDia: number): DiaOrdenable {
  return { id, numeroSemana, numeroDia };
}

/** Semana 1 con tres días, semana 2 con dos. */
const dias = [
  dia("a", 1, 1),
  dia("b", 1, 2),
  dia("c", 1, 3),
  dia("d", 2, 1),
  dia("e", 2, 2),
];

/** `[id, semana, día]` de cada día, para comparar de un vistazo. */
function resumen(lista: DiaOrdenable[]) {
  return [...lista]
    .sort((x, y) => x.numeroSemana - y.numeroSemana || x.numeroDia - y.numeroDia)
    .map((d) => [d.id, d.numeroSemana, d.numeroDia]);
}

describe("moverDiaEnLista", () => {
  it("reordena dentro de la misma semana renumerando de 1 en adelante", () => {
    const resultado = moverDiaEnLista(dias, "c", 1, 0);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias)).toEqual([
      ["c", 1, 1],
      ["a", 1, 2],
      ["b", 1, 3],
      ["d", 2, 1],
      ["e", 2, 2],
    ]);
  });

  it("mueve un día a otra semana y cierra el hueco que deja en la de origen", () => {
    const resultado = moverDiaEnLista(dias, "a", 2, 1);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias)).toEqual([
      ["b", 1, 1],
      ["c", 1, 2],
      ["d", 2, 1],
      ["a", 2, 2],
      ["e", 2, 3],
    ]);
  });

  it("acepta una semana que todavía no tiene ningún día", () => {
    const resultado = moverDiaEnLista(dias, "b", 3, 0);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias)).toEqual([
      ["a", 1, 1],
      ["c", 1, 2],
      ["d", 2, 1],
      ["e", 2, 2],
      ["b", 3, 1],
    ]);
  });

  it("apoya el día al final cuando la posición se pasa del largo de la semana", () => {
    const resultado = moverDiaEnLista(dias, "d", 1, 99);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias)).toEqual([
      ["a", 1, 1],
      ["b", 1, 2],
      ["c", 1, 3],
      ["d", 1, 4],
      ["e", 2, 1],
    ]);
  });

  it("rechaza el movimiento si la semana destino ya tiene el máximo de días", () => {
    const llena = [
      ...dias,
      dia("f", 2, 3),
      dia("g", 2, 4),
      dia("h", 2, 5),
    ];
    const resultado = moverDiaEnLista(llena, "a", 2, 0);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.error).toContain(String(MAX_DIAS_POR_SEMANA));
  });

  it("deja reordenar dentro de una semana que ya está llena", () => {
    const llena = [dia("a", 1, 1), dia("b", 1, 2), dia("c", 1, 3), dia("d", 1, 4), dia("e", 1, 5)];
    const resultado = moverDiaEnLista(llena, "e", 1, 0);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias).map(([id]) => id)).toEqual(["e", "a", "b", "c", "d"]);
  });

  it("rechaza un día que no está en la lista", () => {
    const resultado = moverDiaEnLista(dias, "fantasma", 1, 0);
    expect(resultado.ok).toBe(false);
  });

  it("no toca la lista original", () => {
    const copia = structuredClone(dias);
    moverDiaEnLista(dias, "c", 2, 0);
    expect(dias).toEqual(copia);
  });

  it("deja el día donde estaba si se lo suelta en su propia posición", () => {
    const resultado = moverDiaEnLista(dias, "b", 1, 1);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resumen(resultado.dias)).toEqual(resumen(dias));
  });
});

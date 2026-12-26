import { describe, expect, it } from "vitest";
import { FRASES_DIA, fraseDelDia } from "./frases-dia";
import { EJERCICIOS, ejercicioDelDia, esEjercicio } from "./personaje";

const fechas = Array.from({ length: 600 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10));

describe.each([
  { que: "ejercicioDelDia", elegir: ejercicioDelDia as (f: string, o?: number) => string, lista: EJERCICIOS as readonly string[] },
  { que: "fraseDelDia", elegir: fraseDelDia, lista: FRASES_DIA as readonly string[] },
])("$que", ({ elegir, lista }) => {
  const dias = fechas.map((f) => elegir(f));

  it("da siempre lo mismo para la misma fecha y el mismo entrenamiento", () => {
    expect(elegir("2026-12-26", 4)).toBe(elegir("2026-12-26", 4));
  });

  it("no repite al día siguiente, haya entrenado o no", () => {
    // Si no entrenó, avanza la fecha; si entrenó, avanzan la fecha y el entrenamiento.
    expect(dias.filter((e, i) => i > 0 && e === dias[i - 1])).toEqual([]);
    expect(dias.filter((e, i) => i > 1 && e === dias[i - 2])).toEqual([]);
    expect(fechas.filter((f, i) => i > 0 && elegir(f, 1) === elegir(fechas[i - 1], 0))).toEqual([]);
  });

  it("muestra algo distinto en los tres días de una semana", () => {
    for (const f of fechas) expect(new Set([elegir(f, 0), elegir(f, 1), elegir(f, 2)]).size).toBe(3);
  });

  it("los reparte por igual y no siempre en el mismo orden", () => {
    const n = lista.length;
    for (const x of lista) expect(Math.abs(dias.filter((d) => d === x).length - fechas.length / n)).toBeLessThanOrEqual(1);
    const tandas = new Set(Array.from({ length: Math.floor(600 / n) }, (_, i) => dias.slice(i * n, i * n + n).join()));
    expect(tandas.size).toBeGreaterThan((600 / n) * 0.4);
  });
});

describe("FRASES_DIA", () => {
  it("no tiene repetidas y todas entran en letra grande", () => {
    expect(new Set(FRASES_DIA).size).toBe(FRASES_DIA.length);
    for (const frase of FRASES_DIA) {
      expect(frase.length).toBeLessThanOrEqual(22);
      for (const palabra of frase.split(" ")) expect(palabra.length).toBeLessThanOrEqual(11);
      expect(frase.toLowerCase()).not.toMatch(/\bhoy\b/);
    }
  });
});

describe("esEjercicio", () => {
  it("reconoce sólo los que existen", () => {
    expect(esEjercicio("flexiones")).toBe(true);
    expect(esEjercicio("dormir")).toBe(false);
    expect(esEjercicio(undefined)).toBe(false);
  });
});

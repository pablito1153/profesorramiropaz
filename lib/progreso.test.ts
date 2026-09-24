import { describe, expect, it } from "vitest";
import { formatearPeso, formatearVolumen, marcasPorEjercicio, mejorPeso, pesoDeFila, recordsPorSesion, resumenSesion } from "./progreso";

const serie = (numeroSerie: number, peso: number | null, repeticiones = 10) => ({ numeroSerie, peso, repeticiones });

describe("pesoDeFila", () => {
  it("vacío o inválido es null; el 0 real se respeta", () => {
    expect(pesoDeFila(null)).toBeNull();
    expect(pesoDeFila("")).toBeNull();
    expect(pesoDeFila(undefined)).toBeNull();
    expect(pesoDeFila("abc")).toBeNull();
    expect(pesoDeFila(-5)).toBeNull();
    expect(pesoDeFila(0)).toBe(0);
    expect(pesoDeFila("62.5")).toBe(62.5);
  });
});

describe("mejorPeso", () => {
  it("ignora los kilos sin cargar y los ceros", () => {
    expect(mejorPeso([serie(1, 40), serie(2, null), serie(3, 42.5)])).toBe(42.5);
    expect(mejorPeso([serie(1, null), serie(2, 0)])).toBeNull();
    expect(mejorPeso([])).toBeNull();
  });
});

describe("formatear", () => {
  it("peso con coma decimal y guion si no hay", () => {
    expect(formatearPeso(62.5)).toBe("62,5 kg");
    expect(formatearPeso(null)).toBe("—");
    expect(formatearVolumen(1250)).toMatch(/1\.250 kg/);
  });
});

describe("recordsPorSesion", () => {
  it("es récord cuando supera todo lo anterior; la primera vez no cuenta", () => {
    const records = recordsPorSesion([
      { clave: "s1", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 40)] }] },
      { clave: "s2", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 40)] }] },
      { clave: "s3", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 42.5)] }, { ejercicioId: "remo", series: [serie(1, 30)] }] },
      { clave: "s4", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 41)] }, { ejercicioId: "remo", series: [serie(1, 32)] }] },
    ]);
    expect([...records.get("s1")!]).toEqual([]);
    expect([...records.get("s2")!]).toEqual([]); // igualar no es superar
    expect([...records.get("s3")!]).toEqual(["banca"]); // remo es primera vez
    expect([...records.get("s4")!]).toEqual(["remo"]);
  });

  it("los kilos sin cargar no rompen ni cuentan", () => {
    const records = recordsPorSesion([
      { clave: "a", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 40)] }] },
      { clave: "b", ejercicios: [{ ejercicioId: "banca", series: [serie(1, null)] }] },
      { clave: "c", ejercicios: [{ ejercicioId: "banca", series: [serie(1, 45)] }] },
    ]);
    expect(records.get("b")!.size).toBe(0);
    expect(records.get("c")!.has("banca")).toBe(true);
  });
});

describe("resumenSesion", () => {
  it("cuenta series, volumen sólo con kilos cargados y en ejercicios por repeticiones, y el esfuerzo que sí marcó", () => {
    const resumen = resumenSesion(
      [
        { ejercicioId: "banca", nombre: "Press banca", rpe: 8, tipoMedida: "repeticiones", series: [serie(1, 40, 10), serie(2, 40, 8)] },
        { ejercicioId: "plancha", nombre: "Plancha", rpe: null, tipoMedida: "tiempo", series: [serie(1, 10, 45)] },
        { ejercicioId: "sentadilla", nombre: "Sentadilla", rpe: 6, tipoMedida: "repeticiones", series: [serie(1, null, 12)] },
      ],
      new Set(["banca"]),
    );
    expect(resumen).toEqual({
      series: 4,
      ejercicios: 3,
      volumenKg: 720,
      seriesConPeso: 3,
      records: ["Press banca"],
      rpePromedio: 7,
    });
  });

  it("sin esfuerzos marcados, el promedio es null (no un 5 inventado)", () => {
    const resumen = resumenSesion(
      [{ ejercicioId: "x", nombre: "X", rpe: null, tipoMedida: "repeticiones", series: [serie(1, null)] }],
      new Set(),
    );
    expect(resumen.rpePromedio).toBeNull();
    expect(resumen.volumenKg).toBe(0);
  });
});

describe("marcasPorEjercicio", () => {
  it("mejor marca, cuándo la logró y la última vez; ignora ejercicios sin kilos", () => {
    const marcas = marcasPorEjercicio([
      {
        ejercicioId: "banca",
        nombre: "Press banca",
        // Viene más reciente primero, como getHistorialEjercicios.
        sesiones: [
          { fecha: "2026-09-20", series: [serie(1, 40)] },
          { fecha: "2026-09-13", series: [serie(1, 45)] },
          { fecha: "2026-09-06", series: [serie(1, 45), serie(2, null)] },
          { fecha: "2026-08-30", series: [serie(1, null)] },
        ],
      },
      { ejercicioId: "plancha", nombre: "Plancha", sesiones: [{ fecha: "2026-09-21", series: [serie(1, null, 45)] }] },
      { ejercicioId: "remo", nombre: "Remo", sesiones: [{ fecha: "2026-09-22", series: [serie(1, 30)] }] },
    ]);
    expect(marcas).toEqual([
      { ejercicioId: "remo", nombre: "Remo", mejorPeso: 30, fechaMejor: "2026-09-22", ultimaFecha: "2026-09-22", ultimoPeso: 30, veces: 1 },
      {
        ejercicioId: "banca",
        nombre: "Press banca",
        mejorPeso: 45,
        fechaMejor: "2026-09-06",
        ultimaFecha: "2026-09-20",
        ultimoPeso: 40,
        veces: 3,
      },
    ]);
  });

  it("con dos sesiones el mismo día, la última es la más nueva", () => {
    const [marca] = marcasPorEjercicio([
      {
        ejercicioId: "sentadilla",
        nombre: "Sentadilla",
        sesiones: [
          { fecha: "2026-09-24", series: [serie(1, 45)] },
          { fecha: "2026-09-24", series: [serie(1, 40)] },
        ],
      },
    ]);
    expect(marca).toMatchObject({ mejorPeso: 45, ultimoPeso: 45, fechaMejor: "2026-09-24", veces: 2 });
  });
});

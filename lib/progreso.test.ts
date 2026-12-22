import { describe, expect, it } from "vitest";
import { buscarMarcas, formatearPeso, formatearVolumen, marcasPorEjercicio, mejorPeso, pesoDeFila, recordsPorSesion, resumenSesion, serieRecordDeHoy, type MarcaEjercicio } from "./progreso";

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
    expect(pesoDeFila("62,5")).toBe(62.5);
  });
});

describe("mejorPeso", () => {
  it("ignora los kilos sin cargar y los ceros", () => {
    expect(mejorPeso([serie(1, 40), serie(2, null), serie(3, 42.5)])).toBe(42.5);
    expect(mejorPeso([serie(1, null), serie(2, 0)])).toBeNull();
    expect(mejorPeso([])).toBeNull();
  });
});

describe("serieRecordDeHoy", () => {
  it("marca sólo la serie de más kilos cuando varias superan el récord", () => {
    expect(serieRecordDeHoy([serie(1, 100), serie(2, 120), serie(3, 302), serie(4, 200)], 23)).toBe(3);
  });

  it("si empatan en el máximo, la primera", () => {
    expect(serieRecordDeHoy([serie(1, 50), serie(2, 60), serie(3, 60)], 55)).toBe(2);
  });

  it("igualar el récord, kilos sin cargar o no tener marca anterior no es récord", () => {
    expect(serieRecordDeHoy([serie(1, 55), serie(2, null)], 55)).toBeNull();
    expect(serieRecordDeHoy([serie(1, null)], 10)).toBeNull();
    expect(serieRecordDeHoy([serie(1, 80)], null)).toBeNull();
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
      { ejercicioId: "remo", nombre: "Remo", mejorPeso: 30, fechaMejor: "2026-09-22", ultimaFecha: "2026-09-22", ultimoPeso: 30, veces: 1, mejora: 0 },
      {
        ejercicioId: "banca",
        nombre: "Press banca",
        mejorPeso: 45,
        fechaMejor: "2026-09-06",
        ultimaFecha: "2026-09-20",
        ultimoPeso: 40,
        veces: 3,
        mejora: 0,
      },
    ]);
  });

  it("la mejora es lo que subió desde la primera vez que cargó kilos", () => {
    const [marca] = marcasPorEjercicio([
      {
        ejercicioId: "banca",
        nombre: "Press banca",
        sesiones: [
          { fecha: "2026-09-20", series: [serie(1, 42.5)] },
          { fecha: "2026-09-13", series: [serie(1, 40)] },
          { fecha: "2026-09-06", series: [serie(1, null)] },
        ],
      },
    ]);
    expect(marca.mejora).toBe(2.5);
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

describe("buscarMarcas", () => {
  const marca = (nombre: string, mejorPeso: number, fechaMejor = "2026-09-20"): MarcaEjercicio => ({
    ejercicioId: nombre,
    nombre,
    mejorPeso,
    fechaMejor,
    ultimaFecha: "2026-09-28",
    ultimoPeso: mejorPeso,
    veces: 3,
  });
  const marcas = [
    marca("Press de banca", 55),
    marca("Sentadilla búlgara", 24),
    marca("Hip thrust con barra", 110),
    marca("Curl de bíceps", 12),
    marca("Sentadilla trasera con barra", 80),
    marca("Peso muerto convencional", 95),
    marca("Remo con barra", 50),
  ];
  const nombres = (lista: MarcaEjercicio[]) => lista.map((m) => m.nombre);

  it("sin búsqueda: las 5 con más kilos, de mayor a menor", () => {
    expect(nombres(buscarMarcas(marcas, ""))).toEqual([
      "Hip thrust con barra",
      "Peso muerto convencional",
      "Sentadilla trasera con barra",
      "Press de banca",
      "Remo con barra",
    ]);
  });

  it("buscando: todas las que coinciden, sin importar mayúsculas ni tildes, de mayor a menor", () => {
    expect(nombres(buscarMarcas(marcas, "sent"))).toEqual(["Sentadilla trasera con barra", "Sentadilla búlgara"]);
    expect(nombres(buscarMarcas(marcas, "  BULGARA "))).toEqual(["Sentadilla búlgara"]);
    expect(nombres(buscarMarcas(marcas, "biceps"))).toEqual(["Curl de bíceps"]);
  });

  it("varias palabras: tienen que estar todas, en cualquier orden", () => {
    expect(nombres(buscarMarcas(marcas, "barra sent"))).toEqual(["Sentadilla trasera con barra"]);
    expect(nombres(buscarMarcas(marcas, "barra"))).toEqual(["Hip thrust con barra", "Sentadilla trasera con barra", "Remo con barra"]);
  });

  it("no muestra más de 5 sólo cuando no se busca nada", () => {
    const muchas = Array.from({ length: 8 }, (_, i) => marca(`Sentadilla ${i}`, 10 + i));
    expect(buscarMarcas(muchas, "")).toHaveLength(5);
    expect(buscarMarcas(muchas, "sent")).toHaveLength(8);
  });

  it("\"Ver todos\": sin tope, todas ordenadas por kilos", () => {
    expect(buscarMarcas(marcas, "", Infinity)).toHaveLength(7);
    expect(buscarMarcas(marcas, "", Infinity).at(-1)?.nombre).toBe("Curl de bíceps");
  });

  it("empate de kilos: primero la marca más reciente", () => {
    const empate = [marca("Vieja", 60, "2026-08-01"), marca("Nueva", 60, "2026-09-01")];
    expect(nombres(buscarMarcas(empate, ""))).toEqual(["Nueva", "Vieja"]);
  });

  it("sin coincidencias: lista vacía", () => {
    expect(buscarMarcas(marcas, "dominadas")).toEqual([]);
  });
});

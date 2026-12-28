import { describe, expect, it } from "vitest";
import { SERIE_VACIA, ajustarKilos, claveDeSerie, claveRecordDeHoy, faltaCargar, kilosSugeridos, kilosSugeridosDeTodas, pesoDeLaUltimaVez, textoDeCarga, tramosDe, type EjercicioACargar } from "./registro-serie";

const EJ: EjercicioACargar = { id: "a", series: 3, tipoMedida: "repeticiones", sinPeso: false, alFallo: false, bajadas: null };
const antes = (pesos: (number | null)[]) => pesos.map((peso, i) => ({ numeroSerie: i + 1, peso, repeticiones: 10 }));
const con = (datos: Record<string, Partial<typeof SERIE_VACIA>>) =>
  Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, { ...SERIE_VACIA, ...v }]));

describe("claves y tramos", () => {
  it("usa las mismas claves que lee el guardado", () => {
    expect(claveDeSerie("a", 2)).toBe("a-2");
    expect(claveDeSerie("a", 2, 3)).toBe("a-2-b3");
    expect(tramosDe(EJ)).toEqual([null]);
    expect(tramosDe({ bajadas: "10-8-6" })).toEqual([1, 2, 3]);
  });
});

describe("pesoDeLaUltimaVez", () => {
  it("es el de la misma serie, y no inventa uno si fue sin kilos", () => {
    expect(pesoDeLaUltimaVez(antes([30, 32, null]), 2)).toBe(32);
    expect(pesoDeLaUltimaVez(antes([30, 32, null]), 3)).toBeNull();
  });
  it("con más series que la última vez, usa los últimos kilos cargados", () => {
    expect(pesoDeLaUltimaVez(antes([30, 32]), 4)).toBe(32);
  });
  it("en un drop set compara bajada con bajada", () => {
    const previas = [
      { numeroSerie: 1, bajada: 1, peso: 20, repeticiones: 10 },
      { numeroSerie: 1, bajada: 2, peso: 15, repeticiones: 8 },
    ];
    expect(pesoDeLaUltimaVez(previas, 2, 2)).toBe(15);
    expect(pesoDeLaUltimaVez(previas, 1, 3)).toBeNull();
    expect(pesoDeLaUltimaVez(antes([20]), 1, 1)).toBe(20);
  });
});

describe("kilosSugeridos", () => {
  const pedir = (numeroSerie: number, valores = {}, anteriores = antes([30, 32, 34]), delProfe: number | null = null) =>
    kilosSugeridos({ ejercicio: EJ, valores, anteriores, delProfe, numeroSerie });

  it("arranca con lo del profe y, si no, con la última vez", () => {
    expect(pedir(1)).toBe(30);
    expect(pedir(1, {}, undefined, 35)).toBe(35);
  });
  it("si viene repitiendo la última vez, sigue ese plan", () => {
    expect(pedir(2, con({ "a-1": { peso: "30" } }))).toBe(32);
  });
  it("si hoy cambió el peso, sigue con el de hoy", () => {
    expect(pedir(2, con({ "a-1": { peso: "36" } }), undefined, 35)).toBe(36);
  });
  it("sin historial ni series previas no sugiere nada", () => {
    expect(pedir(1, {}, [])).toBeNull();
    expect(pedir(1, {}, antes([0]))).toBeNull();
    expect(kilosSugeridos({ ejercicio: { ...EJ, sinPeso: true }, valores: {}, anteriores: antes([30]), numeroSerie: 1 })).toBeNull();
  });
});

describe("ajustarKilos", () => {
  it("de a 1 hasta 20 y de a 2,5 después, sin bajar de cero", () => {
    expect(ajustarKilos(16, 1)).toBe(17);
    expect(ajustarKilos(20, 1)).toBe(22.5);
    expect(ajustarKilos(22.5, -1)).toBe(20);
    expect(ajustarKilos(20, -1)).toBe(19);
    expect(ajustarKilos(0, -1)).toBe(0);
  });
});

describe("textoDeCarga", () => {
  it("dice reps y kilos, con coma", () => {
    expect(textoDeCarga(EJ, con({ "a-1": { repeticiones: "12", peso: "62.5" } }), 1)).toBe("12 × 62,5 kg");
    expect(textoDeCarga(EJ, con({ "a-1": { repeticiones: "12" } }), 1)).toBe("12 reps");
    expect(textoDeCarga(EJ, con({ "a-1": { repeticiones: "12" } }), 1, () => 16)).toBe("12 × 16 kg");
  });
  it("por tiempo y al fallo", () => {
    expect(textoDeCarga({ ...EJ, tipoMedida: "tiempo", sinPeso: true }, con({ "a-1": { minutos: "0", segundos: "40" } }), 1)).toBe("40s");
    expect(textoDeCarga({ ...EJ, alFallo: true }, con({ "a-1": {} }), 1)).toBe("Al fallo");
  });
  it("un drop set encadena sus bajadas", () => {
    const valores = con({ "a-1-b1": { repeticiones: "10", peso: "20" }, "a-1-b2": { repeticiones: "8", peso: "15" } });
    expect(textoDeCarga({ ...EJ, bajadas: "10-8" }, valores, 1)).toBe("10×20 → 8×15 kg");
    // A medio cargar no dice "kg": se leería como si las reps fueran kilos.
    expect(textoDeCarga({ ...EJ, bajadas: "10-8" }, con({ "a-1-b1": { repeticiones: "10", peso: "20" }, "a-1-b2": { repeticiones: "8" } }), 1)).toBe("10×20 → 8");
  });
});

describe("faltaCargar", () => {
  it("sólo si no hay reps ni tiempo", () => {
    expect(faltaCargar(EJ, con({ "a-1": {} }), 1)).toBe(true);
    expect(faltaCargar(EJ, con({ "a-1": { repeticiones: "8" } }), 1)).toBe(false);
    expect(faltaCargar({ ...EJ, bajadas: "8-6" }, con({ "a-1-b1": { repeticiones: "8" }, "a-1-b2": {} }), 1)).toBe(true);
  });
});

describe("claveRecordDeHoy", () => {
  it("una sola: la de más kilos, si supera la mejor marca", () => {
    const valores = con({ "a-1": { peso: "36" }, "a-2": { peso: "40" }, "a-3": { peso: "40" } });
    expect(claveRecordDeHoy(EJ, valores, 34)).toBe("a-2");
    expect(claveRecordDeHoy(EJ, valores, 40)).toBeNull();
    expect(claveRecordDeHoy(EJ, valores, null)).toBeNull();
  });
  it("en un drop set puede ser una bajada", () => {
    expect(claveRecordDeHoy({ ...EJ, bajadas: "8-6" }, con({ "a-2-b1": { peso: "22" } }), 20)).toBe("a-2-b1");
  });
});

describe("kilosSugeridosDeTodas", () => {
  it("sin historia, lo escrito en la primera llega a todas las que siguen", () => {
    expect(kilosSugeridosDeTodas({ ejercicio: EJ, valores: con({ "a-1": { peso: "40" } }), anteriores: [] })).toEqual({ "a-1": null, "a-2": 40, "a-3": 40 });
  });
  it("repitiendo la última vez, cada serie propone la suya", () => {
    expect(kilosSugeridosDeTodas({ ejercicio: EJ, valores: {}, anteriores: antes([30, 32, 34]) })).toEqual({ "a-1": 30, "a-2": 32, "a-3": 34 });
  });
  it("lo que sugiere el profe manda sobre la última vez y se arrastra", () => {
    expect(kilosSugeridosDeTodas({ ejercicio: EJ, valores: {}, anteriores: antes([30, 32, 34]), delProfe: 36 })).toEqual({ "a-1": 36, "a-2": 36, "a-3": 36 });
  });
  it("sin nada de dónde partir no propone, y en un drop set va bajada con bajada", () => {
    expect(kilosSugeridosDeTodas({ ejercicio: EJ, valores: {}, anteriores: [] })).toEqual({ "a-1": null, "a-2": null, "a-3": null });
    const drop = { ...EJ, series: 2, bajadas: "10-8" };
    expect(kilosSugeridosDeTodas({ ejercicio: drop, valores: con({ "a-1-b1": { peso: "20" }, "a-1-b2": { peso: "15" } }), anteriores: [] })).toMatchObject({ "a-2-b1": 20, "a-2-b2": 15 });
  });
});

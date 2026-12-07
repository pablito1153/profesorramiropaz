import { describe, expect, it } from "vitest";
import type { BloquePlanificado } from "@/lib/rutinas";
import { guardadosPosterioresA, recordarGuardado } from "./guardados-recientes";

const bloque = (nombre: string): BloquePlanificado[] => [
  { id: nombre, nombre, orden: 1, modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios: [] },
];

describe("guardadosPosterioresA", () => {
  it("una página generada antes del guardado lo toma; una generada después no", () => {
    recordarGuardado("dia-a", bloque("A"), 1_000);
    expect(guardadosPosterioresA(999)).toEqual({ "dia-a": bloque("A") });
    expect(guardadosPosterioresA(1_000)).toEqual({});
    expect(guardadosPosterioresA(1_500)).toEqual({});
  });

  it("el último guardado de un día reemplaza al anterior", () => {
    recordarGuardado("dia-b", bloque("viejo"), 2_000);
    recordarGuardado("dia-b", bloque("nuevo"), 3_000);
    expect(guardadosPosterioresA(2_500)["dia-b"]).toEqual(bloque("nuevo"));
  });
});

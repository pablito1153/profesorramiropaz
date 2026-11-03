import { describe, expect, it } from "vitest";
import { resumirAhorros, validarAhorro } from "./finanzas";

describe("validarAhorro", () => {
  it("acepta un entero, con o sin signo pesos y puntos de miles", () => {
    expect(validarAhorro({ monto: "200000", nota: "" })).toEqual({ ok: true, data: { monto: 200000, nota: null } });
    expect(validarAhorro({ monto: "$ 1.250.000", nota: "" })).toEqual({ ok: true, data: { monto: 1250000, nota: null } });
  });

  it("acepta negativos: un mes en que faltó plata también se anota", () => {
    expect(validarAhorro({ monto: "-50000", nota: "" })).toEqual({ ok: true, data: { monto: -50000, nota: null } });
  });

  it("acepta cero", () => {
    expect(validarAhorro({ monto: "0", nota: "" })).toEqual({ ok: true, data: { monto: 0, nota: null } });
  });

  it("rechaza vacío, decimales y texto", () => {
    expect(validarAhorro({ monto: "", nota: "" }).ok).toBe(false);
    expect(validarAhorro({ monto: "12,5", nota: "" }).ok).toBe(false);
    expect(validarAhorro({ monto: "mucho", nota: "" }).ok).toBe(false);
  });

  it("recorta la nota y la limita a 120 caracteres", () => {
    const res = validarAhorro({ monto: "1", nota: "  Pagué el seguro  " });
    expect(res.ok && res.data.nota).toBe("Pagué el seguro");
    expect(validarAhorro({ monto: "1", nota: "x".repeat(121) }).ok).toBe(false);
  });
});

describe("resumirAhorros", () => {
  it("sin meses anotados no inventa promedio ni mejor mes", () => {
    expect(resumirAhorros([])).toEqual({ total: 0, meses: 0, promedio: null, mejor: null });
  });

  it("suma todo (negativos incluidos), promedia y marca el mejor mes", () => {
    const res = resumirAhorros([
      { mes: "2026-10", monto: 200000, nota: null },
      { mes: "2026-09", monto: -50000, nota: null },
      { mes: "2026-08", monto: 100001, nota: null },
    ]);
    expect(res.total).toBe(250001);
    expect(res.meses).toBe(3);
    expect(res.promedio).toBe(83334);
    expect(res.mejor?.mes).toBe("2026-10");
  });
});

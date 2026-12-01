import { describe, expect, it } from "vitest";
import { formatearUsd, parsearDecimal, pesosDeCompra, resumirInversionUsd, validarCompraUsd } from "./finanzas-dolares";
import { mesInicialAhorro } from "./fecha";
import { esModalidad } from "./finanzas-modalidad";

describe("parsearDecimal", () => {
  it("entiende coma decimal con puntos de miles", () => {
    expect(parsearDecimal("1.250,50")).toBe(1250.5);
    expect(parsearDecimal("1250,5")).toBe(1250.5);
  });

  it("entiende punto decimal", () => {
    expect(parsearDecimal("1250.5")).toBe(1250.5);
    expect(parsearDecimal("100.25")).toBe(100.25);
  });

  it("un punto con tres dígitos después es de miles", () => {
    expect(parsearDecimal("1.250")).toBe(1250);
    expect(parsearDecimal("1.250.000")).toBe(1250000);
  });

  it("ignora $, espacios y USD", () => {
    expect(parsearDecimal("$ 1.450")).toBe(1450);
    expect(parsearDecimal("200 USD")).toBe(200);
  });

  it("rechaza vacío y texto", () => {
    expect(parsearDecimal("")).toBeNull();
    expect(parsearDecimal("mucho")).toBeNull();
    expect(parsearDecimal("12,3,4")).toBeNull();
  });
});

describe("validarCompraUsd", () => {
  const ok = { usd: "100", cotizacion: "1450", fecha: "2026-12-01", nota: "" };

  it("acepta una compra válida", () => {
    expect(validarCompraUsd(ok)).toEqual({ ok: true, data: { usd: 100, cotizacion: 1450, fecha: "2026-12-01", nota: null } });
  });

  it("redondea a dos decimales y recorta la nota", () => {
    const res = validarCompraUsd({ ...ok, usd: "10,555", cotizacion: "1450,129", nota: "  ahorro  " });
    expect(res.ok && res.data).toEqual({ usd: 10.56, cotizacion: 1450.13, fecha: "2026-12-01", nota: "ahorro" });
  });

  it("rechaza dólares o cotización en 0, vacíos o negativos", () => {
    expect(validarCompraUsd({ ...ok, usd: "0" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, usd: "" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, usd: "-5" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, cotizacion: "0" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, cotizacion: "" }).ok).toBe(false);
  });

  it("rechaza fecha mala y nota larga", () => {
    expect(validarCompraUsd({ ...ok, fecha: "" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, fecha: "01/12/2026" }).ok).toBe(false);
    expect(validarCompraUsd({ ...ok, nota: "x".repeat(121) }).ok).toBe(false);
  });
});

describe("resumirInversionUsd", () => {
  const compras = [
    { usd: 100, cotizacion: 1000, fecha: "2026-10-01" },
    { usd: 300, cotizacion: 1200, fecha: "2026-11-01" },
  ];

  it("suma dólares y pesos invertidos y promedia ponderando por dólares", () => {
    const r = resumirInversionUsd(compras, null);
    expect(r.totalUsd).toBe(400);
    expect(r.invertidoPesos).toBe(460000);
    expect(r.cotizacionPromedio).toBe(1150);
    expect(r.valorHoyPesos).toBeNull();
    expect(r.resultadoPesos).toBeNull();
  });

  it("con la cotización de hoy calcula ganancia y porcentaje", () => {
    const r = resumirInversionUsd(compras, 1300);
    expect(r.valorHoyPesos).toBe(520000);
    expect(r.resultadoPesos).toBe(60000);
    expect(r.resultadoPorcentaje).toBe(13);
  });

  it("si el dólar bajó, el resultado es negativo", () => {
    expect(resumirInversionUsd(compras, 1000).resultadoPesos).toBe(-60000);
  });

  it("sin compras no inventa promedio ni porcentaje", () => {
    const r = resumirInversionUsd([], 1300);
    expect(r).toMatchObject({ compras: 0, totalUsd: 0, invertidoPesos: 0, cotizacionPromedio: null, resultadoPorcentaje: null });
  });

  it("una cotización de 0 se trata como no escrita", () => {
    expect(resumirInversionUsd(compras, 0).valorHoyPesos).toBeNull();
  });
});

describe("pesosDeCompra y formatearUsd", () => {
  it("multiplica y redondea a pesos enteros", () => {
    expect(pesosDeCompra({ usd: 10.5, cotizacion: 1450.5 })).toBe(15230);
  });

  it("formatea con coma decimal", () => {
    expect(formatearUsd(1250.5)).toBe("US$1.250,5");
  });
});

describe("esModalidad", () => {
  it("sólo presencial y online", () => {
    expect(esModalidad("presencial")).toBe(true);
    expect(esModalidad("online")).toBe(true);
    expect(esModalidad("hibrido")).toBe(false);
    expect(esModalidad("")).toBe(false);
  });
});

describe("mesInicialAhorro", () => {
  it("el 1 de diciembre abre en noviembre", () => {
    expect(mesInicialAhorro(new Date(2026, 11, 1))).toEqual({ anio: 2026, mes: 11 });
  });

  it("hasta el día 5 sigue en el mes anterior; desde el 6, en el actual", () => {
    expect(mesInicialAhorro(new Date(2026, 11, 5))).toEqual({ anio: 2026, mes: 11 });
    expect(mesInicialAhorro(new Date(2026, 11, 6))).toEqual({ anio: 2026, mes: 12 });
  });

  it("el 2 de enero abre en diciembre del año anterior", () => {
    expect(mesInicialAhorro(new Date(2027, 0, 2))).toEqual({ anio: 2026, mes: 12 });
  });
});

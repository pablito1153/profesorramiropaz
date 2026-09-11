import { describe, expect, it } from "vitest";
import { calcularAjusteMensualidad, calcularResumen, claveMesFinanzas } from "./finanzas";

describe("claveMesFinanzas", () => {
  it("extrae el mes calendario de una fecha", () => {
    expect(claveMesFinanzas("2026-09-01")).toBe("2026-09");
    expect(claveMesFinanzas("2026-09-30")).toBe("2026-09");
  });
});

describe("calcularResumen", () => {
  it("suma solo las mensualidades pagadas, no las pendientes", () => {
    const resumen = calcularResumen(
      [
        { monto: 30000, estadoPago: "pagado" },
        { monto: 25000, estadoPago: "pagado" },
        { monto: 30000, estadoPago: "pendiente" },
      ],
      [],
      3,
    );
    expect(resumen.mensualidades).toBe(55000);
  });

  it("cuenta pagados y pendientes sobre el total de alumnos regulares, no solo sobre las filas existentes", () => {
    // 3 alumnos regulares, pero solo hay 1 fila de mensualidad (pagada): los
    // otros 2 todavía no tienen fila y deben contar como pendientes.
    const resumen = calcularResumen([{ monto: 30000, estadoPago: "pagado" }], [], 3);
    expect(resumen.pagados).toBe(1);
    expect(resumen.pendientes).toBe(2);
    expect(resumen.alumnosRegulares).toBe(3);
  });

  it("una mensualidad con monto null no rompe la suma", () => {
    const resumen = calcularResumen([{ monto: null, estadoPago: "pagado" }], [], 1);
    expect(resumen.mensualidades).toBe(0);
    expect(resumen.pagados).toBe(1);
  });

  it("suma antropometrías y otros por separado, y cuenta antropometrías realizadas", () => {
    const resumen = calcularResumen(
      [],
      [
        { concepto: "antropometria", monto: 80000, cantidad: 4 },
        { concepto: "antropometria", monto: 40000, cantidad: 2 },
        { concepto: "otro", monto: 20000, cantidad: null },
      ],
      0,
    );
    expect(resumen.antropometrias).toBe(120000);
    expect(resumen.antropometriasRealizadas).toBe(6);
    expect(resumen.otros).toBe(20000);
  });

  it("el total de ingresos suma los tres conceptos", () => {
    const resumen = calcularResumen(
      [{ monto: 30000, estadoPago: "pagado" }],
      [
        { concepto: "antropometria", monto: 80000, cantidad: 4 },
        { concepto: "otro", monto: 20000, cantidad: null },
      ],
      1,
    );
    expect(resumen.ingresosTotales).toBe(130000);
  });
});

describe("calcularAjusteMensualidad", () => {
  it("no hace nada si el inicio del período no cambió", () => {
    expect(calcularAjusteMensualidad("2026-09-01", "2026-09-01")).toEqual({ accion: "sin-cambio" });
  });

  it("mueve la mensualidad si el inicio cambió", () => {
    expect(calcularAjusteMensualidad("2026-09-01", "2026-09-05")).toEqual({
      accion: "mover",
      nuevoPeriodoInicio: "2026-09-05",
    });
  });

  it("borra la mensualidad si el período se limpia por completo", () => {
    expect(calcularAjusteMensualidad("2026-09-01", null)).toEqual({ accion: "borrar" });
  });

  it("no hace nada si nunca hubo período (ambos null)", () => {
    expect(calcularAjusteMensualidad(null, null)).toEqual({ accion: "sin-cambio" });
  });
});

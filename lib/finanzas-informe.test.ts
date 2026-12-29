import { describe, expect, it } from "vitest";
import { calcularMovimientosPorMes, type CobroCalculo, type GastoCalculo } from "./finanzas";
import { armarInformes } from "./finanzas-informe";

const PROPIAS = [{ id: "c1", nombre: "Ocio", archivada: false }];
const CLAVES = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];

function informes(cobros: CobroCalculo[], gastos: (GastoCalculo & { fecha: string })[]) {
  return armarInformes(calcularMovimientosPorMes(cobros, [], gastos, CLAVES), "2026-12", PROPIAS);
}

describe("armarInformes", () => {
  it("va del mes más nuevo al más viejo y saltea los anteriores al primer movimiento", () => {
    const r = informes([{ monto: 100, fechaPago: "2026-10-05" }], []);
    expect(r.map((i) => i.mes)).toEqual([12, 11, 10]);
    expect(r.map((i) => i.enCurso)).toEqual([true, false, false]);
  });

  it("sin ningún movimiento no hay informes", () => {
    expect(informes([], [])).toEqual([]);
  });

  it("reparte lo que entró y lo que salió, con el nombre de las categorías propias", () => {
    const [diciembre] = informes(
      [
        { monto: 600, fechaPago: "2026-12-01", modalidad: "online" },
        { monto: 300, fechaPago: "2026-12-02", modalidad: "presencial" },
        { monto: 100, fechaPago: "2026-12-03" },
      ],
      [
        { categoria: "c1", monto: 150, fecha: "2026-12-04" },
        { categoria: "otros", monto: 50, fecha: "2026-12-05" },
      ],
    );
    expect(diciembre).toMatchObject({ entro: 1000, salio: 200, quedo: 800, sinModalidad: 100, enOtros: 50 });
    expect(diciembre.ingresos.map((x) => [x.etiqueta, x.porcentaje])).toEqual([
      ["Online", 60],
      ["Presencial", 30],
      ["Cuotas sin marcar", 10],
    ]);
    expect(diciembre.gastos.map((x) => [x.etiqueta, x.monto])).toEqual([
      ["Ocio", 150],
      ["Otros", 50],
    ]);
  });

  it("compara con el mes anterior sólo cuando el porcentaje dice algo", () => {
    const cobros = [
      { monto: 1000, fechaPago: "2026-09-01" },
      { monto: 1000, fechaPago: "2026-10-01" },
      { monto: 1300, fechaPago: "2026-11-01" },
      { monto: 500, fechaPago: "2026-12-01" },
    ];
    const gastos = [
      { categoria: "auto", monto: 200, fecha: "2026-10-02" },
      { categoria: "auto", monto: 300, fecha: "2026-11-02" },
    ];
    const [diciembre, noviembre, octubre, septiembre] = informes(cobros, gastos);
    expect(diciembre.variacion).toBeNull(); // en curso
    expect(noviembre.variacion).toBe(25); // 800 → 1000
    expect(octubre.variacion).toBeNull(); // en septiembre no se cargaron gastos
    expect(septiembre.variacion).toBeNull(); // es el primero
  });
});

import type { ResumenNumeros } from "./finanzas";
import { etiquetaCategoriaGasto, type CategoriaPropia } from "./finanzas-gastos";

/** Módulo puro: arma lo que dice el informe de cada mes a partir de sus números. */

export type RenglonInforme = { clave: string; etiqueta: string; monto: number; porcentaje: number };

export type InformeMes = {
  anio: number;
  mes: number;
  /** Es el mes de hoy: los números todavía se mueven. */
  enCurso: boolean;
  entro: number;
  salio: number;
  quedo: number;
  ingresos: RenglonInforme[];
  gastos: RenglonInforme[];
  /** Cobrado en cuotas que no están marcadas presencial ni online. */
  sinModalidad: number;
  /** Gastado en "Otros": no dice en qué se fue. */
  enOtros: number;
  /** Cuánto cambió lo que quedó contra el mes anterior, en %. Null si no son comparables. */
  variacion: number | null;
};

/**
 * Sólo compara meses cerrados y cargados igual: si en uno de los dos no se
 * anotaron gastos, o si quedó en cero o en contra, el porcentaje engaña.
 */
function calcularVariacion(actual: ResumenNumeros, anterior: ResumenNumeros | null): number | null {
  if (!anterior || anterior.gananciaNeta <= 0 || actual.gananciaNeta <= 0) return null;
  if ((anterior.gastadoTotal === 0) !== (actual.gastadoTotal === 0)) return null;
  return Math.round(((actual.gananciaNeta - anterior.gananciaNeta) / anterior.gananciaNeta) * 100);
}

function renglones(filas: { clave: string; etiqueta: string; monto: number }[], total: number): RenglonInforme[] {
  return filas
    .filter((f) => f.monto > 0)
    .map((f) => ({ ...f, porcentaje: Math.round((f.monto / total) * 100) }));
}

/**
 * Los informes de varios meses, del más nuevo al más viejo. `meses` llega del
 * más viejo al más nuevo; los del principio sin ningún movimiento (de antes de
 * usar Finanzas) no aparecen.
 */
export function armarInformes(
  meses: { clave: string; numeros: ResumenNumeros }[],
  claveActual: string,
  propias: CategoriaPropia[],
): InformeMes[] {
  const primero = meses.findIndex(({ numeros }) => numeros.cobradoTotal > 0 || numeros.gastadoTotal > 0);
  if (primero === -1) return [];
  const usados = meses.slice(primero);

  return usados
    .map(({ clave, numeros }, i) => {
      const [anio, mes] = clave.split("-").map(Number);
      const enCurso = clave === claveActual;
      return {
        anio,
        mes,
        enCurso,
        entro: numeros.cobradoTotal,
        salio: numeros.gastadoTotal,
        quedo: numeros.gananciaNeta,
        ingresos: renglones(
          [
            { clave: "online", etiqueta: "Online", monto: numeros.cobradoOnline },
            { clave: "presencial", etiqueta: "Presencial", monto: numeros.cobradoPresencial },
            { clave: "sin-marcar", etiqueta: "Cuotas sin marcar", monto: numeros.cobradoSinModalidad },
            { clave: "antropometrias", etiqueta: "Antropometrías", monto: numeros.cobradoAntropometrias },
            { clave: "otros", etiqueta: "Otros ingresos", monto: numeros.cobradoOtros },
          ],
          numeros.cobradoTotal,
        ),
        gastos: renglones(
          numeros.gastosPorCategoria.map((g) => ({
            clave: g.categoria,
            etiqueta: etiquetaCategoriaGasto(g.categoria, propias),
            monto: g.monto,
          })),
          numeros.gastadoTotal,
        ),
        sinModalidad: numeros.cobradoSinModalidad,
        enOtros: numeros.gastosPorCategoria.find((g) => g.categoria === "otros")?.monto ?? 0,
        variacion: enCurso ? null : calcularVariacion(numeros, i > 0 ? usados[i - 1].numeros : null),
      };
    })
    .reverse();
}

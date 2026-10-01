import { TrendingUp } from "lucide-react";
import type { PuntoFinanciero, ResumenFinanciero } from "@/lib/finanzas";
import { MESES } from "@/lib/fecha";
import { etiquetaCategoriaGasto } from "@/lib/finanzas-gastos";
import { formatearPesos } from "@/lib/formato";
import { NavegacionMes } from "./NavegacionMes";

function Tarjeta({
  etiqueta,
  valor,
  detalle,
  negativo = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  /** El valor es una pérdida: va en rojo. */
  negativo?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</span>
      <span className={`font-display text-2xl ${negativo ? "text-danger" : "text-ink"}`}>{valor}</span>
      {detalle && <span className="text-xs text-muted">{detalle}</span>}
    </div>
  );
}

function Grupo({
  titulo,
  descripcion,
  children,
  tres = false,
}: {
  titulo: string;
  descripcion: string;
  children: React.ReactNode;
  /** Tres tarjetas en vez de cuatro en pantallas anchas. */
  tres?: boolean;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-bold text-ink">{titulo}</h2>
        <p className="text-xs text-muted">{descripcion}</p>
      </div>
      <div className={`grid grid-cols-2 gap-3 ${tres ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>{children}</div>
    </section>
  );
}

/**
 * Barra de tendencia mensual, mismo patrón visual que `BarraMensual` de
 * Estadísticas (barras CSS puras, sin librería de gráficos): cada columna es
 * un `div` con altura en porcentaje relativo al máximo de la serie.
 */
function BarraTendencia({
  titulo,
  puntos,
  formatearValor,
}: {
  titulo: string;
  puntos: { mes: string; valor: number }[];
  formatearValor: (n: number) => string;
}) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <TrendingUp className="h-5 w-5 text-blue-light" />
        {titulo}
      </h2>
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {puntos.map((p, i) => (
          <div key={`${p.mes}-${i}`} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[0.65rem] font-bold text-body sm:text-xs">{formatearValor(p.valor)}</span>
            <div className="flex h-24 w-full items-end">
              <div
                className="chart-bar-enter w-full rounded-t-md bg-blue"
                style={{
                  height: `${Math.max((p.valor / max) * 100, p.valor > 0 ? 6 : 2)}%`,
                  animationDelay: `${i * 45}ms`,
                }}
              />
            </div>
            <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">{p.mes}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Reparto de lo cobrado en el mes por concepto: una barra apilada con un
 * segmento por concepto, usando variantes de opacidad del mismo azul del panel
 * (sin agregar colores nuevos a la paleta).
 */
function DesgloseDelMes({ resumen }: { resumen: ResumenFinanciero }) {
  const conceptos = [
    { etiqueta: "Cuotas", valor: resumen.cobradoCuotas, clase: "bg-blue" },
    { etiqueta: "Antropometrías", valor: resumen.cobradoAntropometrias, clase: "bg-blue/70" },
    { etiqueta: "Otros ingresos", valor: resumen.cobradoOtros, clase: "bg-blue/40" },
  ];
  const total = resumen.cobradoTotal;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="text-lg font-bold text-ink">Cobrado por concepto</h2>
      {total === 0 ? (
        <p className="text-sm text-muted">Todavía no se cobró nada este mes.</p>
      ) : (
        <>
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-surface-high">
            {conceptos.map((c, indice) => (
              <div
                key={c.etiqueta}
                className={`chart-progress-enter h-full ${c.clase}`}
                style={{ width: `${(c.valor / total) * 100}%`, animationDelay: `${indice * 55}ms` }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {conceptos.map((c) => (
              <li key={c.etiqueta} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-body">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.clase}`} />
                  {c.etiqueta}
                </span>
                <span className="font-bold text-ink">{formatearPesos(c.valor)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Reparto de lo gastado en el mes por categoría: barra apilada con variantes de
 * opacidad del mismo azul (sin colores nuevos), de la categoría con más gasto a
 * la que menos; el listado con montos es lo que las distingue.
 */
const TONOS_GASTO = ["bg-blue", "bg-blue/80", "bg-blue/65", "bg-blue/50", "bg-blue/40", "bg-blue/30", "bg-blue/20"];

function DesgloseGastos({ resumen }: { resumen: ResumenFinanciero }) {
  const total = resumen.gastadoTotal;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="text-lg font-bold text-ink">Gastado por categoría</h2>
      {total === 0 ? (
        <p className="text-sm text-muted">Todavía no registraste gastos este mes.</p>
      ) : (
        <>
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-surface-high">
            {resumen.gastosPorCategoria.map((c, indice) => (
              <div
                key={c.categoria}
                className={`chart-progress-enter h-full ${TONOS_GASTO[indice % TONOS_GASTO.length]}`}
                style={{ width: `${(c.monto / total) * 100}%`, animationDelay: `${indice * 55}ms` }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {resumen.gastosPorCategoria.map((c, indice) => (
              <li key={c.categoria} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-body">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONOS_GASTO[indice % TONOS_GASTO.length]}`} />
                  {etiquetaCategoriaGasto(c.categoria)}
                </span>
                <span className="font-bold text-ink">{formatearPesos(c.monto)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Cuántas de las cuotas de los períodos que arrancan este mes ya se cobraron. */
function ProgresoCuotas({ resumen }: { resumen: ResumenFinanciero }) {
  const porcentaje = resumen.cuotasDelMes === 0 ? 0 : (resumen.cuotasPagadas / resumen.cuotasDelMes) * 100;

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Cuotas del mes cobradas</h2>
        <span className="font-display text-xl text-ink">
          {resumen.cuotasPagadas} / {resumen.cuotasDelMes}
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-high">
        <div className="chart-progress-enter h-full rounded-full bg-blue" style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="text-xs text-muted">
        {resumen.cuotasDelMes === 0
          ? "No arrancó ningún período con cuota este mes."
          : resumen.cuotasPendientes === 0
            ? "Todas las cuotas del mes están cobradas."
            : `${resumen.cuotasPendientes} ${resumen.cuotasPendientes === 1 ? "cuota pendiente" : "cuotas pendientes"}${
                resumen.cuotasSinMonto > 0 ? ` (${resumen.cuotasSinMonto} sin monto cargado)` : ""
              }.`}
      </p>
    </section>
  );
}

export function ResumenMensual({ resumen, historial }: { resumen: ResumenFinanciero; historial: PuntoFinanciero[] }) {
  const nombreMes = MESES[resumen.mes - 1].toLowerCase();

  return (
    <div className="flex flex-col gap-8">
      <NavegacionMes ruta="/admin/finanzas" anio={resumen.anio} mes={resumen.mes} />

      <Grupo
        titulo={`Cobrado en ${nombreMes}`}
        descripcion="La plata que entró este mes: cuotas por la fecha en que se pagaron, más antropometrías y otros ingresos."
      >
        <Tarjeta etiqueta="Total cobrado" valor={formatearPesos(resumen.cobradoTotal)} />
        <Tarjeta etiqueta="Cuotas" valor={formatearPesos(resumen.cobradoCuotas)} />
        <Tarjeta
          etiqueta="Antropometrías"
          valor={formatearPesos(resumen.cobradoAntropometrias)}
          detalle={`${resumen.antropometriasRealizadas} realizadas`}
        />
        <Tarjeta etiqueta="Otros ingresos" valor={formatearPesos(resumen.cobradoOtros)} />
      </Grupo>

      <Grupo
        titulo={`Gastos y ganancia de ${nombreMes}`}
        descripcion="Lo cobrado menos lo gastado en el mes, cada gasto por su fecha. Si se gastó más de lo cobrado, la ganancia queda en rojo."
        tres
      >
        <Tarjeta etiqueta="Total gastado" valor={formatearPesos(resumen.gastadoTotal)} />
        <Tarjeta
          etiqueta="Ganancia neta"
          valor={formatearPesos(resumen.gananciaNeta)}
          negativo={resumen.gananciaNeta < 0}
          detalle={`${formatearPesos(resumen.cobradoTotal)} cobrado`}
        />
        <Tarjeta
          etiqueta="Mayor gasto"
          valor={resumen.mayorGasto ? formatearPesos(resumen.mayorGasto.monto) : "—"}
          detalle={resumen.mayorGasto ? etiquetaCategoriaGasto(resumen.mayorGasto.categoria) : "Sin gastos este mes"}
        />
      </Grupo>

      <DesgloseGastos resumen={resumen} />

      <Grupo
        titulo={`Cuotas de períodos que arrancan en ${nombreMes}`}
        descripcion="Una cuota por período, dure lo que dure. Se cuentan por el inicio del período, se hayan cobrado cuando se hayan cobrado."
      >
        <Tarjeta etiqueta="Cuotas del mes" valor={String(resumen.cuotasDelMes)} />
        <Tarjeta etiqueta="Pagadas" valor={String(resumen.cuotasPagadas)} />
        <Tarjeta
          etiqueta="Pendientes"
          valor={String(resumen.cuotasPendientes)}
          detalle={resumen.montoPendienteDelMes > 0 ? `${formatearPesos(resumen.montoPendienteDelMes)} por cobrar` : undefined}
        />
        <Tarjeta
          etiqueta="De meses anteriores"
          valor={String(resumen.pendientesAnteriores)}
          detalle={
            resumen.pendientesAnteriores > 0
              ? `${formatearPesos(resumen.montoPendientesAnteriores)} sin cobrar`
              : "Sin deudas anteriores"
          }
        />
      </Grupo>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ProgresoCuotas resumen={resumen} />
        <DesgloseDelMes resumen={resumen} />
      </div>

      <p className="text-sm text-muted">
        Hoy tenés <strong className="text-ink">{resumen.alumnosActivos}</strong>{" "}
        {resumen.alumnosActivos === 1 ? "alumno activo" : "alumnos activos"} a tu cargo.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarraTendencia
          titulo="Cobrado por mes"
          puntos={historial.map((p) => ({ mes: p.mes, valor: p.cobradoTotal }))}
          formatearValor={(n) => formatearPesos(n)}
        />
        <BarraTendencia
          titulo="Gastado por mes"
          puntos={historial.map((p) => ({ mes: p.mes, valor: p.gastadoTotal }))}
          formatearValor={(n) => formatearPesos(n)}
        />
        <BarraTendencia
          titulo="Antropometrías realizadas por mes"
          puntos={historial.map((p) => ({ mes: p.mes, valor: p.antropometriasRealizadas }))}
          formatearValor={(n) => String(n)}
        />
      </div>

    </div>
  );
}

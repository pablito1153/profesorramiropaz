import Link from "next/link";
import { ClipboardList, PlusCircle, ReceiptText, TrendingUp } from "lucide-react";
import type { PuntoFinanciero, ResumenFinanciero } from "@/lib/finanzas";
import { MESES } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { NavegacionMes } from "./NavegacionMes";

function Tarjeta({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</span>
      <span className="font-display text-2xl text-ink">{valor}</span>
      {detalle && <span className="text-xs text-muted">{detalle}</span>}
    </div>
  );
}

function Grupo({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-bold text-ink">{titulo}</h2>
        <p className="text-xs text-muted">{descripcion}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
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
  const claveMesUrl = `${resumen.anio}-${String(resumen.mes).padStart(2, "0")}`;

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
          titulo="Antropometrías realizadas por mes"
          puntos={historial.map((p) => ({ mes: p.mes, valor: p.antropometriasRealizadas }))}
          formatearValor={(n) => String(n)}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={`/admin/finanzas/pagos?mes=${claveMesUrl}`}
          className="flex items-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ClipboardList className="h-4 w-4" />
          Estado de pagos
        </Link>
        <Link
          href={`/admin/finanzas/ingresos?mes=${claveMesUrl}`}
          className="flex items-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ReceiptText className="h-4 w-4" />
          Ingresos extra
        </Link>
        <Link
          href="/admin/finanzas/registrar"
          className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink"
        >
          <PlusCircle className="h-4 w-4" />
          Registrar ingreso
        </Link>
      </div>
    </div>
  );
}

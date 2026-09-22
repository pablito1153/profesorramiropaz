"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardList, PlusCircle, TrendingUp } from "lucide-react";
import type { PuntoFinanciero, ResumenFinanciero } from "@/lib/finanzas";
import { MESES } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";

function mesAdyacente(anio: number, mes: number, delta: 1 | -1): string {
  const fecha = new Date(anio, mes - 1 + delta, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`;
}

function Tarjeta({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</span>
      <span className="font-display text-2xl text-ink">{valor}</span>
    </div>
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
 * Reparto del mes actual por concepto: una barra apilada con un segmento por
 * concepto, usando variantes de opacidad del mismo azul del panel (sin
 * agregar colores nuevos a la paleta).
 */
function DesgloseDelMes({ resumen }: { resumen: ResumenFinanciero }) {
  const conceptos = [
    { etiqueta: "Mensualidades", valor: resumen.mensualidades, clase: "bg-blue" },
    { etiqueta: "Antropometrías", valor: resumen.antropometrias, clase: "bg-blue/70" },
    { etiqueta: "Otros ingresos", valor: resumen.otros, clase: "bg-blue/40" },
  ];
  const total = resumen.ingresosTotales;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="text-lg font-bold text-ink">Reparto del mes por concepto</h2>
      {total === 0 ? (
        <p className="text-sm text-muted">Todavía no hay ingresos cargados este mes.</p>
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

/** Barra de progreso pagado/pendiente, en vez de solo el texto "18 / 22". */
function ProgresoPagos({ resumen }: { resumen: ResumenFinanciero }) {
  const porcentaje = resumen.alumnosRegulares === 0 ? 0 : (resumen.pagados / resumen.alumnosRegulares) * 100;

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Progreso de pagos</h2>
        <span className="font-display text-xl text-ink">
          {resumen.pagados} / {resumen.alumnosRegulares}
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-high">
        <div className="chart-progress-enter h-full rounded-full bg-blue" style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="text-xs text-muted">
        {resumen.pendientes === 0
          ? "Todos los alumnos regulares están al día."
          : `${resumen.pendientes} ${resumen.pendientes === 1 ? "alumno" : "alumnos"} pendiente${resumen.pendientes === 1 ? "" : "s"} de pago.`}
      </p>
    </section>
  );
}

export function ResumenMensual({
  resumen,
  historial,
}: {
  resumen: ResumenFinanciero;
  historial: PuntoFinanciero[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={`/admin/finanzas?mes=${mesAdyacente(resumen.anio, resumen.mes, -1)}`}
          aria-label="Mes anterior"
          className="rounded-full border border-surface-high p-2 text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <h2 className="font-display text-xl uppercase text-ink">
          {MESES[resumen.mes - 1]} {resumen.anio}
        </h2>
        <Link
          href={`/admin/finanzas?mes=${mesAdyacente(resumen.anio, resumen.mes, 1)}`}
          aria-label="Mes siguiente"
          className="rounded-full border border-surface-high p-2 text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Tarjeta etiqueta="Ingresos" valor={formatearPesos(resumen.ingresosTotales)} />
        <Tarjeta etiqueta="Mensualidades" valor={formatearPesos(resumen.mensualidades)} />
        <Tarjeta etiqueta="Antropometrías" valor={formatearPesos(resumen.antropometrias)} />
        <Tarjeta etiqueta="Otros ingresos" valor={formatearPesos(resumen.otros)} />
        <Tarjeta etiqueta="Alumnos regulares" valor={String(resumen.alumnosRegulares)} />
        <Tarjeta etiqueta="Pagos" valor={`${resumen.pagados} / ${resumen.alumnosRegulares}`} />
        <Tarjeta etiqueta="Pendientes" valor={String(resumen.pendientes)} />
        <Tarjeta etiqueta="Antropometrías realizadas" valor={String(resumen.antropometriasRealizadas)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ProgresoPagos resumen={resumen} />
        <DesgloseDelMes resumen={resumen} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarraTendencia
          titulo="Ingresos por mes"
          puntos={historial.map((p) => ({ mes: p.mes, valor: p.ingresosTotales }))}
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
          href={`/admin/finanzas/pagos?mes=${resumen.anio}-${String(resumen.mes).padStart(2, "0")}`}
          className="flex items-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ClipboardList className="h-4 w-4" />
          Estado de pagos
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

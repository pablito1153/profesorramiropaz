"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardList, PlusCircle } from "lucide-react";
import type { ResumenFinanciero } from "@/lib/finanzas";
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

export function ResumenMensual({ resumen }: { resumen: ResumenFinanciero }) {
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tarjeta etiqueta="Ingresos" valor={formatearPesos(resumen.ingresosTotales)} />
        <Tarjeta etiqueta="Mensualidades" valor={formatearPesos(resumen.mensualidades)} />
        <Tarjeta etiqueta="Antropometrías" valor={formatearPesos(resumen.antropometrias)} />
        <Tarjeta etiqueta="Otros ingresos" valor={formatearPesos(resumen.otros)} />
        <Tarjeta etiqueta="Alumnos regulares" valor={String(resumen.alumnosRegulares)} />
        <Tarjeta etiqueta="Pagos" valor={`${resumen.pagados} / ${resumen.alumnosRegulares}`} />
        <Tarjeta etiqueta="Pendientes" valor={String(resumen.pendientes)} />
        <Tarjeta etiqueta="Antropometrías realizadas" valor={String(resumen.antropometriasRealizadas)} />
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

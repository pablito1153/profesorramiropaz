"use client";

import { useState } from "react";
import { ChevronRight, Dumbbell, ListChecks } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { IconoActividad } from "@/components/actividades/HojaActividad";
import { formatearDuracion, nombreActividad, type ActividadExtra } from "@/lib/actividades-extra";
import type { SesionReciente } from "@/lib/actividades-extra-server";
import { duracionSesion, type ItemActividad } from "@/lib/historial-actividad";
import { nombreDiaRelativo } from "@/lib/resumen-semanal";

type Item = ItemActividad<SesionReciente, ActividadExtra>;

const CANTIDAD = 5;
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function claveItem(item: Item): string {
  return item.tipo === "entrenamiento" ? `s-${item.sesion.id}` : `a-${item.actividad.id}`;
}

/**
 * Las últimas actividades, rutinas y extra mezcladas por fecha, en una línea
 * cada una. Tocar una abre el día en la misma hoja que el calendario
 * (`onElegirDia`). "Ver todas" abre el historial completo agrupado por mes.
 */
export function UltimasActividades({
  items,
  hoyISO,
  onElegirDia,
}: {
  items: Item[];
  hoyISO: string;
  onElegirDia: (fecha: string) => void;
}) {
  const [todasAbierta, setTodasAbierta] = useState(false);

  const porMes: { titulo: string; items: Item[] }[] = [];
  for (const item of items) {
    const [anio, mes] = item.fecha.split("-").map(Number);
    const titulo = `${MESES[mes - 1]} ${anio}`;
    const ultimo = porMes[porMes.length - 1];
    if (ultimo?.titulo === titulo) ultimo.items.push(item);
    else porMes.push({ titulo, items: [item] });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-3xl uppercase leading-none text-ink">
          <ListChecks className="h-5 w-5 text-celeste-light" />
          Últimas actividades
        </h2>
        {items.length > CANTIDAD && (
          <button
            type="button"
            onClick={() => setTodasAbierta(true)}
            className="rounded-full px-2 py-1 text-sm font-bold text-celeste-light transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
          >
            Ver todas
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg bg-surface-high/60 p-4 text-center text-sm text-muted">
          Cuando completes una rutina o registres una actividad, va a aparecer acá.
        </p>
      ) : (
        <ul className="flex flex-col">
          {items.slice(0, CANTIDAD).map((item) => (
            <li key={claveItem(item)} className="border-b border-surface-high/70 last:border-b-0">
              <FilaActividad item={item} hoyISO={hoyISO} onClick={() => onElegirDia(item.fecha)} />
            </li>
          ))}
        </ul>
      )}

      <HojaInferior abierto={todasAbierta} etiqueta="Toda tu actividad" onCerrar={() => setTodasAbierta(false)}>
        <div className="flex flex-col gap-5">
          <h2 className="pr-10 text-lg font-extrabold text-ink">Toda tu actividad</h2>
          {porMes.map((grupo) => (
            <section key={grupo.titulo} className="flex flex-col gap-1">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{grupo.titulo}</h3>
              <ul className="flex flex-col">
                {grupo.items.map((item) => (
                  <li key={claveItem(item)} className="border-b border-surface/80 last:border-b-0">
                    <FilaActividad
                      item={item}
                      hoyISO={hoyISO}
                      onClick={() => {
                        setTodasAbierta(false);
                        onElegirDia(item.fecha);
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </HojaInferior>
    </section>
  );
}

function FilaActividad({ item, hoyISO, onClick }: { item: Item; hoyISO: string; onClick: () => void }) {
  const esEntrenamiento = item.tipo === "entrenamiento";
  const nombre = esEntrenamiento ? item.sesion.etiqueta : nombreActividad(item.actividad.tipo, item.actividad.nombre);
  const duracion = esEntrenamiento ? duracionSesion(item.sesion.duracionSegundos) : formatearDuracion(item.actividad.duracionMinutos);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-celeste-light"
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          esEntrenamiento ? "bg-emerald-400/15 text-emerald-400" : "bg-celeste-light/15 text-celeste-light"
        }`}
      >
        {esEntrenamiento ? <Dumbbell className="h-4 w-4" /> : <IconoActividad tipo={item.actividad.tipo} className="h-4 w-4" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs font-bold text-muted">{nombreDiaRelativo(item.fecha, hoyISO)}</span>
        <span className="truncate text-sm font-semibold text-ink">
          {nombre}
          {duracion && <span className="font-normal text-muted"> · {duracion}</span>}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

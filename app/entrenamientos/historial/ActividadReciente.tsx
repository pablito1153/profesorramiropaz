"use client";

import { useState } from "react";
import { ChevronRight, Dumbbell, ListChecks } from "lucide-react";
import { HojaActividad, iconoActividad } from "@/components/actividades/HojaActividad";
import { etiquetaIntensidad, formatearDuracion, nombreActividad, type ActividadExtra } from "@/lib/actividades-extra";
import type { SesionReciente } from "@/lib/actividades-extra-server";
import type { DiaMezclado } from "@/lib/resumen-semanal";

/** "Hoy", "Ayer" o "Lun 28 sep", leyendo la fecha como día calendario (sin huso). */
function nombreDia(fecha: string, hoyISO: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  const [ah, mh, dh] = hoyISO.split("-").map(Number);
  const dias = Math.round((new Date(ah, mh - 1, dh).getTime() - d.getTime()) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Los últimos 30 días, día por día: las rutinas del profe (rojo, con la pesa)
 * y la actividad extra que declaró el alumno (ámbar, con su etiqueta), para
 * que se vea de un vistazo cuál es cuál. Tocar una actividad extra la abre
 * para editarla o borrarla; las rutinas no se tocan desde acá.
 */
export function ActividadReciente({
  dias,
  hoyISO,
}: {
  dias: DiaMezclado<SesionReciente, ActividadExtra>[];
  hoyISO: string;
}) {
  const [editando, setEditando] = useState<ActividadExtra | null>(null);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <ListChecks className="h-5 w-5 text-celeste-light" />
          Actividad reciente
        </h2>
        <p className="text-xs text-muted">Últimos 30 días</p>
      </div>

      {dias.length === 0 ? (
        <p className="rounded-lg bg-surface-high/60 p-4 text-center text-sm text-muted">
          Todavía no hay actividad en los últimos 30 días.
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {dias.map((dia) => (
            <li key={dia.fecha} className="flex flex-col gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{nombreDia(dia.fecha, hoyISO)}</h3>
              <ul className="flex flex-col gap-2">
                {dia.sesiones.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-lg bg-surface-high/60 p-3">
                    <span className="glow-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
                      <Dumbbell className="h-5 w-5" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-bold text-ink">Rutina completada</span>
                      <span className="truncate text-xs text-muted">{s.etiqueta} · de tu profe</span>
                    </span>
                  </li>
                ))}
                {dia.actividades.map((a) => {
                  const Icono = iconoActividad(a.tipo);
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => setEditando(a)}
                        className="group flex w-full items-center gap-3 rounded-lg border border-ambar-light/20 bg-ambar-light/[0.06] p-3 text-left transition-colors hover:border-ambar-light/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ambar-light"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ambar-light/15 text-ambar-light">
                          <Icono className="h-5 w-5" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-bold text-ink">{nombreActividad(a.tipo, a.nombre)}</span>
                            <span className="rounded-full bg-ambar-light/15 px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wide text-ambar-light">
                              Actividad extra
                            </span>
                          </span>
                          <span className="text-xs text-body">
                            {formatearDuracion(a.duracionMinutos)} · Intensidad {etiquetaIntensidad(a.intensidad).toLowerCase()}
                          </span>
                          {a.notas && <span className="truncate text-xs italic text-muted">{a.notas}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}

      <HojaActividad abierto={editando !== null} onCerrar={() => setEditando(null)} hoyISO={hoyISO} actividad={editando} />
    </section>
  );
}

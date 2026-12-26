"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Clock, Dumbbell, ListOrdered, Plus, Repeat } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { IconoActividad } from "@/components/actividades/HojaActividad";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { etiquetaIntensidad, formatearDuracion, MAX_DIAS_ATRAS_ACTIVIDAD, nombreActividad, type ActividadExtra } from "@/lib/actividades-extra";
import type { SesionReciente } from "@/lib/actividades-extra-server";
import { diaLargo } from "@/lib/fecha";
import { duracionSesion } from "@/lib/historial-actividad";

/** "Domingo 28 de septiembre", con el año si no es el de hoy. */
export function tituloDia(fecha: string, hoyISO: string): string {
  const anio = fecha.slice(0, 4);
  return anio === hoyISO.slice(0, 4) ? diaLargo(fecha) : `${diaLargo(fecha)} de ${anio}`;
}

function diasEntre(desde: string, hasta: string): number {
  const a = new Date(`${desde}T12:00:00`);
  const b = new Date(`${hasta}T12:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/**
 * Todo lo que hizo el alumno en un día: las rutinas del profe (verde) y las
 * actividades extra que cargó (celeste), en tarjetas separadas. La rutina
 * despliega los ejercicios que registró; la actividad extra abre su edición
 * (`onEditar`), que es la misma hoja de siempre con editar y borrar. Si el día
 * todavía admite carga (no es futuro ni de hace más de un año), ofrece sumar
 * una actividad para ese día.
 */
export function HojaDiaActividad({
  fecha,
  onCerrar,
  sesiones,
  actividades,
  hoyISO,
  onEditar,
  onAgregar,
}: {
  /** null = cerrada. */
  fecha: string | null;
  onCerrar: () => void;
  sesiones: SesionReciente[];
  actividades: ActividadExtra[];
  hoyISO: string;
  onEditar: (actividad: ActividadExtra) => void;
  onAgregar: (fecha: string) => void;
}) {
  const puedeAgregar = fecha !== null && fecha <= hoyISO && diasEntre(fecha, hoyISO) <= MAX_DIAS_ATRAS_ACTIVIDAD;
  const vacio = sesiones.length === 0 && actividades.length === 0;

  return (
    <HojaInferior abierto={fecha !== null} etiqueta={fecha ? tituloDia(fecha, hoyISO) : "Día"} onCerrar={onCerrar}>
      {fecha && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5 pr-10">
            <h2 className="text-lg font-extrabold leading-tight text-ink">{tituloDia(fecha, hoyISO)}</h2>
            {fecha === hoyISO && <p className="text-xs font-bold uppercase tracking-wide text-celeste-light">Hoy</p>}
          </div>

          {vacio ? (
            <p className="rounded-lg bg-surface/70 p-4 text-center text-sm text-muted">
              {fecha === hoyISO ? "Todavía no registraste actividad hoy." : "No hay actividad registrada este día."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {sesiones.map((s) => (
                <li key={s.id}>
                  <TarjetaEntrenamiento sesion={s} />
                </li>
              ))}
              {actividades.map((a) => (
                <li key={a.id}>
                  <TarjetaExtra actividad={a} onEditar={() => onEditar(a)} />
                </li>
              ))}
            </ul>
          )}

          {puedeAgregar && (
            <button
              type="button"
              onClick={() => onAgregar(fecha)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-celeste-light/50 font-bold text-celeste-light transition-colors hover:bg-celeste-light/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
            >
              <Plus className="h-5 w-5" />
              Agregar actividad para este día
            </button>
          )}
        </div>
      )}
    </HojaInferior>
  );
}

function TarjetaEntrenamiento({ sesion }: { sesion: SesionReciente }) {
  const [abierta, setAbierta] = useState(false);
  const ref = useAnimacionDespliegue(abierta);
  const duracion = duracionSesion(sesion.duracionSegundos);
  const n = sesion.ejercicios.length;
  const conDetalle = n > 0;

  const cabecera = (
    <>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-400">
        <Dumbbell className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-bold text-ink">Entrenamiento completado</span>
        <span className="truncate text-sm text-body">{sesion.etiqueta}</span>
        {(duracion || conDetalle) && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
            {duracion && (
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {duracion}
              </span>
            )}
            {conDetalle && (
              <span className="flex items-center gap-1">
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                {n} {n === 1 ? "ejercicio" : "ejercicios"}
              </span>
            )}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className="overflow-hidden rounded-lg border border-emerald-400/25 border-l-[3px] border-l-emerald-400 bg-emerald-400/[0.06]">
      {conDetalle ? (
        <button
          type="button"
          onClick={() => setAbierta((v) => !v)}
          aria-expanded={abierta}
          className="flex w-full items-center gap-3 p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400"
        >
          {cabecera}
          <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierta ? "rotate-180" : ""}`} />
        </button>
      ) : (
        <div className="flex items-center gap-3 p-3">{cabecera}</div>
      )}
      {conDetalle && abierta && (
        <div ref={ref} className="overflow-hidden">
          <ol className="flex flex-col gap-1 border-t border-emerald-400/15 px-3 py-2.5">
            {sesion.ejercicios.map((e, i) => (
              // Índice en la key: el mismo ejercicio puede repetirse en un día.
              <li key={`${i}-${e.nombre}`} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-body">{e.nombre}</span>
                {e.series > 0 && (
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {e.series} {e.series === 1 ? "serie" : "series"}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function TarjetaExtra({ actividad, onEditar }: { actividad: ActividadExtra; onEditar: () => void }) {
  return (
    <button
      type="button"
      onClick={onEditar}
      aria-label={`${nombreActividad(actividad.tipo, actividad.nombre)}: editar o borrar`}
      className="group flex w-full items-center gap-3 rounded-lg border border-celeste-light/25 border-l-[3px] border-l-celeste-light bg-celeste-light/[0.06] p-3 text-left transition-colors hover:border-celeste-light/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-celeste-light/15 text-celeste-light">
        <IconoActividad tipo={actividad.tipo} className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-bold text-ink">Actividad extra</span>
        <span className="truncate text-sm text-body">{nombreActividad(actividad.tipo, actividad.nombre)}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatearDuracion(actividad.duracionMinutos)}
          </span>
          <span>Intensidad {etiquetaIntensidad(actividad.intensidad).toLowerCase()}</span>
          {actividad.actividadFijaId && (
            <span className="flex items-center gap-1">
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              Todas las semanas
            </span>
          )}
        </span>
        {actividad.notas && <span className="truncate text-xs italic text-muted">{actividad.notas}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

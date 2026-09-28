"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { CalendarioActividadData, DiaCalendario, EstadoDiaCalendario } from "@/lib/rutinas";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

const MESES_LARGOS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const DIAS_SEMANA = ["D", "L", "M", "X", "J", "V", "S"];

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function fechaLegible(fecha: string): string {
  const d = parsearFecha(fecha);
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// El fill de "descanso" lleva un anillo claro además del color: el glow
// celeste de fondo (ver estiloGradienteTarjeta) aclara distintas zonas de la
// tarjeta de forma pareja, y un cuadradito bg-surface-high sin borde se
// perdía contra esas zonas más claras — el anillo lo mantiene legible sea
// cual sea el brillo detrás.
const CLASE_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "bg-emerald-500",
  descanso: "bg-surface-high ring-1 ring-inset ring-ink/15",
};

const ETIQUETA_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "Entrenaste",
  descanso: "Descanso",
};

/** Celdas de un mes calendario, con semanas completas de domingo a sábado. */
function celdasDelMes(dias: DiaCalendario[], anio: number, mes: number) {
  const primerDia = new Date(anio, mes, 1).getDay();
  const celdas: (DiaCalendario | null)[] = Array(primerDia).fill(null);
  celdas.push(...dias);

  const huecosFinales = (7 - (celdas.length % 7)) % 7;
  celdas.push(...Array(huecosFinales).fill(null));

  return celdas;
}

/**
 * Calendario de actividad de un mes a la vez. El alumno arranca viendo el
 * mes actual y puede volver hasta 2
 * meses atrás con el selector de arriba — los 3 meses ya vienen cargados en
 * `dias` desde el server, así que cambiar de mes es instantáneo, sin pedir
 * datos de nuevo. Hoy se marca con un anillo aparte, no con un color de
 * estado, porque el día puede terminar siendo "completado" más tarde.
 * Verde y rojo son los únicos lugares de la app con esos colores (el resto
 * usa el rojo de marca como acento "positivo") porque acá la convención
 * universal pesa más que la marca.
 */
export function CalendarioActividad({
  hoyISO,
  dias,
  fechasExtra = [],
}: CalendarioActividadData & {
  /** Días con actividad extra declarada por el alumno: llevan un puntito ámbar, aparte del color de estado. */
  fechasExtra?: string[];
}) {
  const conExtra = new Set(fechasExtra);
  const porMes = new Map<string, DiaCalendario[]>();
  for (const dia of dias) {
    const fecha = parsearFecha(dia.fecha);
    const clave = `${fecha.getFullYear()}-${fecha.getMonth()}`;
    (porMes.get(clave) ?? porMes.set(clave, []).get(clave)!).push(dia);
  }

  const claves = [...porMes.keys()];
  const [{ indice: indiceMes, direccion }, setNavegacion] = useState({
    indice: claves.length - 1,
    direccion: 1,
  });
  const prefiereMenosMovimiento = useReducedMotion();

  if (claves.length === 0) return null;

  const indiceSeguro = Math.min(indiceMes, claves.length - 1);
  const claveSeleccionada = claves[indiceSeguro];
  const [anio, mes] = claveSeleccionada.split("-").map(Number);
  const celdas = celdasDelMes(porMes.get(claveSeleccionada)!, anio, mes);
  const desplazamiento = prefiereMenosMovimiento ? 0 : 20;

  function elegirMes(indice: number) {
    if (indice === indiceSeguro) return;
    setNavegacion({ indice, direccion: indice > indiceSeguro ? 1 : -1 });
  }

  return (
    <section
      className="flex flex-col gap-4 rounded-lg bg-surface p-5"
      style={estiloGradienteTarjeta(0, 1, RGB_CELESTE)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Actividad</h2>
        <div className="flex gap-1.5" role="group" aria-label="Elegir mes">
          {claves.map((clave, i) => {
            const nombreMes = MESES_LARGOS[Number(clave.split("-")[1])];
            return (
              <button
                key={clave}
                type="button"
                onClick={() => elegirMes(i)}
                aria-pressed={i === indiceSeguro}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  i === indiceSeguro ? "bg-celeste text-ink" : "bg-surface-high text-muted hover:text-ink"
                }`}
              >
                {nombreMes.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 grid grid-cols-7 gap-1.5 sm:gap-2" aria-hidden="true">
          {DIAS_SEMANA.map((dia) => (
            <span key={dia} className="text-center text-[0.6875rem] font-bold text-muted">
              {dia}
            </span>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={claveSeleccionada}
            initial={{ opacity: 0, transform: `translate3d(${direccion * desplazamiento}px, 0, 0)` }}
            animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
            exit={{ opacity: 0, transform: `translate3d(${direccion * -desplazamiento}px, 0, 0)` }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
            className="grid grid-cols-7 gap-1.5 sm:gap-2"
            role="grid"
            aria-label={`Actividad de ${MESES_LARGOS[mes]} de ${anio}`}
          >
            {celdas.map((dia, i) =>
              dia ? (
                <span
                  key={dia.fecha}
                  role="gridcell"
                  aria-label={`${fechaLegible(dia.fecha)} — ${dia.fecha === hoyISO ? "Hoy" : ETIQUETA_POR_ESTADO[dia.estado]}${conExtra.has(dia.fecha) ? " · Actividad extra" : ""}`}
                  title={`${fechaLegible(dia.fecha)} — ${dia.fecha === hoyISO ? "Hoy" : ETIQUETA_POR_ESTADO[dia.estado]}${conExtra.has(dia.fecha) ? " · Actividad extra" : ""}`}
                  className={`relative flex h-11 items-center justify-center rounded-md text-xs font-bold text-ink sm:h-12 ${CLASE_POR_ESTADO[dia.estado]} ${
                    dia.fecha === hoyISO ? "ring-2 ring-inset ring-ink" : ""
                  }`}
                >
                  {parsearFecha(dia.fecha).getDate()}
                  {conExtra.has(dia.fecha) && (
                    <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ambar-light ring-1 ring-night/40" />
                  )}
                </span>
              ) : (
                <span key={`hueco-${i}`} className="h-11 sm:h-12" aria-hidden="true" />
              ),
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-500" />
          Entrenaste
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-surface-high ring-1 ring-inset ring-ink/15" />
          Descanso
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-surface-high ring-1 ring-inset ring-ink" />
          Hoy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-ambar-light" />
          Actividad extra
        </span>
      </div>
    </section>
  );
}

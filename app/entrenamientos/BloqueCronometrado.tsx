"use client";

import type { ReactNode } from "react";
import { AnimatePresence } from "framer-motion";
import { Check, Pencil, Play, RotateCcw, Timer } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, MediaEjercicio } from "@/lib/rutinas";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import {
  CAMPOS_RESULTADO,
  duracionTotalSegundos,
  estadoAmrap,
  estadoEmom,
  formatearReloj,
  formatearResultadoAmrap,
  formatearResultadoEmom,
  minutosDelCiclo,
  prescripcion,
  resumenResultado,
  transcurridoMs,
  type BloqueRegistrado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { useAhora } from "@/hooks/useAhora";
import { fechaCorta } from "@/lib/fecha";
import { BloqueRpe } from "@/components/BloqueRpe";
import { Toque } from "@/components/Toque";
import { DOS_COLUMNAS } from "./CuerpoEjercicio";
import { ModoCronometrado, type ValoresResultado } from "./ModoCronometrado";

/**
 * Un bloque AMRAP/EMOM dentro del día del alumno: qué hay que hacer, el botón
 * para abrir la pantalla de ejecución y, cuando ya lo hizo, su resultado con
 * el esfuerzo percibido y el comentario (el mismo `BloqueRpe` que los
 * ejercicios, con sus propios nombres de campo).
 *
 * El resultado viaja al guardar el día como campos `bloque…-<id>` (ver
 * CAMPOS_RESULTADO en lib/bloques-cronometrados.ts); sin resultado no se manda
 * nada y el bloque simplemente no queda registrado, igual que una serie vacía.
 *
 * La pantalla del reloj se abre desde el botón principal (`accion`), así que
 * quien la muestra maneja `modoAbierto`. En la vista previa del profe ese botón
 * está deshabilitado con todo el formulario: ahí va uno propio, porque probar
 * el reloj no es cargar nada.
 */
export function BloqueCronometrado({
  bloque,
  ejecucion,
  resultado,
  anterior = null,
  modoAbierto,
  accion,
  onAbrirModo,
  onCerrarModo,
  onCambiarEjecucion,
  onGuardarResultado,
  onCambiarDetalle,
  onBorrarResultado,
  onAmpliarMedia,
}: {
  bloque: BloquePlanificado;
  ejecucion: EjecucionEnCurso | null;
  resultado: ResultadoBloque | null;
  /** El resultado de la última vez que hizo este mismo bloque (misma firma), para tener una marca que superar. */
  anterior?: { fecha: string; bloque: BloqueRegistrado } | null;
  modoAbierto: boolean;
  /** El botón principal, cuando va adentro de la tarjeta (en el celular está fijo abajo). */
  accion?: ReactNode;
  onAbrirModo: () => void;
  onCerrarModo: () => void;
  onCambiarEjecucion: (ejecucion: EjecucionEnCurso | null) => void;
  onGuardarResultado: (valores: ValoresResultado) => void;
  onCambiarDetalle: (cambios: Partial<Pick<ResultadoBloque, "rpe" | "comentario" | "ficha">>) => void;
  onBorrarResultado: () => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const esAmrap = bloque.modalidad === "amrap";
  const config = { modalidad: bloque.modalidad, duracionSegundos: bloque.duracionSegundos, vueltas: bloque.vueltas };
  const totalMinutos = Math.round((duracionTotalSegundos(config, bloque.ejercicios) ?? 0) / 60);
  const minutosCiclo = minutosDelCiclo(bloque.ejercicios);

  const enCurso = ejecucion !== null && !resultado;
  const pausadoEnCurso = ejecucion?.reloj.pausadoDesde != null;
  const [ahora] = useAhora(enCurso && !pausadoEnCurso, 1000);
  const transcurrido = ejecucion ? transcurridoMs(ejecucion.reloj, ahora) : 0;
  const restante = esAmrap
    ? estadoAmrap(transcurrido, totalMinutos * 60).restanteTotalMs
    : estadoEmom(transcurrido, minutosCiclo, bloque.vueltas ?? 0).restanteTotalMs;

  return (
    <div className="@container">
      <div className={DOS_COLUMNAS}>
        {/* 1. Qué es y qué se hace */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-3">
            <h3 className="flex items-center gap-3 font-display text-[2.375rem] uppercase leading-[0.95] text-ink @min-[38rem]:text-5xl">
              {/* El ámbar es la marca de "bloque cronometrado" de toda la app. */}
              <Timer aria-hidden="true" className="h-9 w-9 shrink-0 text-ambar-light" strokeWidth={2.4} />
              {esAmrap ? "AMRAP" : "EMOM"}, {totalMinutos} min
            </h3>
            <p className="text-base text-body">
              {esAmrap
                ? "Todas las rondas que puedas en el tiempo."
                : `Un minuto por ejercicio: ${minutosCiclo} min por ciclo, ${bloque.vueltas} ${bloque.vueltas === 1 ? "vuelta" : "vueltas"}.`}
            </p>
          </div>
          {esAmrap ? (
            <FilasEjercicios ejercicios={bloque.ejercicios} onAmpliarMedia={onAmpliarMedia} />
          ) : (
            agruparEnCorridas(bloque.ejercicios).map((corrida, i) => (
              <div key={corrida[0].id} className="flex flex-col gap-1">
                <p className="text-sm font-bold text-blue-light">Minuto {i + 1}</p>
                <FilasEjercicios ejercicios={corrida} onAmpliarMedia={onAmpliarMedia} />
              </div>
            ))
          )}
        </div>

        {/* 2. El reloj y el resultado */}
        <div className="flex min-w-0 flex-col gap-4">
          {anterior && (
            <p className="text-base text-body">
              La última vez ({fechaCorta(anterior.fecha)}): <b className="text-ink">{resumenResultado(anterior.bloque)}</b>
            </p>
          )}

          {resultado ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-night p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-ink">
                <Check className="marca-hecha h-6 w-6" strokeWidth={3} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-bold text-emerald-400">Tu resultado</span>
                <span className="font-display text-3xl leading-none text-ink">
                  {esAmrap
                    ? formatearResultadoAmrap(resultado.rondas ?? 0, resultado.repsExtra ?? 0)
                    : formatearResultadoEmom(resultado.minutosCompletados ?? 0, totalMinutos)}
                </span>
              </span>
              <span className="flex w-full gap-2">
                <Toque onTocar={onAbrirModo} aria-label="Editar resultado" className={ACCION_CHICA}>
                  <Pencil className="h-4 w-4" />
                  Editar
                </Toque>
                <Toque onTocar={onBorrarResultado} aria-label="Borrar el resultado y volver a hacerlo" className={ACCION_CHICA}>
                  <RotateCcw className="h-4 w-4" />
                  Rehacer
                </Toque>
              </span>
            </div>
          ) : (
            enCurso && (
              <p className="flex items-baseline justify-between gap-3 rounded-2xl bg-night p-4 text-base text-body">
                {pausadoEnCurso ? "En pausa, quedan" : "En curso, quedan"}
                <span className={`font-display text-5xl leading-none tabular-nums ${pausadoEnCurso ? "text-muted" : "text-ink"}`}>
                  {formatearReloj(restante)}
                </span>
              </p>
            )
          )}

          {accion}

          {/* 3. Esfuerzo y comentario, una vez hecho */}
          {resultado && (
            <>
              <input type="hidden" name={`${CAMPOS_RESULTADO.marca}-${bloque.id}`} value="1" />
              {esAmrap ? (
                <>
                  <input type="hidden" name={`${CAMPOS_RESULTADO.rondas}-${bloque.id}`} value={resultado.rondas ?? 0} />
                  <input type="hidden" name={`${CAMPOS_RESULTADO.repsExtra}-${bloque.id}`} value={resultado.repsExtra ?? 0} />
                </>
              ) : (
                <input type="hidden" name={`${CAMPOS_RESULTADO.minutos}-${bloque.id}`} value={resultado.minutosCompletados ?? 0} />
              )}
              <BloqueRpe
                ejercicioId={bloque.id}
                hecho
                rpe={resultado.rpe}
                comentario={resultado.comentario ?? ""}
                onCambiarRpe={(rpe) => onCambiarDetalle({ rpe })}
                onCambiarComentario={(comentario) => onCambiarDetalle({ comentario })}
                ficha={resultado.ficha ?? null}
                onCambiarFicha={(ficha) => onCambiarDetalle({ ficha })}
                nombreCampoFicha={`${CAMPOS_RESULTADO.ficha}-${bloque.id}`}
                nombreCampoRpe={`${CAMPOS_RESULTADO.rpe}-${bloque.id}`}
                nombreCampoComentario={`${CAMPOS_RESULTADO.comentario}-${bloque.id}`}
              />
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {modoAbierto && (
          <ModoCronometrado
            bloque={bloque}
            ejecucion={resultado ? null : ejecucion}
            resultado={resultado}
            onCambiarEjecucion={onCambiarEjecucion}
            onGuardarResultado={onGuardarResultado}
            onCerrar={onCerrarModo}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

const ACCION_CHICA =
  "flex min-h-11 flex-1 cursor-pointer select-none items-center justify-center gap-2 rounded-xl bg-surface-high text-sm font-bold text-ink outline-none transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink";

function FilasEjercicios({
  ejercicios,
  onAmpliarMedia,
}: {
  ejercicios: EjercicioPlanificado[];
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  return (
    <ul className="flex flex-col divide-y divide-ink/10">
      {ejercicios.map((e) => {
        const demo = e.media[0];
        return (
          <li key={e.id} className="flex items-center gap-4 py-2.5">
            <span className="min-w-10 shrink-0 text-center font-display text-3xl leading-none text-ink">{prescripcion(e)}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold leading-tight text-ink">{e.nombre}</span>
              {e.observaciones && <span className="text-sm leading-snug text-muted">{e.observaciones}</span>}
            </span>
            {demo && (
              <Toque
                onTocar={(disparador) => onAmpliarMedia(demo, e.nombre, disparador)}
                aria-label={`Ver cómo se hace ${e.nombre}`}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-high text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ink"
              >
                <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
              </Toque>
            )}
          </li>
        );
      })}
    </ul>
  );
}

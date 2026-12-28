"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { CheckCircle2, History, Pencil, Play, RotateCcw, Timer } from "lucide-react";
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
import { AnilloProgreso } from "@/components/reloj/AnilloProgreso";
import { fraccionRestante } from "@/lib/reloj-visual";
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
 * Las acciones son `<span role="button">` y no `<button>` por el mismo motivo
 * que CarruselDemo: en la vista previa del profe todo vive adentro de un
 * `<fieldset disabled>`, y probar el reloj no es cargar nada.
 */
export function BloqueCronometrado({
  bloque,
  ejecucion,
  resultado,
  anterior = null,
  comentarioAbierto,
  onCambiarEjecucion,
  onGuardarResultado,
  onCambiarDetalle,
  onBorrarResultado,
  onToggleComentario,
  onAmpliarMedia,
}: {
  bloque: BloquePlanificado;
  ejecucion: EjecucionEnCurso | null;
  resultado: ResultadoBloque | null;
  /** El resultado de la última vez que hizo este mismo bloque (misma firma), para tener una marca que superar. */
  anterior?: { fecha: string; bloque: BloqueRegistrado } | null;
  comentarioAbierto: boolean;
  onCambiarEjecucion: (ejecucion: EjecucionEnCurso | null) => void;
  onGuardarResultado: (valores: ValoresResultado) => void;
  onCambiarDetalle: (cambios: Partial<Pick<ResultadoBloque, "rpe" | "comentario" | "ficha">>) => void;
  onBorrarResultado: () => void;
  onToggleComentario: () => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const [abierto, setAbierto] = useState(false);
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
    <div className="flex min-w-0 flex-col gap-4 border-t border-ink/10 pt-5">
      {/* 1. Qué es */}
      <div className="flex items-center gap-3">
        {/* El ícono ámbar es la marca de "bloque cronometrado" de toda la app; lo demás va en el rojo del entrenamiento. */}
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ambar-light text-night">
          <Timer className="h-6 w-6" strokeWidth={2.2} />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="font-display text-3xl leading-[1.05] text-ink">
            {esAmrap ? "AMRAP" : "EMOM"} · {totalMinutos} min
          </p>
          <p className="text-sm text-body">
            {esAmrap
              ? "Todas las rondas que puedas en el tiempo."
              : `Un minuto por ejercicio, ciclo de ${minutosCiclo} min × ${bloque.vueltas} vueltas`}
          </p>
        </div>
      </div>

      {/* 2. Los ejercicios */}
      {esAmrap ? (
        <FilasEjercicios ejercicios={bloque.ejercicios} onAmpliarMedia={onAmpliarMedia} />
      ) : (
        <div className="flex flex-col gap-3">
          {agruparEnCorridas(bloque.ejercicios).map((corrida, i) => (
            <div key={corrida[0].id} className="flex flex-col gap-1.5">
              <p className="text-base font-bold text-blue-light">
                Minuto {i + 1}
              </p>
              <FilasEjercicios ejercicios={corrida} onAmpliarMedia={onAmpliarMedia} />
            </div>
          ))}
        </div>
      )}

      {anterior && (
        <p className="flex items-center gap-2.5 text-base text-body">
          <History className="h-5 w-5 shrink-0 text-muted" />
          <span>
            La última vez ({fechaCorta(anterior.fecha)}):{" "}
            <span className="font-bold text-ink">{resumenResultado(anterior.bloque)}</span>
          </span>
        </p>
      )}

      {/* 3. Estado: por hacer, en curso o hecho */}
      {resultado ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-[color-mix(in_srgb,var(--verde-hecho)_34%,var(--color-surface-high))] p-3.5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-400" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm text-ink">Tu resultado</span>
              <span className="font-display text-3xl leading-none text-ink">
                {esAmrap
                  ? formatearResultadoAmrap(resultado.rondas ?? 0, resultado.repsExtra ?? 0)
                  : formatearResultadoEmom(resultado.minutosCompletados ?? 0, totalMinutos)}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Accion onActivar={() => setAbierto(true)} etiqueta="Editar resultado" variante="secundaria" className="flex-1">
              <Pencil className="h-4 w-4" />
              Editar
            </Accion>
            <Accion onActivar={onBorrarResultado} etiqueta="Borrar el resultado y volver a hacerlo" variante="secundaria" className="flex-1">
              <RotateCcw className="h-4 w-4" />
              Rehacer
            </Accion>
          </div>
        </div>
      ) : enCurso ? (
        <Accion onActivar={() => setAbierto(true)} etiqueta="Volver al reloj" variante="primaria">
          <span className="flex">
            <AnilloProgreso
              progreso={fraccionRestante(restante, totalMinutos * 60_000)}
              tono={pausadoEnCurso ? "pausa" : "base"}
              chico
              className="h-10 w-10 rounded-full bg-night"
            />
          </span>
          Volver al reloj
          <span className="tabular-nums">{formatearReloj(restante)}</span>
        </Accion>
      ) : (
        <Accion onActivar={() => setAbierto(true)} etiqueta={`Empezar ${esAmrap ? "AMRAP" : "EMOM"}`} variante="primaria">
          <Play className="h-6 w-6" fill="currentColor" />
          Empezar {esAmrap ? "AMRAP" : "EMOM"}
        </Accion>
      )}

      {/* 4. Esfuerzo y comentario, una vez hecho */}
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
            rpe={resultado.rpe}
            comentario={resultado.comentario ?? ""}
            comentarioAbierto={comentarioAbierto}
            onCambiarRpe={(rpe) => onCambiarDetalle({ rpe })}
            onCambiarComentario={(comentario) => onCambiarDetalle({ comentario })}
            onToggleComentario={onToggleComentario}
            ficha={resultado.ficha ?? null}
            onCambiarFicha={(ficha) => onCambiarDetalle({ ficha })}
            nombreCampoFicha={`${CAMPOS_RESULTADO.ficha}-${bloque.id}`}
            nombreCampoRpe={`${CAMPOS_RESULTADO.rpe}-${bloque.id}`}
            nombreCampoComentario={`${CAMPOS_RESULTADO.comentario}-${bloque.id}`}
          />
        </>
      )}

      <AnimatePresence>
        {abierto && (
          <ModoCronometrado
            bloque={bloque}
            ejecucion={resultado ? null : ejecucion}
            resultado={resultado}
            onCambiarEjecucion={onCambiarEjecucion}
            onGuardarResultado={onGuardarResultado}
            onCerrar={() => setAbierto(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function FilasEjercicios({
  ejercicios,
  onAmpliarMedia,
}: {
  ejercicios: EjercicioPlanificado[];
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  return (
    <ul className="flex flex-col gap-1.5">
      {ejercicios.map((e) => {
        const demo = e.media[0];
        return (
          <li key={e.id} className="flex items-center gap-3 rounded-[10px] bg-surface-high px-3 py-2.5">
            <span className="min-w-14 shrink-0 text-center font-display text-2xl leading-none text-ink">
              {prescripcion(e)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-bold leading-tight text-ink">{e.nombre}</span>
              {e.observaciones && <span className="text-sm text-emerald-400">{e.observaciones}</span>}
            </span>
            {demo && (
              <span
                role="button"
                tabIndex={0}
                aria-label={`Ver cómo se hace ${e.nombre}`}
                onClick={(ev) => onAmpliarMedia(demo, e.nombre, ev.currentTarget)}
                onKeyDown={(ev) => {
                  if (ev.key !== "Enter" && ev.key !== " ") return;
                  ev.preventDefault();
                  onAmpliarMedia(demo, e.nombre, ev.currentTarget);
                }}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[9px] bg-ink/10 text-ink"
              >
                <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Botón que sigue andando adentro de un `<fieldset disabled>` (ver el comentario del componente). */
const VARIANTES_ACCION = {
  primaria: "boton-rojo min-h-16 rounded-xl px-5 font-display text-2xl",
  secundaria: "min-h-11 rounded-[10px] bg-ink/10 px-4 text-base font-semibold text-ink",
};

function Accion({
  onActivar,
  etiqueta,
  variante,
  className = "",
  children,
}: {
  onActivar: () => void;
  etiqueta: string;
  variante: keyof typeof VARIANTES_ACCION;
  /** Sólo layout (ej. `flex-1`): el aspecto lo decide `variante`, así no hay clases que se pisen. */
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={etiqueta}
      onClick={onActivar}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onActivar();
      }}
      className={`flex cursor-pointer select-none items-center justify-center gap-2 outline-none transition-transform focus-visible:ring-2 focus-visible:ring-blue-light active:scale-[0.98] ${VARIANTES_ACCION[variante]} ${className}`}
    >
      {children}
    </span>
  );
}

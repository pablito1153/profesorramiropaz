"use client";

import { useState } from "react";
import { Dumbbell, History } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { formatearObjetivo } from "@/lib/repeticiones";
import { claseTamanioNombre } from "@/lib/texto";
import { CarruselDemo } from "@/components/CarruselDemo";

/**
 * La franja de un ejercicio dentro de un grupo alternado: nombre,
 * observaciones, objetivo, cuándo fue la última vez, y sus demos.
 */
function FranjaEjercicio({
  ejercicio,
  ultimoRegistro,
  onAmpliarMedia,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface p-3">
      <div className="flex items-start justify-between gap-2 font-bold text-ink">
        <span className="flex min-w-0 items-center gap-2">
          <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
          <span className={claseTamanioNombre(ejercicio.nombre)}>{ejercicio.nombre}</span>
        </span>
        {ejercicio.observaciones && (
          <span className="max-w-[65%] text-right text-xs font-normal italic text-emerald-500">
            {ejercicio.observaciones}
          </span>
        )}
      </div>

      <span className="flex items-center gap-1.5 text-xs font-normal uppercase tracking-wide text-muted">
        <span className="text-yellow-400">
          Objetivo:{" "}
          {formatearObjetivo(ejercicio.series, ejercicio.repeticiones, {
            porLado: ejercicio.porLado,
            tipoMedida: ejercicio.tipoMedida,
            unidadTiempo: ejercicio.unidadTiempo,
            alFallo: ejercicio.alFallo,
          })}
        </span>
        {ultimoRegistro && (
          <>
            <span className="text-surface-high">·</span>
            <History className="h-3 w-3 text-blue-light" />
            Última vez: {fechaCorta(ultimoRegistro.fecha)}
          </>
        )}
      </span>

      <CarruselDemo
        media={ejercicio.media}
        nombreEjercicio={ejercicio.nombre}
        onAmpliar={(media, disparador) => onAmpliarMedia(media, ejercicio.nombre, disparador)}
        className="scroll-blue flex snap-x gap-2 overflow-x-auto"
      />
    </div>
  );
}

/**
 * Los ejercicios de un grupo alternado, de a uno por vez: una tira de botones
 * numerados elige cuál se está mirando y abajo va su franja completa (nombre,
 * objetivo, observaciones y demos). Antes las franjas se apilaban, y con dos o
 * tres videos uno debajo del otro la tabla de vueltas —que es lo que el alumno
 * realmente usa mientras entrena— quedaba empujada muy abajo.
 *
 * El nombre del ejercicio activo no se repite en el selector: ya lo encabeza la
 * franja de abajo.
 *
 * Si NINGÚN ejercicio del grupo tiene demos, el selector no aparece y las
 * franjas se apilan como antes: sin video que ahorrar, las pestañas serían
 * costo puro (esconderían el objetivo de los demás a cambio de nada).
 */
export function SelectorEjercicioGrupo({
  grupo,
  ultimosRegistros,
  onAmpliarMedia,
}: {
  grupo: EjercicioPlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const [indiceActivo, setIndiceActivo] = useState(0);

  const hayMedia = grupo.some((ej) => ej.media.length > 0);
  if (!hayMedia) {
    return (
      <div className="flex flex-col gap-2">
        {grupo.map((ej) => (
          <FranjaEjercicio
            key={ej.id}
            ejercicio={ej}
            ultimoRegistro={ultimosRegistros[ej.ejercicioId]}
            onAmpliarMedia={onAmpliarMedia}
          />
        ))}
      </div>
    );
  }

  // Defensivo: si el grupo se achicara con una pestaña alta seleccionada, el
  // índice guardado apuntaría al vacío.
  const activo = grupo[indiceActivo] ?? grupo[0];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5 px-1">
        {grupo.map((ej, indice) => {
          const seleccionado = ej.id === activo.id;
          return (
            // `<span role="button">` y no `<button>` por el mismo motivo que
            // CarruselDemo: en la vista previa del profe todo esto vive dentro
            // de un `<fieldset disabled>`, y ahí un <button> no responde al
            // click. Elegir qué demo mirar no es cargar nada, así que no tiene
            // que caerse junto con el formulario.
            <span
              key={ej.id}
              role="button"
              tabIndex={0}
              aria-pressed={seleccionado}
              aria-label={`Ver ${ej.nombre}`}
              onClick={() => setIndiceActivo(indice)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                setIndiceActivo(indice);
              }}
              className={`hover-select flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs font-bold transition-colors ${
                seleccionado ? "bg-blue text-ink" : "bg-surface text-body"
              }`}
            >
              {indice + 1}
            </span>
          );
        })}
      </div>

      <FranjaEjercicio
        ejercicio={activo}
        ultimoRegistro={ultimosRegistros[activo.ejercicioId]}
        onAmpliarMedia={onAmpliarMedia}
      />
    </div>
  );
}

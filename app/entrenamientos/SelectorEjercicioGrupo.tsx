"use client";

import { useState } from "react";
import { Dumbbell, History } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { formatearObjetivo } from "@/lib/repeticiones";
import { claseTamanioNombre } from "@/lib/texto";
import { CarruselDemo } from "@/components/CarruselDemo";
import { BloqueRpe } from "@/components/BloqueRpe";
import { faltaCargar, type ValorSerie } from "./CampoCargaSerie";
import { TablaSeriesEjercicio } from "./TablaSeriesEjercicio";

/**
 * Todo lo de UN ejercicio del grupo: la franja de presentación (nombre,
 * observaciones, objetivo, última vez, demos), su tabla de series y su bloque
 * de esfuerzo percibido.
 *
 * Es la misma anatomía que la tarjeta de ejercicio suelto de
 * `RegistrarEntrenamiento`; lo único propio del grupo es que va adentro de una
 * pestaña.
 */
function PanelEjercicio({
  ejercicio,
  ultimoRegistro,
  valores,
  detalle,
  comentarioAbierto,
  onCambiarValor,
  onCambiarDetalle,
  onToggleComentario,
  onAmpliarMedia,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  valores: Record<string, ValorSerie>;
  detalle: { rpe: number; comentario: string };
  comentarioAbierto: boolean;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario", valor: number | string) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  return (
    <>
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

      <TablaSeriesEjercicio
        ejercicio={ejercicio}
        valores={valores}
        ultimoRegistro={ultimoRegistro}
        onCambiarValor={onCambiarValor}
      />

      {/* La etiqueta no lleva el nombre del ejercicio (a diferencia de cuando
          los RPE del grupo se apilaban al pie): adentro de la pestaña no hay
          con quién confundirlo, el nombre está tres bloques más arriba. */}
      <div className="flex flex-col gap-3 border-t border-surface pt-3">
        <BloqueRpe
          ejercicioId={ejercicio.id}
          rpe={detalle.rpe}
          comentario={detalle.comentario}
          comentarioAbierto={comentarioAbierto}
          onCambiarRpe={(valor) => onCambiarDetalle(ejercicio.id, "rpe", valor)}
          onCambiarComentario={(valor) => onCambiarDetalle(ejercicio.id, "comentario", valor)}
          onToggleComentario={() => onToggleComentario(ejercicio.id)}
        />
      </div>
    </>
  );
}

/**
 * Los ejercicios de un grupo alternado, de a uno por vez: una tira de botones
 * numerados elige cuál se está haciendo, y abajo va ese ejercicio completo —
 * video, series para cargar y esfuerzo percibido.
 *
 * Antes esto elegía sólo qué demo mirar, y la carga iba en una tabla por
 * vueltas que seguía el orden real de ejecución. Se cambió por pedido del
 * cliente: ver el spec `2026-08-10-carga-por-ejercicio-en-grupos-design.md`,
 * que deja anotado el costo (el orden alternado ya no se ve en pantalla).
 *
 * Los paneles inactivos se ocultan con `hidden`, NO se desmontan: el
 * formulario se envía leyendo el DOM, así que un panel desmontado se llevaría
 * los kilos que el alumno cargó antes de cambiar de pestaña. Ocultos con
 * `display:none` viajan igual en el FormData y de paso quedan fuera del orden
 * de tabulación y del lector de pantalla.
 */
export function SelectorEjercicioGrupo({
  grupo,
  ultimosRegistros,
  valores,
  detalleEjercicio,
  comentariosAbiertos,
  onCambiarValor,
  onCambiarDetalle,
  onToggleComentario,
  onAmpliarMedia,
}: {
  grupo: EjercicioPlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  valores: Record<string, ValorSerie>;
  detalleEjercicio: Record<string, { rpe: number; comentario: string }>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario", valor: number | string) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const [indiceActivo, setIndiceActivo] = useState(0);
  // Defensivo: si el grupo se achicara con una pestaña alta seleccionada, el
  // índice guardado apuntaría al vacío.
  const activo = grupo[indiceActivo] ?? grupo[0];
  const pendientes = new Set(grupo.filter((ej) => faltaCargar(ej, valores)).map((ej) => ej.id));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 px-1">
        {grupo.map((ej, indice) => {
          const seleccionado = ej.id === activo.id;
          const pendiente = pendientes.has(ej.id);
          return (
            // `<span role="button">` y no `<button>` por el mismo motivo que
            // CarruselDemo: en la vista previa del profe todo esto vive dentro
            // de un `<fieldset disabled>`, y ahí un <button> no responde al
            // click. Cambiar de ejercicio no es cargar nada, así que no tiene
            // que caerse junto con el formulario.
            <span
              key={ej.id}
              role="button"
              tabIndex={0}
              aria-pressed={seleccionado}
              aria-label={`Ver ${ej.nombre}${pendiente ? " (falta cargar)" : ""}`}
              onClick={() => setIndiceActivo(indice)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                setIndiceActivo(indice);
              }}
              className={`hover-select relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs font-bold transition-colors ${
                seleccionado ? "bg-blue text-ink" : "bg-surface text-body"
              }`}
            >
              {indice + 1}
              {pendiente && (
                <span
                  aria-hidden
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-yellow-400 ring-2 ring-surface-high"
                />
              )}
            </span>
          );
        })}

        {/* La referencia del punto, al lado de las pestañas: sin esto el punto
            es un adorno que no explica nada. Se va sola cuando no queda
            ninguno prendido — una leyenda de un símbolo que no está en
            pantalla es ruido. */}
        {pendientes.size > 0 && (
          <span className="ml-auto flex min-w-0 items-center gap-1.5 text-[0.65rem] leading-tight text-muted">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-yellow-400" />
            Falta cargar
          </span>
        )}
      </div>

      {grupo.map((ej) => (
        <div key={ej.id} className={ej.id === activo.id ? "flex flex-col gap-3" : "hidden"}>
          <PanelEjercicio
            ejercicio={ej}
            ultimoRegistro={ultimosRegistros[ej.ejercicioId]}
            valores={valores}
            detalle={detalleEjercicio[ej.id] ?? { rpe: 5, comentario: "" }}
            comentarioAbierto={comentariosAbiertos.has(ej.id)}
            onCambiarValor={onCambiarValor}
            onCambiarDetalle={onCambiarDetalle}
            onToggleComentario={onToggleComentario}
            onAmpliarMedia={onAmpliarMedia}
          />
        </div>
      ))}
    </div>
  );
}

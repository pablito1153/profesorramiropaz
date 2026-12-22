"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import { Repeat } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { cantidadDeVueltas, nombreDeGrupo } from "@/lib/agrupamiento";
import type { ValorSerie } from "./CampoCargaSerie";
import { SelectorEjercicioGrupo } from "./SelectorEjercicioGrupo";

/** La tarjeta de un ejercicio (o grupo) en la lista del día. */
export const TARJETA_EJERCICIO = "flex min-w-0 flex-col gap-4 rounded-2xl bg-surface p-4 sm:p-5";

/**
 * Un grupo de ejercicios alternados (biserie/triserie/circuito) en una sola
 * tarjeta: el encabezado dice cómo se ejecuta —una serie de cada uno,
 * alternando— y adentro un selector numérico muestra un ejercicio por vez, con
 * su video, sus series para cargar y su esfuerzo percibido.
 *
 * La tarjeta se ordenaba por VUELTAS (vuelta 1 con una fila por ejercicio,
 * vuelta 2 igual…), que seguía el orden real de ejecución. Se pasó a por
 * ejercicio por pedido del cliente; el costo está anotado en el spec
 * `2026-08-10-carga-por-ejercicio-en-grupos-design.md`.
 *
 * Los `name` de los inputs son idénticos a los de la tarjeta suelta de
 * `RegistrarEntrenamiento`, así que `guardarSesionAction` no distingue una
 * cosa de la otra.
 */
export function GrupoAlternado({
  grupo,
  numeros,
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
  numeros: Record<string, number>;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  valores: Record<string, ValorSerie>;
  detalleEjercicio: Record<string, DetalleEjercicio>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const vueltas = cantidadDeVueltas(grupo);

  return (
    <fieldset className={TARJETA_EJERCICIO}>
      <legend className="sr-only">{nombreDeGrupo(grupo.length)}: {grupo.map((e) => e.nombre).join(", ")}</legend>

      {grupo.map((ej) => (
        <div key={`hidden-${ej.id}`} className="contents">
          <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
          <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
          <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
          {/* Siempre "segundos": lo que se carga es el total, no la unidad con
              la que el ejercicio quedó planificado. */}
          <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
          <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />
          <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
        </div>
      ))}

      {/* 1. Encabezado: qué es y cómo se hace. Es lo único que queda contando
          que el grupo se ejecuta alternando, ahora que la carga va por
          ejercicio. */}
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-2 font-display text-2xl uppercase leading-none text-ink">
          <Repeat className="h-5 w-5 text-blue-light" />
          {nombreDeGrupo(grupo.length)}, {vueltas} {vueltas === 1 ? "vuelta" : "vueltas"}
        </span>
        <span className="text-sm text-body">Hacé una serie de cada ejercicio, alternando.</span>
      </div>

      {/* 2. Los ejercicios, de a uno por vez, cada uno completo */}
      <SelectorEjercicioGrupo
        grupo={grupo}
        numeros={numeros}
        ultimosRegistros={ultimosRegistros}
        valores={valores}
        detalleEjercicio={detalleEjercicio}
        comentariosAbiertos={comentariosAbiertos}
        onCambiarValor={onCambiarValor}
        onCambiarDetalle={onCambiarDetalle}
        onToggleComentario={onToggleComentario}
        onAmpliarMedia={onAmpliarMedia}
      />
    </fieldset>
  );
}

"use client";

import { Dumbbell, History, Repeat } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { cantidadDeVueltas, nombreDeGrupo } from "@/lib/agrupamiento";
import { fechaCorta } from "@/lib/fecha";
import { etiquetaColumnaCarga, formatearObjetivo } from "@/lib/repeticiones";
import { claseTamanioNombre } from "@/lib/texto";
import { BloqueRpe } from "@/components/BloqueRpe";
import { CarruselDemo } from "@/components/CarruselDemo";

/**
 * Un grupo de ejercicios alternados (biserie/triserie/circuito), en una sola
 * tarjeta ordenada por VUELTAS en vez de por ejercicio: así la pantalla sigue
 * el orden real de ejecución (sentadilla, estocada, sentadilla, estocada...)
 * en vez de pedir todas las series de uno y después las del otro.
 *
 * Los `name` de los inputs son idénticos a los de la tarjeta suelta de
 * `RegistrarEntrenamiento`, así que `guardarSesionAction` no distingue una
 * cosa de la otra: cambia el orden en que se llena, no lo que se manda.
 */
export function GrupoAlternado({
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
  valores: Record<string, { peso: string; repeticiones: string }>;
  detalleEjercicio: Record<string, { rpe: number; comentario: string }>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: "peso" | "repeticiones", valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario", valor: number | string) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const vueltas = cantidadDeVueltas(grupo);
  // Los miembros del grupo pueden medirse distinto (uno en reps y otro en
  // segundos): con uno solo el rótulo es el de ese, mezclados va el doble.
  const rotulos = new Set(
    grupo.map((ej) => etiquetaColumnaCarga({ tipoMedida: ej.tipoMedida, unidadTiempo: ej.unidadTiempo })),
  );
  const rotuloMedida = [...rotulos].join("/");

  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-blue-light/40 bg-surface-high p-4">
      <legend className="sr-only">{nombreDeGrupo(grupo.length)}: {grupo.map((e) => e.nombre).join(", ")}</legend>

      {grupo.map((ej) => (
        <div key={`hidden-${ej.id}`} className="contents">
          <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
          <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
          <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
          <input type="hidden" name={`unidadTiempo-${ej.id}`} value={ej.unidadTiempo} />
          <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />
          <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
        </div>
      ))}

      {/* 1. Encabezado: qué es y cómo se hace */}
      <div className="flex flex-col gap-1 px-1">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light">
          <Repeat className="h-3.5 w-3.5" />
          {nombreDeGrupo(grupo.length)} · {vueltas} {vueltas === 1 ? "vuelta" : "vueltas"}
        </span>
        <span className="text-xs text-muted">Hacé una serie de cada ejercicio, alternando.</span>
      </div>

      {/* 2. Franja por ejercicio: nombre, objetivo, observaciones y demos. Los
          videos viven acá porque en la tabla por vueltas ya no hay un lugar
          natural por ejercicio. */}
      <div className="flex flex-col gap-2">
        {grupo.map((ej) => {
          const ultimoRegistro = ultimosRegistros[ej.ejercicioId];
          return (
            <div key={`franja-${ej.id}`} className="flex flex-col gap-2 rounded-md bg-surface p-3">
              <div className="flex items-start justify-between gap-2 font-bold text-ink">
                <span className="flex min-w-0 items-center gap-2">
                  <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
                  <span className={claseTamanioNombre(ej.nombre)}>{ej.nombre}</span>
                </span>
                {ej.observaciones && (
                  <span className="max-w-[65%] text-right text-xs font-normal italic text-emerald-500">
                    {ej.observaciones}
                  </span>
                )}
              </div>

              <span className="flex items-center gap-1.5 text-xs font-normal uppercase tracking-wide text-muted">
                <span className="text-yellow-400">
                  Objetivo:{" "}
                  {formatearObjetivo(ej.series, ej.repeticiones, {
                    porLado: ej.porLado,
                    tipoMedida: ej.tipoMedida,
                    unidadTiempo: ej.unidadTiempo,
                    alFallo: ej.alFallo,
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
                media={ej.media}
                nombreEjercicio={ej.nombre}
                onAmpliar={(media, disparador) => onAmpliarMedia(media, ej.nombre, disparador)}
                className="scroll-blue flex snap-x gap-2 overflow-x-auto"
              />
            </div>
          );
        })}
      </div>

      {/* 3. Las vueltas: el orden real de ejecución */}
      <div className="flex flex-col gap-3">
        {/* Un solo encabezado para todas las vueltas (repetirlo vuelta por
            vuelta ensuciaría la tarjeta). Misma grilla que las filas de abajo
            y el mismo `px-3` que el padding de cada vuelta, así las columnas
            caen alineadas. */}
        <div className="grid grid-cols-[1.4fr_0.8fr_0.7fr_1fr] items-center gap-2 px-3 text-[0.65rem] font-bold uppercase tracking-wide">
          <span className="min-w-0 truncate text-muted">Ejercicio</span>
          <span className="text-center text-muted">{rotuloMedida}</span>
          <span className="text-center text-muted">Últ. vez</span>
          <span className="text-center text-blue-light">Hoy</span>
        </div>

        {Array.from({ length: vueltas }, (_, idx) => {
          const numeroSerie = idx + 1;
          // Solo los que llegan a esta serie: si uno tiene 3 y otro 4, la
          // vuelta 4 muestra una sola fila, sin renglón vacío.
          const deLaVuelta = grupo.filter((ej) => ej.series >= numeroSerie);

          return (
            <div key={numeroSerie} className="flex flex-col gap-1.5 rounded-md bg-surface p-3">
              <span className="flex items-center gap-2 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue text-xs font-bold text-ink">
                  {numeroSerie}
                </span>
                Vuelta {numeroSerie}
              </span>

              {deLaVuelta.map((ej) => {
                const clave = `${ej.id}-${numeroSerie}`;
                const valor = valores[clave] ?? { peso: "", repeticiones: "" };
                const pesoAnterior = ultimosRegistros[ej.ejercicioId]?.series.find(
                  (s) => s.numeroSerie === numeroSerie,
                )?.peso;

                return (
                  <div key={ej.id} className="grid grid-cols-[1.4fr_0.8fr_0.7fr_1fr] items-center gap-2">
                    <span className="min-w-0 truncate text-xs font-bold text-ink">{ej.nombre}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      name={`reps-${ej.id}-${numeroSerie}`}
                      value={valor.repeticiones}
                      onChange={(e) => onCambiarValor(clave, "repeticiones", e.target.value)}
                      aria-label={`${etiquetaColumnaCarga({ tipoMedida: ej.tipoMedida, unidadTiempo: ej.unidadTiempo })}, vuelta ${numeroSerie} de ${ej.nombre}`}
                      className="hover-field w-full rounded-md bg-surface-high px-2 py-1.5 text-center text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                    />
                    <span className="w-full px-1 text-center text-sm italic text-muted">
                      {ej.sinPeso ? "—" : pesoAnterior !== undefined ? pesoAnterior : "—"}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      name={`peso-${ej.id}-${numeroSerie}`}
                      value={valor.peso}
                      onChange={(e) => onCambiarValor(clave, "peso", e.target.value)}
                      disabled={ej.sinPeso}
                      placeholder={ej.sinPeso ? "—" : "kg"}
                      aria-label={`Kilos, vuelta ${numeroSerie} de ${ej.nombre}`}
                      className={`hover-field w-full rounded-md px-2 py-1.5 text-center text-sm outline-none transition-shadow focus:ring-2 focus:ring-blue-light ${
                        ej.sinPeso
                          ? "cursor-not-allowed border border-surface-high bg-surface text-muted opacity-50"
                          : "border border-blue-light/50 bg-surface-high text-ink"
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* 4. RPE y comentario, uno por ejercicio. Mismo componente que usa la
          tarjeta suelta; lo único distinto es que la etiqueta lleva el nombre,
          porque acá hay uno por ejercicio y hay que poder distinguirlos. */}
      {grupo.map((ej) => {
        const detalle = detalleEjercicio[ej.id] ?? { rpe: 5, comentario: "" };
        return (
          <div key={`rpe-${ej.id}`} className="flex flex-col gap-3 border-t border-surface pt-3">
            <BloqueRpe
              ejercicioId={ej.id}
              etiqueta={`Esfuerzo percibido — ${ej.nombre}`}
              rpe={detalle.rpe}
              comentario={detalle.comentario}
              comentarioAbierto={comentariosAbiertos.has(ej.id)}
              onCambiarRpe={(valor) => onCambiarDetalle(ej.id, "rpe", valor)}
              onCambiarComentario={(valor) => onCambiarDetalle(ej.id, "comentario", valor)}
              onToggleComentario={() => onToggleComentario(ej.id)}
            />
          </div>
        );
      })}
    </fieldset>
  );
}

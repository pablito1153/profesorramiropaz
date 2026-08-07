"use client";

import { Repeat } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { cantidadDeVueltas, nombreDeGrupo } from "@/lib/agrupamiento";
import { etiquetaColumnaCarga } from "@/lib/repeticiones";
import { CampoCargaSerie, SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { BloqueRpe } from "@/components/BloqueRpe";
import { SelectorEjercicioGrupo } from "./SelectorEjercicioGrupo";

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
  valores: Record<string, ValorSerie>;
  detalleEjercicio: Record<string, { rpe: number; comentario: string }>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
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
          {/* Siempre "segundos": lo que se carga es el total, no la unidad con
              la que el ejercicio quedó planificado. */}
          <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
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

      {/* 2. Los ejercicios del grupo, de a uno por vez. Sus datos viven acá
          porque en la tabla por vueltas ya no hay un lugar natural por
          ejercicio. */}
      <SelectorEjercicioGrupo
        grupo={grupo}
        ultimosRegistros={ultimosRegistros}
        onAmpliarMedia={onAmpliarMedia}
      />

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
                const valor = valores[clave] ?? SERIE_VACIA;
                const pesoAnterior = ultimosRegistros[ej.ejercicioId]?.series.find(
                  (s) => s.numeroSerie === numeroSerie,
                )?.peso;

                return (
                  <div
                    key={ej.id}
                    className={`grid items-center gap-2 ${
                      ej.tipoMedida === "tiempo"
                        ? "grid-cols-[1fr_1.5fr_0.5fr_0.8fr]"
                        : "grid-cols-[1.4fr_0.8fr_0.7fr_1fr]"
                    }`}
                  >
                    <span className="min-w-0 truncate text-xs font-bold text-ink">{ej.nombre}</span>
                    <CampoCargaSerie
                      ejercicio={ej}
                      valor={valor}
                      clave={clave}
                      numeroSerie={numeroSerie}
                      etiquetaSerie="vuelta"
                      onCambiar={onCambiarValor}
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

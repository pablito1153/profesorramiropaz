"use client";

import { Check, CopyCheck, Link2, Trophy } from "lucide-react";
import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { cantidadDeVueltas } from "@/lib/agrupamiento";
import { normalizarDecimal } from "@/lib/numero";
import { pesoDeFila, serieRecordDeHoy } from "@/lib/progreso";
import { ejerciciosDeLaSerie, nombreCombinado, objetivoCombinado, renglonesDeSerie } from "@/lib/serie-combinada";
import { BloqueRpe } from "@/components/BloqueRpe";
import { CarruselDemo } from "@/components/CarruselDemo";
import { CampoCargaSerie, SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";

/**
 * Ejercicios que se hacen seguidos, sin parar, adentro de la misma serie
 * ("10 bolitas + 10 crunch", ver `esGrupoSeguido`). A diferencia de una biserie
 * (`GrupoAlternado`), acá la serie es una sola: se ven todos los ejercicios
 * juntos, se marca una vez y el descanso arranca recién al terminar el último.
 *
 * Hacia el servidor no cambia nada: cada ejercicio manda sus campos de siempre
 * y queda registrado por separado, con sus kilos y su récord. El esfuerzo se
 * pregunta una vez por la serie entera y se guarda en todos; el comentario va
 * con el primero, para que al profe no le llegue repetido.
 */
export function SerieCombinada({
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
  detalleEjercicio: Record<string, DetalleEjercicio>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const series = Array.from({ length: cantidadDeVueltas(grupo) }, (_, i) => i + 1);
  const primero = grupo[0];
  const detalle = detalleEjercicio[primero.id] ?? { rpe: null, comentario: "" };

  /** Kilos de la última vez para ese renglón: la misma serie si existió, o los últimos que cargó. */
  function pesoAnterior(ejercicio: EjercicioPlanificado, numeroSerie: number, bajada: number | null): number | null {
    const anteriores = (ultimosRegistros[ejercicio.ejercicioId]?.series ?? []).filter(
      (s) => bajada === null || (s.bajada ?? 1) === bajada,
    );
    const misma = anteriores.find((s) => s.numeroSerie === numeroSerie);
    if (misma) return misma.peso;
    return [...anteriores].reverse().find((s) => s.peso !== null)?.peso ?? null;
  }

  // La serie que lleva el récord de cada ejercicio (en un drop set no se marca acá).
  const recordDe = new Map(
    grupo
      .filter((e) => !e.sinPeso && !e.bajadas)
      .map((e) => [
        e.id,
        serieRecordDeHoy(
          Array.from({ length: e.series }, (_, i) => ({
            numeroSerie: i + 1,
            peso: pesoDeFila(valores[`${e.id}-${i + 1}`]?.peso),
            repeticiones: 0,
          })),
          ultimosRegistros[e.ejercicioId]?.mejorPeso ?? null,
        ),
      ]),
  );

  const hayPesosAnteriores = grupo.some(
    (e) => !e.sinPeso && (ultimosRegistros[e.ejercicioId]?.series ?? []).some((s) => s.peso !== null && s.peso > 0),
  );

  function repetirKilos() {
    for (const numeroSerie of series) {
      for (const { ejercicio, bajada, clave } of renglonesDeSerie(grupo, numeroSerie)) {
        const peso = ejercicio.sinPeso ? null : pesoAnterior(ejercicio, numeroSerie, bajada);
        if (peso !== null) onCambiarValor(clave, "peso", String(peso));
      }
    }
  }

  /**
   * Marca la serie en todos sus ejercicios. Va en orden y el último es el que
   * vale para el temporizador: el descanso es el que puso el profe ahí.
   */
  function marcar(numeroSerie: number, completa: boolean) {
    for (const e of ejerciciosDeLaSerie(grupo, numeroSerie)) onCambiarValor(`${e.id}-${numeroSerie}`, "completa", completa ? "1" : "");
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-lg border border-ink/5 bg-surface-high p-4 shadow-[inset_0_1px_0_rgb(255_255_255_/_4%)]">
      <legend className="sr-only">Misma serie: {nombreCombinado(grupo)}</legend>

      {grupo.map((ej) => (
        <div key={`hidden-${ej.id}`} className="contents">
          <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
          <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
          <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
          {/* Siempre "segundos": lo que se carga es el total, no la unidad del plan. */}
          <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
          <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />
          <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
        </div>
      ))}

      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-2 text-base font-bold text-blue-light">
          <Link2 className="h-4 w-4 shrink-0" />
          En la misma serie
        </span>
        <span className="text-sm text-body">
          Hacé {grupo.length === 2 ? "los dos" : `los ${grupo.length}`} seguidos, sin parar. Descansás al terminar la serie.
        </span>
      </div>

      {grupo.map((ej) => (
        <div key={ej.id} className="flex flex-col gap-3 rounded-lg bg-surface p-3">
          <EncabezadoEjercicio ejercicio={ej} ultimoRegistro={ultimosRegistros[ej.ejercicioId]} />
          <CarruselDemo
            media={ej.media}
            nombreEjercicio={ej.nombre}
            onAmpliar={(media, disparador) => onAmpliarMedia(media, ej.nombre, disparador)}
          />
        </div>
      ))}

      <div className="flex flex-col gap-2">
        {hayPesosAnteriores && (
          <button
            type="button"
            onClick={repetirKilos}
            className="flex w-fit items-center gap-1.5 self-end rounded-full border border-blue-light/30 px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:border-blue-light hover:bg-blue-light/10"
          >
            <CopyCheck className="h-3.5 w-3.5" />
            Repetir kilos de la última vez
          </button>
        )}

        {series.map((numeroSerie) => {
          const enEsta = ejerciciosDeLaSerie(grupo, numeroSerie);
          const completa = enEsta.every((e) => Boolean(valores[`${e.id}-${numeroSerie}`]?.completa));
          return (
            <div
              key={numeroSerie}
              className={`flex flex-col gap-2 rounded-lg px-2.5 py-2.5 transition-colors ${
                completa ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/30" : "bg-surface"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => marcar(numeroSerie, !completa)}
                  aria-pressed={completa}
                  aria-label={`Marcar serie ${numeroSerie} de ${nombreCombinado(enEsta)} como ${completa ? "no completa" : "completa"}`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-ink transition-[background-color,transform] duration-150 active:scale-90 ${
                    completa ? "glow-emerald bg-emerald-600" : "bg-blue hover:bg-blue-light"
                  }`}
                >
                  {completa ? <Check className="h-4 w-4" strokeWidth={3} /> : numeroSerie}
                </button>
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">Serie {numeroSerie}</span>
                  <span className="text-lg font-extrabold text-ink">{objetivoCombinado(grupo, numeroSerie)}</span>
                </span>
              </div>

              {renglonesDeSerie(grupo, numeroSerie).map(({ ejercicio, bajada, clave }) => {
                const valor = valores[clave] ?? SERIE_VACIA;
                const anterior = ejercicio.sinPeso ? null : pesoAnterior(ejercicio, numeroSerie, bajada);
                const esRecord = bajada === null && recordDe.get(ejercicio.id) === numeroSerie;
                const donde = `${bajada === null ? "" : `bajada ${bajada}, `}serie ${numeroSerie} de ${ejercicio.nombre}`;
                return (
                  <div key={clave} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-ink/5 pt-2">
                    <span className="min-w-[7rem] flex-1 text-sm font-semibold leading-tight text-body">
                      {ejercicio.nombre}
                      {bajada !== null && <span className="text-xs text-muted"> · bajada {bajada}</span>}
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                      <span className={`flex items-center gap-1 ${ejercicio.tipoMedida === "tiempo" ? "w-44" : "w-[5.5rem]"}`}>
                        <span className="min-w-0 flex-1">
                          {bajada === null ? (
                            <CampoCargaSerie
                              ejercicio={ejercicio}
                              valor={valor}
                              clave={clave}
                              numeroSerie={numeroSerie}
                              etiquetaSerie="serie"
                              onCambiar={onCambiarValor}
                            />
                          ) : (
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              name={`reps-${clave}`}
                              value={valor.repeticiones}
                              onChange={(e) => onCambiarValor(clave, "repeticiones", e.target.value)}
                              aria-label={`Reps, ${donde}`}
                              className="hover-field w-full min-w-0 rounded-md bg-surface-high px-2 py-1.5 text-center text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                            />
                          )}
                        </span>
                        {ejercicio.tipoMedida !== "tiempo" && <span className="text-xs text-muted">reps</span>}
                      </span>
                      {!ejercicio.sinPeso && (
                        <span className="flex w-[5rem] items-center gap-1">
                          <span className="relative min-w-0 flex-1">
                            {/* Texto con teclado decimal, por lo mismo que en TablaSeriesEjercicio. */}
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              name={`peso-${clave}`}
                              value={valor.peso}
                              onChange={(e) => onCambiarValor(clave, "peso", normalizarDecimal(e.target.value))}
                              placeholder={anterior !== null && anterior > 0 ? String(anterior) : "–"}
                              aria-label={`Kilos, ${donde}${esRecord ? " (récord personal)" : ""}`}
                              className={`hover-field w-full rounded-md px-2 py-1.5 text-center text-sm outline-none transition-shadow placeholder:text-muted/60 focus:ring-2 focus:ring-blue-light ${
                                esRecord
                                  ? "border border-yellow-400 bg-yellow-400/10 font-bold text-ink"
                                  : "border border-blue-light/50 bg-surface-high text-ink"
                              }`}
                            />
                            {esRecord && (
                              <span
                                aria-hidden="true"
                                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-yellow-400 text-night shadow-[0_4px_12px_-4px_rgb(250_204_21_/_80%)]"
                              >
                                <Trophy className="h-3 w-3" />
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-muted">kg</span>
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Una sola pregunta por la serie entera; los demás ejercicios mandan el mismo esfuerzo. */}
      <BloqueRpe
        ejercicioId={primero.id}
        etiqueta="Esfuerzo de toda la serie"
        rpe={detalle.rpe}
        comentario={detalle.comentario}
        comentarioAbierto={comentariosAbiertos.has(primero.id)}
        onCambiarRpe={(valor) => grupo.forEach((e) => onCambiarDetalle(e.id, "rpe", valor))}
        onCambiarComentario={(valor) => onCambiarDetalle(primero.id, "comentario", valor)}
        onToggleComentario={() => onToggleComentario(primero.id)}
        ficha={detalle.ficha ?? null}
        onCambiarFicha={(valor) => onCambiarDetalle(primero.id, "ficha", valor)}
      />
      {detalle.rpe !== null &&
        grupo.slice(1).map((e) => <input key={e.id} type="hidden" name={`rpe-${e.id}`} value={detalle.rpe ?? ""} />)}
    </fieldset>
  );
}

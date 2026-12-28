"use client";

import { Check, CopyCheck, TrendingDown, Trophy } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { parsearBajadas, sufijoBajada } from "@/lib/drop-set";
import { normalizarDecimal } from "@/lib/numero";
import { pesoDeFila } from "@/lib/progreso";
import { SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";

const COLUMNAS = "grid-cols-[2.75rem_1fr_0.8fr_1.15fr]";

/**
 * La carga de un ejercicio en drop set (ver lib/drop-set.ts): cada serie es
 * un bloque con una fila por bajada, y cada bajada tiene sus reps y sus kilos.
 * Es la variante de `TablaSeriesEjercicio` para estos ejercicios, con las
 * mismas ayudas: kilos de la última vez como placeholder, "Repetir kilos" y la
 * marca de récord.
 *
 * La marca de "hecha" va por serie y no por bajada (clave `<id>-<serie>`):
 * entre bajadas no hay descanso, así que el temporizador recién arranca al
 * terminar la serie completa. Los inputs de cada bajada se llaman
 * `peso-<id>-<serie>-b<bajada>` / `reps-<id>-<serie>-b<bajada>`.
 */
export function TablaDropSet({
  ejercicio,
  valores,
  ultimoRegistro,
  onCambiarValor,
}: {
  ejercicio: EjercicioPlanificado;
  valores: Record<string, ValorSerie>;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
}) {
  const bajadas = parsearBajadas(ejercicio.bajadas) ?? [];
  const series = Array.from({ length: ejercicio.series }, (_, i) => i + 1);
  const anteriores = ultimoRegistro?.series ?? [];

  /**
   * Kilos de la última vez para esta bajada: la misma serie y bajada si
   * existió; si no, la última vez que hizo esa bajada. Una serie normal de
   * antes cuenta como bajada 1 (así el primer drop set ya arranca con una
   * referencia). Nunca se inventa una bajada a partir de otra.
   */
  const pesoAnteriorDe = (numeroSerie: number, bajada: number): number | null => {
    const misma = anteriores.find((s) => s.numeroSerie === numeroSerie && (s.bajada ?? 1) === bajada);
    if (misma) return misma.peso;
    return [...anteriores].reverse().find((s) => (s.bajada ?? 1) === bajada && s.peso !== null)?.peso ?? null;
  };
  const hayPesosAnteriores = anteriores.some((s) => s.peso !== null && s.peso > 0);

  const clave = (numeroSerie: number, bajada: number) => `${ejercicio.id}-${sufijoBajada(numeroSerie, bajada)}`;

  // Récord: una sola celda, la de más kilos del día, si supera la mejor marca.
  let celdaRecord: string | null = null;
  const mejor = ultimoRegistro?.mejorPeso ?? null;
  if (mejor !== null) {
    let maximo = mejor;
    for (const numeroSerie of series) {
      bajadas.forEach((_, i) => {
        const peso = pesoDeFila(valores[clave(numeroSerie, i + 1)]?.peso);
        if (peso !== null && peso > maximo) {
          maximo = peso;
          celdaRecord = clave(numeroSerie, i + 1);
        }
      });
    }
  }

  function repetirKilos() {
    for (const numeroSerie of series) {
      bajadas.forEach((_, i) => {
        const peso = pesoAnteriorDe(numeroSerie, i + 1);
        if (peso !== null) onCambiarValor(clave(numeroSerie, i + 1), "peso", String(peso));
      });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm text-body">
          <TrendingDown className="h-4 w-4 shrink-0 text-blue-light" />
          Bajá el peso y seguí, sin descansar entre bajadas.
        </span>
        {hayPesosAnteriores && (
          <button
            type="button"
            onClick={repetirKilos}
            className="ml-auto flex min-h-11 w-fit items-center gap-2 rounded-[10px] border border-ink/15 px-3.5 text-sm font-semibold text-ink outline-none transition-colors hover:border-ink/40 focus-visible:ring-2 focus-visible:ring-ink"
          >
            <CopyCheck className="h-4 w-4 text-blue-light" />
            Repetir kilos de la última vez
          </button>
        )}
      </div>

      <div className={`grid items-center gap-x-2 px-1.5 ${COLUMNAS}`}>
        <span className="text-center text-sm font-medium text-muted">Bajada</span>
        <span className="text-center text-sm font-medium text-muted">Reps</span>
        <span className="text-center text-sm font-medium text-muted">Últ. vez</span>
        <span className="text-center text-sm font-bold text-ink">Hoy</span>
      </div>

      {series.map((numeroSerie) => {
        const claveSerie = `${ejercicio.id}-${numeroSerie}`;
        const completa = Boolean((valores[claveSerie] ?? SERIE_VACIA).completa);

        return (
          <div
            key={numeroSerie}
            data-hecha={completa || undefined}
            className="fila-serie flex flex-col gap-1.5 p-1.5"
          >
            <div className="flex items-center gap-2">
              {/* Marca de la serie entera: es la que arranca el descanso. */}
              <button
                type="button"
                onClick={() => onCambiarValor(claveSerie, "completa", completa ? "" : "1")}
                aria-pressed={completa}
                aria-label={`Marcar serie ${numeroSerie} de ${ejercicio.nombre} como ${completa ? "no completa" : "completa"}`}
                className="boton-serie"
              >
                {completa ? <Check className="marca-hecha h-6 w-6" strokeWidth={3} /> : numeroSerie}
              </button>
              <span className="text-sm font-semibold text-ink">
                Serie {numeroSerie}, drop set
              </span>
            </div>

            {bajadas.map((_, i) => {
              const bajada = i + 1;
              const claveBajada = clave(numeroSerie, bajada);
              const valor = valores[claveBajada] ?? SERIE_VACIA;
              const anterior = pesoAnteriorDe(numeroSerie, bajada);
              const esRecord = claveBajada === celdaRecord;
              const donde = `bajada ${bajada} de la serie ${numeroSerie} de ${ejercicio.nombre}`;

              return (
                <div key={bajada} className={`grid items-center gap-x-2 ${COLUMNAS}`}>
                  <span className="flex items-center justify-center gap-0.5 text-base font-bold text-body">
                    {bajada > 1 && <TrendingDown aria-hidden className="h-3 w-3" />}
                    {bajada}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    name={`reps-${ejercicio.id}-${sufijoBajada(numeroSerie, bajada)}`}
                    value={valor.repeticiones}
                    onChange={(e) => onCambiarValor(claveBajada, "repeticiones", e.target.value)}
                    aria-label={`Reps, ${donde}`}
                    className="campo-serie"
                  />
                  <span className="text-center text-base tabular-nums text-body">
                    {anterior ?? "—"}
                  </span>
                  <span className="relative">
                    {/* Texto con teclado decimal, por lo mismo que en TablaSeriesEjercicio. */}
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      name={`peso-${ejercicio.id}-${sufijoBajada(numeroSerie, bajada)}`}
                      value={valor.peso}
                      onChange={(e) => onCambiarValor(claveBajada, "peso", normalizarDecimal(e.target.value))}
                      placeholder={anterior !== null && anterior > 0 ? String(anterior) : "kg"}
                      aria-label={`Kilos, ${donde}${esRecord ? " (récord personal)" : ""}`}
                      data-hoy
                      data-record={esRecord || undefined}
                      className="campo-serie"
                    />
                    {esRecord && (
                      <span
                        aria-hidden="true"
                        className="marca-record absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-md bg-ambar-light text-night"
                      >
                        <Trophy className="h-3 w-3" />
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
  );
}

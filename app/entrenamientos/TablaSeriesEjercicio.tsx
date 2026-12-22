"use client";

import { Check, CopyCheck, Trophy } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { etiquetaColumnaCarga } from "@/lib/repeticiones";
import { normalizarDecimal } from "@/lib/numero";
import { pesoDeFila, serieRecordDeHoy } from "@/lib/progreso";
import { CampoCargaSerie, SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { TablaDropSet } from "./TablaDropSet";

/**
 * La grilla donde el alumno carga UN ejercicio: una fila por serie, con lo que
 * hizo (reps o tiempo), los kilos de la última vez como referencia y los kilos
 * de hoy.
 *
 * Vive aparte porque la comparten la tarjeta de ejercicio suelto y cada panel
 * de un grupo alternado — desde que el grupo se carga por ejercicio y no por
 * vueltas, las dos dibujan exactamente la misma tabla.
 *
 * No incluye los chips de objetivo y última vez: van en `EncabezadoEjercicio`,
 * que ponen los llamadores arriba de la tabla.
 *
 * Cada serie es su propia fila (misma grilla que el encabezado, repetida), así
 * puede tener fondo propio: se tiñe de verde esmeralda cuando el alumno la
 * marca como hecha tocando su número.
 *
 * Kilos (2026-09-24): el de la última vez aparece de placeholder (una ayuda,
 * no un valor: si no escribe nada queda vacío y se guarda "no cargado"), y un
 * botón los copia todos de un toque. Si el kilo supera el mejor que cargó
 * alguna vez en el ejercicio, el casillero lo marca como récord (sólo la
 * serie de más kilos del día, ver `serieRecordDeHoy`).
 */
export function TablaSeriesEjercicio({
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
  if (ejercicio.bajadas) {
    return (
      <TablaDropSet ejercicio={ejercicio} valores={valores} ultimoRegistro={ultimoRegistro} onCambiarValor={onCambiarValor} />
    );
  }

  // Por tiempo la columna de carga lleva dos casilleros y el botón del
  // cronómetro, así que se le da bastante más lugar que a un campo de
  // repeticiones.
  const columnas =
    ejercicio.tipoMedida === "tiempo" ? "grid-cols-[0.45fr_2fr_0.7fr_0.85fr]" : "grid-cols-[0.6fr_0.8fr_1fr_1fr]";

  const pesoAnteriorDe = (numeroSerie: number) => {
    const series = ultimoRegistro?.series ?? [];
    const misma = series.find((s) => s.numeroSerie === numeroSerie);
    // Si esa serie existió pero sin kilos, no se inventa uno: queda vacía como la última vez.
    if (misma) return misma.peso;
    // Si hoy hay más series que la última vez, la de más va con el último peso que cargó.
    return [...series].reverse().find((s) => s.peso !== null)?.peso ?? null;
  };
  const hayPesosAnteriores = !ejercicio.sinPeso && (ultimoRegistro?.series ?? []).some((s) => s.peso !== null && s.peso > 0);
  // Una sola serie lleva el récord aunque varias superen la marca anterior: la de más kilos.
  const serieRecord = ejercicio.sinPeso
    ? null
    : serieRecordDeHoy(
        Array.from({ length: ejercicio.series }, (_, idx) => ({
          numeroSerie: idx + 1,
          peso: pesoDeFila(valores[`${ejercicio.id}-${idx + 1}`]?.peso),
          repeticiones: 0,
        })),
        ultimoRegistro?.mejorPeso ?? null,
      );

  function repetirKilos() {
    for (let numeroSerie = 1; numeroSerie <= ejercicio.series; numeroSerie++) {
      const peso = pesoAnteriorDe(numeroSerie);
      if (peso !== null) onCambiarValor(`${ejercicio.id}-${numeroSerie}`, "peso", String(peso));
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {hayPesosAnteriores && (
        <button
          type="button"
          onClick={repetirKilos}
          className="flex w-fit items-center min-h-10 gap-1.5 self-end rounded-lg bg-blue-light/10 px-3 text-sm font-bold text-blue-light transition-colors hover:bg-blue-light/20"
        >
          <CopyCheck className="h-3.5 w-3.5" />
          Repetir kilos de la última vez
        </button>
      )}
      <div className={`grid items-center gap-x-2 px-2 ${columnas}`}>
        <span className="text-center text-xs font-semibold text-muted">Serie</span>
        <span className="text-center text-xs font-semibold text-muted">
          {etiquetaColumnaCarga({ tipoMedida: ejercicio.tipoMedida, unidadTiempo: ejercicio.unidadTiempo })}
        </span>
        <span
          className={`text-center text-xs font-semibold ${ejercicio.sinPeso ? "text-muted/50" : "text-muted"}`}
        >
          Últ. vez
        </span>
        <span
          className={`text-center text-xs font-semibold ${ejercicio.sinPeso ? "text-muted/50" : "text-blue-light"}`}
        >
          Hoy
        </span>
      </div>

      {Array.from({ length: ejercicio.series }, (_, idx) => {
        const numeroSerie = idx + 1;
        const clave = `${ejercicio.id}-${numeroSerie}`;
        const valor = valores[clave] ?? SERIE_VACIA;
        const pesoAnterior = ultimoRegistro?.series.find((s) => s.numeroSerie === numeroSerie)?.peso;
        const esRecord = numeroSerie === serieRecord;
        const sugerido = pesoAnteriorDe(numeroSerie);

        return (
          <div
            key={numeroSerie}
            className={`grid items-center gap-x-2 rounded-xl px-1.5 py-1.5 transition-colors ${columnas} ${
              valor.completa ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/30" : "bg-night/45"
            }`}
          >
            {/* Marca puramente visual: el alumno la toca para llevar la cuenta
                de qué series ya hizo. No condiciona el guardado ni viaja al
                servidor (ver `ValorSerie.completa`). */}
            <button
              type="button"
              onClick={() => onCambiarValor(clave, "completa", valor.completa ? "" : "1")}
              aria-pressed={Boolean(valor.completa)}
              aria-label={`Marcar serie ${numeroSerie} de ${ejercicio.nombre} como ${valor.completa ? "no completa" : "completa"}`}
              className={`mx-auto flex h-11 w-11 items-center justify-center rounded-lg font-display text-2xl leading-none text-ink transition-[background-color,transform] duration-150 active:scale-90 ${
                valor.completa ? "bg-emerald-600" : "bg-surface-high ring-1 ring-inset ring-ink/20 hover:bg-blue"
              }`}
            >
              {valor.completa ? <Check className="h-6 w-6" strokeWidth={3} /> : numeroSerie}
            </button>
            <CampoCargaSerie
              ejercicio={ejercicio}
              valor={valor}
              clave={clave}
              numeroSerie={numeroSerie}
              etiquetaSerie="serie"
              onCambiar={onCambiarValor}
            />
            <span className="w-full text-center text-base tabular-nums text-muted">
              {ejercicio.sinPeso || pesoAnterior === undefined || pesoAnterior === null ? "—" : pesoAnterior}
            </span>
            <span className="relative">
            <input
              // Texto con teclado decimal, no `type="number"`: el número nativo
              // depende del idioma del navegador y en muchos rechaza la coma
              // (o el punto). Así entra cualquiera de las dos y
              // `normalizarDecimal` guarda siempre con punto. Tampoco hay
              // `step`: 62,3 kg no tiene que bloquear el envío del formulario.
              type="text"
              inputMode="decimal"
              autoComplete="off"
              name={`peso-${ejercicio.id}-${numeroSerie}`}
              value={valor.peso}
              onChange={(e) => onCambiarValor(clave, "peso", normalizarDecimal(e.target.value))}
              disabled={ejercicio.sinPeso}
              placeholder={ejercicio.sinPeso ? "—" : sugerido !== null && sugerido > 0 ? String(sugerido) : "kg"}
              aria-label={`Kilos, serie ${numeroSerie} de ${ejercicio.nombre}${esRecord ? " (récord personal)" : ""}`}
              className={`hover-field h-11 w-full rounded-lg px-1 text-center text-lg font-bold tabular-nums outline-none transition-shadow placeholder:font-medium placeholder:text-muted focus:ring-2 focus:ring-blue-light ${
                ejercicio.sinPeso
                  ? "cursor-not-allowed border border-surface-high bg-surface text-muted opacity-50"
                  : esRecord
                    ? "border border-yellow-400 bg-yellow-400/10 font-bold text-ink"
                    : "border border-blue-light/60 bg-surface-high text-ink"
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
          </div>
        );
      })}
    </div>
  );
}

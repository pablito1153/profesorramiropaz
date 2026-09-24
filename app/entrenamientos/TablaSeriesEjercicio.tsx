"use client";

import { Check } from "lucide-react";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { etiquetaColumnaCarga } from "@/lib/repeticiones";
import { CampoCargaSerie, SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";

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
  // Por tiempo la columna de carga lleva dos casilleros y el botón del
  // cronómetro, así que se le da bastante más lugar que a un campo de
  // repeticiones.
  const columnas =
    ejercicio.tipoMedida === "tiempo" ? "grid-cols-[0.45fr_2fr_0.7fr_0.85fr]" : "grid-cols-[0.6fr_0.8fr_1fr_1fr]";

  return (
    <div className="flex flex-col gap-1.5">
      <div className={`grid items-center gap-x-2 px-2 ${columnas}`}>
        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">Serie</span>
        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
          {etiquetaColumnaCarga({ tipoMedida: ejercicio.tipoMedida, unidadTiempo: ejercicio.unidadTiempo })}
        </span>
        <span
          className={`text-center text-[0.65rem] font-bold uppercase tracking-wide ${ejercicio.sinPeso ? "text-muted/50" : "text-muted"}`}
        >
          Últ. vez
        </span>
        <span
          className={`text-center text-[0.65rem] font-bold uppercase tracking-wide ${ejercicio.sinPeso ? "text-muted/50" : "text-blue-light"}`}
        >
          Hoy
        </span>
      </div>

      {Array.from({ length: ejercicio.series }, (_, idx) => {
        const numeroSerie = idx + 1;
        const clave = `${ejercicio.id}-${numeroSerie}`;
        const valor = valores[clave] ?? SERIE_VACIA;
        const pesoAnterior = ultimoRegistro?.series.find((s) => s.numeroSerie === numeroSerie)?.peso;

        return (
          <div
            key={numeroSerie}
            className={`grid items-center gap-x-2 rounded-lg px-2 py-1.5 transition-colors ${columnas} ${
              valor.completa ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/30" : "bg-surface"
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
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold text-ink transition-[background-color,transform] duration-150 active:scale-90 ${
                valor.completa ? "glow-emerald bg-emerald-600" : "bg-blue hover:bg-blue-light"
              }`}
            >
              {valor.completa ? <Check className="h-4 w-4" strokeWidth={3} /> : numeroSerie}
            </button>
            <CampoCargaSerie
              ejercicio={ejercicio}
              valor={valor}
              clave={clave}
              numeroSerie={numeroSerie}
              etiquetaSerie="serie"
              onCambiar={onCambiarValor}
            />
            <span className="w-full rounded-md bg-transparent px-2 py-1.5 text-center text-sm italic text-muted">
              {ejercicio.sinPeso ? "—" : pesoAnterior !== undefined ? pesoAnterior : "—"}
            </span>
            <input
              type="number"
              inputMode="decimal"
              // `any`, no un paso fijo: con step="0.5" el navegador bloqueaba
              // el envío del formulario (constraint validation nativa) para
              // cualquier peso que no fuera múltiplo de 0.5 — por ejemplo
              // 62,3kg. Los kilos siguen siendo decimales igual (`Number()`
              // en el server ya los soportaba, ver `actions.ts`).
              step="any"
              min="0"
              name={`peso-${ejercicio.id}-${numeroSerie}`}
              value={valor.peso}
              onChange={(e) => onCambiarValor(clave, "peso", e.target.value)}
              disabled={ejercicio.sinPeso}
              placeholder={ejercicio.sinPeso ? "—" : "kg"}
              aria-label={`Kilos, serie ${numeroSerie} de ${ejercicio.nombre}`}
              className={`hover-field w-full rounded-md px-2 py-1.5 text-center text-sm outline-none transition-shadow focus:ring-2 focus:ring-blue-light ${
                ejercicio.sinPeso
                  ? "cursor-not-allowed border border-surface-high bg-surface text-muted opacity-50"
                  : "border border-blue-light/50 bg-surface-high text-ink"
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

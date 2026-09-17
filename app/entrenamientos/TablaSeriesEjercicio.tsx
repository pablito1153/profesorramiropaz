"use client";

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
 * No incluye la línea de "Objetivo · Última vez": en la tarjeta suelta va justo
 * arriba de la tabla, pero en el grupo ya viene dentro de la franja del
 * ejercicio, así que la pone cada llamador donde le corresponde.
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
  return (
    // Por tiempo la columna de carga lleva dos casilleros y el botón del
    // cronómetro, así que se le da bastante más lugar que a un campo de
    // repeticiones.
    <div
      className={`grid items-center gap-x-2 gap-y-2 rounded-md bg-surface p-3 ${
        ejercicio.tipoMedida === "tiempo"
          ? "grid-cols-[0.45fr_2fr_0.7fr_0.85fr]"
          : "grid-cols-[0.6fr_0.8fr_1fr_1fr]"
      }`}
    >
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

      {Array.from({ length: ejercicio.series }, (_, idx) => {
        const numeroSerie = idx + 1;
        const clave = `${ejercicio.id}-${numeroSerie}`;
        const valor = valores[clave] ?? SERIE_VACIA;
        const pesoAnterior = ultimoRegistro?.series.find((s) => s.numeroSerie === numeroSerie)?.peso;

        return (
          <div key={numeroSerie} className="contents">
            {/* Marca puramente visual: el alumno la toca para llevar la cuenta
                de qué series ya hizo. No condiciona el guardado ni viaja al
                servidor (ver `ValorSerie.completa`). */}
            <button
              type="button"
              onClick={() => onCambiarValor(clave, "completa", valor.completa ? "" : "1")}
              aria-pressed={Boolean(valor.completa)}
              aria-label={`Marcar serie ${numeroSerie} de ${ejercicio.nombre} como ${valor.completa ? "no completa" : "completa"}`}
              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold text-ink transition-colors ${
                valor.completa ? "bg-emerald-600" : "bg-blue hover:bg-blue-light"
              }`}
            >
              {numeroSerie}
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

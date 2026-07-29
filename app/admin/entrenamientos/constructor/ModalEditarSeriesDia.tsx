"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Layers, X } from "lucide-react";
import {
  conCantidadDeSeriesCambiada,
  conValorDeSerieCambiado,
  valoresPorSerie,
  type TipoMedida,
} from "@/lib/repeticiones";
import type { BloqueBorrador, EjercicioBorrador } from "./tipos";

/**
 * Edita series/repeticiones/tiempo/lado de TODOS los ejercicios del día de
 * una, agrupados por bloque — la alternativa rápida a abrir la tarjeta de
 * cada ejercicio una por una. Escribe directo sobre el mismo `borrador` en
 * memoria del constructor (vía `onCambiarEjercicio`, mismo patrón que ya usa
 * `BloqueRutina`), así que no tiene guardado propio: cerrar este modal no
 * descarta nada, y la barra "Confirmar cambios" de siempre sigue siendo la
 * que persiste a la base.
 */
export function ModalEditarSeriesDia({
  abierto,
  bloques,
  onCerrar,
  onCambiarEjercicio,
}: {
  abierto: boolean;
  bloques: BloqueBorrador[];
  onCerrar: () => void;
  onCambiarEjercicio: (bloqueClave: string, ejercicioClave: string, cambios: Partial<EjercicioBorrador>) => void;
}) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  const bloquesConContenido = bloques.filter((b) => b.ejercicios.length > 0);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          role="dialog"
          aria-modal="true"
          aria-label="Editar repeticiones y tiempos del día"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-[min(95vw,52rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold uppercase tracking-wide text-ink">Editar repeticiones/tiempos</p>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="shrink-0 text-muted transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="scroll-blue flex flex-col gap-4 overflow-y-auto">
              {bloquesConContenido.length === 0 ? (
                <p className="text-sm text-muted">Este día todavía no tiene ejercicios.</p>
              ) : (
                bloquesConContenido.map((bloque) => (
                  <section key={bloque.clave} className="flex flex-col gap-2 rounded-md bg-surface p-3">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      {bloque.nombre}
                    </h4>

                    <div className="grid grid-cols-[minmax(9rem,1.2fr)_3.5rem_1fr_5.5rem_5.5rem] items-center gap-x-3 gap-y-2">
                      <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">Ejercicio</span>
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        Series
                      </span>
                      <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        Repeticiones
                      </span>
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        ¿Por tiempo?
                      </span>
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        ¿Por lado?
                      </span>

                      {bloque.ejercicios.map((ejercicio) => (
                        <FilaEjercicio
                          key={ejercicio.clave}
                          ejercicio={ejercicio}
                          onCambiar={(cambios) => onCambiarEjercicio(bloque.clave, ejercicio.clave, cambios)}
                        />
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={onCerrar}
              className="rounded-full bg-blue-light py-2 text-sm font-bold text-night transition-colors hover:brightness-110"
            >
              Listo
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FilaEjercicio({
  ejercicio,
  onCambiar,
}: {
  ejercicio: EjercicioBorrador;
  onCambiar: (cambios: Partial<EjercicioBorrador>) => void;
}) {
  const { series, repeticiones, porLado, tipoMedida } = ejercicio;
  const valores = valoresPorSerie(series, repeticiones);

  function cambiarCantidadDeSeries(nuevaCantidad: number) {
    onCambiar(conCantidadDeSeriesCambiada(series, repeticiones, nuevaCantidad));
  }

  function cambiarValorDeSerie(indice: number, nuevoValor: number) {
    onCambiar(conValorDeSerieCambiado(series, repeticiones, indice, nuevoValor));
  }

  function cambiarTipoMedida(esPorTiempo: boolean) {
    const tipoMedida: TipoMedida = esPorTiempo ? "tiempo" : "repeticiones";
    onCambiar({ tipoMedida });
  }

  return (
    <div className="contents">
      <span className="truncate text-sm text-ink" title={ejercicio.nombre}>
        {ejercicio.nombre}
      </span>

      <input
        type="number"
        inputMode="numeric"
        min="1"
        value={series}
        aria-label={`Cantidad de series de ${ejercicio.nombre}`}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n) && n > 0) cambiarCantidadDeSeries(Math.floor(n));
        }}
        className="hover-field w-14 justify-self-center rounded-md bg-surface-high px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
      />

      <div className="flex flex-wrap gap-1.5">
        {valores.map((valor, indice) => (
          <input
            key={indice}
            type="number"
            inputMode="numeric"
            min="1"
            value={valor}
            aria-label={`Serie ${indice + 1} de ${ejercicio.nombre}`}
            onChange={(e) => {
              const n = Number(e.target.value);
              cambiarValorDeSerie(indice, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
            }}
            className="hover-field w-11 shrink-0 rounded-md bg-surface-high px-1 py-1.5 text-center text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        ))}
      </div>

      <label className="flex items-center justify-center gap-1.5">
        <input
          type="checkbox"
          checked={tipoMedida === "tiempo"}
          onChange={(e) => cambiarTipoMedida(e.target.checked)}
          aria-label={`¿${ejercicio.nombre} es por tiempo?`}
        />
      </label>

      <label className="flex items-center justify-center gap-1.5">
        <input
          type="checkbox"
          checked={porLado}
          onChange={(e) => onCambiar({ porLado: e.target.checked })}
          aria-label={`¿${ejercicio.nombre} es por lado?`}
        />
      </label>
    </div>
  );
}

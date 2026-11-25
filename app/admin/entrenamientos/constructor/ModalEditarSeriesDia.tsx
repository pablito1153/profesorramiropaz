"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Equal, Feather, Flame, Layers, Repeat2, StickyNote, Timer, X, type LucideIcon } from "lucide-react";
import {
  aSegundos,
  conCantidadDeSeriesCambiada,
  conValorDeSerieCambiado,
  esRepeticionesVariable,
  formatearRepeticiones,
  valoresPorSerie,
  type TipoMedida,
} from "@/lib/repeticiones";
import { InputNumeroSerie } from "./InputNumeroSerie";
import { InputTiempoSerie } from "./InputTiempoSerie";
import { BotonNotaPorDefecto } from "./NotaPorDefecto";
import type { BloqueBorrador, EjercicioBorrador } from "./tipos";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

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
  // Qué nota está abierta, si hay alguna. Vive acá y no en cada fila para que
  // el Escape de abajo sepa que tiene que dejarla cerrar sola: con el listener
  // por fila, una sola tecla cerraría la nota y la tabla entera de un saque.
  const [notaAbierta, setNotaAbierta] = useState<{ bloqueClave: string; ejercicioClave: string } | null>(null);

  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape" && !notaAbierta) onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar, notaAbierta]);

  // AMRAP/EMOM quedan afuera: son una sola serie por ejercicio y se editan en
  // su propia tarjeta; la grilla por serie no tiene nada que ofrecerles.
  const bloquesConContenido = bloques.filter((b) => b.ejercicios.length > 0 && b.modalidad === "normal");

  const ejercicioConNota = notaAbierta
    ? (bloquesConContenido
        .find((b) => b.clave === notaAbierta.bloqueClave)
        ?.ejercicios.find((e) => e.clave === notaAbierta.ejercicioClave) ?? null)
    : null;

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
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
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-[min(95vw,68rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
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

                    <div className="grid grid-cols-[minmax(8rem,1fr)_3.5rem_minmax(0,3fr)_6.5rem_5.5rem_5.5rem_5.5rem_3.5rem] items-center gap-x-3 gap-y-2">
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
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        ¿Sin peso?
                      </span>
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        ¿Al fallo?
                      </span>
                      <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                        Nota
                      </span>

                      {bloque.ejercicios.map((ejercicio) => (
                        <FilaEjercicio
                          key={ejercicio.clave}
                          ejercicio={ejercicio}
                          onCambiar={(cambios) => onCambiarEjercicio(bloque.clave, ejercicio.clave, cambios)}
                          onAbrirNota={() =>
                            setNotaAbierta({ bloqueClave: bloque.clave, ejercicioClave: ejercicio.clave })
                          }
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

          <ModalNota
            ejercicio={ejercicioConNota}
            onCambiar={(observaciones) =>
              notaAbierta && onCambiarEjercicio(notaAbierta.bloqueClave, notaAbierta.ejercicioClave, { observaciones })
            }
            onCerrar={() => setNotaAbierta(null)}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FilaEjercicio({
  ejercicio,
  onCambiar,
  onAbrirNota,
}: {
  ejercicio: EjercicioBorrador;
  onCambiar: (cambios: Partial<EjercicioBorrador>) => void;
  onAbrirNota: () => void;
}) {
  const { series, repeticiones, porLado, tipoMedida, unidadTiempo, sinPeso, alFallo, bajadas } = ejercicio;
  const valores = valoresPorSerie(series, repeticiones);
  const esPorTiempo = tipoMedida === "tiempo";

  function cambiarCantidadDeSeries(nuevaCantidad: number) {
    onCambiar(conCantidadDeSeriesCambiada(series, repeticiones, nuevaCantidad));
  }

  function cambiarValorDeSerie(indice: number, nuevoValor: number) {
    onCambiar(conValorDeSerieCambiado(series, repeticiones, indice, nuevoValor));
  }

  /** Los campos de duración dan segundos totales, así que la fila queda en segundos. */
  function cambiarSegundosDeSerie(indice: number, segundos: number) {
    onCambiar({ ...conValorDeSerieCambiado(series, repeticiones, indice, segundos), unidadTiempo: "segundos" });
  }

  /**
   * Copia el tiempo de la primera serie a todas. Lo habitual es que las series
   * de un ejercicio por tiempo duren lo mismo, y cargarlas una por una son dos
   * campos por serie. Sólo tiene sentido si hay más de una y alguna difiere.
   */
  const puedeIgualar = valores.length > 1 && esRepeticionesVariable(repeticiones);

  function igualarALaPrimera() {
    onCambiar({ series: valores.length, repeticiones: String(valores[0] ?? 0), unidadTiempo: "segundos" });
  }

  // "Por tiempo" y "al fallo" son excluyentes, igual que en la tarjeta. Un
  // drop set va por repeticiones y con kilos: por tiempo o sin peso lo apagan.
  function cambiarTipoMedida(activo: boolean) {
    const tipoMedida: TipoMedida = activo ? "tiempo" : "repeticiones";
    onCambiar(activo ? { tipoMedida, alFallo: false, bajadas: null } : { tipoMedida });
  }

  function cambiarAlFallo(activo: boolean) {
    onCambiar(activo ? { alFallo: true, tipoMedida: "repeticiones" } : { alFallo: false });
  }

  return (
    <div className="contents">
      <span className="truncate text-sm text-ink" title={ejercicio.nombre}>
        {ejercicio.nombre}
      </span>

      <InputNumeroSerie
        valor={series}
        onCommit={cambiarCantidadDeSeries}
        ariaLabel={`Cantidad de series de ${ejercicio.nombre}`}
        className="hover-field w-14 justify-self-center rounded-md bg-surface-high px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
      />

      {bajadas ? (
        // Las bajadas se editan en la tarjeta del ejercicio; acá sólo se leen.
        <span className="text-xs font-bold text-blue-light">
          {formatearRepeticiones(series, repeticiones, { alFallo, bajadas })}
        </span>
      ) : alFallo ? (
        <span className="text-xs font-bold text-blue-light">Al fallo</span>
      ) : esPorTiempo ? (
        // Por tiempo los casilleros van en su propio renglón (abajo): son el
        // doble y no entran acá sin desalinear la fila. En su lugar queda el
        // resumen, que además es cómo se va a leer el objetivo.
        <span className="text-sm text-muted">
          {formatearRepeticiones(series, repeticiones, { tipoMedida, unidadTiempo })}
        </span>
      ) : (
        <div className="grid grid-cols-8 gap-1.5">
          {valores.map((valor, indice) => (
            <InputNumeroSerie
              key={indice}
              valor={valor}
              onCommit={(n) => cambiarValorDeSerie(indice, n)}
              ariaLabel={`Serie ${indice + 1} de ${ejercicio.nombre}`}
              className="hover-field w-full min-w-0 rounded-md bg-surface-high px-1 py-1.5 text-center text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          ))}
        </div>
      )}

      <CasilleroMedida
        activo={esPorTiempo}
        onCambiar={cambiarTipoMedida}
        ariaLabel={`¿${ejercicio.nombre} es por tiempo?`}
        Icono={Timer}
      />

      <CasilleroMedida
        activo={porLado}
        onCambiar={(activo) => onCambiar({ porLado: activo })}
        ariaLabel={`¿${ejercicio.nombre} es por lado?`}
        Icono={Repeat2}
      />

      <CasilleroMedida
        activo={sinPeso}
        onCambiar={(activo) => onCambiar(activo ? { sinPeso: true, bajadas: null } : { sinPeso: false })}
        ariaLabel={`¿${ejercicio.nombre} es sin peso?`}
        Icono={Feather}
      />

      <CasilleroMedida
        activo={alFallo}
        onCambiar={cambiarAlFallo}
        ariaLabel={`¿${ejercicio.nombre} es al fallo?`}
        Icono={Flame}
      />

      <button
        type="button"
        onClick={onAbrirNota}
        aria-label={`Nota de ${ejercicio.nombre}`}
        title={ejercicio.observaciones ?? "Escribir una nota para el alumno"}
        className={`flex h-8 w-8 items-center justify-center justify-self-center rounded-md border transition-colors ${
          ejercicio.observaciones
            ? "border-blue bg-blue text-ink"
            : "border-surface-high bg-surface text-muted hover:border-blue-light hover:text-blue-light"
        }`}
      >
        <StickyNote className="h-4 w-4" />
      </button>

      {/* Renglón aparte, a todo el ancho: los pares min:seg no entran en la
          celda de repeticiones sin partirse y descolocar la fila entera. Acá
          entran seis series antes de envolver, y si envuelven lo hacen solas,
          sin arrastrar al nombre ni a los toggles. */}
      {esPorTiempo && !alFallo && (
        <div className="col-span-full -mt-1 mb-1 flex items-end gap-x-3 pl-1">
          <span className="shrink-0 pb-2 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
            Tiempo por serie
          </span>
          {/* Los pares se reparten el ancho en partes iguales: apretados a la
              izquierda cuesta ver dónde termina una serie y empieza la otra. */}
          <div className="flex flex-1 flex-wrap gap-y-2">
            {valores.map((valor, indice) => (
              <div key={indice} className="flex min-w-[7.5rem] flex-1 flex-col items-center gap-1">
                <div
                  aria-hidden
                  className="flex items-center gap-1 text-[0.6rem] font-bold uppercase tracking-wide text-muted"
                >
                  <span className="w-12 text-center">Min</span>
                  <span className="w-2" />
                  <span className="w-12 text-center">Seg</span>
                </div>
                <InputTiempoSerie
                  segundosTotales={aSegundos(valor, unidadTiempo)}
                  onCommit={(segundos) => cambiarSegundosDeSerie(indice, segundos)}
                  etiqueta={`serie ${indice + 1} de ${ejercicio.nombre}`}
                  fondo="bg-surface-high"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={igualarALaPrimera}
            disabled={!puedeIgualar}
            title={`Copiar el tiempo de la serie 1 a las otras ${valores.length - 1} series`}
            className="flex shrink-0 items-center gap-1 self-end rounded-md border border-surface-high px-2 py-1.5 text-[0.65rem] font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-surface-high disabled:hover:text-muted"
          >
            <Equal className="h-3 w-3" />
            Igualar
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * La observación de un ejercicio, en un modal por encima de la tabla. Escribe
 * directo sobre el borrador mientras se tipea (igual que el resto de esta
 * pantalla), así que cerrarlo por donde sea —el botón, la cruz, Escape o el
 * fondo— deja la nota puesta: no hay un "guardar" que se pueda olvidar.
 */
function ModalNota({
  ejercicio,
  onCambiar,
  onCerrar,
}: {
  /** null cuando no hay ninguna nota abierta. */
  ejercicio: EjercicioBorrador | null;
  onCambiar: (observaciones: string | null) => void;
  onCerrar: () => void;
}) {
  useEffect(() => {
    if (!ejercicio) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [ejercicio, onCerrar]);

  return (
    <AnimatePresence>
      {ejercicio && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label={`Nota de ${ejercicio.nombre}`}
          // Frena el click acá: si lo dejara subir, el fondo del modal de abajo
          // lo tomaría como "cerrar" y se cerrarían los dos juntos.
          onClick={(e) => {
            e.stopPropagation();
            onCerrar();
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-night/80 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-[min(92vw,26rem)] flex-col gap-4 rounded-lg bg-surface-high p-5 shadow-2xl shadow-night/60"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm font-bold uppercase tracking-wide text-ink">Nota para el alumno</p>
                <p className="truncate text-xs text-muted">{ejercicio.nombre}</p>
              </div>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="shrink-0 text-muted transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              autoFocus
              value={ejercicio.observaciones ?? ""}
              onChange={(e) => onCambiar(e.target.value || null)}
              rows={3}
              placeholder="Ej: bajar lento, sin bloquear el codo"
              className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm italic text-blue-light outline-none placeholder:not-italic placeholder:text-muted focus:ring-2 focus:ring-blue-light"
            />
            <BotonNotaPorDefecto ejercicioId={ejercicio.ejercicioId} nota={ejercicio.observaciones} className="-mt-2" />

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

/**
 * Checkbox nativo (accesible, navegable por teclado) con la caja por
 * defecto ocultada (`sr-only`) y un cuadradito propio al lado que reacciona
 * a su estado — mismo lenguaje visual que los toggles "Por lado"/"Por
 * tiempo" de `ModalRepeticiones`, pero compacto para entrar en una fila de
 * tabla.
 */
function CasilleroMedida({
  activo,
  onCambiar,
  ariaLabel,
  Icono,
}: {
  activo: boolean;
  onCambiar: (activo: boolean) => void;
  ariaLabel: string;
  Icono: LucideIcon;
}) {
  return (
    <label className="group flex cursor-pointer items-center justify-center justify-self-center">
      <input
        type="checkbox"
        checked={activo}
        onChange={(e) => onCambiar(e.target.checked)}
        aria-label={ariaLabel}
        className="peer sr-only"
      />
      <span
        className="flex h-8 w-8 items-center justify-center rounded-md border border-surface-high bg-surface text-muted transition-colors group-hover:border-blue-light peer-checked:border-blue peer-checked:bg-blue peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-blue-light"
        aria-hidden="true"
      >
        <Icono className="h-4 w-4" />
      </span>
    </label>
  );
}

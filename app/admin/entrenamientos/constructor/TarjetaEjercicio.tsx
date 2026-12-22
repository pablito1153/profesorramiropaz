"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CircleHelp,
  Feather,
  Flame,
  GripVertical,
  Minus,
  Plus,
  Repeat2,
  Rows3,
  StickyNote,
  Timer,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
import {
  PASOS_DE_PROGRESION,
  PASOS_DE_PROGRESION_SEMANAL,
  aplicaProgresionSemanal,
  arregloARepeticiones,
  conCantidadDeSeriesCambiada,
  conValorDeSerieCambiado,
  aSegundos,
  escalera,
  etiquetaProgresionSemanal,
  pasoDeEscalera,
  formatearRepeticiones,
  sufijoMedida,
  valoresPorSerie,
  type TipoMedida,
  type UnidadTiempo,
} from "@/lib/repeticiones";
import { prescripcion } from "@/lib/bloques-cronometrados";
import {
  BAJADAS_MAX,
  BAJADAS_MIN,
  bajadasPorDefecto,
  conBajadaCambiada,
  conCantidadDeBajadas,
  formatearBajadas,
  parsearBajadas,
} from "@/lib/drop-set";
import { formatearReloj } from "@/lib/cronometro";
import { DESCANSO_MAX, DESCANSO_MIN, DESCANSO_POR_DEFECTO, ajustarDescanso, descansoEfectivo } from "@/lib/descanso";
import { InputNumeroSerie } from "./InputNumeroSerie";
import { InputTiempoSerie } from "./InputTiempoSerie";
import { BotonNotaPorDefecto } from "./NotaPorDefecto";
import type { EjercicioBorrador } from "./tipos";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

/**
 * Tarjeta de un ejercicio ya puesto en la rutina. Arrastra la tarjeta entera
 * (el asa de puntos es sólo señal visual, no un handle); los controles de
 * adentro se excluyen del gesto desde `useArrastre`. La misma tarjeta es la
 * que sigue al cursor mientras se arrastra, con `flotante` puesto.
 */
export function TarjetaEjercicio({
  ejercicio,
  categoria,
  media,
  onCambiar,
  onEliminar,
  onVerDemo,
  onPointerDown,
  flotante = false,
  seleccionado = false,
  onSeleccionar,
  cronometrado = false,
}: {
  ejercicio: EjercicioBorrador;
  categoria?: string | null;
  /** Si tiene al menos un video/foto, se muestra el botón "?" para verlo. */
  media?: MediaEjercicio[];
  onCambiar?: (cambios: Partial<EjercicioBorrador>) => void;
  onEliminar?: () => void;
  onVerDemo?: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  flotante?: boolean;
  /** Selección para agrupar en biserie. Solo la usa la tarjeta de la lista, nunca la flotante. */
  seleccionado?: boolean;
  onSeleccionar?: (seleccionado: boolean) => void;
  /** Va dentro de un AMRAP/EMOM: una sola serie con un solo valor, sin "al fallo". */
  cronometrado?: boolean;
}) {
  const [notaAbierta, setNotaAbierta] = useState(Boolean(ejercicio.observaciones));
  const [seriesAbierta, setSeriesAbierta] = useState(false);
  const [descansoAbierto, setDescansoAbierto] = useState(false);
  const descansoPropio = ejercicio.descansoSegundos !== null;

  return (
    <>
      <div
        onPointerDown={onPointerDown}
        className={`flex flex-col gap-1.5 rounded-md bg-surface-high px-2.5 py-2 ${
          flotante ? "shadow-2xl shadow-night/60 ring-2 ring-blue-light/60" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        {/* En el celular el nombre va en su renglón y los controles abajo: en uno solo no entraban los dos. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            {!flotante && onSeleccionar && (
              <input
                type="checkbox"
                checked={seleccionado}
                onChange={(e) => onSeleccionar(e.target.checked)}
                data-sin-arrastre
                aria-label={`Seleccionar ${ejercicio.nombre} para agrupar`}
                className="h-4 w-4 shrink-0 accent-blue-light"
              />
            )}
            <GripVertical className="h-4 w-4 shrink-0 text-muted/60" />

            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{ejercicio.nombre}</span>

            {!flotante && media && media.length > 0 && onVerDemo && (
              <button
                type="button"
                onClick={onVerDemo}
                aria-label={`Ver demostración de ${ejercicio.nombre}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface sm:h-8 sm:w-8 text-muted hover:text-blue-light"
              >
                <CircleHelp className="h-4 w-4" />
              </button>
            )}
          </div>

          {flotante ? (
            <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
              {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones, {
                porLado: ejercicio.porLado,
                tipoMedida: ejercicio.tipoMedida,
                unidadTiempo: ejercicio.unidadTiempo,
                alFallo: ejercicio.alFallo,
                bajadas: ejercicio.bajadas,
              })}
            </span>
          ) : cronometrado ? (
            <button
              type="button"
              onClick={() => setSeriesAbierta(true)}
              aria-label={`Editar repeticiones de ${ejercicio.nombre}`}
              className="flex shrink-0 items-center gap-1 rounded-md bg-yellow-400/10 px-2 py-1 text-xs font-bold text-yellow-400 transition-colors hover:bg-yellow-400/20"
            >
              {prescripcion(ejercicio)}
              <Rows3 className="h-3 w-3" />
            </button>
          ) : (
            <BadgeRepeticiones
              nombreEjercicio={ejercicio.nombre}
              series={ejercicio.series}
              repeticiones={ejercicio.repeticiones}
              porLado={ejercicio.porLado}
              tipoMedida={ejercicio.tipoMedida}
              unidadTiempo={ejercicio.unidadTiempo}
              alFallo={ejercicio.alFallo}
              bajadas={ejercicio.bajadas}
              progresionSemanal={
                aplicaProgresionSemanal({
                  tipoMedida: ejercicio.tipoMedida,
                  alFallo: ejercicio.alFallo,
                  cronometrado,
                  bajadas: ejercicio.bajadas,
                })
                  ? ejercicio.progresionSemanal
                  : 0
              }
              onAbrir={() => setSeriesAbierta(true)}
            />
          )}

          {categoria && (
            <span className="hidden shrink-0 rounded-full bg-surface px-2 py-1 text-[0.65rem] font-bold text-muted sm:inline">
              {categoria}
            </span>
          )}

          {!flotante && (
            <div className="ml-auto flex shrink-0 items-center gap-1">
              {/* Descanso entre series: secundario a propósito, un ícono que abre una fila chica. */}
              {!cronometrado && (
                <button
                  type="button"
                  onClick={() => setDescansoAbierto((v) => !v)}
                  aria-label={`Descanso de ${ejercicio.nombre}: ${formatearReloj(descansoEfectivo(ejercicio.descansoSegundos))}`}
                  aria-pressed={descansoAbierto}
                  title="Descanso entre series"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface sm:h-8 sm:w-8 hover:text-blue-light ${descansoPropio ? "text-blue-light" : "text-muted"}`}
                >
                  <Timer className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotaAbierta((v) => !v)}
                title="Nota"
                aria-label={`Nota de ${ejercicio.nombre}`}
                aria-pressed={notaAbierta}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface sm:h-8 sm:w-8 hover:text-blue-light ${
                  ejercicio.observaciones ? "text-blue-light" : "text-muted"
                }`}
              >
                <StickyNote className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onEliminar}
                title="Quitar"
                aria-label={`Quitar ${ejercicio.nombre}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-surface sm:h-8 sm:w-8 text-muted hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {!flotante && notaAbierta && (
          <input
            type="text"
            value={ejercicio.observaciones ?? ""}
            onChange={(e) => onCambiar?.({ observaciones: e.target.value || null })}
            placeholder="Observaciones (ej: bajar lento)"
            className="hover-field ml-6 rounded-md bg-surface px-2.5 py-1.5 text-xs italic text-blue-light outline-none placeholder:not-italic placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        )}
        {!flotante && notaAbierta && (
          <BotonNotaPorDefecto ejercicioId={ejercicio.ejercicioId} nota={ejercicio.observaciones} className="ml-6" />
        )}
        {!flotante && !cronometrado && descansoAbierto && (
          <FilaDescanso
            descansoSegundos={ejercicio.descansoSegundos}
            onCambiar={(descansoSegundos) => onCambiar?.({ descansoSegundos })}
          />
        )}
        {flotante && ejercicio.observaciones && (
          <p className="ml-6 truncate text-xs italic text-blue-light">{ejercicio.observaciones}</p>
        )}
      </div>

      {!flotante && (
        <ModalRepeticiones
          abierto={seriesAbierta}
          nombreEjercicio={ejercicio.nombre}
          series={ejercicio.series}
          repeticiones={ejercicio.repeticiones}
          porLado={ejercicio.porLado}
          tipoMedida={ejercicio.tipoMedida}
          unidadTiempo={ejercicio.unidadTiempo}
          sinPeso={ejercicio.sinPeso}
          alFallo={cronometrado ? false : ejercicio.alFallo}
          bajadas={cronometrado ? null : ejercicio.bajadas}
          progresionSemanal={ejercicio.progresionSemanal}
          cronometrado={cronometrado}
          onCerrar={() => setSeriesAbierta(false)}
          onCambiar={(cambios) => onCambiar?.(cambios)}
          onCambiarMedida={(cambios) => onCambiar?.(cambios)}
          onCambiarProgresionSemanal={(progresionSemanal) => onCambiar?.({ progresionSemanal })}
        />
      )}
    </>
  );
}

/**
 * Fila chica del descanso entre series: − / + de a 15 s. Lo que ve el alumno
 * es sólo el temporizador que arranca al marcar una serie; si el profe no lo
 * toca, queda en 1:30 (null en la base).
 */
function FilaDescanso({
  descansoSegundos,
  onCambiar,
}: {
  descansoSegundos: number | null;
  onCambiar: (descansoSegundos: number | null) => void;
}) {
  const efectivo = descansoEfectivo(descansoSegundos);
  const boton =
    "flex h-7 w-7 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light disabled:opacity-35";
  return (
    <div data-sin-arrastre className="ml-6 flex flex-wrap items-center gap-2 rounded-md bg-surface px-2.5 py-1.5 text-xs">
      <span className="font-bold text-muted">Descanso entre series</span>
      <span className="flex items-center gap-1.5">
        <button type="button" onClick={() => onCambiar(ajustarDescanso(descansoSegundos, -1))} disabled={efectivo <= DESCANSO_MIN} aria-label="Restar 15 segundos de descanso" className={boton}>
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-10 text-center font-bold tabular-nums text-ink">{formatearReloj(efectivo)}</span>
        <button type="button" onClick={() => onCambiar(ajustarDescanso(descansoSegundos, 1))} disabled={efectivo >= DESCANSO_MAX} aria-label="Sumar 15 segundos de descanso" className={boton}>
          <Plus className="h-3.5 w-3.5" />
        </button>
      </span>
      {descansoSegundos !== null && (
        <button type="button" onClick={() => onCambiar(null)} className="font-bold text-blue-light underline-offset-2 hover:underline">
          Volver a {formatearReloj(DESCANSO_POR_DEFECTO)}
        </button>
      )}
    </div>
  );
}

/**
 * Badge colapsado con el resumen ("4×10" o "8-8-6-4"), vive en la fila de
 * cabecera de la tarjeta. Al tocarlo abre `ModalRepeticiones`.
 */
function BadgeRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  porLado,
  tipoMedida,
  unidadTiempo,
  alFallo,
  bajadas,
  progresionSemanal,
  onAbrir,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  alFallo: boolean;
  bajadas: string | null;
  /** Si progresa entre semanas, se agrega "· +1/sem" para verlo sin abrir el modal. */
  progresionSemanal: number;
  onAbrir: () => void;
}) {
  const semanal = etiquetaProgresionSemanal(progresionSemanal);
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label={`Editar series y repeticiones de ${nombreEjercicio}`}
      className="flex shrink-0 items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-ink transition-colors hover:text-blue-light"
    >
      {formatearRepeticiones(series, repeticiones, { porLado, tipoMedida, unidadTiempo, alFallo, bajadas })}
      {semanal && <span className="font-bold text-blue-light">· {semanal}</span>}
      <Rows3 className="h-3 w-3" />
    </button>
  );
}

/**
 * Detalle de series/repeticiones en un modal aparte (mismo lenguaje visual
 * que `ModalDemoEjercicio`: fondo oscuro, tarjeta centrada, Escape/backdrop
 * cierran). Una fila por serie con su propia etiqueta ("Serie N") — se eligió
 * modal en vez de un panel inline en la tarjeta porque con esquemas
 * variables largos el detalle por serie no entraba cómodo ni quedaba claro
 * en el espacio angosto de la tarjeta. Cada cajita es un entero simple:
 * nunca hace falta escribir un guion a mano (antes era el único punto de
 * entrada del formato variable, y en el teclado numérico de un celular no
 * hay tecla de guion).
 */
function ModalRepeticiones({
  abierto,
  nombreEjercicio,
  series,
  repeticiones,
  porLado,
  tipoMedida,
  unidadTiempo,
  sinPeso,
  alFallo,
  bajadas,
  progresionSemanal,
  cronometrado = false,
  onCerrar,
  onCambiar,
  onCambiarMedida,
  onCambiarProgresionSemanal,
}: {
  abierto: boolean;
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  /** Drop set: repeticiones de cada bajada ("8-6-10"), o null si no es. */
  bajadas: string | null;
  /** Repeticiones que suma por semana al copiar el día o la semana hacia adelante. */
  progresionSemanal: number;
  /** AMRAP/EMOM: un solo valor, sin series que agregar ni "al fallo". */
  cronometrado?: boolean;
  onCerrar: () => void;
  onCambiar: (cambios: { series: number; repeticiones: string; unidadTiempo?: UnidadTiempo }) => void;
  onCambiarMedida: (cambios: {
    porLado?: boolean;
    tipoMedida?: TipoMedida;
    unidadTiempo?: UnidadTiempo;
    sinPeso?: boolean;
    alFallo?: boolean;
    bajadas?: string | null;
  }) => void;
  onCambiarProgresionSemanal: (progresionSemanal: number) => void;
}) {
  const valores = cronometrado ? valoresPorSerie(series, repeticiones).slice(0, 1) : valoresPorSerie(series, repeticiones);
  const esPorTiempo = tipoMedida === "tiempo";
  const sufijo = sufijoMedida({ porLado, tipoMedida, unidadTiempo });

  /**
   * Progresión elegida: 0 = todas iguales, ±N = sube o baja N por serie,
   * null = cada serie a mano. Mientras hay una, alcanza con escribir la serie 1
   * y el resto se acomoda solo; tocar otra serie la apaga. No se guarda: al
   * abrir el modal se deduce de lo que ya está cargado.
   */
  const [paso, setPaso] = useState<number | null>(null);
  const [abiertoPrevio, setAbiertoPrevio] = useState(false);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      const detectado = pasoDeEscalera(valores);
      setPaso(detectado !== null && PASOS_DE_PROGRESION.includes(detectado) ? detectado : null);
    }
  }
  const valoresBajadas = parsearBajadas(bajadas);
  const esDropSet = valoresBajadas !== null;
  const progresionDisponible = !cronometrado && !esPorTiempo && !alFallo && !esDropSet;

  /**
   * Drop set: va por repeticiones y con kilos (las bajadas son de peso), así
   * que prenderlo apaga "por tiempo" y "sin peso", y prender cualquiera de
   * esos dos lo apaga a él. "Al fallo" sí convive: cada bajada al fallo.
   */
  function cambiarDropSet() {
    if (esDropSet) {
      onCambiarMedida({ bajadas: null });
      return;
    }
    onCambiarMedida({
      bajadas: bajadasPorDefecto(valores[0] ?? 0),
      tipoMedida: "repeticiones",
      sinPeso: false,
    });
  }
  const pasoActivo = progresionDisponible ? paso : null;

  function aplicarEscalera(primero: number, pasoElegido: number, cantidad: number) {
    const nuevos = escalera(primero, pasoElegido, cantidad);
    onCambiar({ series: nuevos.length, repeticiones: arregloARepeticiones(nuevos) });
  }

  function elegirPaso(pasoElegido: number) {
    setPaso(pasoElegido);
    aplicarEscalera(valores[0] ?? 1, pasoElegido, valores.length);
  }

  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  function cambiarValor(indice: number, nuevoValor: number) {
    if (cronometrado) {
      onCambiar({ series: 1, repeticiones: String(nuevoValor) });
      return;
    }
    if (indice === 0 && pasoActivo !== null) {
      aplicarEscalera(nuevoValor, pasoActivo, valores.length);
      return;
    }
    setPaso(null);
    const cambio = conValorDeSerieCambiado(series, repeticiones, indice, nuevoValor);
    onCambiar(cambio);
  }

  /**
   * Los campos de duración entregan segundos totales, así que la fila pasa a
   * estar en segundos aunque se hubiera guardado en minutos allá lejos. Es la
   * única forma en que una fila vieja se convierte: tocándola.
   */
  function cambiarSegundos(indice: number, segundos: number) {
    if (cronometrado) {
      onCambiar({ series: 1, repeticiones: String(segundos), unidadTiempo: "segundos" });
      return;
    }
    setPaso(null);
    const cambio = conValorDeSerieCambiado(series, repeticiones, indice, segundos);
    onCambiar({ ...cambio, unidadTiempo: "segundos" });
  }

  function agregarSerie() {
    if (pasoActivo !== null) {
      aplicarEscalera(valores[0] ?? 1, pasoActivo, valores.length + 1);
      return;
    }
    onCambiar(conCantidadDeSeriesCambiada(series, repeticiones, valores.length + 1));
  }

  function quitarSerie() {
    if (valores.length <= 1) return;
    onCambiar(conCantidadDeSeriesCambiada(series, repeticiones, valores.length - 1));
  }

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
          aria-label={`Series y repeticiones de ${nombreEjercicio}`}
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-[min(90vw,20rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-bold uppercase tracking-wide text-ink">{nombreEjercicio}</p>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="shrink-0 text-muted transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onCambiarMedida({ porLado: !porLado })}
                aria-pressed={porLado}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  porLado ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Repeat2 className="h-3.5 w-3.5" />
                Por lado
              </button>
              {/* Por tiempo y al fallo son excluyentes: "al fallo" es un objetivo
                  de repeticiones, no de duración. Prender uno apaga el otro. */}
              <button
                type="button"
                onClick={() =>
                  onCambiarMedida(
                    esPorTiempo
                      ? { tipoMedida: "repeticiones" }
                      : { tipoMedida: "tiempo", alFallo: false, bajadas: null },
                  )
                }
                aria-pressed={esPorTiempo}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  esPorTiempo ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                Por tiempo
              </button>
              <button
                type="button"
                onClick={() => onCambiarMedida(sinPeso ? { sinPeso: false } : { sinPeso: true, bajadas: null })}
                aria-pressed={sinPeso}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  sinPeso ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Feather className="h-3.5 w-3.5" />
                Sin peso
              </button>
              <button
                type="button"
                hidden={cronometrado}
                onClick={() =>
                  onCambiarMedida(alFallo ? { alFallo: false } : { alFallo: true, tipoMedida: "repeticiones" })
                }
                aria-pressed={alFallo}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  alFallo ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                Al fallo
              </button>
              <button
                type="button"
                hidden={cronometrado}
                onClick={cambiarDropSet}
                aria-pressed={esDropSet}
                className={`col-span-2 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  esDropSet ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <TrendingDown className="h-3.5 w-3.5" />
                Drop set
              </button>
            </div>

            {bajadas && (
              <EditorBajadas
                nombreEjercicio={nombreEjercicio}
                bajadas={bajadas}
                alFallo={alFallo}
                onCambiar={(nuevas) => onCambiarMedida({ bajadas: nuevas })}
              />
            )}

            {progresionDisponible && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">Progresión por serie</span>
                <div className="flex gap-1">
                  {PASOS_DE_PROGRESION.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => elegirPaso(p)}
                      aria-pressed={pasoActivo === p}
                      aria-label={
                        p === 0
                          ? "Todas las series iguales"
                          : `${p > 0 ? "Sumar" : "Restar"} ${Math.abs(p)} por serie`
                      }
                      className={`flex-1 rounded-md px-1.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                        pasoActivo === p ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                      }`}
                    >
                      {p === 0 ? "Iguales" : p > 0 ? `+${p}` : `−${Math.abs(p)}`}
                    </button>
                  ))}
                </div>
                {pasoActivo !== null && valores.length > 1 && (
                  <p className="text-[0.7rem] text-muted">Escribí la serie 1 y el resto se acomoda solo.</p>
                )}
              </div>
            )}

            {/* Entre semanas: no cambia nada ahora, actúa al duplicar el día o
                pegar la semana hacia adelante. Mismas condiciones que la
                progresión por serie (sólo repeticiones, normal, sin "al fallo"). */}
            {progresionDisponible && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">Por semana</span>
                <div className="flex gap-1">
                  {PASOS_DE_PROGRESION_SEMANAL.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onCambiarProgresionSemanal(p)}
                      aria-pressed={progresionSemanal === p}
                      aria-label={
                        p === 0
                          ? "Igual todas las semanas"
                          : `${p > 0 ? "Sumar" : "Restar"} ${Math.abs(p)} por semana`
                      }
                      className={`flex-1 rounded-md px-1.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                        progresionSemanal === p ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                      }`}
                    >
                      {p === 0 ? "Igual" : p > 0 ? `+${p}` : `−${Math.abs(p)}`}
                    </button>
                  ))}
                </div>
                {progresionSemanal !== 0 && (
                  <p className="text-[0.7rem] text-muted">
                    Al duplicar este día o pegar la semana más adelante, {progresionSemanal > 0 ? "suma" : "resta"}{" "}
                    {Math.abs(progresionSemanal)} por semana.
                  </p>
                )}
              </div>
            )}

            {esPorTiempo && !alFallo && (
              <div className="flex items-center justify-end gap-1 pr-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                <span className="w-12 text-center">Min</span>
                <span className="w-2" />
                <span className="w-12 text-center">Seg</span>
                {sufijo && <span className="w-8 shrink-0" />}
              </div>
            )}

            <div className="scroll-blue flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
              {valores.map((valor, indice) => (
                <div key={indice} className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">
                    {cronometrado ? (esPorTiempo ? "Tiempo" : "Repeticiones") : `Serie ${indice + 1}`}
                  </span>
                  {valoresBajadas ? (
                    // En drop set cada serie son las bajadas de arriba; las
                    // repeticiones por serie quedan guardadas pero no aplican.
                    <span className="text-sm font-bold text-blue-light">
                      {alFallo ? `${valoresBajadas.length} bajadas al fallo` : formatearBajadas(valoresBajadas)}
                    </span>
                  ) : alFallo ? (
                    // El número por serie sigue guardado (vuelve si se apaga el
                    // toggle) pero no se edita: acá el objetivo no es un número.
                    <span className="text-sm font-bold text-blue-light">Al fallo</span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {esPorTiempo ? (
                        <InputTiempoSerie
                          segundosTotales={aSegundos(valor, unidadTiempo)}
                          onCommit={(segundos) => cambiarSegundos(indice, segundos)}
                          etiqueta={`serie ${indice + 1} de ${nombreEjercicio}`}
                        />
                      ) : (
                        <InputNumeroSerie
                          valor={valor}
                          onCommit={(n) => cambiarValor(indice, n)}
                          ariaLabel={`Serie ${indice + 1} de ${nombreEjercicio}`}
                          className="hover-field w-16 rounded-md bg-surface px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
                        />
                      )}
                      {sufijo && <span className="w-8 shrink-0 text-xs text-muted">{sufijo}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2" hidden={cronometrado}>
              <button
                type="button"
                onClick={quitarSerie}
                disabled={valores.length <= 1}
                aria-label="Quitar última serie"
                className="flex items-center gap-1 rounded-md bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Minus className="h-3.5 w-3.5" />
                Quitar
              </button>
              <button
                type="button"
                onClick={agregarSerie}
                aria-label="Agregar serie"
                className="flex items-center gap-1 rounded-md bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:text-blue-light"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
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

/**
 * Las bajadas de un drop set: cuántas y las repeticiones de cada una, iguales
 * para todas las series. Los kilos no se planifican: los anota el alumno.
 */
function EditorBajadas({
  nombreEjercicio,
  bajadas,
  alFallo,
  onCambiar,
}: {
  nombreEjercicio: string;
  bajadas: string;
  alFallo: boolean;
  onCambiar: (bajadas: string) => void;
}) {
  const valores = parsearBajadas(bajadas) ?? [];
  const boton =
    "flex items-center gap-1 rounded-md bg-surface px-3 py-1.5 text-xs text-muted transition-colors disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface/60 p-3">
      <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">Bajadas de cada serie</span>
      {valores.map((valor, indice) => (
        <div key={indice} className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted">Bajada {indice + 1}</span>
          {alFallo ? (
            <span className="text-sm font-bold text-blue-light">Al fallo</span>
          ) : (
            <InputNumeroSerie
              valor={valor}
              onCommit={(n) => onCambiar(conBajadaCambiada(bajadas, indice, n))}
              ariaLabel={`Repeticiones de la bajada ${indice + 1} de ${nombreEjercicio}`}
              className="hover-field w-16 rounded-md bg-surface px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          )}
        </div>
      ))}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => onCambiar(conCantidadDeBajadas(bajadas, valores.length - 1))}
          disabled={valores.length <= BAJADAS_MIN}
          aria-label="Quitar última bajada"
          className={`${boton} hover:text-danger`}
        >
          <Minus className="h-3.5 w-3.5" />
          Bajada
        </button>
        <button
          type="button"
          onClick={() => onCambiar(conCantidadDeBajadas(bajadas, valores.length + 1))}
          disabled={valores.length >= BAJADAS_MAX}
          aria-label="Agregar bajada"
          className={`${boton} hover:text-blue-light`}
        >
          <Plus className="h-3.5 w-3.5" />
          Bajada
        </button>
      </div>
      <p className="text-[0.7rem] text-muted">
        Sin descanso entre bajadas: baja el peso y sigue. Los kilos de cada bajada los anota el alumno.
      </p>
    </div>
  );
}

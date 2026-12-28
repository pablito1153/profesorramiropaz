"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { Check, Minus, Plus, Timer, Trophy } from "lucide-react";
import type { EjercicioPlanificado } from "@/lib/rutinas";
import { objetivoDeLaSerieEnSegundos } from "@/lib/cronometro";
import { parsearBajadas } from "@/lib/drop-set";
import { normalizarDecimal } from "@/lib/numero";
import { pesoDeFila } from "@/lib/progreso";
import {
  SERIE_VACIA,
  ajustarKilos,
  claveDeSerie,
  kilosConComa,
  segundosAEnviar,
  type ValorSerie,
  type ValoresCargados,
} from "@/lib/registro-serie";
import { aSegundos, formatearTiempo, partirTiempo, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { prepararSonido } from "@/lib/sonido";
import { Toque } from "@/components/Toque";
import { ModalCronometro } from "./ModalCronometro";

export type CambiarValor = (clave: string, campo: keyof ValorSerie, valor: string) => void;

/** Cuánto se achica el número para que entre: "8" y "62,5" no ocupan lo mismo. */
function tamano(texto: string, grande: boolean, corto = false): string {
  if (corto && !grande) return texto.length > 4 ? "h-13 text-lg" : "h-13 text-2xl";
  if (!grande) return texto.length > 4 ? "h-13 text-xl" : "h-13 text-3xl";
  return texto.length > 4 ? "h-20 text-[2.75rem]" : texto.length > 3 ? "h-20 text-[3.25rem]" : "h-20 text-[4.5rem]";
}

/** Tocar suma de a uno; mantener apretado sigue sumando, para no tocar veinte veces. */
function useMantener(accion: () => void) {
  const ultima = useRef(accion);
  const reloj = useRef<number | undefined>(undefined);
  const repitio = useRef(false);
  useEffect(() => {
    ultima.current = accion;
  });
  useEffect(() => () => window.clearInterval(reloj.current), []);
  const soltar = () => window.clearInterval(reloj.current);
  return {
    onPointerDown: () => {
      repitio.current = false;
      window.clearInterval(reloj.current);
      let vueltas = 0;
      // Espera antes de repetir: 4 vueltas de 110 ms, lo que tarda un toque normal en soltarse.
      reloj.current = window.setInterval(() => {
        if (++vueltas < 4) return;
        repitio.current = true;
        ultima.current();
      }, 110);
    },
    onPointerUp: soltar,
    onPointerLeave: soltar,
    onPointerCancel: soltar,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      soltar();
      if (!repitio.current) ultima.current();
      repitio.current = false;
    },
  };
}

function Paso({ signo, etiqueta, grande, onTocar }: { signo: 1 | -1; etiqueta: string; grande: boolean; onTocar: () => void }) {
  const Icono = signo === 1 ? Plus : Minus;
  const mantener = useMantener(onTocar);
  return (
    <button
      type="button"
      {...mantener}
      aria-label={etiqueta}
      className={`flex shrink-0 touch-manipulation select-none items-center justify-center text-white outline-none transition-[background-color,transform] duration-150 active:scale-[0.94] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${
        grande
          ? `h-15 flex-1 bg-night/30 active:bg-night/55 [@media(hover:hover)]:hover:bg-night/45 ${signo === 1 ? "rounded-r-full" : "rounded-l-full"}`
          : // En el renglón el − va antes del número y el + después.
            `h-12 w-11 rounded-full bg-ink/10 active:bg-ink/25 [@media(hover:hover)]:hover:bg-ink/20 ${signo === 1 ? "order-3" : "order-1"}`
      }`}
    >
      <Icono className={grande ? "h-7 w-7" : "h-5 w-5"} strokeWidth={3} />
    </button>
  );
}

/** El número acompaña al − / +: entra desde el lado hacia el que se movió. */
function useSalto() {
  const ref = useRef<HTMLInputElement>(null);
  const reducir = useReducedMotion();
  const saltar = (direccion: 1 | -1) => {
    if (reducir) return;
    ref.current?.animate(
      [{ transform: `translateY(${direccion * 0.9}rem)`, opacity: 0.25 }, { transform: "none", opacity: 1 }],
      { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  };
  return { ref, saltar };
}

/*
 * Todas las series se ven y se escriben a la vez; la que toca ahora va en grande
 * y las demás en un renglón. Es SIEMPRE el mismo casillero con otras clases: si
 * se desmontara al pasar de un tamaño a otro, se cortaría el teclado a mitad de
 * un número.
 */

/** Las repeticiones. Es un casillero de verdad: se toca y se escribe con el teclado numérico. */
function CampoReps({
  nombre,
  donde,
  valor,
  grande,
  corto = false,
  unidad = "reps",
  onCambiar,
}: {
  nombre: string;
  donde: string;
  valor: string;
  grande: boolean;
  corto?: boolean;
  /** Lo que se lee al lado del número en el renglón. */
  unidad?: string;
  onCambiar: (valor: string) => void;
}) {
  const { ref, saltar } = useSalto();
  const mover = (direccion: 1 | -1) => {
    onCambiar(String(Math.max(0, (Number(valor) || 0) + direccion)));
    saltar(direccion);
  };
  return (
    <>
      <input
        ref={ref}
        type="number"
        inputMode="numeric"
        min="0"
        name={nombre}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        placeholder="?"
        aria-label={`Reps, ${donde}`}
        className={`tablero-numero font-display ${tamano(valor, grande, corto)} ${corto && !grande ? "pr-1.5 text-right!" : ""}`}
      />
      {/* En el renglón las reps ya vienen del plan: se corrigen escribiendo. */}
      <span className={grande ? "flex gap-0.5" : "hidden"}>
        <Paso grande signo={-1} etiqueta={`Una rep menos, ${donde}`} onTocar={() => mover(-1)} />
        <Paso grande signo={1} etiqueta={`Una rep más, ${donde}`} onTocar={() => mover(1)} />
      </span>
      <span aria-hidden="true" className={grande ? "hidden" : "shrink-0 text-base text-body"}>
        {unidad}
      </span>
    </>
  );
}

/**
 * Los kilos. Vacío muestra más suave de cuánto conviene partir: es una ayuda, no
 * un valor, y recién se carga al marcar la serie como hecha (el botón dice con
 * cuántos kilos), al ajustarlo con − / + o con el botón que los carga todos.
 */
function CampoKilos({
  nombre,
  donde,
  valor,
  sugerido,
  esRecord,
  grande,
  corto = false,
  onCambiar,
}: {
  nombre: string;
  donde: string;
  valor: string;
  sugerido: number | null;
  esRecord: boolean;
  grande: boolean;
  corto?: boolean;
  onCambiar: (valor: string) => void;
}) {
  const { ref, saltar } = useSalto();
  const mover = (direccion: 1 | -1) => {
    const actual = pesoDeFila(valor) ?? sugerido;
    onCambiar(String(ajustarKilos(actual ?? 0, direccion)));
    saltar(direccion);
  };
  const ayuda = sugerido !== null ? kilosConComa(sugerido) : "kg";
  return (
    <>
      <input
        ref={ref}
        // Texto con teclado decimal, no `type="number"`: el número nativo
        // depende del idioma del navegador y en muchos rechaza la coma. Así
        // entran las dos y `normalizarDecimal` guarda siempre con punto.
        type="text"
        inputMode="decimal"
        autoComplete="off"
        name={nombre}
        value={kilosConComa(valor)}
        onChange={(e) => onCambiar(normalizarDecimal(e.target.value))}
        onFocus={(e) => e.currentTarget.select()}
        placeholder={ayuda}
        aria-label={`Kilos, ${donde}${esRecord ? " (récord personal)" : ""}`}
        className={`tablero-numero font-display ${tamano(valor || ayuda, grande, corto)} ${grande ? "" : corto ? "order-2 pr-1.5 text-right!" : "order-2"} ${esRecord ? "text-yellow-300" : ""}`}
      />
      <span className={grande ? "flex gap-0.5" : corto ? "hidden" : "contents"}>
        <Paso signo={-1} etiqueta={`Menos kilos, ${donde}`} grande={grande} onTocar={() => mover(-1)} />
        <Paso signo={1} etiqueta={`Más kilos, ${donde}`} grande={grande} onTocar={() => mover(1)} />
      </span>
      {/* Con el casillero vacío y sin sugerencia, "kg" ya lo dice el casillero. */}
      {corto && !grande && (valor || sugerido !== null) && (
        <span aria-hidden="true" className="order-3 shrink-0 text-base text-body">
          kg
        </span>
      )}
    </>
  );
}

/** Reps, tiempo o kilos de una serie: en grande con su título, o en el renglón. */
function Dato({
  titulo,
  referencia,
  grande,
  ancho,
  children,
}: {
  titulo: string;
  referencia: ReactNode;
  grande: boolean;
  /** Cuánto ocupa en el renglón. */
  ancho: string;
  children: ReactNode;
}) {
  return (
    <div className={grande ? "flex min-w-0 flex-1 flex-col px-2 pb-4 pt-3.5 text-center" : `flex min-w-0 items-center ${ancho}`}>
      <span className={grande ? "font-display text-xl leading-tight" : "hidden"}>{titulo}</span>
      <span className={grande ? "truncate text-[0.9375rem] font-medium leading-snug" : "hidden"}>{referencia}</span>
      {children}
    </div>
  );
}

/** El disco de la serie, enhebrado en la barra. Tocarlo la marca (o desmarca) como hecha. */
function Disco({ numero, letra, hecha, actual, nombre, onMarcar }: { numero: number; letra?: string; hecha: boolean; actual: boolean; nombre: string; onMarcar: (hecha: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onMarcar(!hecha)}
      aria-pressed={hecha}
      aria-label={`Marcar serie ${numero} de ${nombre} como ${hecha ? "no completa" : "completa"}`}
      data-estado={hecha ? "hecha" : actual ? "ahora" : "falta"}
      className="disco font-display text-2xl leading-none outline-none active:scale-90 focus-visible:ring-3 focus-visible:ring-ink"
    >
      {hecha ? <Check className="h-6 w-6" strokeWidth={3.5} /> : (letra ?? numero)}
    </button>
  );
}

/**
 * Una serie del registro. La que toca va en el tablero rojo, que se lee de
 * lejos; las demás, en un renglón igual de editable. En un drop set hay un
 * escalón por bajada.
 *
 * Con `enVuelta` es el paso de una biserie, triserie o circuito: dice de qué
 * ejercicio es y el renglón se acorta a "10 × 20 kg", sin − / +.
 *
 * Los `name` son los que lee `guardarSesionAction`:
 * `reps|peso-<id>-<serie>` y, en las bajadas, `reps|peso-<id>-<serie>-b<n>`.
 */
export function EditorSerie({
  ejercicio,
  numeroSerie,
  valores,
  hecha,
  actual,
  record,
  sugeridoDe,
  ultimaVezDe,
  delProfe,
  enVuelta,
  pie,
  onCambiarValor,
  onMarcar,
}: {
  ejercicio: EjercicioPlanificado;
  numeroSerie: number;
  valores: ValoresCargados;
  hecha: boolean;
  /** Es la que toca hacer ahora. */
  actual: boolean;
  /** Clave de la carga que hoy es récord, o null. */
  record: string | null;
  /** De cuántos kilos conviene partir, por bajada (null = la serie entera). */
  sugeridoDe: (bajada: number | null) => number | null;
  ultimaVezDe: (bajada: number | null) => number | null;
  delProfe: number | null;
  /** La letra del ejercicio en el grupo y qué pasa al tocar su nombre. */
  enVuelta?: { letra: string; onElegir: () => void };
  /** Lo que acompaña a esta serie, debajo y sobre la misma barra. */
  pie?: ReactNode;
  onCambiarValor: CambiarValor;
  onMarcar: (hecha: boolean) => void;
}) {
  const bajadas = parsearBajadas(ejercicio.bajadas);
  const comunes = { ejercicio, numeroSerie, valores, actual, corto: enVuelta !== undefined, record, sugeridoDe, ultimaVezDe, onCambiarValor };
  return (
    <>
    <li
      data-serie-abierta={actual || undefined}
      data-partido={(!bajadas && !ejercicio.sinPeso) || undefined}
      className="serie scroll-mb-48 scroll-mt-28"
    >
      <Disco numero={numeroSerie} letra={enVuelta?.letra} hecha={hecha} actual={actual} nombre={ejercicio.nombre} onMarcar={onMarcar} />
      <div className={`min-w-0 flex-1 ${enVuelta && !actual && !bajadas ? "flex items-center gap-2" : ""}`}>
        {enVuelta && (
          <Toque
            onTocar={enVuelta.onElegir}
            aria-current={actual || undefined}
            className={`min-w-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white ${
              actual
                ? "block pr-2 pt-4 font-display text-[1.75rem] leading-none"
                : bajadas
                  ? "block pb-1 pt-3 font-semibold leading-tight text-ink"
                  : `flex min-h-13 flex-1 items-center font-semibold leading-tight max-[24rem]:text-[0.9375rem] ${hecha ? "text-body" : "text-ink"}`
            }`}
          >
            <span className={actual ? "" : "line-clamp-3"}>{ejercicio.nombre}</span>
          </Toque>
        )}
        {bajadas ? <Bajadas {...comunes} bajadas={bajadas} /> : <SerieEntera {...comunes} delProfe={delProfe} />}
      </div>
    </li>
    {pie && <li className="serie-pie">{pie}</li>}
    </>
  );
}

type PropsCarga = {
  ejercicio: EjercicioPlanificado;
  numeroSerie: number;
  valores: ValoresCargados;
  actual: boolean;
  corto: boolean;
  record: string | null;
  sugeridoDe: (bajada: number | null) => number | null;
  ultimaVezDe: (bajada: number | null) => number | null;
  onCambiarValor: CambiarValor;
};

function SerieEntera({ ejercicio, numeroSerie, valores, actual, corto, record, sugeridoDe, ultimaVezDe, delProfe, onCambiarValor }: PropsCarga & { delProfe: number | null }) {
  const clave = claveDeSerie(ejercicio.id, numeroSerie);
  const valor = valores[clave] ?? SERIE_VACIA;
  const donde = `serie ${numeroSerie} de ${ejercicio.nombre}`;
  const objetivo = repeticionesDeLaSerie(ejercicio.repeticiones, numeroSerie);
  const ultima = ultimaVezDe(null);
  const esRecord = clave === record;

  return (
    <div className={actual ? "flex" : corto ? "flex min-h-16 w-38 shrink-0 items-center" : "flex min-h-15 items-center justify-between gap-2"}>
      {ejercicio.tipoMedida === "tiempo" ? (
        <CargaTiempo
          ejercicio={ejercicio}
          numeroSerie={numeroSerie}
          valor={valor}
          grande={actual}
          corto={corto}
          referencia={ejercicio.alFallo ? "Lo que aguantes" : `Objetivo ${formatearTiempo(aSegundos(objetivo, ejercicio.unidadTiempo))}`}
          onCambiar={(campo, texto) => onCambiarValor(clave, campo, texto)}
        />
      ) : (
        <Dato titulo="Reps" referencia={ejercicio.alFallo ? "Las que salgan" : corto && ejercicio.porLado ? `${objetivo} por lado` : `Objetivo ${objetivo}`} grande={actual} ancho={corto ? (ejercicio.sinPeso ? "w-21" : "w-15 shrink-0") : "w-24"}>
          <CampoReps
            nombre={`reps-${ejercicio.id}-${numeroSerie}`}
            donde={donde}
            valor={valor.repeticiones}
            grande={actual}
            corto={corto}
            unidad={corto && !ejercicio.sinPeso ? "×" : "reps"}
            onCambiar={(texto) => onCambiarValor(clave, "repeticiones", texto)}
          />
        </Dato>
      )}

      {/* Sin peso no hay casillero: el servidor lo toma como "no cargado". */}
      {!ejercicio.sinPeso && (
        <Dato
          titulo="Kilos"
          grande={actual}
          ancho={corto ? "flex-1" : "w-44 sm:w-52"}
          referencia={
            esRecord ? (
              <span className="inline-flex items-center gap-1 font-bold text-yellow-300">
                <Trophy className="h-4 w-4" /> ¡Récord!
              </span>
            ) : delProfe !== null ? (
              `Rami sugiere ${kilosConComa(delProfe)}`
            ) : ultima !== null && ultima > 0 ? (
              `Última vez ${kilosConComa(ultima)}`
            ) : (
              "Si usaste peso"
            )
          }
        >
          <CampoKilos
            nombre={`peso-${ejercicio.id}-${numeroSerie}`}
            donde={donde}
            valor={valor.peso}
            sugerido={sugeridoDe(null)}
            esRecord={esRecord}
            grande={actual}
            corto={corto}
            onCambiar={(texto) => onCambiarValor(clave, "peso", texto)}
          />
        </Dato>
      )}
    </div>
  );
}

/**
 * Por tiempo son dos casilleros (minutos y segundos) más un oculto con la suma:
 * el servidor recibe un número, igual que con las repeticiones. El cronómetro
 * es opcional: quien use su reloj escribe el tiempo y listo.
 */
function CargaTiempo({
  ejercicio,
  numeroSerie,
  valor,
  grande,
  corto,
  referencia,
  onCambiar,
}: {
  ejercicio: EjercicioPlanificado;
  numeroSerie: number;
  valor: ValorSerie;
  grande: boolean;
  corto: boolean;
  referencia: string;
  onCambiar: (campo: "minutos" | "segundos", texto: string) => void;
}) {
  const [cronometroAbierto, setCronometroAbierto] = useState(false);
  const donde = `serie ${numeroSerie} de ${ejercicio.nombre}`;
  const casillero = (campo: "minutos" | "segundos", etiqueta: string) => (
    <input
      type="number"
      inputMode="numeric"
      min="0"
      value={valor[campo]}
      onChange={(e) => onCambiar(campo, e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      placeholder={campo === "minutos" ? "min" : "seg"}
      aria-label={`${etiqueta}, ${donde}`}
      className={`tablero-numero font-display placeholder:text-xl ${grande ? (ejercicio.sinPeso ? "h-20 text-[4.5rem]" : "h-20 text-[2.75rem]") : corto ? `h-13 text-2xl ${campo === "minutos" ? "pr-1 text-right!" : "pl-1 text-left!"}` : "h-13 text-3xl"}`}
    />
  );
  return (
    <>
      <input type="hidden" name={`reps-${ejercicio.id}-${numeroSerie}`} value={segundosAEnviar(valor)} />
      <Dato titulo="Tiempo" referencia={referencia} grande={grande} ancho={corto ? (ejercicio.sinPeso ? "w-23" : "w-22 shrink-0") : ejercicio.sinPeso ? "w-full gap-3" : "w-36 gap-1"}>
        <span className={`flex w-full items-center ${grande ? "mx-auto max-w-64" : "min-w-0 max-w-32"}`}>
          {casillero("minutos", "Minutos")}
          <span aria-hidden="true" className={`font-display leading-none ${grande ? "text-4xl" : "text-2xl"}`}>
            :
          </span>
          {casillero("segundos", "Segundos")}
        </span>
        {corto && !grande && !ejercicio.sinPeso && (
          <span aria-hidden="true" className="shrink-0 text-base text-body">
            ×
          </span>
        )}
        <button
          type="button"
          hidden={corto && !grande}
          onClick={() => {
            prepararSonido(); // el toque habilita el audio de la alarma en Safari
            setCronometroAbierto(true);
          }}
          aria-label={`Tomar el tiempo con el cronómetro, ${donde}`}
          className={`${corto && !grande ? "hidden" : "flex"} shrink-0 items-center justify-center gap-2 rounded-full font-bold text-white outline-none transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${
            grande ? "h-15 bg-night/30 text-lg active:bg-night/55" : "h-12 w-11 bg-ink/10 active:bg-ink/25"
          }`}
        >
          <Timer className={`h-6 w-6 shrink-0 ${grande && !ejercicio.sinPeso ? "max-[24rem]:hidden" : ""}`} strokeWidth={2.5} />
          <span className={grande ? "" : "sr-only"}>Cronómetro</span>
        </button>
      </Dato>
      <AnimatePresence>
        {cronometroAbierto && (
          <ModalCronometro
            titulo={`Serie ${numeroSerie} de ${ejercicio.nombre}`}
            objetivoSegundos={objetivoDeLaSerieEnSegundos(ejercicio, numeroSerie)}
            onCargar={(medidos) => {
              const { minutos, segundos } = partirTiempo(medidos);
              onCambiar("minutos", String(minutos));
              onCambiar("segundos", String(segundos).padStart(2, "0"));
            }}
            onCerrar={() => setCronometroAbierto(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * Las bajadas de un drop set: una escalera que baja hacia la derecha, para que
 * se lea que van seguidas. Se marca la serie entera, nunca una bajada.
 */
function Bajadas({ ejercicio, bajadas, numeroSerie, valores, actual, record, sugeridoDe, ultimaVezDe, onCambiarValor }: PropsCarga & { bajadas: number[] }) {
  // Cada escalón se corre un poco; con muchas bajadas, menos, para no quedarse sin lugar.
  const escalon = Math.min(0.875, 2 / bajadas.length);
  return (
    <div className={actual ? "flex flex-col pb-2 pt-3.5" : "flex flex-col py-1"}>
      <p className={actual ? "flex flex-col pb-2 pl-2" : "hidden"}>
        <span className="font-display text-xl leading-tight">{bajadas.length} bajadas seguidas</span>
        <span className="text-[0.9375rem] font-medium leading-snug">Bajá el peso y seguí, sin descansar.</span>
      </p>
      <ol className="flex flex-col">
        {bajadas.map((_, i) => {
          const bajada = i + 1;
          const clave = claveDeSerie(ejercicio.id, numeroSerie, bajada);
          const valor = valores[clave] ?? SERIE_VACIA;
          const donde = `bajada ${bajada} de la serie ${numeroSerie} de ${ejercicio.nombre}`;
          const ultima = ultimaVezDe(bajada);
          return (
            <li
              key={bajada}
              style={{ marginLeft: `${i * escalon}rem` }}
              className={`flex min-h-14 items-center justify-between gap-2 border-l-4 ${actual ? "border-white" : "border-surface-high"}`}
            >
              <span className="flex w-22 shrink-0 items-center">
                <CampoReps
                  grande={false}
                  nombre={`reps-${clave}`}
                  donde={donde}
                  valor={valor.repeticiones}
                  onCambiar={(texto) => onCambiarValor(clave, "repeticiones", texto)}
                />
              </span>
              {ejercicio.sinPeso ? (
                <span className="pr-2 font-medium">Sin peso</span>
              ) : (
                <span className="flex w-44 min-w-0 items-center sm:w-52">
                  <CampoKilos
                    grande={false}
                    nombre={`peso-${clave}`}
                    donde={`${donde}${ultima !== null ? `, la última vez ${kilosConComa(ultima)}` : ""}`}
                    valor={valor.peso}
                    sugerido={sugeridoDe(bajada)}
                    esRecord={clave === record}
                    onCambiar={(texto) => onCambiarValor(clave, "peso", texto)}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

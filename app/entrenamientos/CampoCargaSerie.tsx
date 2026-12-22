"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Timer } from "lucide-react";
import {
  combinarTiempo,
  etiquetaColumnaCarga,
  partirTiempo,
  type TipoMedida,
  type UnidadTiempo,
} from "@/lib/repeticiones";
import { objetivoDeLaSerieEnSegundos } from "@/lib/cronometro";
import { ModalCronometro } from "./ModalCronometro";
import { prepararSonido } from "@/lib/sonido";

/**
 * Lo tecleado en una serie. Por repeticiones se usa `repeticiones`; por tiempo,
 * `minutos` y `segundos`. Los tres son texto y no números porque el campo tiene
 * que poder quedar vacío mientras el alumno escribe.
 *
 * `completa` es "1" o "" (mismo criterio de texto que el resto): marca visual
 * que el alumno prende a mano tocando el número de la serie, para llevar la
 * cuenta de cuáles ya hizo. Es puramente de UI — no viaja al servidor, así que
 * no importa si no coincide con si la serie tiene peso/reps cargados.
 */
export type ValorSerie = {
  peso: string;
  repeticiones: string;
  minutos: string;
  segundos: string;
  completa: string;
};

export const SERIE_VACIA: ValorSerie = { peso: "", repeticiones: "", minutos: "", segundos: "", completa: "" };

/**
 * El número que viaja al servidor por una serie: los segundos totales si el
 * ejercicio es por tiempo, lo tecleado si es por repeticiones. Vacío se
 * mantiene vacío, así una serie sin cargar sigue leyéndose como sin cargar.
 */
export function valorAEnviar(valor: ValorSerie, porTiempo: boolean): string {
  if (!porTiempo) return valor.repeticiones;
  if (valor.minutos.trim() === "" && valor.segundos.trim() === "") return "";
  return String(combinarTiempo(Number(valor.minutos) || 0, Number(valor.segundos) || 0));
}

const CAMPO =
  "hover-field h-11 w-full min-w-0 rounded-lg bg-surface-high px-1 text-center text-lg font-bold tabular-nums text-ink placeholder:text-sm placeholder:font-medium outline-none transition-shadow focus:ring-2 focus:ring-blue-light";

/**
 * La celda donde el alumno carga lo que hizo en una serie. Por tiempo son dos
 * casilleros (minutos y segundos) más un hidden con la suma: el servidor recibe
 * un número igual que con repeticiones y no tiene que saber nada de esto. Al
 * lado va el botón de reloj, que abre el cronómetro de esa serie — es opcional:
 * el que prefiera su reloj o su app de siempre escribe el tiempo a mano y listo.
 *
 * Vive aparte porque lo usan las dos formas de mostrar un día — la lista normal
 * y la tabla por vueltas de las biseries — y son lo bastante distintas como
 * para que valga tener la celda en un solo lugar.
 */
export function CampoCargaSerie({
  ejercicio,
  valor,
  clave,
  numeroSerie,
  etiquetaSerie,
  onCambiar,
}: {
  ejercicio: {
    id: string;
    nombre: string;
    tipoMedida: TipoMedida;
    unidadTiempo: UnidadTiempo;
    repeticiones: string;
    alFallo: boolean;
  };
  valor: ValorSerie;
  clave: string;
  numeroSerie: number;
  /** "serie" en la lista normal, "vuelta" en las biseries. */
  etiquetaSerie: string;
  onCambiar: (clave: string, campo: keyof ValorSerie, valor: string) => void;
}) {
  const { id, nombre, tipoMedida, unidadTiempo } = ejercicio;
  const porTiempo = tipoMedida === "tiempo";
  const donde = `${etiquetaSerie} ${numeroSerie} de ${nombre}`;
  const [cronometroAbierto, setCronometroAbierto] = useState(false);

  if (!porTiempo) {
    return (
      <input
        type="number"
        inputMode="numeric"
        min="0"
        name={`reps-${id}-${numeroSerie}`}
        value={valor.repeticiones}
        onChange={(e) => onCambiar(clave, "repeticiones", e.target.value)}
        aria-label={`${etiquetaColumnaCarga({ tipoMedida, unidadTiempo })}, ${donde}`}
        className={CAMPO}
      />
    );
  }

  /** Lo que el cronómetro midió, repartido en los mismos dos casilleros que escribe el alumno. */
  function cargarDesdeCronometro(segundos: number) {
    const { minutos, segundos: resto } = partirTiempo(segundos);
    onCambiar(clave, "minutos", String(minutos));
    onCambiar(clave, "segundos", String(resto));
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <input type="hidden" name={`reps-${id}-${numeroSerie}`} value={valorAEnviar(valor, true)} />
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={valor.minutos}
        onChange={(e) => onCambiar(clave, "minutos", e.target.value)}
        placeholder="min"
        aria-label={`Minutos, ${donde}`}
        className={CAMPO}
      />
      <span aria-hidden className="text-xs font-bold text-muted">
        :
      </span>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={valor.segundos}
        onChange={(e) => onCambiar(clave, "segundos", e.target.value)}
        placeholder="seg"
        aria-label={`Segundos, ${donde}`}
        className={CAMPO}
      />
      {/* type="button" y no submit: esto vive adentro del form del día. En la
          vista previa del profe queda deshabilitado solo, por el fieldset. */}
      <button
        type="button"
        onClick={() => {
          prepararSonido(); // el toque habilita el audio de la alarma en Safari
          setCronometroAbierto(true);
        }}
        aria-label={`Tomar el tiempo con el cronómetro, ${donde}`}
        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-high text-blue-light transition-colors hover:text-ink disabled:opacity-40"
      >
        <Timer className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {cronometroAbierto && (
          <ModalCronometro
            titulo={`${etiquetaSerie.charAt(0).toUpperCase()}${etiquetaSerie.slice(1)} ${numeroSerie} de ${nombre}`}
            objetivoSegundos={objetivoDeLaSerieEnSegundos(ejercicio, numeroSerie)}
            onCargar={cargarDesdeCronometro}
            onCerrar={() => setCronometroAbierto(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

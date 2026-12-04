"use client";

import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, ChevronDown } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { diaLargo } from "@/lib/fecha";
import { HORAS_DEL_SELECTOR, partirHora, type MinutosTurno } from "@/lib/agenda-antropometria";

/**
 * Piezas chicas compartidas por la agenda de antropometrías: los tres pesos
 * de botón, el aviso flotante y el ícono de WhatsApp. Crimson (`bg-blue`) sólo
 * como relleno con texto `ink` encima; coral (`blue-light`) para texto,
 * íconos y bordes (ver DESIGN.md).
 */

export const ANILLO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

export const BOTON_PRIMARIO = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-extrabold uppercase tracking-wide text-ink transition-[transform,opacity] active:scale-[0.97] disabled:opacity-60 ${ANILLO}`;

export const BOTON_SECUNDARIO = `inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-blue-light/60 px-4 text-sm font-bold text-blue-light transition-colors hover:border-blue-light hover:bg-blue hover:text-ink disabled:opacity-50 ${ANILLO}`;

export const BOTON_ICONO = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-high text-body transition-colors hover:text-ink disabled:opacity-50 ${ANILLO}`;

export const CAMPO =
  "w-full rounded-md bg-surface px-3.5 py-3 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light";

export type Aviso = { tipo: "ok" | "error"; texto: string };

/** Aviso flotante abajo (arriba del pulgar en el celular); se va solo a los 3,5 s. */
export function AvisoFlotante({ aviso, onCerrar }: { aviso: Aviso | null; onCerrar: () => void }) {
  const menosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(onCerrar, 3500);
    return () => clearTimeout(t);
  }, [aviso, onCerrar]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[80] flex justify-center px-4" aria-live="polite">
      <AnimatePresence>
        {aviso && (
          <motion.div
            key={aviso.texto}
            role="status"
            initial={{ opacity: 0, transform: menosMovimiento ? "none" : "translate3d(0, 12px, 0)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full px-5 py-3 text-sm font-bold shadow-[0_10px_30px_-10px_rgb(0_0_0/70%)] ${
              aviso.tipo === "ok" ? "bg-ink text-night" : "bg-danger text-night"
            }`}
          >
            {aviso.tipo === "ok" ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            {aviso.texto}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Título de una hoja inferior: lo que se está haciendo y sobre qué. */
export function TituloHoja({ titulo, detalle }: { titulo: string; detalle?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 pr-10">
      <h2 className="text-lg font-extrabold text-ink">{titulo}</h2>
      {detalle && <p className="text-sm text-body">{detalle}</p>}
    </div>
  );
}

const WHATSAPP_ICON_PATHS = [
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z",
  "M12.004 2c-5.514 0-9.997 4.483-9.997 9.997 0 1.762.462 3.484 1.34 5.002L2 22l5.11-1.34a9.96 9.96 0 0 0 4.894 1.281h.004c5.514 0 9.997-4.483 9.997-9.997C21.998 6.483 17.518 2 12.004 2zm5.858 15.855a8.28 8.28 0 0 1-5.858 2.428h-.003a8.29 8.29 0 0 1-4.223-1.156l-.303-.18-3.03.795.808-2.954-.198-.305a8.264 8.264 0 0 1-1.267-4.408c0-4.582 3.73-8.312 8.316-8.312a8.26 8.26 0 0 1 5.877 2.436 8.26 8.26 0 0 1 2.435 5.876 8.29 8.29 0 0 1-2.554 5.78z",
];

export function WhatsappIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      {WHATSAPP_ICON_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * Elegir un horario como lo piensa Rami: la hora y si es en punto o y media.
 * Los turnos siempre caen a las :00 o a las :30, así que no hace falta el
 * reloj del navegador (chico y distinto en cada celular). `valor` es "HH:MM".
 */
export function SelectorHora({
  etiqueta,
  valor,
  onCambio,
  fondo = "bg-surface",
}: {
  etiqueta: string;
  valor: string;
  onCambio: (valor: string) => void;
  /** Fondo de los controles: `bg-surface-high` cuando el selector va sobre un panel `bg-surface`. */
  fondo?: string;
}) {
  const { hora, minutos } = partirHora(valor);
  const opciones = HORAS_DEL_SELECTOR.includes(hora) ? HORAS_DEL_SELECTOR : [...HORAS_DEL_SELECTOR, hora].sort();

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-xs font-bold text-muted">{etiqueta}</legend>
      <div className="flex items-stretch gap-1.5">
        <div className="relative min-w-0 flex-1">
          <select
            value={hora}
            onChange={(e) => onCambio(`${e.target.value}:${minutos}`)}
            aria-label={`${etiqueta}: hora`}
            className={`${CAMPO} ${fondo} min-h-11 appearance-none py-2 pr-8 text-lg font-extrabold tabular-nums [color-scheme:dark]`}
          >
            {opciones.map((h) => (
              <option key={h} value={h}>
                {Number(h)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        </div>
        <div role="group" aria-label={`${etiqueta}: minutos`} className={`flex shrink-0 gap-1 rounded-md p-1 ${fondo}`}>
          {(["00", "30"] as MinutosTurno[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={minutos === m}
              onClick={() => onCambio(`${hora}:${m}`)}
              className={`min-w-11 rounded px-2 text-sm font-bold tabular-nums transition-colors ${ANILLO} ${
                minutos === m ? "bg-ink text-night" : "text-body hover:text-ink"
              }`}
            >
              :{m}
            </button>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

/** "sábado 5 de diciembre", para usar en medio de una frase. */
export function diaEnFrase(fecha: string): string {
  return diaLargo(fecha).toLowerCase();
}

/** "$ 40.000" */
export function pesos(monto: number): string {
  return `$ ${monto.toLocaleString("es-AR")}`;
}

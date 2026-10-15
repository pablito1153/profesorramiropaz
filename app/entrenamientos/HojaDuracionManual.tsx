"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { useAhora } from "@/hooks/useAhora";
import { duracionDesdeHoraInicio, duracionDesdeHorasMinutos, formatearDuracion } from "@/lib/cronometro-sesion";

type Modo = "cuanto" | "hora";

const CAMPO =
  "hover-field w-full rounded-md border border-blue-light/50 bg-surface px-3 py-2.5 text-center text-lg font-bold text-ink outline-none transition-shadow placeholder:text-muted/60 focus:ring-2 focus:ring-blue-light";

/**
 * Se abre al tocar "Terminar entrenamiento" sin haber tocado "Empezar": el
 * alumno carga a mano cuánto tardó, o a qué hora empezó (y se cuenta hasta
 * ahora). Lo puede saltear: la sesión se guarda igual, sin duración, como
 * antes de que existiera esta hoja.
 *
 * Va por portal, fuera del <form>: sus casilleros no viajan con la sesión ni
 * entran en la barra de "siguiente casillero". Lo que se manda es lo que
 * devuelve `onConfirmar`, en segundos.
 */
export function HojaDuracionManual({
  abierto,
  onConfirmar,
  onSaltear,
  onCerrar,
}: {
  abierto: boolean;
  onConfirmar: (segundos: number) => void;
  onSaltear: () => void;
  onCerrar: () => void;
}) {
  const [modo, setModo] = useState<Modo>("cuanto");
  const [horas, setHoras] = useState("");
  const [minutos, setMinutos] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  // Sólo para la vista previa de "a qué hora empecé"; al confirmar se toma la hora del toque.
  const [ahora] = useAhora(abierto && modo === "hora", 30_000);

  const segundos =
    modo === "cuanto" ? duracionDesdeHorasMinutos(horas, minutos) : duracionDesdeHoraInicio(horaInicio, ahora);

  function confirmar() {
    const final = modo === "cuanto" ? segundos : duracionDesdeHoraInicio(horaInicio, horaDelToque());
    if (final !== null) onConfirmar(final);
  }

  function alTeclear(e: React.KeyboardEvent) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    confirmar();
  }

  const pestaña = (valor: Modo, texto: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={modo === valor}
      onClick={() => setModo(valor)}
      className={`flex-1 rounded-full py-2 text-sm font-bold transition-colors ${
        modo === valor ? "bg-blue text-ink" : "text-muted hover:text-ink"
      }`}
    >
      {texto}
    </button>
  );

  return (
    <HojaInferior abierto={abierto} etiqueta="Cuánto duró el entrenamiento" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4" onKeyDown={alTeclear}>
        <div className="pr-10">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Antes de terminar</p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">¿Cuánto tardaste?</h2>
          <p className="mt-1 text-sm text-body">
            No tocaste &quot;Empezar entrenamiento&quot;, así que no se tomó el tiempo. Cargalo a mano.
          </p>
        </div>

        <div role="tablist" aria-label="Cómo cargar el tiempo" className="flex gap-1 rounded-full bg-surface p-1">
          {pestaña("cuanto", "Cuánto tardé")}
          {pestaña("hora", "A qué hora empecé")}
        </div>

        {modo === "cuanto" ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Horas
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={horas}
                onChange={(e) => setHoras(e.target.value.replace(/\D/g, "").slice(0, 2))}
                placeholder="0"
                className={CAMPO}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Minutos
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={minutos}
                onChange={(e) => setMinutos(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder="45"
                className={CAMPO}
              />
            </label>
          </div>
        ) : (
          <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            Empecé a las
            <input
              type="time"
              value={horaInicio}
              onChange={(e) => setHoraInicio(e.target.value)}
              className={`${CAMPO} [color-scheme:dark]`}
            />
          </label>
        )}

        <p className="flex min-h-5 items-center justify-center gap-1.5 text-sm text-body" aria-live="polite">
          {segundos !== null && (
            <>
              <Clock className="h-4 w-4 text-blue-light" />
              Duración: <span className="font-extrabold tabular-nums text-ink">{formatearDuracion(segundos)}</span>
            </>
          )}
        </p>

        <button
          type="button"
          onClick={confirmar}
          disabled={segundos === null}
          className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 py-3 font-extrabold text-ink transition-[transform,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-50 enabled:glow-emerald enabled:active:scale-[0.98]"
        >
          Guardar y terminar
        </button>
        <button
          type="button"
          onClick={onSaltear}
          className="mx-auto text-sm font-bold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          Terminar sin cargar el tiempo
        </button>
      </div>
    </HojaInferior>
  );
}

/** Date.now() del toque de confirmar. Se llama desde el manejador, nunca durante el render. */
function horaDelToque(): number {
  return Date.now();
}

"use client";

import { etiquetaMes, mesesParaLaPlata } from "@/lib/renovacion";

/**
 * Las decisiones de una renovación, iguales en la ficha de un alumno y al
 * renovar a varios juntos: qué pasa con la rutina y a qué mes va la plata.
 */

/** Dos o tres opciones a la vista, con una elegida. */
export function Segmentos<T extends string>({
  etiqueta,
  valor,
  opciones,
  onCambiar,
  deshabilitado = false,
}: {
  etiqueta: string;
  valor: T;
  opciones: { valor: T; texto: string }[];
  onCambiar: (valor: T) => void;
  deshabilitado?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted">{etiqueta}</span>
      <div role="group" aria-label={etiqueta} className="flex gap-1 rounded-md bg-surface p-1">
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            disabled={deshabilitado}
            aria-pressed={o.valor === valor}
            onClick={() => onCambiar(o.valor)}
            className={`flex-1 rounded px-2 py-1.5 text-sm font-bold leading-tight transition-colors disabled:opacity-60 ${
              o.valor === valor ? "bg-blue text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {o.texto}
          </button>
        ))}
      </div>
    </div>
  );
}

export type Rutina = "repetir" | "vacia";

export function ElegirRutina({ valor, onCambiar, deshabilitado }: { valor: Rutina; onCambiar: (v: Rutina) => void; deshabilitado?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <Segmentos
        etiqueta="Rutina del período nuevo"
        valor={valor}
        onCambiar={onCambiar}
        deshabilitado={deshabilitado}
        opciones={[
          { valor: "repetir", texto: "Repetir la rutina" },
          { valor: "vacia", texto: "Empezar vacía" },
        ]}
      />
      <span className="text-xs text-muted">
        {valor === "repetir"
          ? "Copia las mismas semanas, días y ejercicios. Después la podés cambiar."
          : "Las semanas quedan creadas, sin ejercicios."}
      </span>
    </div>
  );
}

/** En qué mes de Finanzas suma la plata de una cuota ya cobrada. */
export function ElegirMes({
  hoy,
  sugerido,
  valor,
  onCambiar,
  deshabilitado,
}: {
  hoy: string;
  sugerido: string;
  valor: string;
  onCambiar: (mes: string) => void;
  deshabilitado?: boolean;
}) {
  return (
    <label className="flex w-full flex-col gap-1">
      <span className="text-xs text-muted">La plata cuenta para</span>
      <select
        value={valor}
        disabled={deshabilitado}
        onChange={(e) => onCambiar(e.target.value)}
        className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-60"
      >
        {mesesParaLaPlata(hoy, sugerido).map((m) => (
          <option key={m} value={m}>
            {etiquetaMes(m)}
          </option>
        ))}
      </select>
    </label>
  );
}

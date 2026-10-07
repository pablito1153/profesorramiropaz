"use client";

import { useState, useTransition } from "react";
import { MessageSquareText } from "lucide-react";
import { guardarMensajePrevioDiaAction } from "../../actions";
import { LARGO_MAXIMO_MENSAJE_PREVIO } from "@/lib/mensaje-previo";

/**
 * Editor del "Antes de empezar" de un día: lo que el alumno lee arriba cuando
 * elige ese día y todavía no lo completó. Dejarlo vacío y guardar lo borra.
 */
export function MensajePrevioDia({
  alumnoId,
  diaId,
  inicial,
}: {
  alumnoId: string;
  diaId: string;
  inicial: string | null;
}) {
  const [guardado, setGuardado] = useState(inicial ?? "");
  const [texto, setTexto] = useState(inicial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const cantidad = Array.from(texto).length;
  const sinCambios = texto.trim() === guardado.trim();

  function guardar() {
    setError(null);
    setAviso(null);
    iniciar(async () => {
      const res = await guardarMensajePrevioDiaAction(alumnoId, diaId, texto);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setGuardado(res.valor ?? "");
      setTexto(res.valor ?? "");
      setAviso(res.valor ? "Guardado." : "Mensaje borrado.");
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface p-4">
      <label htmlFor={`mensaje-previo-${diaId}`} className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-light">
        <MessageSquareText className="h-4 w-4" />
        Antes de empezar (lo lee el alumno)
      </label>
      <textarea
        id={`mensaje-previo-${diaId}`}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setAviso(null);
        }}
        rows={3}
        placeholder="Un mensaje para este día. Si lo dejás vacío, el alumno no ve nada."
        className="w-full resize-y rounded-md bg-surface-high px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-blue-light"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs ${cantidad > LARGO_MAXIMO_MENSAJE_PREVIO ? "text-red-400" : "text-muted"}`}>
          {cantidad}/{LARGO_MAXIMO_MENSAJE_PREVIO}
        </span>
        <div className="flex items-center gap-3">
          {error && <span role="alert" className="text-xs text-red-400">{error}</span>}
          {aviso && !error && <span role="status" className="text-xs text-muted">{aviso}</span>}
          <button
            type="button"
            onClick={guardar}
            disabled={pendiente || sinCambios || cantidad > LARGO_MAXIMO_MENSAJE_PREVIO}
            className="rounded-full border border-surface-high px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pendiente ? "Guardando…" : texto.trim() ? "Guardar" : "Borrar mensaje"}
          </button>
        </div>
      </div>
    </div>
  );
}

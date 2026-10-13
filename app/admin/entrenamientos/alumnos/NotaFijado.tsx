"use client";

import { useRef, useState } from "react";
import { MessageSquarePlus, StickyNote, X } from "lucide-react";
import { COLORES_NOTA, INFO_COLOR_NOTA, normalizarNotaFijado, type ColorNota } from "@/lib/nota-fijado";

/**
 * Nota del admin sobre un alumno fijado, editable en el lugar: se toca la nota
 * (o "Agregar nota"), se escribe, Enter guarda, Escape cancela y vacío la borra.
 * Al salir del campo también guarda, que es lo que se espera en el celular.
 * El texto se muestra siempre como texto (React lo escapa). El puntito de la
 * izquierda es el semáforo de urgencia: se toca y se elige el color.
 *
 * Va por encima del link estirado de la fila (`relative z-10`).
 */
export function NotaFijado({
  nombre,
  nota,
  color,
  abrirAlMontar = false,
  onGuardar,
  onCambiarColor,
}: {
  nombre: string;
  nota: string | null;
  color: ColorNota | null;
  /** Recién fijado: el campo arranca abierto para escribir el motivo (Escape lo deja sin nota). */
  abrirAlMontar?: boolean;
  /** Devuelve el mensaje de error si el servidor la rechazó. */
  onGuardar: (texto: string) => Promise<string | null>;
  onCambiarColor: (color: ColorNota | null) => void;
}) {
  const [eligiendoColor, setEligiendoColor] = useState(false);
  const [editando, setEditando] = useState(abrirAlMontar);
  const [texto, setTexto] = useState(nota ?? "");
  const [error, setError] = useState<string | null>(null);
  // Escape cancela y el blur que viene después no tiene que guardar.
  const cancelado = useRef(false);

  function abrir() {
    cancelado.current = false;
    setTexto(nota ?? "");
    setError(null);
    setEditando(true);
  }

  async function guardar() {
    if (cancelado.current) return;
    const normalizada = normalizarNotaFijado(texto);
    if (!normalizada.ok) {
      setError(normalizada.error);
      return;
    }
    if ((normalizada.valor ?? "") === (nota ?? "")) {
      setEditando(false);
      return;
    }
    setEditando(false);
    const fallo = await onGuardar(normalizada.valor ?? "");
    if (fallo) {
      setError(fallo);
      setTexto(normalizada.valor ?? "");
      setEditando(true);
    }
  }

  if (editando) {
    return (
      <span className="relative z-10 mt-1 flex flex-col gap-1">
        <input
          type="text"
          autoFocus
          value={texto}
          aria-label={`Nota sobre ${nombre}`}
          placeholder="Ej: le falta cargar los días 3 y 4"
          onChange={(e) => {
            setTexto(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void guardar();
            } else if (e.key === "Escape") {
              cancelado.current = true;
              setError(null);
              setEditando(false);
            }
          }}
          onBlur={() => void guardar()}
          className="w-full rounded-md border border-blue-light/40 bg-surface px-2 py-1 text-xs text-ink placeholder:text-muted focus:border-blue-light focus:outline-none"
        />
        {error ? (
          <span className="text-xs text-danger">{error}</span>
        ) : (
          <span className="text-[0.65rem] text-muted">Enter guarda, Escape cancela. Vacío borra la nota.</span>
        )}
      </span>
    );
  }

  const info = color ? INFO_COLOR_NOTA[color] : null;

  return (
    <span className="relative z-10 mt-1 flex flex-col gap-1">
      <span className="flex items-start gap-1.5">
        <button
          type="button"
          onClick={() => setEligiendoColor((e) => !e)}
          aria-expanded={eligiendoColor}
          aria-label={info ? `Urgencia: ${info.label}. Cambiar color` : "Elegir un color de urgencia"}
          title={info ? info.label : "Elegir un color de urgencia"}
          className="mt-px flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-125"
        >
          <span
            className={`block h-2.5 w-2.5 rounded-full ${info ? info.punto : "border border-dashed border-muted"}`}
          />
        </button>
        {nota ? (
          <button
            type="button"
            onClick={abrir}
            title="Tocá para editar la nota"
            className={`flex min-w-0 items-start gap-1 text-left text-xs transition-colors hover:text-ink ${
              info ? info.texto : "text-blue-light"
            }`}
          >
            <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
            <span className="min-w-0 whitespace-pre-wrap break-words">{nota}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={abrir}
            className="flex w-fit items-center gap-1 text-xs text-muted transition-colors hover:text-blue-light"
          >
            <MessageSquarePlus className="h-3 w-3" />
            Agregar nota
          </button>
        )}
      </span>
      {eligiendoColor && (
        <span role="group" aria-label={`Urgencia de ${nombre}`} className="flex flex-wrap items-center gap-1">
          {COLORES_NOTA.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={color === c}
              onClick={() => {
                setEligiendoColor(false);
                if (c !== color) onCambiarColor(c);
              }}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-bold transition-colors hover:bg-surface ${
                color === c ? "bg-surface text-ink ring-1 ring-muted/40" : "text-body"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${INFO_COLOR_NOTA[c].punto}`} />
              {INFO_COLOR_NOTA[c].label}
            </button>
          ))}
          {color && (
            <button
              type="button"
              onClick={() => {
                setEligiendoColor(false);
                onCambiarColor(null);
              }}
              className="flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[0.65rem] text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <X className="h-3 w-3" />
              Sin color
            </button>
          )}
        </span>
      )}
    </span>
  );
}

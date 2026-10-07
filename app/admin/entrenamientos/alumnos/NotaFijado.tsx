"use client";

import { useRef, useState } from "react";
import { MessageSquarePlus, StickyNote } from "lucide-react";
import { normalizarNotaFijado } from "@/lib/nota-fijado";

/**
 * Nota del admin sobre un alumno fijado, editable en el lugar: se toca la nota
 * (o "Agregar nota"), se escribe, Enter guarda, Escape cancela y vacío la borra.
 * Al salir del campo también guarda, que es lo que se espera en el celular.
 * El texto se muestra siempre como texto (React lo escapa).
 *
 * Va por encima del link estirado de la fila (`relative z-10`).
 */
export function NotaFijado({
  nombre,
  nota,
  abrirAlMontar = false,
  onGuardar,
}: {
  nombre: string;
  nota: string | null;
  /** Recién fijado: el campo arranca abierto para escribir el motivo (Escape lo deja sin nota). */
  abrirAlMontar?: boolean;
  /** Devuelve el mensaje de error si el servidor la rechazó. */
  onGuardar: (texto: string) => Promise<string | null>;
}) {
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

  if (!nota) {
    return (
      <button
        type="button"
        onClick={abrir}
        className="relative z-10 mt-1 flex w-fit items-center gap-1 text-xs text-muted transition-colors hover:text-blue-light"
      >
        <MessageSquarePlus className="h-3 w-3" />
        Agregar nota
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={abrir}
      title="Tocá para editar la nota"
      className="relative z-10 mt-1 flex w-full items-start gap-1 text-left text-xs text-blue-light transition-colors hover:text-ink"
    >
      <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
      <span className="min-w-0 whitespace-pre-wrap break-words">{nota}</span>
    </button>
  );
}

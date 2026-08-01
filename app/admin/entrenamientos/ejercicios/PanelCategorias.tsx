"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import type { Categoria } from "@/lib/categorias-admin";
import { crearCategoriaAction, eliminarCategoriaAction, renombrarCategoriaAction } from "./actions";

/**
 * Crear, renombrar y borrar categorías. Borrar NO borra ejercicios: los deja
 * huérfanos (lo hace el `ON DELETE SET NULL` de la FK), y la confirmación dice
 * cuántos van a quedar así antes de aceptar.
 */
export function PanelCategorias({
  categorias,
  onCambio,
  onError,
}: {
  categorias: Categoria[];
  onCambio: () => void;
  onError: (mensaje: string) => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [nueva, setNueva] = useState("");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [borradorNombre, setBorradorNombre] = useState("");
  const [pending, startTransition] = useTransition();

  function crear() {
    const limpio = nueva.trim();
    if (!limpio) return;
    startTransition(async () => {
      const res = await crearCategoriaAction(limpio);
      if (res?.ok) {
        setNueva("");
        onCambio();
      } else {
        onError(res?.error ?? "No se pudo crear la categoría.");
      }
    });
  }

  function renombrar(id: string) {
    const limpio = borradorNombre.trim();
    if (!limpio) return;
    startTransition(async () => {
      const res = await renombrarCategoriaAction(id, limpio);
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        onError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  async function eliminar(categoria: Categoria) {
    const ok = await confirm({
      title: "¿Eliminar categoría?",
      description:
        categoria.cantidadEjercicios === 0
          ? `"${categoria.nombre}" no tiene ejercicios asignados.`
          : `${categoria.cantidadEjercicios} ejercicio${categoria.cantidadEjercicios === 1 ? "" : "s"} van a quedar sin categoría. No se borra ninguno.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarCategoriaAction(categoria.id);
      if (res?.ok) onCambio();
      else onError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      {dialog}

      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink">
        <Tag className="h-4 w-4 text-blue-light" />
        Categorías
        <span className="text-xs font-normal normal-case text-muted">({categorias.length})</span>
      </h2>

      <div className="flex gap-2">
        <input
          type="text"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && crear()}
          placeholder="Nueva categoría"
          aria-label="Nombre de la categoría nueva"
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        <button
          type="button"
          onClick={crear}
          disabled={pending || !nueva.trim()}
          aria-label="Crear categoría"
          className="flex shrink-0 items-center justify-center rounded-full bg-blue px-4 font-extrabold text-ink transition-opacity disabled:opacity-40"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>

      <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
        {categorias.map((c) => (
          <li key={c.id} className="flex items-center gap-2 rounded-md bg-surface-high px-3 py-1.5 text-sm">
            {editandoId === c.id ? (
              <>
                <input
                  autoFocus
                  value={borradorNombre}
                  onChange={(e) => setBorradorNombre(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") renombrar(c.id);
                    if (e.key === "Escape") setEditandoId(null);
                  }}
                  aria-label={`Nuevo nombre para ${c.nombre}`}
                  className="hover-field min-w-0 flex-1 rounded bg-surface px-2 py-1 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
                <button
                  type="button"
                  onClick={() => renombrar(c.id)}
                  disabled={pending}
                  aria-label="Guardar nombre"
                  className="shrink-0 text-blue-light disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditandoId(null)}
                  aria-label="Cancelar"
                  className="shrink-0 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-ink">{c.nombre}</span>
                <span className="shrink-0 text-xs text-muted">{c.cantidadEjercicios}</span>
                <button
                  type="button"
                  onClick={() => {
                    setBorradorNombre(c.nombre);
                    setEditandoId(c.id);
                  }}
                  aria-label={`Renombrar ${c.nombre}`}
                  className="shrink-0 text-muted transition-colors hover:text-blue-light"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => eliminar(c)}
                  disabled={pending}
                  aria-label={`Eliminar ${c.nombre}`}
                  className="shrink-0 text-muted transition-colors hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

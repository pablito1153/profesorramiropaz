"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  borrarRespuesta,
  crearRespuesta,
  editarRespuesta,
  guardarOrden,
} from "@/lib/respuestas-frecuentes-datos";
import {
  LARGO_MAXIMO_RESPUESTA,
  moverRespuesta,
  normalizarRespuesta,
  ordenSiguiente,
  ordenarRespuestas,
  type RespuestaFrecuente,
} from "@/lib/respuestas-frecuentes";

/**
 * Alta, edición, borrado y orden (botones subir/bajar) de las respuestas
 * frecuentes del admin. Escribe con el cliente del navegador: la RLS de la
 * tabla asegura que solo toca las suyas.
 */
export function PanelRespuestas({ adminId, iniciales }: { adminId: string; iniciales: RespuestaFrecuente[] }) {
  const [lista, setLista] = useState(() => ordenarRespuestas(iniciales));
  const [nueva, setNueva] = useState("");
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ejecutar(accion: () => Promise<void>, mensajeError: string) {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch {
      setError(mensajeError);
    } finally {
      setOcupado(false);
    }
  }

  function agregar(evento: React.FormEvent) {
    evento.preventDefault();
    const texto = normalizarRespuesta(nueva);
    if (!texto) {
      setError(`La respuesta tiene que tener entre 1 y ${LARGO_MAXIMO_RESPUESTA} caracteres.`);
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    void ejecutar(async () => {
      const creada = await crearRespuesta(supabase, adminId, texto, ordenSiguiente(lista));
      setLista((actual) => ordenarRespuestas([...actual, creada]));
      setNueva("");
    }, "No se pudo guardar la respuesta. Probá de nuevo.");
  }

  function guardarEdicion() {
    if (!editando) return;
    const texto = normalizarRespuesta(editando.texto);
    if (!texto) {
      setError(`La respuesta tiene que tener entre 1 y ${LARGO_MAXIMO_RESPUESTA} caracteres.`);
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    const { id } = editando;
    void ejecutar(async () => {
      await editarRespuesta(supabase, adminId, id, texto);
      setLista((actual) => actual.map((r) => (r.id === id ? { ...r, texto } : r)));
      setEditando(null);
    }, "No se pudo guardar el cambio. Probá de nuevo.");
  }

  function borrar(id: string) {
    const supabase = createClient();
    if (!supabase) return;
    void ejecutar(async () => {
      await borrarRespuesta(supabase, adminId, id);
      setLista((actual) => actual.filter((r) => r.id !== id));
    }, "No se pudo borrar la respuesta. Probá de nuevo.");
  }

  function mover(id: string, direccion: "arriba" | "abajo") {
    const supabase = createClient();
    if (!supabase) return;
    const nuevaLista = moverRespuesta(lista, id, direccion);
    const cambios = nuevaLista
      .filter((r) => lista.find((v) => v.id === r.id)?.orden !== r.orden)
      .map((r) => ({ id: r.id, orden: r.orden }));
    if (cambios.length === 0) return;
    void ejecutar(async () => {
      await guardarOrden(supabase, adminId, cambios);
      setLista(nuevaLista);
    }, "No se pudo cambiar el orden. Probá de nuevo.");
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={agregar} className="flex flex-col gap-2 rounded-lg bg-surface p-4">
        <label htmlFor="nueva-respuesta" className="text-sm font-bold text-ink">
          Nueva respuesta
        </label>
        <textarea
          id="nueva-respuesta"
          value={nueva}
          onChange={(e) => setNueva(e.target.value.slice(0, LARGO_MAXIMO_RESPUESTA))}
          rows={2}
          placeholder="Ej.: ¡Muy bien! Seguí así y cualquier cosa me avisás."
          className="hover-field w-full resize-none rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-muted">
            {nueva.length}/{LARGO_MAXIMO_RESPUESTA}
          </span>
          <button
            type="submit"
            disabled={ocupado || !nueva.trim()}
            className="flex items-center gap-1.5 rounded-full bg-blue px-4 py-2 text-xs font-bold text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Agregar
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-center text-sm text-danger">
          {error}
        </p>
      )}

      {lista.length === 0 ? (
        <p className="rounded-lg bg-surface p-5 text-center text-sm text-muted">
          Todavía no tenés ninguna. Armá las frases que más repetís y las insertás con un toque.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.map((r, i) => (
            <li key={r.id} className="flex items-start gap-2 rounded-lg bg-surface p-3">
              {editando?.id === r.id ? (
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <textarea
                    value={editando.texto}
                    onChange={(e) => setEditando({ id: r.id, texto: e.target.value.slice(0, LARGO_MAXIMO_RESPUESTA) })}
                    rows={3}
                    aria-label="Editar respuesta"
                    autoFocus
                    className="hover-field w-full resize-none rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditando(null)}
                      className="flex items-center gap-1 px-2 py-1.5 text-xs font-bold text-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={guardarEdicion}
                      disabled={ocupado}
                      className="flex items-center gap-1 rounded-full bg-blue px-3.5 py-1.5 text-xs font-bold text-ink disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm text-body">{r.texto}</p>
                  <div className="flex shrink-0 items-center">
                    <BotonIcono etiqueta="Subir" disabled={ocupado || i === 0} onClick={() => mover(r.id, "arriba")}>
                      <ArrowUp className="h-4 w-4" />
                    </BotonIcono>
                    <BotonIcono
                      etiqueta="Bajar"
                      disabled={ocupado || i === lista.length - 1}
                      onClick={() => mover(r.id, "abajo")}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </BotonIcono>
                    <BotonIcono etiqueta="Editar" disabled={ocupado} onClick={() => setEditando({ id: r.id, texto: r.texto })}>
                      <Pencil className="h-4 w-4" />
                    </BotonIcono>
                    <BotonIcono etiqueta="Borrar" disabled={ocupado} onClick={() => borrar(r.id)}>
                      <Trash2 className="h-4 w-4" />
                    </BotonIcono>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BotonIcono({
  etiqueta,
  disabled,
  onClick,
  children,
}: {
  etiqueta: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      title={etiqueta}
      className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-high hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}

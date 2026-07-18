"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import { Dumbbell, ImagePlus, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { comprimirImagen, comprimirVideo } from "@/lib/media-client";
import { useConfirm } from "@/components/useConfirm";
import {
  crearEjercicioAction,
  eliminarEjercicioAction,
  eliminarMediaAction,
  listarEjerciciosConMediaAction,
  renombrarEjercicioAction,
  subirMediaAction,
  type CrearEjercicioState,
} from "./actions";

type MediaEjercicio = { id: string; tipo: "imagen" | "video"; url: string; orden: number };
type EjercicioConMedia = { id: string; nombre: string; media: MediaEjercicio[] };

const MAX_MEDIA = 4;

export function GestionEjercicios() {
  const { confirm, dialog } = useConfirm();
  const [ejercicios, setEjercicios] = useState<EjercicioConMedia[] | null>(null);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);

  function recargar() {
    listarEjerciciosConMediaAction().then(setEjercicios);
  }

  useEffect(() => {
    recargar();
  }, []);

  const [state, action, pending] = useActionState<CrearEjercicioState, FormData>(
    async (prevState, formData) => {
      const res = await crearEjercicioAction(prevState, formData);
      if (res?.ok) recargar();
      return res;
    },
    undefined,
  );

  if (!ejercicios) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-lg bg-surface p-8 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
        Cargando ejercicios…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      <form action={action} className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Dumbbell className="h-5 w-5 text-blue-light" />
          Nuevo ejercicio
        </h2>
        <div className="flex gap-2">
          <input
            type="text"
            name="nombre"
            placeholder="Ej: Sentadilla búlgara"
            required
            className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
          <button
            type="submit"
            disabled={pending}
            aria-label="Crear ejercicio"
            className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-blue px-5 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>
        {state?.ok === false && <p className="text-xs text-danger">{state.error}</p>}
      </form>

      {ejercicios.length === 0 ? (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Todavía no hay ejercicios cargados.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {ejercicios.map((ej) => (
            <FilaEjercicio
              key={ej.id}
              ejercicio={ej}
              expandido={expandidoId === ej.id}
              onToggle={() => setExpandidoId(expandidoId === ej.id ? null : ej.id)}
              onCambio={recargar}
              confirm={confirm}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function FilaEjercicio({
  ejercicio,
  expandido,
  onToggle,
  onCambio,
  confirm,
}: {
  ejercicio: EjercicioConMedia;
  expandido: boolean;
  onToggle: () => void;
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(ejercicio.nombre);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function guardarNombre() {
    const limpio = nombre.trim();
    if (!limpio || limpio === ejercicio.nombre) {
      setEditando(false);
      setNombre(ejercicio.nombre);
      return;
    }
    startTransition(async () => {
      const res = await renombrarEjercicioAction(ejercicio.id, limpio);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar ejercicio?",
      description: `Se va a borrar "${ejercicio.nombre}" y sus ${ejercicio.media.length} archivo(s). No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarEjercicioAction(ejercicio.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  async function eliminarUnMedia(mediaId: string) {
    const ok = await confirm({
      title: "¿Eliminar archivo?",
      description: "Esta foto o video se va a borrar para siempre.",
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      await eliminarMediaAction(mediaId);
      onCambio();
    });
  }

  async function subirArchivo(file: File) {
    if (ejercicio.media.length >= MAX_MEDIA) {
      setError(`Ya hay ${MAX_MEDIA} archivos cargados para este ejercicio (el máximo).`);
      return;
    }
    setError(null);
    setSubiendo(true);
    setProgreso(0);
    try {
      const esVideo = file.type.startsWith("video/");
      const blob = esVideo ? await comprimirVideo(file, setProgreso) : await comprimirImagen(file);

      const formData = new FormData();
      formData.set("ejercicioId", ejercicio.id);
      formData.set("tipo", esVideo ? "video" : "imagen");
      formData.set("extension", esVideo ? "mp4" : "webp");
      formData.set("archivo", blob, esVideo ? "video.mp4" : "imagen.webp");

      const res = await subirMediaAction(formData);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo subir el archivo.");
    } catch {
      setError("No se pudo procesar el archivo. Probá con otro.");
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-md bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardarNombre()}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        ) : (
          <button onClick={onToggle} className="flex flex-1 items-center gap-2 text-left font-bold text-ink">
            <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
            {ejercicio.nombre}
            <span className="text-xs font-normal normal-case text-muted">
              {ejercicio.media.length}/{MAX_MEDIA} archivos
            </span>
          </button>
        )}
        <div className="flex shrink-0 items-center gap-3">
          {editando ? (
            <button
              onClick={guardarNombre}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <button
              onClick={() => setEditando(true)}
              aria-label={`Renombrar ${ejercicio.nombre}`}
              className="text-muted transition-colors hover:text-blue-light"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${ejercicio.nombre}`}
            className="text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {expandido && (
        <div className="flex flex-col gap-3 border-t border-surface-high pt-3">
          {error && <p className="text-xs text-danger">{error}</p>}

          {ejercicio.media.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ejercicio.media.map((m) => (
                <div
                  key={m.id}
                  className="group relative aspect-square overflow-hidden rounded-md bg-surface-high"
                >
                  {m.tipo === "imagen" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url} alt={ejercicio.nombre} className="h-full w-full object-cover" />
                  ) : (
                    <video src={m.url} muted loop playsInline className="h-full w-full object-cover" />
                  )}
                  <button
                    onClick={() => eliminarUnMedia(m.id)}
                    aria-label="Eliminar archivo"
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-danger text-night transition-transform hover:scale-110"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {ejercicio.media.length < MAX_MEDIA && (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-surface-high py-3 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light">
              {subiendo ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Comprimiendo… {Math.round(progreso * 100)}%
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" />
                  Agregar foto o video
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept="image/*,video/*"
                disabled={subiendo}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) subirArchivo(file);
                }}
                className="hidden"
              />
            </label>
          )}
        </div>
      )}
    </li>
  );
}

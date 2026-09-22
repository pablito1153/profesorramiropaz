"use client";

import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2, X } from "lucide-react";
import type { Categoria } from "@/lib/categorias-admin";
import type { EjercicioCatalogo } from "@/lib/rutina-admin";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { crearEjercicioRapidoAction, listarCategoriasAction } from "../actions";

/**
 * Alta rápida de un ejercicio sin salir del constructor: para cuando el profe
 * está armando una rutina y el ejercicio que quiere no está en la biblioteca.
 * Mismos campos que la planilla de ejercicios (nombre, categoría, video), pero
 * el resultado vuelve al constructor: entra al catálogo en pantalla y cae al
 * final del día que se está editando.
 *
 * Las categorías se piden al abrir y no se reciben por prop: el constructor no
 * las necesita para nada más, y así ninguna pantalla que lo use tiene que
 * cargarlas por las dudas.
 */
export function ModalNuevoEjercicio({
  abierto,
  onCerrar,
  onCreado,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onCreado: (ejercicio: EjercicioCatalogo) => void;
}) {
  // El formulario vive en un componente aparte que sólo existe mientras el
  // modal está abierto: montarlo de nuevo ya deja los campos limpios, sin un
  // efecto que los resetee (y sin arrastrar lo tipeado de la vez anterior).
  return (
    <AnimatePresence>
      {abierto && <FormularioNuevoEjercicio onCerrar={onCerrar} onCreado={onCreado} />}
    </AnimatePresence>
  );
}

function FormularioNuevoEjercicio({
  onCerrar,
  onCreado,
}: {
  onCerrar: () => void;
  onCreado: (ejercicio: EjercicioCatalogo) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let vigente = true;
    listarCategoriasAction().then((lista) => {
      if (vigente) setCategorias(lista);
    });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  function crear() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Escribí un nombre.");
      return;
    }
    setError(null);

    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set("categoriaId", categoriaId);
    formData.set("youtubeUrl", youtubeUrl.trim());

    startTransition(async () => {
      const res = await crearEjercicioRapidoAction(undefined, formData);
      if (res?.ok) {
        onCreado(res.ejercicio);
        onCerrar();
      } else {
        setError(res?.error ?? "No se pudo crear el ejercicio.");
      }
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.overlay }}
      role="dialog"
      aria-modal="true"
      aria-label="Crear ejercicio nuevo"
      onClick={onCerrar}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="flex w-[min(92vw,26rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold uppercase tracking-wide text-ink">Ejercicio nuevo</p>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 text-muted transition-colors hover:text-blue-light"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Nombre</span>
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && crear()}
            placeholder="Ej: Peso muerto rumano con mancuernas"
            className="hover-field rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Categoría</span>
          <select
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            className="hover-field rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          >
            <option value="">Sin categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Video de YouTube (opcional)</span>
          <input
            type="url"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && crear()}
            placeholder="https://youtube.com/watch?v=…"
            className="hover-field rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>

        {error && (
          <p className="flex items-start gap-1.5 text-xs text-danger">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={crear}
            disabled={pending}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Crear y agregar al día"}
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-full border border-surface-high px-4 text-sm font-bold text-muted transition-colors hover:text-ink"
          >
            Cancelar
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

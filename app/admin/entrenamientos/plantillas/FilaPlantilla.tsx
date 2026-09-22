"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, CopyPlus, Loader2, Pencil, SquarePen, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useConfirm } from "@/components/useConfirm";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

/**
 * Una plantilla en la lista: nombre, resumen, vista previa desplegable y las
 * cuatro acciones. La comparten las de bloque y las de día — sólo cambian el
 * ícono, el texto del resumen y qué se dibuja adentro al desplegar.
 *
 * El contenido es de sólo lectura: para cambiar ejercicios se entra al editor,
 * que es el único lugar donde se edita una plantilla.
 */
export function FilaPlantilla({
  icono: Icono,
  nombre,
  resumen,
  hrefEditar,
  hrefDuplicar,
  descripcionBorrado,
  onRenombrar,
  onEliminar,
  onCambio,
  confirm,
  children,
}: {
  icono: LucideIcon;
  nombre: string;
  resumen: string;
  hrefEditar: string;
  hrefDuplicar: string;
  descripcionBorrado: string;
  onRenombrar: (nombre: string) => Promise<{ ok: true } | { ok: false; error: string } | undefined>;
  onEliminar: () => Promise<{ ok: true } | { ok: false; error: string } | undefined>;
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
  children: React.ReactNode;
}) {
  const [expandida, setExpandida] = useState(false);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState(nombre);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const prefiereMenosMovimiento = useReducedMotion();

  function guardarNombre() {
    const limpio = borrador.trim();
    if (!limpio) {
      setError("El nombre no puede estar vacío.");
      return;
    }
    if (limpio === nombre) {
      setEditando(false);
      return;
    }
    startTransition(async () => {
      const res = await onRenombrar(limpio);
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
      title: "¿Eliminar plantilla?",
      description: descripcionBorrado,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await onEliminar();
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <input
            autoFocus
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardarNombre()}
            aria-label={`Nuevo nombre para ${nombre}`}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm font-bold text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        ) : (
          // El nombre y el resumen van apilados, no en la misma línea: en la
          // columna angosta de la grilla, un resumen de ancho fijo al lado del
          // nombre le come todo el espacio y termina truncando justo lo único
          // que distingue una plantilla de otra.
          <button
            onClick={() => setExpandida((v) => !v)}
            aria-expanded={expandida}
            className="flex min-w-0 flex-1 items-center gap-2 text-left font-bold text-ink"
          >
            <Icono className="h-4 w-4 shrink-0 text-blue-light" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{nombre}</span>
              <span className="truncate text-xs font-normal normal-case text-muted">{resumen}</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted transition-transform ${expandida ? "rotate-180" : ""}`}
            />
          </button>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          {editando ? (
            <button
              onClick={guardarNombre}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <>
              <Link
                href={hrefEditar}
                aria-label={`Editar ${nombre}`}
                title="Editar en el editor"
                className="p-1.5 text-muted transition-colors hover:text-blue-light"
              >
                <SquarePen className="h-4 w-4" />
              </Link>
              <Link
                href={hrefDuplicar}
                aria-label={`Duplicar ${nombre}`}
                title="Crear una nueva a partir de esta"
                className="p-1.5 text-muted transition-colors hover:text-blue-light"
              >
                <CopyPlus className="h-4 w-4" />
              </Link>
              <button
                onClick={() => {
                  setBorrador(nombre);
                  setError(null);
                  setEditando(true);
                }}
                aria-label={`Renombrar ${nombre}`}
                title="Renombrar"
                className="p-1.5 text-muted transition-colors hover:text-blue-light"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${nombre}`}
            title="Eliminar"
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      <AnimatePresence initial={false}>
        {expandida && (
          <motion.div
            initial={prefiereMenosMovimiento ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefiereMenosMovimiento ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2 border-t border-surface-high pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

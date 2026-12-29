"use client";

import { useState, useTransition } from "react";
import { Loader2, Tags, Trash2 } from "lucide-react";
import { NOMBRE_CATEGORIA_MAX, type CategoriaPropia } from "@/lib/finanzas-gastos";
import { HojaInferior } from "@/components/HojaInferior";
import { renombrarCategoriaAction, sacarCategoriaAction } from "../actions";
import { FormNuevaCategoria } from "../SelectorCategoria";

/** Crear, renombrar y sacar las categorías propias. */
export function MisCategorias({ propias }: { propias: CategoriaPropia[] }) {
  const [abierto, setAbierto] = useState(false);
  const activas = propias.filter((c) => !c.archivada);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex shrink-0 items-center gap-2 self-start rounded-full border border-blue-light/60 px-4 py-2 text-sm font-bold text-blue-light transition-colors hover:bg-blue hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <Tags className="h-4 w-4" />
        Mis categorías
      </button>
      <HojaInferior abierto={abierto} etiqueta="Mis categorías" onCerrar={() => setAbierto(false)}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 pr-10">
            <h2 className="text-lg font-extrabold text-ink">Mis categorías</h2>
            <p className="text-sm text-body">Se suman a las generales. Si sacás una, los gastos que ya la usan la conservan.</p>
          </div>
          <FormNuevaCategoria boton="Agregar" onCreada={() => {}} />
          {activas.length === 0 ? (
            <p className="rounded-md bg-surface p-4 text-sm text-muted">Todavía no creaste ninguna.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {activas.map((c) => (
                <FilaCategoria key={c.id} categoria={c} />
              ))}
            </ul>
          )}
        </div>
      </HojaInferior>
    </>
  );
}

/** El nombre se corrige en el lugar y se guarda al salir, como en las planillas. */
function FilaCategoria({ categoria }: { categoria: CategoriaPropia }) {
  const [nombre, setNombre] = useState(categoria.nombre);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function guardar() {
    if (nombre.trim() === categoria.nombre) return setNombre(categoria.nombre);
    setError(null);
    startTransition(async () => {
      const res = await renombrarCategoriaAction(categoria.id, nombre);
      if (!res?.ok) setError(res?.error ?? "No se pudo cambiar el nombre.");
    });
  }

  function sacar() {
    setError(null);
    startTransition(async () => {
      const res = await sacarCategoriaAction(categoria.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo sacar la categoría.");
    });
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-md bg-surface pr-2 focus-within:ring-2 focus-within:ring-blue-light">
        <input
          type="text"
          value={nombre}
          maxLength={NOMBRE_CATEGORIA_MAX}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={guardar}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          aria-label={`Nombre de ${categoria.nombre}`}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base text-ink outline-none"
        />
        {pending ? (
          <Loader2 className="m-2 h-4 w-4 animate-spin text-muted" />
        ) : (
          <button
            type="button"
            onClick={sacar}
            aria-label={`Sacar ${categoria.nombre}`}
            className="p-2 text-muted transition-colors hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

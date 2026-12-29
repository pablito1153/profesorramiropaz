"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { CATEGORIAS_GASTO, NOMBRE_CATEGORIA_MAX, type CategoriaGasto, type CategoriaPropia } from "@/lib/finanzas-gastos";
import { HojaInferior } from "@/components/HojaInferior";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { crearCategoriaAction } from "./actions";

const NUEVA = "nueva-categoria";

/**
 * La categoría de un gasto: las fijas, las que creó el admin y, al final,
 * "+ Nueva categoría", que la crea y la deja elegida sin salir de la planilla.
 */
export function SelectorCategoria({
  valor,
  onChange,
  propias,
  ariaLabel,
  className,
}: {
  valor: CategoriaGasto;
  onChange: (categoria: CategoriaGasto) => void;
  propias: CategoriaPropia[];
  ariaLabel?: string;
  className: string;
}) {
  const [creando, setCreando] = useState(false);
  // La recién creada, hasta que llega en `propias` con la página actualizada.
  const [reciente, setReciente] = useState<CategoriaPropia | null>(null);
  const todas = reciente && !propias.some((c) => c.id === reciente.id) ? [...propias, reciente] : propias;
  // Una archivada sólo se ofrece en el gasto que ya la tiene.
  const visibles = todas.filter((c) => !c.archivada || c.id === valor);
  const fijas = CATEGORIAS_GASTO.filter((c) => c.codigo !== "otros");

  return (
    <>
      <select
        value={valor}
        onChange={(e) => (e.target.value === NUEVA ? setCreando(true) : onChange(e.target.value))}
        aria-label={ariaLabel}
        className={className}
      >
        {visibles.length > 0 && (
          <optgroup label="Tus categorías">
            {visibles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Generales">
          {fijas.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.etiqueta}
            </option>
          ))}
          <option value="otros">Otros</option>
        </optgroup>
        <option value={NUEVA}>+ Nueva categoría…</option>
      </select>
      <PortalCuerpo>
        <HojaInferior abierto={creando} etiqueta="Nueva categoría" onCerrar={() => setCreando(false)}>
          <h2 className="pr-10 text-lg font-extrabold text-ink">Nueva categoría</h2>
          <p className="mb-4 mt-1 text-sm text-body">Queda guardada en la lista para usarla en todos los gastos.</p>
          <FormNuevaCategoria
            boton="Crear y usar"
            enfocar
            onCreada={(categoria) => {
              setReciente(categoria);
              setCreando(false);
              onChange(categoria.id);
            }}
          />
        </HojaInferior>
      </PortalCuerpo>
    </>
  );
}

export function FormNuevaCategoria({
  boton,
  enfocar = false,
  onCreada,
}: {
  boton: string;
  enfocar?: boolean;
  onCreada: (categoria: CategoriaPropia) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function crear(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const res = await crearCategoriaAction(nombre);
      if (!res.ok) return setError(res.error);
      setNombre("");
      onCreada(res.categoria);
    });
  }

  return (
    <form onSubmit={crear} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          type="text"
          autoFocus={enfocar}
          value={nombre}
          maxLength={NOMBRE_CATEGORIA_MAX}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej: Ocio"
          aria-label="Nombre de la categoría"
          className="hover-field min-w-0 flex-1 rounded-md bg-surface px-3 py-2.5 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        <button
          type="submit"
          disabled={pending || !nombre.trim()}
          className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-extrabold text-ink transition-opacity disabled:opacity-50"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {boton}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

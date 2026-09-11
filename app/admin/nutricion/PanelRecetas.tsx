"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Eye,
  EyeOff,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  CategoriaNutricion,
  EstadoReceta,
  ObjetivoNutricion,
  RecetaNutricion,
} from "@/lib/nutricion";
import { normalizarTexto } from "@/lib/texto";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { useConfirm } from "@/components/useConfirm";
import { cambiarEstadoRecetaAction, eliminarRecetaAction } from "./actions";

const TODOS = "todos";

export function PanelRecetas({
  recetasIniciales,
  objetivos,
  categorias,
}: {
  recetasIniciales: RecetaNutricion[];
  objetivos: ObjetivoNutricion[];
  categorias: CategoriaNutricion[];
}) {
  const [recetas, setRecetas] = useState(recetasIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [objetivo, setObjetivo] = useState(TODOS);
  const [categoria, setCategoria] = useState(TODOS);
  const [estado, setEstado] = useState<typeof TODOS | EstadoReceta>(TODOS);
  const [error, setError] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();
  const { confirm, dialog } = useConfirm();

  const visibles = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim());
    return recetas.filter((receta) => {
      if (objetivo !== TODOS && !receta.objetivos.some((item) => item.id === objetivo)) return false;
      if (categoria !== TODOS && !receta.categorias.some((item) => item.id === categoria)) return false;
      if (estado !== TODOS && receta.estado !== estado) return false;
      if (!termino) return true;
      return normalizarTexto(
        `${receta.nombre} ${receta.etiquetas.map((item) => item.nombre).join(" ")}`,
      ).includes(termino);
    });
  }, [busqueda, categoria, estado, objetivo, recetas]);

  function cambiarEstado(receta: RecetaNutricion) {
    const nuevoEstado: EstadoReceta = receta.estado === "publicada" ? "borrador" : "publicada";
    setError(null);
    empezarTransicion(async () => {
      const resultado = await cambiarEstadoRecetaAction(receta.id, nuevoEstado);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setRecetas((actuales) =>
        actuales.map((item) => (item.id === receta.id ? { ...item, estado: nuevoEstado } : item)),
      );
    });
  }

  async function eliminar(receta: RecetaNutricion) {
    const confirmado = await confirm({
      title: "¿Eliminar receta?",
      description: `Se va a borrar “${receta.nombre}” junto con sus ingredientes y pasos.`,
      confirmLabel: "Eliminar",
    });
    if (!confirmado) return;

    setError(null);
    empezarTransicion(async () => {
      const resultado = await eliminarRecetaAction(receta.id);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setRecetas((actuales) => actuales.filter((item) => item.id !== receta.id));
    });
  }

  const filtrosActivos = busqueda.trim() || objetivo !== TODOS || categoria !== TODOS || estado !== TODOS;

  return (
    <div className="flex flex-col gap-5">
      {dialog}

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar por nombre o etiqueta…"
            aria-label="Buscar recetas"
            className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex xl:shrink-0">
          <Filtro value={objetivo} onChange={setObjetivo} etiqueta="Filtrar por objetivo">
            <option value={TODOS}>Todos los objetivos</option>
            {objetivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
          </Filtro>
          <Filtro value={categoria} onChange={setCategoria} etiqueta="Filtrar por categoría">
            <option value={TODOS}>Todas las categorías</option>
            {categorias.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
          </Filtro>
          <Filtro value={estado} onChange={(valor) => setEstado(valor as typeof TODOS | EstadoReceta)} etiqueta="Filtrar por estado">
            <option value={TODOS}>Todos los estados</option>
            <option value="publicada">Publicadas</option>
            <option value="borrador">Borradores</option>
          </Filtro>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted">{visibles.length} de {recetas.length} recetas</span>
        {procesando && <span className="text-xs font-bold text-blue-light">Guardando…</span>}
      </div>

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-surface-high p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-high text-blue-light">
            <BookOpen className="h-6 w-6" />
          </span>
          <div>
            <p className="font-extrabold text-ink">
              {filtrosActivos ? "Ninguna receta coincide con los filtros" : "Todavía no hay recetas"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {filtrosActivos ? "Probá limpiando algún filtro." : "Creá la primera receta de la biblioteca."}
            </p>
          </div>
          {!filtrosActivos && (
            <Link href="/admin/nutricion/nueva" className="glow-blue flex items-center gap-2 rounded-full bg-blue px-5 py-3 text-sm font-bold text-ink">
              <Plus className="h-4 w-4" />Nueva receta
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-visible rounded-lg border border-surface-high lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-surface-high bg-surface-high/70 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                  <th className="px-3 py-3">Receta</th>
                  <th className="px-3 py-3">Categorías</th>
                  <th className="px-3 py-3">Objetivos</th>
                  <th className="px-3 py-3">Estado</th>
                  <th className="w-24 px-3 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((receta) => (
                  <tr key={receta.id} className="border-b border-surface-high last:border-b-0 hover:bg-surface/60">
                    <td className="px-3 py-3">
                      <div className="flex min-w-64 items-center gap-3">
                        <ImagenReceta src={receta.imagenUrl} alt="" sizes="56px" className="h-14 w-14 shrink-0 rounded-md" />
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{receta.nombre}</p>
                          <p className="mt-1 line-clamp-1 text-xs text-muted">{receta.etiquetas.map((item) => item.nombre).join(" · ") || "Sin etiquetas"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-52 px-3 py-3 text-xs text-body">{receta.categorias.map((item) => item.nombre).join(", ")}</td>
                    <td className="max-w-56 px-3 py-3 text-xs text-body">{receta.objetivos.map((item) => item.nombre).join(", ")}</td>
                    <td className="px-3 py-3"><Estado estado={receta.estado} /></td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/admin/nutricion/${receta.id}/editar`} aria-label={`Editar ${receta.nombre}`} className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-high hover:text-blue-light">
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <MenuAcciones receta={receta} onEstado={() => cambiarEstado(receta)} onEliminar={() => void eliminar(receta)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 lg:hidden">
            {visibles.map((receta) => (
              <article key={receta.id} className="rounded-lg border border-surface-high bg-surface p-3">
                <div className="flex gap-3">
                  <ImagenReceta src={receta.imagenUrl} alt="" sizes="80px" className="h-20 w-20 shrink-0 rounded-md" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-extrabold leading-tight text-ink">{receta.nombre}</p>
                      <MenuAcciones receta={receta} onEstado={() => cambiarEstado(receta)} onEliminar={() => void eliminar(receta)} />
                    </div>
                    <Estado estado={receta.estado} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[...receta.categorias, ...receta.objetivos].map((item) => (
                    <span key={`${item.id}-${item.nombre}`} className="rounded-full bg-surface-high px-2 py-1 text-[0.65rem] font-bold text-body">{item.nombre}</span>
                  ))}
                </div>
                <Link href={`/admin/nutricion/${receta.id}/editar`} className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-full border border-surface-high text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
                  <Pencil className="h-4 w-4" />Editar
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Filtro({ value, onChange, etiqueta, children }: { value: string; onChange: (value: string) => void; etiqueta: string; children: React.ReactNode }) {
  return <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={etiqueta} className="hover-field min-w-0 rounded-md bg-surface-high px-3 py-2.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light">{children}</select>;
}

function Estado({ estado }: { estado: EstadoReceta }) {
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado === "publicada" ? "bg-blue-light/15 text-blue-light" : "bg-surface-high text-muted"}`}>
      {estado === "publicada" ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
      {estado}
    </span>
  );
}

function MenuAcciones({ receta, onEstado, onEliminar }: { receta: RecetaNutricion; onEstado: () => void; onEliminar: () => void }) {
  return (
    <details className="group relative">
      <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-high hover:text-ink" aria-label={`Acciones de ${receta.nombre}`}>
        <MoreVertical className="h-4 w-4" />
      </summary>
      <div className="absolute right-0 top-10 z-20 flex w-48 flex-col rounded-md border border-surface-high bg-surface p-1 shadow-[0_10px_28px_-14px_rgb(201_23_37_/_45%)]">
        <Link href={`/admin/nutricion/${receta.id}/editar`} className="flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-bold text-body hover:bg-surface-high hover:text-ink"><Pencil className="h-4 w-4" />Editar</Link>
        <button type="button" onClick={onEstado} className="flex min-h-10 items-center gap-2 rounded-md px-3 text-left text-sm font-bold text-body hover:bg-surface-high hover:text-ink">
          {receta.estado === "publicada" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {receta.estado === "publicada" ? "Pasar a borrador" : "Publicar"}
        </button>
        <button type="button" onClick={onEliminar} className="flex min-h-10 items-center gap-2 rounded-md px-3 text-left text-sm font-bold text-danger hover:bg-danger/10"><Trash2 className="h-4 w-4" />Eliminar</button>
      </div>
    </details>
  );
}

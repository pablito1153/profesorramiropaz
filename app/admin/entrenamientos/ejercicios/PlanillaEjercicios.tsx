"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { AlertCircle, Loader2, Plus, Search, Star, X } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { normalizarTexto } from "@/lib/texto";
import { ordenarEjercicios, ORDEN_POR_DEFECTO, type CriterioOrden } from "@/lib/orden-ejercicios";
import type { Categoria } from "@/lib/categorias-admin";
import type { EjercicioConMedia } from "@/lib/ejercicios-admin";
import { ModalDemoEjercicio, type DemoEjercicio } from "../constructor/ModalDemoEjercicio";
import { FilaEjercicio } from "./FilaEjercicio";
import { PanelCategorias } from "./PanelCategorias";
import {
  alternarFavoritoAction,
  crearEjercicioAction,
  editarComentarioDefaultAction,
  editarEjercicioAction,
  eliminarEjercicioAction,
  listarCategoriasAction,
  listarEjerciciosConMediaAction,
  reemplazarVideoAction,
} from "./actions";

const TODAS = "todas";
const HUERFANOS = "huerfanos";

const OPCIONES_ORDEN: { valor: CriterioOrden; etiqueta: string }[] = [
  { valor: "nuevos", etiqueta: "Más nuevos primero" },
  { valor: "viejos", etiqueta: "Más viejos primero" },
  { valor: "nombre-asc", etiqueta: "Nombre (A-Z)" },
  { valor: "nombre-desc", etiqueta: "Nombre (Z-A)" },
];

/**
 * La base de ejercicios como planilla: una fila por ejercicio, con categoría,
 * nombre y video editables en la celda. Con ~1000 filas, el buscador y los
 * filtros no son un adorno — son lo que hace la vista usable.
 */
export function PlanillaEjercicios({
  ejerciciosIniciales,
  categoriasIniciales,
}: {
  ejerciciosIniciales: EjercicioConMedia[];
  categoriasIniciales: Categoria[];
}) {
  const { confirm, dialog } = useConfirm();
  const [ejercicios, setEjercicios] = useState(ejerciciosIniciales);
  const [categorias, setCategorias] = useState(categoriasIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState(TODAS);
  const [soloFavoritos, setSoloFavoritos] = useState(false);
  const [orden, setOrden] = useState<CriterioOrden>(ORDEN_POR_DEFECTO);
  const [error, setError] = useState<string | null>(null);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaCategoriaId, setNuevaCategoriaId] = useState("");
  const [nuevoVideo, setNuevoVideo] = useState("");
  const [creando, empezarCreacion] = useTransition();
  const [demo, setDemo] = useState<DemoEjercicio>(null);

  const recargarEjercicios = useCallback(() => {
    listarEjerciciosConMediaAction().then(setEjercicios);
  }, []);

  const recargarCategorias = useCallback(() => {
    listarCategoriasAction().then(setCategorias);
  }, []);

  // Filtrar y ordenar en el mismo memo: así las ~1000 filas memoizadas se
  // recalculan una sola vez por cambio, y no una por el filtro y otra por el orden.
  const visibles = useMemo(() => {
    const q = normalizarTexto(busqueda.trim());
    const filtrados = ejercicios.filter((e) => {
      if (soloFavoritos && !e.favorito) return false;
      if (filtroCategoria === HUERFANOS && e.categoriaId !== null) return false;
      if (filtroCategoria !== TODAS && filtroCategoria !== HUERFANOS && e.categoriaId !== filtroCategoria) return false;
      if (!q) return true;
      return normalizarTexto(`${e.nombre} ${e.categoria ?? ""}`).includes(q);
    });
    return ordenarEjercicios(filtrados, orden);
  }, [ejercicios, busqueda, filtroCategoria, soloFavoritos, orden]);

  /**
   * Pinta el cambio al toque y, si el servidor lo rechaza, vuelve a pedir la
   * lista. Recargar en vez de guardar el valor anterior mantiene esta función
   * sin depender de `ejercicios`: si dependiera, cambiaría de identidad en cada
   * edición y las ~1000 filas memoizadas se re-renderizarían todas.
   */
  const aplicarOptimista = useCallback(
    async (id: string, cambio: Partial<EjercicioConMedia>, guardar: () => Promise<{ ok: boolean; error?: string }>) => {
      setError(null);
      setEjercicios((prev) => prev.map((e) => (e.id === id ? { ...e, ...cambio } : e)));

      const res = await guardar();
      if (!res.ok) {
        setError(res.error ?? "No se pudo guardar.");
        recargarEjercicios();
      }
    },
    [recargarEjercicios],
  );

  const guardarDatos = useCallback(
    (id: string, nombre: string, categoriaId: string | null) => {
      const categoria = categorias.find((c) => c.id === categoriaId)?.nombre ?? null;
      void aplicarOptimista(id, { nombre, categoriaId, categoria }, async () => {
        const res = await editarEjercicioAction(id, nombre, categoriaId);
        // La cuenta por categoría del panel cambió: hay que refrescarla.
        if (res?.ok) recargarCategorias();
        return { ok: Boolean(res?.ok), error: res && !res.ok ? res.error : undefined };
      });
    },
    [aplicarOptimista, categorias, recargarCategorias],
  );

  const guardarVideo = useCallback(
    async (id: string, url: string) => {
      setError(null);
      const res = await reemplazarVideoAction(id, url);
      if (res?.ok) recargarEjercicios();
      else setError(res && !res.ok ? res.error : "No se pudo guardar el video.");
    },
    [recargarEjercicios],
  );

  const guardarComentarioDefault = useCallback(
    (id: string, comentario: string) => {
      void aplicarOptimista(id, { comentarioDefault: comentario || null }, async () => {
        const res = await editarComentarioDefaultAction(id, comentario);
        return { ok: Boolean(res?.ok), error: res && !res.ok ? res.error : undefined };
      });
    },
    [aplicarOptimista],
  );

  const alternarFavorito = useCallback(
    (id: string, favorito: boolean) => {
      void aplicarOptimista(id, { favorito }, async () => {
        const res = await alternarFavoritoAction(id, favorito);
        return { ok: Boolean(res?.ok), error: res && !res.ok ? res.error : undefined };
      });
    },
    [aplicarOptimista],
  );

  const eliminar = useCallback(
    async (ejercicio: EjercicioConMedia) => {
      const ok = await confirm({
        title: "¿Eliminar ejercicio?",
        description: `Se va a borrar "${ejercicio.nombre}". Si está usado en alguna rutina o sesión ya registrada, no se va a poder.`,
        confirmLabel: "Eliminar",
      });
      if (!ok) return;
      setError(null);
      const res = await eliminarEjercicioAction(ejercicio.id);
      if (res?.ok) {
        setEjercicios((prev) => prev.filter((e) => e.id !== ejercicio.id));
        recargarCategorias();
      } else {
        setError(res && !res.ok ? res.error : "No se pudo eliminar.");
      }
    },
    [confirm, recargarCategorias],
  );

  const verVideo = useCallback((ejercicio: EjercicioConMedia) => {
    setDemo({ nombre: ejercicio.nombre, media: ejercicio.media });
  }, []);

  function crear() {
    const limpio = nuevoNombre.trim();
    if (!limpio) return;
    setError(null);
    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set("categoriaId", nuevaCategoriaId);
    if (nuevoVideo.trim()) formData.set("youtubeUrl", nuevoVideo.trim());

    empezarCreacion(async () => {
      const res = await crearEjercicioAction(undefined, formData);
      if (res?.ok) {
        setNuevoNombre("");
        setNuevoVideo("");
        recargarEjercicios();
        recargarCategorias();
      } else {
        setError(res && !res.ok ? res.error : "No se pudo crear.");
      }
    });
  }

  const encabezado =
    "sticky top-0 z-10 border-b border-surface-high bg-surface-high px-2 py-2 text-left text-[0.65rem] font-bold uppercase tracking-wide text-muted";

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o categoría…"
                aria-label="Buscar ejercicios"
                className="hover-field w-full rounded-md bg-surface-high py-2 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
              />
            </div>
            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              aria-label="Filtrar por categoría"
              className="hover-field rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            >
              <option value={TODAS}>Todas las categorías</option>
              <option value={HUERFANOS}>Sin categoría</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <select
              value={orden}
              onChange={(e) => setOrden(e.target.value as CriterioOrden)}
              aria-label="Ordenar ejercicios"
              className="hover-field rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            >
              {OPCIONES_ORDEN.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.etiqueta}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSoloFavoritos((v) => !v)}
              aria-pressed={soloFavoritos}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
                soloFavoritos
                  ? "border-blue bg-blue text-ink"
                  : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${soloFavoritos ? "fill-ink" : ""}`} />
              Favoritos
            </button>
            <span className="text-xs text-muted">
              {visibles.length} de {ejercicios.length}
            </span>
          </div>

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </span>
              <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="max-h-[70vh] overflow-auto rounded-lg border border-surface-high">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={`${encabezado} w-10 text-center`} aria-label="Favorito">
                    ★
                  </th>
                  <th className={`${encabezado} w-52`}>Categoría</th>
                  <th className={encabezado}>Nombre</th>
                  <th className={encabezado}>Comentario por defecto</th>
                  <th className={`${encabezado} w-80`}>Video</th>
                  <th className={`${encabezado} w-10`} aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {visibles.map((e) => (
                  <FilaEjercicio
                    key={e.id}
                    ejercicio={e}
                    categorias={categorias}
                    onGuardarDatos={guardarDatos}
                    onGuardarVideo={guardarVideo}
                    onGuardarComentarioDefault={guardarComentarioDefault}
                    onAlternarFavorito={alternarFavorito}
                    onEliminar={eliminar}
                    onVerVideo={verVideo}
                  />
                ))}

                {/* Última fila: dar de alta sin salir de la planilla. */}
                <tr className="border-b border-surface-high bg-surface-high/40">
                  <td className="text-center text-muted">
                    <Plus className="mx-auto h-4 w-4" />
                  </td>
                  <td className="border-r border-surface-high">
                    <select
                      value={nuevaCategoriaId}
                      onChange={(e) => setNuevaCategoriaId(e.target.value)}
                      aria-label="Categoría del ejercicio nuevo"
                      className="w-full bg-transparent px-2 py-2 text-sm text-muted outline-none focus:ring-2 focus:ring-inset focus:ring-blue-light"
                    >
                      <option value="">Sin categoría</option>
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="border-r border-surface-high">
                    <input
                      type="text"
                      value={nuevoNombre}
                      onChange={(e) => setNuevoNombre(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && crear()}
                      placeholder="Nombre del ejercicio nuevo"
                      aria-label="Nombre del ejercicio nuevo"
                      className="w-full bg-transparent px-2 py-2 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-inset focus:ring-blue-light"
                    />
                  </td>
                  {/* Sin comentario por defecto al crear: se carga después desde la fila, una vez que el ejercicio ya existe. */}
                  <td className="border-r border-surface-high" />
                  <td className="border-r border-surface-high">
                    <input
                      type="text"
                      value={nuevoVideo}
                      onChange={(e) => setNuevoVideo(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && crear()}
                      placeholder="Link de YouTube (opcional)"
                      aria-label="Video del ejercicio nuevo"
                      className="w-full bg-transparent px-2 py-2 font-mono text-xs text-ink outline-none placeholder:font-sans placeholder:text-muted focus:ring-2 focus:ring-inset focus:ring-blue-light"
                    />
                  </td>
                  <td className="text-center">
                    <button
                      type="button"
                      onClick={crear}
                      disabled={creando || !nuevoNombre.trim()}
                      aria-label="Crear ejercicio"
                      className="p-1.5 text-blue-light transition-opacity disabled:opacity-30"
                    >
                      {creando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    </button>
                  </td>
                </tr>

                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-muted">
                      Ningún ejercicio coincide con el filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="w-full shrink-0 xl:w-72">
          {/* Renombrar cambia el nombre que muestran las filas, y borrar deja
              huérfanos a sus ejercicios: las dos cosas mueven la planilla. */}
          <PanelCategorias
            categorias={categorias}
            onCambio={() => {
              recargarCategorias();
              recargarEjercicios();
            }}
            onError={setError}
          />
        </div>
      </div>

      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
    </div>
  );
}

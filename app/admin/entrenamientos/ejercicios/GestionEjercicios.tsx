"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import Image from "next/image";
import { ChevronDown, Dumbbell, Film, ImagePlus, Loader2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { comprimirImagen } from "@/lib/media-client";
import { normalizarTexto } from "@/lib/texto";
import { useConfirm } from "@/components/useConfirm";
import {
  agregarYoutubeAction,
  alternarFavoritoAction,
  crearEjercicioAction,
  editarEjercicioAction,
  eliminarEjercicioAction,
  eliminarMediaAction,
  listarCategoriasAction,
  listarEjerciciosConMediaAction,
  subirMediaAction,
  type CrearEjercicioState,
} from "./actions";

type MediaEjercicio = { id: string; tipo: "imagen" | "youtube"; url: string; orden: number };
type EjercicioConMedia = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  media: MediaEjercicio[];
};

const MAX_MEDIA = 4;
const SIN_CATEGORIA = "Sin categoría";

export function GestionEjercicios() {
  const { confirm, dialog } = useConfirm();
  const [ejercicios, setEjercicios] = useState<EjercicioConMedia[] | null>(null);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [soloFavoritos, setSoloFavoritos] = useState(false);

  function recargar() {
    listarEjerciciosConMediaAction().then(setEjercicios);
    listarCategoriasAction().then(setCategorias);
  }

  function alternarFavorito(id: string, favorito: boolean) {
    setEjercicios((prev) => prev?.map((e) => (e.id === id ? { ...e, favorito } : e)) ?? prev);
    alternarFavoritoAction(id, favorito).then((res) => {
      if (!res?.ok) {
        setEjercicios((prev) => prev?.map((e) => (e.id === id ? { ...e, favorito: !favorito } : e)) ?? prev);
      }
    });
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

  const grupos = useMemo(() => {
    if (!ejercicios) return [];
    let visibles = filtro ? ejercicios.filter((e) => (e.categoria ?? SIN_CATEGORIA) === filtro) : ejercicios;
    if (soloFavoritos) {
      visibles = visibles.filter((e) => e.favorito);
    }
    const busquedaNorm = normalizarTexto(busqueda.trim());
    if (busquedaNorm) {
      visibles = visibles.filter((e) => normalizarTexto(e.nombre).includes(busquedaNorm));
    }
    const porCategoria = new Map<string, EjercicioConMedia[]>();
    for (const ej of visibles) {
      const clave = ej.categoria ?? SIN_CATEGORIA;
      (porCategoria.get(clave) ?? porCategoria.set(clave, []).get(clave)!).push(ej);
    }
    for (const items of porCategoria.values()) {
      items.sort((a, b) => Number(b.favorito) - Number(a.favorito) || a.nombre.localeCompare(b.nombre));
    }
    return Array.from(porCategoria.entries()).sort(([a], [b]) =>
      a === SIN_CATEGORIA ? 1 : b === SIN_CATEGORIA ? -1 : a.localeCompare(b),
    );
  }, [ejercicios, filtro, busqueda, soloFavoritos]);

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
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            name="nombre"
            placeholder="Ej: Sentadilla búlgara"
            required
            className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
          <input
            type="text"
            name="categoria"
            list="categorias-sugeridas"
            placeholder="Categoría (opcional)"
            className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light sm:max-w-[45%]"
          />
          <input
            type="url"
            name="youtubeUrl"
            placeholder="Link de YouTube (opcional)"
            className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light sm:max-w-[45%]"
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

      <datalist id="categorias-sugeridas">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {ejercicios.length === 0 ? (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Todavía no hay ejercicios cargados.
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex w-full flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Buscar por nombre</span>
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Ej: sentadilla"
                className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
              />
            </label>
            {categorias.length > 0 && (
              <label className="flex w-full flex-col gap-1.5 sm:max-w-[45%]">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Filtrar por categoría</span>
                <select
                  value={filtro}
                  onChange={(e) => setFiltro(e.target.value)}
                  className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                >
                  <option value="">Todas las categorías</option>
                  {categorias.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value={SIN_CATEGORIA}>{SIN_CATEGORIA}</option>
                </select>
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSoloFavoritos((v) => !v)}
            aria-pressed={soloFavoritos}
            className={`flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
              soloFavoritos
                ? "border-blue-light bg-blue-light/10 text-blue-light"
                : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${soloFavoritos ? "fill-blue-light" : ""}`} />
            Sólo favoritos
          </button>

          {grupos.length === 0 && (
            <p className="text-center text-sm text-muted">No hay ejercicios que coincidan con la búsqueda.</p>
          )}

          <div className="flex flex-col gap-2">
            {grupos.map(([categoria, items]) => (
              <details
                key={categoria}
                open={grupos.length === 1 || busqueda.trim().length > 0}
                className="group rounded-lg bg-surface"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-blue-light">
                    {categoria} <span className="text-muted">({items.length})</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <ul className="flex flex-col gap-2 px-3 pb-3">
                  {items.map((ej) => (
                    <FilaEjercicio
                      key={ej.id}
                      ejercicio={ej}
                      expandido={expandidoId === ej.id}
                      onToggle={() => setExpandidoId(expandidoId === ej.id ? null : ej.id)}
                      onCambio={recargar}
                      onToggleFavorito={alternarFavorito}
                      confirm={confirm}
                    />
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function FilaEjercicio({
  ejercicio,
  expandido,
  onToggle,
  onCambio,
  onToggleFavorito,
  confirm,
}: {
  ejercicio: EjercicioConMedia;
  expandido: boolean;
  onToggle: () => void;
  onCambio: () => void;
  onToggleFavorito: (id: string, favorito: boolean) => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(ejercicio.nombre);
  const [categoria, setCategoria] = useState(ejercicio.categoria ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [agregandoYoutube, setAgregandoYoutube] = useState(false);
  const [urlYoutube, setUrlYoutube] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function guardarEdicion() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("El nombre no puede estar vacío.");
      return;
    }
    if (limpio === ejercicio.nombre && categoria === (ejercicio.categoria ?? "")) {
      setEditando(false);
      return;
    }
    startTransition(async () => {
      const res = await editarEjercicioAction(ejercicio.id, limpio, categoria);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar.");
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
    try {
      const blob = await comprimirImagen(file);

      const formData = new FormData();
      formData.set("ejercicioId", ejercicio.id);
      formData.set("extension", "webp");
      formData.set("archivo", blob, "imagen.webp");

      const res = await subirMediaAction(formData);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo subir el archivo.");
    } catch {
      setError("No se pudo procesar la imagen. Probá con otra.");
    } finally {
      setSubiendo(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function agregarYoutube() {
    if (ejercicio.media.length >= MAX_MEDIA) {
      setError(`Ya hay ${MAX_MEDIA} archivos cargados para este ejercicio (el máximo).`);
      return;
    }
    if (!urlYoutube.trim()) {
      setError("Pegá un link de YouTube.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("ejercicioId", ejercicio.id);
    formData.set("url", urlYoutube.trim());

    startTransition(async () => {
      const res = await agregarYoutubeAction(undefined, formData);
      if (res?.ok) {
        setUrlYoutube("");
        setAgregandoYoutube(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar el video.");
      }
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-md bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <input
              autoFocus
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardarEdicion()}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
            <input
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardarEdicion()}
              placeholder="Categoría"
              list="categorias-sugeridas"
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light sm:max-w-[40%]"
            />
          </div>
        ) : (
          <button onClick={onToggle} className="flex flex-1 items-center gap-2 text-left font-bold text-ink">
            <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
            {ejercicio.nombre}
            <span className="text-xs font-normal normal-case text-muted">
              {ejercicio.media.length}/{MAX_MEDIA} archivos
            </span>
          </button>
        )}
        <div className="flex shrink-0 items-center gap-4">
          {editando ? (
            <button
              onClick={guardarEdicion}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <button
              onClick={() => setEditando(true)}
              aria-label={`Editar ${ejercicio.nombre}`}
              className="p-1.5 text-muted transition-colors hover:text-blue-light"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={() => onToggleFavorito(ejercicio.id, !ejercicio.favorito)}
            aria-label={ejercicio.favorito ? `Quitar ${ejercicio.nombre} de favoritos` : `Marcar ${ejercicio.nombre} como favorito`}
            aria-pressed={ejercicio.favorito}
            className={`p-1.5 transition-colors ${
              ejercicio.favorito ? "text-blue-light" : "text-muted hover:text-blue-light"
            }`}
          >
            <Star className={`h-4 w-4 ${ejercicio.favorito ? "fill-blue-light" : ""}`} />
          </button>
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${ejercicio.nombre}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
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
                    <Image
                      src={m.url}
                      alt={ejercicio.nombre}
                      fill
                      sizes="(min-width: 640px) 25vw, 50vw"
                      className="object-cover"
                    />
                  ) : (
                    <>
                      <Image
                        src={`https://img.youtube.com/vi/${m.url}/hqdefault.jpg`}
                        alt={ejercicio.nombre}
                        fill
                        sizes="(min-width: 640px) 25vw, 50vw"
                        className="object-cover"
                      />
                      <span className="absolute bottom-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-night/70 text-ink">
                        <Film className="h-3.5 w-3.5" />
                      </span>
                    </>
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
            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-surface-high py-3 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light">
                {subiendo ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Comprimiendo…
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" />
                    Agregar foto
                  </>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  disabled={subiendo}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) subirArchivo(file);
                  }}
                  className="hidden"
                />
              </label>

              {agregandoYoutube ? (
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={urlYoutube}
                    onChange={(e) => setUrlYoutube(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && agregarYoutube()}
                    placeholder="Pegá el link de YouTube"
                    autoFocus
                    className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                  />
                  <button
                    type="button"
                    onClick={agregarYoutube}
                    disabled={pending}
                    className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
                  >
                    {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Agregar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAgregandoYoutube(false);
                      setUrlYoutube("");
                      setError(null);
                    }}
                    className="shrink-0 rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAgregandoYoutube(true)}
                  className="flex items-center justify-center gap-2 rounded-full border border-dashed border-surface-high py-3 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
                >
                  <Film className="h-4 w-4" />
                  Agregar video de YouTube
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

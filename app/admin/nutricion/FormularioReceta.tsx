"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ImagePlus,
  Lightbulb,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type {
  CatalogosNutricion,
  EstadoReceta,
  RecetaNutricion,
} from "@/lib/nutricion";
import { comprimirImagen } from "@/lib/media-client";
import { formatearNumero, UNIDADES, type UnidadIngrediente } from "@/lib/ingredientes";
import { guardarRecetaAction } from "./actions";

/** Una fila del editor de ingredientes. La cantidad queda como texto tal cual se tipea ("0,5"); se valida al guardar (ver `leerIngredientesFormulario`). */
type FilaIngrediente = { nombre: string; cantidad: string; unidad: UnidadIngrediente | "" };

const FILA_VACIA: FilaIngrediente = { nombre: "", cantidad: "", unidad: "" };

const CAMPO = "hover-field w-full rounded-md bg-surface-high px-3 py-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light";

export function FormularioReceta({
  catalogos,
  receta,
  prellenado,
  sugerenciaId,
  sugerenciaAlumno,
}: {
  catalogos: CatalogosNutricion;
  receta?: RecetaNutricion;
  /** Datos de una sugerencia de alumno para arrancar una receta nueva ya con algo cargado — solo tiene efecto si `receta` no viene (no se usa al editar una existente). */
  prellenado?: { nombre: string; ingredientes: string[]; pasos: string[] };
  /** Si viene de "Formalizar" una sugerencia: al guardar, además de crear la receta, marca esa sugerencia como aceptada y la enlaza — ver guardarRecetaAction. */
  sugerenciaId?: string;
  /** Nombre del alumno que la sugirió, solo para mostrar de dónde salió este prellenado. */
  sugerenciaAlumno?: string;
}) {
  const router = useRouter();
  const inputImagen = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState(receta?.nombre ?? prellenado?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(receta?.descripcion ?? "");
  const [videoUrl, setVideoUrl] = useState(receta?.videoUrl ?? "");
  const [estado, setEstado] = useState<EstadoReceta>(receta?.estado ?? "borrador");
  const [objetivos, setObjetivos] = useState(receta?.objetivos.map((item) => item.id) ?? []);
  const [categorias, setCategorias] = useState(receta?.categorias.map((item) => item.id) ?? []);
  const [etiquetas, setEtiquetas] = useState(receta?.etiquetas.map((item) => item.id) ?? []);
  const [ingredientes, setIngredientes] = useState<FilaIngrediente[]>(
    () =>
      receta?.ingredientes.map((item) => ({
        nombre: item.nombre,
        cantidad: item.cantidad === null ? "" : formatearNumero(item.cantidad),
        unidad: item.unidad ?? "",
      })) ??
      (prellenado?.ingredientes.length
        ? prellenado.ingredientes.map((nombre) => ({ ...FILA_VACIA, nombre }))
        : [FILA_VACIA]),
  );
  const [pasos, setPasos] = useState(
    receta?.pasos.map((item) => item.descripcion) ?? (prellenado?.pasos.length ? prellenado.pasos : [""]),
  );
  const [archivo, setArchivo] = useState<File | null>(null);
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [previewArchivo, setPreviewArchivo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezarGuardado] = useTransition();

  useEffect(() => {
    return () => {
      if (previewArchivo) URL.revokeObjectURL(previewArchivo);
    };
  }, [previewArchivo]);

  const preview = previewArchivo ?? (quitarImagen ? null : receta?.imagenUrl ?? null);

  function alternar(valor: string, actuales: string[], guardar: (items: string[]) => void) {
    guardar(actuales.includes(valor) ? actuales.filter((item) => item !== valor) : [...actuales, valor]);
  }

  function guardar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    empezarGuardado(async () => {
      try {
        const datos = new FormData();
        if (receta) datos.set("id", receta.id);
        datos.set("nombre", nombre);
        datos.set("descripcion", descripcion);
        datos.set("videoUrl", videoUrl);
        datos.set("estado", estado);
        datos.set("objetivos", JSON.stringify(objetivos));
        datos.set("categorias", JSON.stringify(categorias));
        datos.set("etiquetas", JSON.stringify(etiquetas));
        datos.set("ingredientes", JSON.stringify(ingredientes));
        datos.set("pasos", JSON.stringify(pasos));
        datos.set("quitarImagen", String(quitarImagen));
        if (sugerenciaId) datos.set("sugerenciaId", sugerenciaId);

        if (archivo) {
          const comprimida = await comprimirImagen(archivo, 1600, 0.84);
          datos.set("imagen", comprimida, "receta.webp");
        }

        const resultado = await guardarRecetaAction(datos);
        if (!resultado.ok) {
          setError(resultado.error);
          return;
        }

        router.push("/admin/nutricion");
        router.refresh();
      } catch {
        setError("No se pudo procesar la imagen. Probá con otro archivo.");
      }
    });
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-6">
      <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-surface-high bg-night/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border sm:bg-surface/95">
        <Link href="/admin/nutricion" className="flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-bold text-muted transition-colors hover:bg-surface-high hover:text-ink">
          <ArrowLeft className="h-4 w-4" />Cancelar
        </Link>
        <button type="submit" disabled={guardando} className="glow-blue flex min-h-10 items-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50">
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {guardando ? "Guardando…" : "Guardar receta"}
        </button>
      </div>

      {sugerenciaId && (
        <div className="flex items-center gap-2 rounded-md border border-blue-light/30 bg-blue-light/10 px-3 py-2.5 text-sm text-blue-light">
          <Lightbulb className="h-4 w-4 shrink-0" />
          Prellenado desde la sugerencia{sugerenciaAlumno ? ` de ${sugerenciaAlumno}` : ""}. Completá lo que falte y guardá para publicarla.
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-3 text-sm text-danger">
          <span className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1"><X className="h-4 w-4" /></button>
        </div>
      )}

      <Seccion titulo="Información básica" descripcion="Lo primero que va a ver el alumno en la biblioteca.">
        <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wide text-muted">
          Nombre
          <input value={nombre} onChange={(event) => setNombre(event.target.value)} required maxLength={120} placeholder="Ej. Pancakes de avena y banana" className={CAMPO} />
        </label>
        <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wide text-muted">
          Descripción
          <textarea value={descripcion} onChange={(event) => setDescripcion(event.target.value)} required maxLength={600} rows={4} placeholder="Una introducción breve y clara de la receta." className={`${CAMPO} resize-y normal-case tracking-normal`} />
        </label>
        <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wide text-muted">
          Video tutorial (opcional)
          <input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} maxLength={500} placeholder="https://youtube.com/..." className={`${CAMPO} normal-case tracking-normal`} />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Imagen</span>
          <div className="grid gap-3 sm:grid-cols-[11rem_1fr] sm:items-center">
            <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-surface-high">
              {preview ? (
                <Image src={preview} alt="Vista previa de la receta" fill sizes="176px" unoptimized={preview.startsWith("blob:")} className="object-cover" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-muted"><ImagePlus className="h-8 w-8" /></div>
              )}
            </div>
            <div className="flex flex-col items-start gap-2">
              <input
                ref={inputImagen}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const siguiente = event.target.files?.[0] ?? null;
                  setArchivo(siguiente);
                  setPreviewArchivo(siguiente ? URL.createObjectURL(siguiente) : null);
                  setQuitarImagen(false);
                }}
                className="sr-only"
              />
              <button type="button" onClick={() => inputImagen.current?.click()} className="flex min-h-10 items-center gap-2 rounded-full border border-surface-high px-4 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
                <ImagePlus className="h-4 w-4" />{preview ? "Cambiar imagen" : "Elegir imagen"}
              </button>
              {preview && (
                <button type="button" onClick={() => {
                  setArchivo(null);
                  setPreviewArchivo(null);
                  setQuitarImagen(true);
                  if (inputImagen.current) inputImagen.current.value = "";
                }} className="min-h-8 text-xs font-bold text-danger hover:underline">
                  Quitar imagen
                </button>
              )}
              <p className="text-xs text-muted">JPG, PNG o WebP. Se comprime automáticamente antes de subir.</p>
            </div>
          </div>
        </div>
      </Seccion>

      <div className="grid gap-6 xl:grid-cols-2">
        <Seccion titulo="Categorías" descripcion="Puede aparecer en varios momentos del día.">
          <SeleccionMultiple items={catalogos.categorias} seleccionados={categorias} onToggle={(id) => alternar(id, categorias, setCategorias)} />
        </Seccion>
        <Seccion titulo="Objetivos" descripcion="Una sola receta puede acompañar varios objetivos.">
          <SeleccionMultiple items={catalogos.objetivos} seleccionados={objetivos} onToggle={(id) => alternar(id, objetivos, setObjetivos)} />
        </Seccion>
      </div>

      <Seccion titulo="Etiquetas" descripcion="Elegí las características que ayudan a decidir rápido.">
        <SeleccionMultiple items={catalogos.etiquetas} seleccionados={etiquetas} onToggle={(id) => alternar(id, etiquetas, setEtiquetas)} />
      </Seccion>

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <Seccion
          titulo="Ingredientes"
          descripcion="Una fila por ingrediente, con la cantidad para 1 porción. La cantidad es opcional (ej. sal a gusto)."
        >
          <EditorIngredientes filas={ingredientes} onChange={setIngredientes} />
        </Seccion>
        <Seccion titulo="Preparación" descripcion="Dividí la preparación en pasos breves.">
          <ListaOrdenable items={pasos} onChange={setPasos} placeholder="Describí este paso" agregar="Agregar paso" multilinea />
        </Seccion>
      </div>

      <Seccion titulo="Estado" descripcion="Los borradores nunca son visibles para alumnos.">
        <div className="grid grid-cols-2 gap-3">
          {(["borrador", "publicada"] as EstadoReceta[]).map((valor) => (
            <button key={valor} type="button" aria-pressed={estado === valor} onClick={() => setEstado(valor)} className={`min-h-12 rounded-md border px-4 text-sm font-bold capitalize transition-colors ${estado === valor ? "border-blue-light bg-blue-light/15 text-blue-light" : "border-surface-high bg-surface-high text-body hover:border-blue-light"}`}>
              {valor}
            </button>
          ))}
        </div>
      </Seccion>
    </form>
  );
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-surface-high bg-surface p-4 sm:p-5">
      <div><h2 className="text-lg font-extrabold text-ink">{titulo}</h2><p className="mt-1 text-sm text-muted">{descripcion}</p></div>
      {children}
    </section>
  );
}

function SeleccionMultiple({ items, seleccionados, onToggle }: { items: { id: string; nombre: string }[]; seleccionados: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const activo = seleccionados.includes(item.id);
        return <button key={item.id} type="button" aria-pressed={activo} onClick={() => onToggle(item.id)} className={`min-h-10 rounded-full border px-3 text-sm font-bold transition-colors ${activo ? "border-blue-light bg-blue-light/15 text-blue-light" : "border-surface-high bg-surface-high text-body hover:border-blue-light hover:text-ink"}`}>{item.nombre}</button>;
      })}
    </div>
  );
}

function ListaOrdenable({ items, onChange, placeholder, agregar, multilinea = false }: { items: string[]; onChange: (items: string[]) => void; placeholder: string; agregar: string; multilinea?: boolean }) {
  function actualizar(indice: number, valor: string) { onChange(items.map((item, posicion) => posicion === indice ? valor : item)); }
  function mover(indice: number, direccion: -1 | 1) {
    const destino = indice + direccion;
    if (destino < 0 || destino >= items.length) return;
    const copia = [...items];
    [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
    onChange(copia);
  }
  function eliminar(indice: number) { onChange(items.length === 1 ? [""] : items.filter((_, posicion) => posicion !== indice)); }

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, indice) => (
        <div key={indice} className="flex items-start gap-2">
          <span className="flex h-10 w-7 shrink-0 items-center justify-center text-xs font-bold text-muted">{indice + 1}</span>
          {multilinea ? (
            <textarea value={item} onChange={(event) => actualizar(indice, event.target.value)} rows={2} placeholder={placeholder} aria-label={`${placeholder} ${indice + 1}`} className={`${CAMPO} min-h-10 resize-y`} />
          ) : (
            <input value={item} onChange={(event) => actualizar(indice, event.target.value)} placeholder={placeholder} aria-label={`${placeholder} ${indice + 1}`} className={CAMPO} />
          )}
          <div className="flex shrink-0 gap-0.5">
            <BotonLista etiqueta="Subir" disabled={indice === 0} onClick={() => mover(indice, -1)}><ArrowUp className="h-4 w-4" /></BotonLista>
            <BotonLista etiqueta="Bajar" disabled={indice === items.length - 1} onClick={() => mover(indice, 1)}><ArrowDown className="h-4 w-4" /></BotonLista>
            <BotonLista etiqueta="Eliminar" onClick={() => eliminar(indice)} peligro><Trash2 className="h-4 w-4" /></BotonLista>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, ""])} className="mt-1 flex min-h-10 w-fit items-center gap-2 rounded-full border border-surface-high px-4 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
        <Plus className="h-4 w-4" />{agregar}
      </button>
    </div>
  );
}

/**
 * Mismo manejo que `ListaOrdenable` (subir/bajar/eliminar), pero cada fila
 * tiene cantidad + unidad + nombre. En mobile la fila parte en dos: cantidad
 * y unidad arriba, nombre abajo, para que el nombre no quede de 60px.
 */
function EditorIngredientes({ filas, onChange }: { filas: FilaIngrediente[]; onChange: (filas: FilaIngrediente[]) => void }) {
  function actualizar(indice: number, cambios: Partial<FilaIngrediente>) {
    onChange(filas.map((fila, posicion) => (posicion === indice ? { ...fila, ...cambios } : fila)));
  }
  function mover(indice: number, direccion: -1 | 1) {
    const destino = indice + direccion;
    if (destino < 0 || destino >= filas.length) return;
    const copia = [...filas];
    [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
    onChange(copia);
  }
  function eliminar(indice: number) {
    onChange(filas.length === 1 ? [FILA_VACIA] : filas.filter((_, posicion) => posicion !== indice));
  }

  return (
    <div className="flex flex-col gap-3">
      {filas.map((fila, indice) => {
        const aGusto = fila.unidad === "a_gusto";
        return (
          <div key={indice} className="flex items-start gap-2">
            <span className="flex h-10 w-7 shrink-0 items-center justify-center text-xs font-bold text-muted">{indice + 1}</span>
            <div className="grid min-w-0 flex-1 grid-cols-[5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[5rem_8rem_minmax(0,1fr)]">
              <input
                value={aGusto ? "" : fila.cantidad}
                onChange={(event) => actualizar(indice, { cantidad: event.target.value })}
                disabled={aGusto}
                inputMode="decimal"
                placeholder="Cant."
                aria-label={`Cantidad del ingrediente ${indice + 1}`}
                className={`${CAMPO} disabled:opacity-40`}
              />
              <select
                value={fila.unidad}
                onChange={(event) => {
                  const unidad = event.target.value as FilaIngrediente["unidad"];
                  actualizar(indice, unidad === "a_gusto" ? { unidad, cantidad: "" } : { unidad });
                }}
                aria-label={`Unidad del ingrediente ${indice + 1}`}
                className={CAMPO}
              >
                <option value="">Sin unidad</option>
                {UNIDADES.map((unidad) => (
                  <option key={unidad.codigo} value={unidad.codigo}>
                    {unidad.etiqueta}
                  </option>
                ))}
              </select>
              <input
                value={fila.nombre}
                onChange={(event) => actualizar(indice, { nombre: event.target.value })}
                placeholder="Ej. Banana madura"
                aria-label={`Ingrediente ${indice + 1}`}
                className={`${CAMPO} col-span-2 sm:col-span-1`}
              />
            </div>
            <div className="flex shrink-0 gap-0.5">
              <BotonLista etiqueta="Subir" disabled={indice === 0} onClick={() => mover(indice, -1)}><ArrowUp className="h-4 w-4" /></BotonLista>
              <BotonLista etiqueta="Bajar" disabled={indice === filas.length - 1} onClick={() => mover(indice, 1)}><ArrowDown className="h-4 w-4" /></BotonLista>
              <BotonLista etiqueta="Eliminar" onClick={() => eliminar(indice)} peligro><Trash2 className="h-4 w-4" /></BotonLista>
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...filas, FILA_VACIA])} className="mt-1 flex min-h-10 w-fit items-center gap-2 rounded-full border border-surface-high px-4 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
        <Plus className="h-4 w-4" />Agregar ingrediente
      </button>
    </div>
  );
}

function BotonLista({ etiqueta, onClick, disabled = false, peligro = false, children }: { etiqueta: string; onClick: () => void; disabled?: boolean; peligro?: boolean; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={etiqueta} title={etiqueta} className={`flex h-10 w-8 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-25 ${peligro ? "text-muted hover:bg-danger/10 hover:text-danger" : "text-muted hover:bg-surface-high hover:text-blue-light"}`}>{children}</button>;
}

"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { comprimirImagen } from "@/lib/media-client";
import { HojaInferior } from "@/components/HojaInferior";
import { agruparTipsPorCategoria, CATEGORIA_TIPS_OBJETIVO } from "@/lib/tips";
import type { SeccionTip } from "@/lib/tips";
import type { EstadoTip, TipNutricion } from "@/lib/nutricion-tips";
import { cambiarEstadoTipAction, eliminarTipAction, guardarTipAction } from "./actions";

const CAMPO =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light";

type FormularioTip = {
  id: string | null;
  categoria: string;
  titulo: string;
  contenido: string;
  orden: string;
  estado: EstadoTip;
  /** Sólo Suplementación: la imagen de la ficha. */
  imagenUrl: string | null;
  archivo: File | null;
  preview: string | null;
  quitarImagen: boolean;
};

const VACIO: FormularioTip = {
  id: null,
  categoria: "",
  titulo: "",
  contenido: "",
  orden: "0",
  estado: "borrador",
  imagenUrl: null,
  archivo: null,
  preview: null,
  quitarImagen: false,
};

type ObjetivoTips = { id: string; slug: string; nombre: string };

export function PanelTips({
  tipsIniciales,
  seccion,
  objetivos,
  objetivo,
}: {
  tipsIniciales: TipNutricion[];
  seccion: SeccionTip;
  /** Objetivos que pueden tener tips propios (todos menos Suplementación). */
  objetivos: ObjetivoTips[];
  /** El objetivo elegido, sólo en la sección "objetivo". */
  objetivo: ObjetivoTips | null;
}) {
  const esObjetivo = seccion === "objetivo";
  const esFicha = seccion === "suplementacion";
  const inputImagen = useRef<HTMLInputElement>(null);
  const [tips, setTips] = useState(tipsIniciales);
  const [formulario, setFormulario] = useState<FormularioTip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();

  const grupos = agruparTipsPorCategoria(tips);

  function abrirNuevo() {
    setError(null);
    setFormulario(esObjetivo ? { ...VACIO, categoria: CATEGORIA_TIPS_OBJETIVO } : VACIO);
  }

  function abrirEdicion(tip: TipNutricion) {
    setError(null);
    setFormulario({
      id: tip.id,
      categoria: tip.categoria,
      titulo: tip.titulo,
      contenido: tip.contenido,
      orden: String(tip.orden),
      estado: tip.estado,
      imagenUrl: tip.imagenUrl,
      archivo: null,
      preview: tip.imagenUrl,
      quitarImagen: false,
    });
  }

  function guardar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formulario) return;
    setError(null);

    const datos = new FormData();
    if (formulario.id) datos.set("id", formulario.id);
    datos.set("categoria", formulario.categoria);
    datos.set("titulo", formulario.titulo);
    datos.set("contenido", formulario.contenido);
    datos.set("orden", formulario.orden);
    datos.set("estado", formulario.estado);
    datos.set("seccion", seccion);
    if (esObjetivo && objetivo) datos.set("objetivoId", objetivo.id);
    if (esFicha) datos.set("quitarImagen", String(formulario.quitarImagen));

    empezarTransicion(async () => {
      if (esFicha && formulario.archivo) {
        try {
          // Mismo tamaño y calidad que las fotos de las recetas.
          datos.set("imagen", await comprimirImagen(formulario.archivo, 1600, 0.84), "ficha.webp");
        } catch {
          setError("No se pudo procesar la imagen.");
          return;
        }
      }
      const resultado = await guardarTipAction(datos);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }

      const guardado: TipNutricion = {
        id: resultado.id ?? formulario.id ?? "",
        seccion,
        objetivoId: esObjetivo ? (objetivo?.id ?? null) : null,
        categoria: esObjetivo ? CATEGORIA_TIPS_OBJETIVO : formulario.categoria.trim(),
        titulo: formulario.titulo.trim(),
        contenido: formulario.contenido.trim(),
        orden: Number(formulario.orden) || 0,
        estado: formulario.estado,
        slug: resultado.slug ?? null,
        imagenPath: resultado.imagenPath ?? null,
        imagenUrl: resultado.imagenUrl ?? null,
        creadoEn: new Date().toISOString(),
        actualizadoEn: new Date().toISOString(),
      };

      setTips((actuales) => {
        const existe = actuales.some((t) => t.id === guardado.id);
        const siguientes = existe
          ? actuales.map((t) => (t.id === guardado.id ? { ...t, ...guardado, creadoEn: t.creadoEn } : t))
          : [...actuales, guardado];
        return siguientes.sort((a, b) => a.orden - b.orden);
      });
      setFormulario(null);
    });
  }

  function alternarEstado(tip: TipNutricion) {
    const siguiente: EstadoTip = tip.estado === "publicada" ? "borrador" : "publicada";
    empezarTransicion(async () => {
      const resultado = await cambiarEstadoTipAction(tip.id, siguiente);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setTips((actuales) => actuales.map((t) => (t.id === tip.id ? { ...t, estado: siguiente } : t)));
    });
  }

  function eliminar(tip: TipNutricion) {
    empezarTransicion(async () => {
      const resultado = await eliminarTipAction(tip.id);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setTips((actuales) => actuales.filter((t) => t.id !== tip.id));
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-2">
        {([
          { valor: "contenido", etiqueta: "Contenido" },
          { valor: "suplementacion", etiqueta: "Suplementación" },
          { valor: "objetivo", etiqueta: "Objetivos" },
        ] as const).map((opcion) => (
          <Link
            key={opcion.valor}
            href={`/admin/nutricion/tips?seccion=${opcion.valor}`}
            aria-current={seccion === opcion.valor ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
              seccion === opcion.valor
                ? "bg-blue text-ink"
                : "border border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
            }`}
          >
            {opcion.etiqueta}
          </Link>
        ))}
      </div>

      {/* Tips de objetivo: se cargan de a un objetivo, el elegido acá. */}
      {esObjetivo && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Objetivo">
          {objetivos.map((o) => (
            <Link
              key={o.id}
              href={`/admin/nutricion/tips?seccion=objetivo&objetivo=${o.slug}`}
              aria-current={objetivo?.id === o.id ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${
                objetivo?.id === o.id
                  ? "bg-blue-light/15 text-blue-light"
                  : "text-muted hover:bg-surface-high hover:text-ink"
              }`}
            >
              {o.nombre}
            </Link>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={abrirNuevo}
        className="glow-blue flex min-h-11 w-fit items-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
      >
        <Plus className="h-4 w-4" />
        Nuevo tip
      </button>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {grupos.length === 0 ? (
        <p className="rounded-lg border border-surface-high p-10 text-center text-sm text-muted">
          {esObjetivo && objetivo
            ? `Todavía no cargaste tips para ${objetivo.nombre}.`
            : "Todavía no cargaste ningún tip."}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {grupos.map((grupo) => (
            <div key={grupo.categoria} className="flex flex-col gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-blue-light">{grupo.categoria}</h2>
              <div className="flex flex-col gap-2">
                {grupo.tips.map((tip) => (
                  <article
                    key={tip.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-surface-high bg-surface p-4"
                  >
                    {esFicha && (
                      <div className="relative hidden aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md bg-surface-high sm:block">
                        {tip.imagenUrl ? (
                          <Image src={tip.imagenUrl} alt="" fill sizes="80px" className="object-cover" />
                        ) : (
                          <ImagePlus className="absolute inset-0 m-auto h-5 w-5 text-muted" aria-hidden="true" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-extrabold text-ink">{tip.titulo}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide ${
                            tip.estado === "publicada" ? "bg-emerald-500/15 text-emerald-500" : "bg-surface-high text-muted"
                          }`}
                        >
                          {tip.estado === "publicada" ? "Publicada" : "Borrador"}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-body">{tip.contenido}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => alternarEstado(tip)}
                        disabled={procesando}
                        aria-label={tip.estado === "publicada" ? "Despublicar" : "Publicar"}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:pointer-events-none disabled:opacity-60"
                      >
                        {procesando ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <span className="text-xs font-bold" aria-hidden="true">
                            {tip.estado === "publicada" ? "↓" : "↑"}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirEdicion(tip)}
                        aria-label="Editar"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-blue-light hover:text-blue-light"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminar(tip)}
                        aria-label="Eliminar"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-danger hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <HojaInferior abierto={formulario !== null} etiqueta={formulario?.id ? "Editar tip" : "Nuevo tip"} onCerrar={() => setFormulario(null)}>
        {formulario && (
          <form onSubmit={guardar} className="flex flex-col gap-4">
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
              {formulario.id ? "Editar tip" : "Nuevo tip"}
            </h2>

            {esObjetivo ? (
              <p className="text-sm text-body">
                Objetivo: <span className="font-bold text-ink">{objetivo?.nombre}</span>
              </p>
            ) : (
              <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
                Categoría
                <input
                  value={formulario.categoria}
                  onChange={(e) => setFormulario({ ...formulario, categoria: e.target.value })}
                  placeholder="Ej. Hidratación"
                  required
                  className={`${CAMPO} normal-case tracking-normal`}
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Título
              <input
                value={formulario.titulo}
                onChange={(e) => setFormulario({ ...formulario, titulo: e.target.value })}
                placeholder="Ej. ¿Cuánta agua tomar?"
                required
                className={`${CAMPO} normal-case tracking-normal`}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Contenido
              <textarea
                value={formulario.contenido}
                onChange={(e) => setFormulario({ ...formulario, contenido: e.target.value })}
                rows={8}
                required
                className={`${CAMPO} resize-y normal-case tracking-normal`}
              />
              {/* El formato que entiende lib/texto-tip.ts. */}
              <span className="text-xs font-normal normal-case leading-relaxed tracking-normal text-muted">
                Cada renglón es un párrafo. Empezá un renglón con &quot;- &quot; para armar una lista, escribí
                &quot;Algunas opciones:&quot; solo en un renglón para un subtítulo, y &quot;Tip: …&quot; para
                destacar el comienzo de un párrafo.
              </span>
            </label>

            {esFicha && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Imagen</span>
                <div className="flex items-center gap-3">
                  <div className="relative aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-md bg-surface-high">
                    {formulario.preview ? (
                      <Image
                        src={formulario.preview}
                        alt="Vista previa de la ficha"
                        fill
                        sizes="112px"
                        unoptimized={formulario.preview.startsWith("blob:")}
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="absolute inset-0 m-auto h-6 w-6 text-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-1.5">
                    <input
                      ref={inputImagen}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const archivo = e.target.files?.[0] ?? null;
                        setFormulario({
                          ...formulario,
                          archivo,
                          preview: archivo ? URL.createObjectURL(archivo) : formulario.imagenUrl,
                          quitarImagen: false,
                        });
                      }}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => inputImagen.current?.click()}
                      className="flex min-h-10 items-center gap-2 rounded-full border border-surface-high px-4 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light"
                    >
                      <ImagePlus className="h-4 w-4" />
                      {formulario.preview ? "Cambiar imagen" : "Elegir imagen"}
                    </button>
                    {formulario.preview && (
                      <button
                        type="button"
                        onClick={() => {
                          if (inputImagen.current) inputImagen.current.value = "";
                          setFormulario({ ...formulario, archivo: null, preview: null, quitarImagen: true });
                        }}
                        className="min-h-8 text-xs font-bold text-danger hover:underline"
                      >
                        Quitar imagen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Orden
              <input
                type="number"
                min="0"
                value={formulario.orden}
                onChange={(e) => setFormulario({ ...formulario, orden: e.target.value })}
                className={`${CAMPO} normal-case tracking-normal`}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {(["borrador", "publicada"] as EstadoTip[]).map((valor) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={formulario.estado === valor}
                  onClick={() => setFormulario({ ...formulario, estado: valor })}
                  className={`min-h-12 rounded-md border px-4 text-sm font-bold capitalize transition-colors ${
                    formulario.estado === valor
                      ? "border-blue-light bg-blue-light/15 text-blue-light"
                      : "border-surface-high bg-surface-high text-body hover:border-blue-light"
                  }`}
                >
                  {valor}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={procesando}
              className="glow-blue mt-1 flex min-h-12 items-center justify-center gap-2 rounded-full bg-blue text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60"
            >
              {procesando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {procesando ? "Guardando…" : "Guardar tip"}
            </button>
          </form>
        )}
      </HojaInferior>
    </div>
  );
}

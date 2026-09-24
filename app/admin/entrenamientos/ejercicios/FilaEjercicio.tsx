"use client";

import { memo, useEffect, useState } from "react";
import Image from "next/image";
import { Loader2, Play, Star, Trash2 } from "lucide-react";
import type { Categoria } from "@/lib/categorias-admin";
import type { EjercicioConMedia } from "@/lib/ejercicios-admin";

const SIN_CATEGORIA = "";
/** Un id de video de YouTube pegado suelto, sin la URL alrededor. */
const ID_YOUTUBE_SUELTO = /^[a-zA-Z0-9_-]{11}$/;

export function videoDe(ejercicio: EjercicioConMedia): string | null {
  return ejercicio.media.find((m) => m.tipo === "youtube")?.url ?? null;
}

/**
 * Una fila de la planilla. Cada celda guarda al salir del campo y de forma
 * optimista: el cambio se ve al toque y, si el servidor lo rechaza, la celda
 * vuelve sola a lo que estaba. Es lo que hace que se sienta una planilla y no
 * un formulario.
 *
 * Va memoizada porque son ~1000 filas: sin esto, tocar una re-renderiza todas.
 */
export const FilaEjercicio = memo(function FilaEjercicio({
  ejercicio,
  categorias,
  onGuardarDatos,
  onGuardarVideo,
  onGuardarComentarioDefault,
  onAlternarFavorito,
  onEliminar,
  onVerVideo,
}: {
  ejercicio: EjercicioConMedia;
  categorias: Categoria[];
  onGuardarDatos: (id: string, nombre: string, categoriaId: string | null) => void;
  onGuardarVideo: (id: string, url: string) => void;
  onGuardarComentarioDefault: (id: string, comentario: string) => void;
  onAlternarFavorito: (id: string, favorito: boolean) => void;
  onEliminar: (ejercicio: EjercicioConMedia) => void;
  onVerVideo: (ejercicio: EjercicioConMedia) => void;
}) {
  const videoId = videoDe(ejercicio);
  const [nombre, setNombre] = useState(ejercicio.nombre);
  const [video, setVideo] = useState(videoId ?? "");
  const [comentarioDefault, setComentarioDefault] = useState(ejercicio.comentarioDefault ?? "");
  const [guardando, setGuardando] = useState(false);

  // Si el servidor revirtió el cambio (o lo confirmó distinto), la celda tiene
  // que reflejar lo que quedó realmente, no lo que se tipeó.
  useEffect(() => setNombre(ejercicio.nombre), [ejercicio.nombre]);
  useEffect(() => setVideo(videoId ?? ""), [videoId]);
  useEffect(() => setComentarioDefault(ejercicio.comentarioDefault ?? ""), [ejercicio.comentarioDefault]);

  function guardarNombre() {
    const limpio = nombre.trim();
    if (!limpio || limpio === ejercicio.nombre) {
      setNombre(ejercicio.nombre);
      return;
    }
    onGuardarDatos(ejercicio.id, limpio, ejercicio.categoriaId);
  }

  function guardarComentarioDefault() {
    const limpio = comentarioDefault.trim();
    if (limpio === (ejercicio.comentarioDefault ?? "")) return;
    onGuardarComentarioDefault(ejercicio.id, limpio);
  }

  function guardarVideo() {
    const limpio = video.trim();
    if (limpio === (videoId ?? "")) return;
    if (!limpio) {
      setVideo(videoId ?? ""); // vaciar la celda no borra el video: para eso está el modal
      return;
    }
    // Se acepta pegar el link entero o sólo el id.
    const url = ID_YOUTUBE_SUELTO.test(limpio) ? `https://youtu.be/${limpio}` : limpio;
    setGuardando(true);
    onGuardarVideo(ejercicio.id, url);
    setGuardando(false);
  }

  const celda = "border-r border-surface-high last:border-r-0";
  const campo =
    "w-full bg-transparent px-2 py-1 text-sm text-ink outline-none focus:bg-surface-high focus:ring-2 focus:ring-inset focus:ring-blue-light";

  return (
    <tr className="border-b border-surface-high odd:bg-surface even:bg-surface/40 hover:bg-surface-high/50">
      <td className={`${celda} text-center`}>
        <button
          type="button"
          onClick={() => onAlternarFavorito(ejercicio.id, !ejercicio.favorito)}
          aria-label={ejercicio.favorito ? `Sacar ${ejercicio.nombre} de favoritos` : `Marcar ${ejercicio.nombre} como favorito`}
          aria-pressed={ejercicio.favorito}
          className="p-1.5 transition-colors"
        >
          <Star
            className={`h-4 w-4 ${ejercicio.favorito ? "fill-blue-light text-blue-light" : "text-muted hover:text-blue-light"}`}
          />
        </button>
      </td>

      <td className={celda}>
        <select
          value={ejercicio.categoriaId ?? SIN_CATEGORIA}
          onChange={(e) => onGuardarDatos(ejercicio.id, ejercicio.nombre, e.target.value || null)}
          aria-label={`Categoría de ${ejercicio.nombre}`}
          className={`${campo} ${ejercicio.categoriaId ? "" : "text-muted"}`}
        >
          <option value={SIN_CATEGORIA}>Sin categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </td>

      <td className={celda}>
        <input
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={guardarNombre}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setNombre(ejercicio.nombre);
          }}
          aria-label={`Nombre de ${ejercicio.nombre}`}
          className={campo}
        />
      </td>

      <td className={celda}>
        <input
          type="text"
          value={comentarioDefault}
          onChange={(e) => setComentarioDefault(e.target.value)}
          onBlur={guardarComentarioDefault}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setComentarioDefault(ejercicio.comentarioDefault ?? "");
          }}
          placeholder="Ej: bajar lento"
          aria-label={`Comentario por defecto de ${ejercicio.nombre}`}
          className={`${campo} italic placeholder:not-italic`}
        />
      </td>

      <td className={celda}>
        <div className="flex items-center gap-2 px-1">
          {videoId ? (
            <button
              type="button"
              onClick={() => onVerVideo(ejercicio)}
              aria-label={`Ver el video de ${ejercicio.nombre}`}
              className="group relative h-8 w-14 shrink-0 overflow-hidden rounded border border-surface-high"
            >
              <Image
                src={`https://img.youtube.com/vi/${videoId}/default.jpg`}
                alt=""
                fill
                unoptimized
                loading="lazy"
                sizes="56px"
                className="object-cover"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-night/40 opacity-0 transition-opacity group-hover:opacity-100">
                <Play className="h-3.5 w-3.5 fill-ink text-ink" />
              </span>
            </button>
          ) : (
            <span className="flex h-8 w-14 shrink-0 items-center justify-center rounded border border-dashed border-surface-high text-[0.6rem] text-muted">
              sin video
            </span>
          )}
          <input
            type="text"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
            onBlur={guardarVideo}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setVideo(videoId ?? "");
            }}
            placeholder="Pegá un link de YouTube"
            aria-label={`Video de ${ejercicio.nombre}`}
            className={`${campo} font-mono text-xs`}
          />
          {guardando && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted" />}
        </div>
      </td>

      <td className={`${celda} text-center`}>
        <button
          type="button"
          onClick={() => onEliminar(ejercicio)}
          aria-label={`Eliminar ${ejercicio.nombre}`}
          className="p-1.5 text-muted transition-colors hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
});

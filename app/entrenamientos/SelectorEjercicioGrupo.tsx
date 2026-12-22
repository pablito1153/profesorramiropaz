"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import { useState } from "react";
import { Check } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { type ValorSerie } from "./CampoCargaSerie";
import { CuerpoEjercicio, ejercicioHecho } from "./CuerpoEjercicio";

/**
 * Los ejercicios de un grupo alternado, de a uno por vez: una tira de botones
 * numerados elige cuál se está haciendo, y abajo va ese ejercicio completo —
 * video, series para cargar y esfuerzo percibido.
 *
 * Antes esto elegía sólo qué demo mirar, y la carga iba en una tabla por
 * vueltas que seguía el orden real de ejecución. Se cambió por pedido del
 * cliente: ver el spec `2026-08-10-carga-por-ejercicio-en-grupos-design.md`,
 * que deja anotado el costo (el orden alternado ya no se ve en pantalla).
 *
 * Los paneles inactivos se ocultan con `hidden`, NO se desmontan: el
 * formulario se envía leyendo el DOM, así que un panel desmontado se llevaría
 * los kilos que el alumno cargó antes de cambiar de pestaña. Ocultos con
 * `display:none` viajan igual en el FormData y de paso quedan fuera del orden
 * de tabulación y del lector de pantalla.
 */
export function SelectorEjercicioGrupo({
  grupo,
  numeros,
  ultimosRegistros,
  valores,
  detalleEjercicio,
  comentariosAbiertos,
  onCambiarValor,
  onCambiarDetalle,
  onToggleComentario,
  onAmpliarMedia,
}: {
  grupo: EjercicioPlanificado[];
  /** Posición de cada ejercicio en el día, por id. */
  numeros: Record<string, number>;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  valores: Record<string, ValorSerie>;
  detalleEjercicio: Record<string, DetalleEjercicio>;
  comentariosAbiertos: Set<string>;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const [indiceActivo, setIndiceActivo] = useState(0);
  // Defensivo: si el grupo se achicara con una pestaña alta seleccionada, el
  // índice guardado apuntaría al vacío.
  const activo = grupo[indiceActivo] ?? grupo[0];
  const completo = (ej: EjercicioPlanificado) => ejercicioHecho(ej, valores);

  return (
    <div className="flex flex-col gap-2">
      <div className="mb-3 flex gap-1 rounded-xl bg-night p-1">
        {grupo.map((ej, indice) => {
          const seleccionado = ej.id === activo.id;
          return (
            // `<span role="button">` y no `<button>` por el mismo motivo que
            // CarruselDemo: en la vista previa del profe todo esto vive dentro
            // de un `<fieldset disabled>`, y ahí un <button> no responde al
            // click. Cambiar de ejercicio no es cargar nada, así que no tiene
            // que caerse junto con el formulario.
            <span
              key={ej.id}
              role="button"
              tabIndex={0}
              aria-pressed={seleccionado}
              aria-label={`Ver ${ej.nombre}`}
              onClick={() => setIndiceActivo(indice)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                setIndiceActivo(indice);
              }}
              className={`flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 py-1.5 text-center text-sm font-bold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light ${
                seleccionado ? "bg-ink text-night" : "text-body hover:text-ink"
              }`}
            >
              {completo(ej) && <Check className={`h-4 w-4 shrink-0 ${seleccionado ? "text-emerald-700" : "text-emerald-400"}`} strokeWidth={3} />}
              <span className="line-clamp-2">{ej.nombre}</span>
            </span>
          );
        })}
      </div>

      {grupo.map((ej) => (
        <div key={ej.id} className={ej.id === activo.id ? "flex flex-col gap-3" : "hidden"}>
          <CuerpoEjercicio
            ejercicio={ej}
            numero={numeros[ej.id]}
            ultimoRegistro={ultimosRegistros[ej.ejercicioId]}
            valores={valores}
            detalle={detalleEjercicio[ej.id] ?? { rpe: null, comentario: "" }}
            comentarioAbierto={comentariosAbiertos.has(ej.id)}
            onCambiarValor={onCambiarValor}
            onCambiarDetalle={onCambiarDetalle}
            onToggleComentario={onToggleComentario}
            onAmpliarMedia={onAmpliarMedia}
          />
        </div>
      ))}
    </div>
  );
}

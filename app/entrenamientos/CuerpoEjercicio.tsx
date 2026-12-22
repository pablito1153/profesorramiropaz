"use client";

import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { BloqueRpe } from "@/components/BloqueRpe";
import { CarruselDemo } from "@/components/CarruselDemo";
import type { ValorSerie } from "./CampoCargaSerie";
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";
import { TablaSeriesEjercicio } from "./TablaSeriesEjercicio";

/** Todas las series marcadas como hechas. */
export function ejercicioHecho(ej: EjercicioPlanificado, valores: Record<string, ValorSerie>): boolean {
  return Array.from({ length: ej.series }, (_, i) => valores[`${ej.id}-${i + 1}`]).every((v) => v?.completa);
}

/**
 * Todo lo de UN ejercicio: presentación, videos, series, esfuerzo y
 * comentario. Lo usan el ejercicio suelto y cada pestaña de un grupo alternado.
 *
 * En una columna o en dos (qué hacer y su video a la izquierda, la carga a la
 * derecha) según el ancho de la TARJETA, no de la pantalla: la vista previa del
 * profe es un celular angosto dentro de una pantalla ancha.
 */
export function CuerpoEjercicio({
  ejercicio,
  numero,
  ultimoRegistro,
  valores,
  detalle,
  comentarioAbierto,
  onCambiarValor,
  onCambiarDetalle,
  onToggleComentario,
  onAmpliarMedia,
}: {
  ejercicio: EjercicioPlanificado;
  numero: number;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  valores: Record<string, ValorSerie>;
  detalle: DetalleEjercicio;
  comentarioAbierto: boolean;
  onCambiarValor: (clave: string, campo: keyof ValorSerie, valor: string) => void;
  onCambiarDetalle: (ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) => void;
  onToggleComentario: (ejercicioId: string) => void;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  return (
    <div className="@container">
      <div className="grid gap-5 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @2xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <EncabezadoEjercicio
            ejercicio={ejercicio}
            numero={numero}
            hecho={ejercicioHecho(ejercicio, valores)}
            ultimoRegistro={ultimoRegistro}
          />
          <CarruselDemo
            media={ejercicio.media}
            nombreEjercicio={ejercicio.nombre}
            onAmpliar={(media, disparador) => onAmpliarMedia(media, ejercicio.nombre, disparador)}
            className="scroll-blue flex snap-x gap-2 overflow-x-auto"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TablaSeriesEjercicio
            ejercicio={ejercicio}
            valores={valores}
            ultimoRegistro={ultimoRegistro}
            onCambiarValor={onCambiarValor}
          />
          <BloqueRpe
            ejercicioId={ejercicio.id}
            rpe={detalle.rpe}
            comentario={detalle.comentario}
            comentarioAbierto={comentarioAbierto}
            onCambiarRpe={(valor) => onCambiarDetalle(ejercicio.id, "rpe", valor)}
            onCambiarComentario={(valor) => onCambiarDetalle(ejercicio.id, "comentario", valor)}
            onToggleComentario={() => onToggleComentario(ejercicio.id)}
            ficha={detalle.ficha ?? null}
            onCambiarFicha={(valor) => onCambiarDetalle(ejercicio.id, "ficha", valor)}
          />
        </div>
      </div>
    </div>
  );
}

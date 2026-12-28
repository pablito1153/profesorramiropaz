"use client";

import type { ReactNode } from "react";
import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { ejercicioHecho } from "@/lib/recorrido-sesion";
import type { ValoresCargados } from "@/lib/registro-serie";
import { BloqueRpe } from "@/components/BloqueRpe";
import type { CambiarValor } from "./EditorSerie";
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";
import { GuiaEjercicio } from "./GuiaEjercicio";
import { RegistroSeries } from "./RegistroSeries";

export type CambiarDetalle = (ejercicioId: string, campo: "rpe" | "comentario" | "ficha", valor: number | string | null) => void;
export type AmpliarMedia = (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;

/** Qué hacer de un lado y el registro del otro, si la TARJETA tiene lugar; si no, uno abajo del otro. */
export const DOS_COLUMNAS = "grid gap-5 @min-[38rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @min-[38rem]:gap-10";

/**
 * Todo lo de UN ejercicio abierto: qué es, cómo se hace y el registro. Lo usan
 * el ejercicio suelto y cada uno de una biserie.
 *
 * En una columna o en dos según el ancho de la tarjeta, no de la pantalla: la
 * vista previa del profe es un celular angosto dentro de una pantalla ancha.
 */
export function CuerpoEjercicio({
  ejercicio,
  ultimoRegistro,
  delProfe,
  valores,
  detalle,
  serieActual,
  accion,
  onMarcarSerie,
  onCambiarValor,
  onCambiarDetalle,
  onAmpliarMedia,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  delProfe: number | null;
  valores: ValoresCargados;
  detalle: DetalleEjercicio;
  /** La serie que toca ahora; null si están todas hechas. */
  serieActual: number | null;
  /** El botón principal, cuando va adentro de la tarjeta (en el celular está fijo abajo). */
  accion?: ReactNode;
  onMarcarSerie: (numeroSerie: number, hecha: boolean) => void;
  onCambiarValor: CambiarValor;
  onCambiarDetalle: CambiarDetalle;
  onAmpliarMedia: AmpliarMedia;
}) {
  return (
    <div className="@container">
      <div className={DOS_COLUMNAS}>
        <div className="flex min-w-0 flex-col gap-4 @min-[38rem]:gap-6">
          <EncabezadoEjercicio ejercicio={ejercicio} />
          <GuiaEjercicio ejercicio={ejercicio} ultimoRegistro={ultimoRegistro} onAmpliarMedia={onAmpliarMedia} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <RegistroSeries
            ejercicio={ejercicio}
            valores={valores}
            ultimoRegistro={ultimoRegistro}
            delProfe={delProfe}
            serieActual={serieActual}
            onMarcarSerie={onMarcarSerie}
            onCambiarValor={onCambiarValor}
          />
          {accion}
          <BloqueRpe
            ejercicioId={ejercicio.id}
            hecho={ejercicioHecho(ejercicio, valores)}
            rpe={detalle.rpe}
            comentario={detalle.comentario}
            onCambiarRpe={(valor) => onCambiarDetalle(ejercicio.id, "rpe", valor)}
            onCambiarComentario={(valor) => onCambiarDetalle(ejercicio.id, "comentario", valor)}
            ficha={detalle.ficha ?? null}
            onCambiarFicha={(valor) => onCambiarDetalle(ejercicio.id, "ficha", valor)}
          />
        </div>
      </div>
    </div>
  );
}

"use client";

import { combinarTiempo, partirTiempo } from "@/lib/repeticiones";
import { InputNumeroSerie } from "./InputNumeroSerie";

/**
 * La duración de una serie en dos casilleros, minutos y segundos, en vez de un
 * número más un selector de unidad. Lo que se guarda es siempre el total en
 * segundos.
 *
 * Los campos no se corrigen entre sí mientras se escribe: poner 1 en minutos y
 * 90 en segundos vale 2:30, y recién al volver a abrir el editor se ve
 * repartido así. Normalizar en el momento pelearía con quien está tecleando.
 */
export function InputTiempoSerie({
  segundosTotales,
  onCommit,
  etiqueta,
  compacto = false,
  fondo = "bg-surface",
}: {
  segundosTotales: number;
  onCommit: (segundos: number) => void;
  /** Con qué nombrar los campos en el lector de pantalla, ej. "Serie 1 de Sentadilla". */
  etiqueta: string;
  /** Achica los casilleros para la grilla del modal del día, donde entran varios por fila. */
  compacto?: boolean;
  /** El tono de la caja, para que empareje con el resto de campos de cada modal. */
  fondo?: string;
}) {
  const { minutos, segundos } = partirTiempo(segundosTotales);
  const caja = `hover-field rounded-md ${fondo} px-1 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light ${
    compacto ? "w-full min-w-0 text-sm" : "w-12"
  }`;

  return (
    <div className="flex items-center gap-1">
      <InputNumeroSerie
        valor={minutos}
        minimo={0}
        onCommit={(m) => onCommit(combinarTiempo(m, segundos))}
        ariaLabel={`Minutos de ${etiqueta}`}
        className={caja}
      />
      <span aria-hidden className="text-xs font-bold text-muted">
        :
      </span>
      <InputNumeroSerie
        valor={segundos}
        minimo={0}
        onCommit={(s) => onCommit(combinarTiempo(minutos, s))}
        ariaLabel={`Segundos de ${etiqueta}`}
        className={caja}
      />
    </div>
  );
}

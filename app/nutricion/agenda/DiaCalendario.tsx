"use client";

/** Iniciales lunes a domingo, en ese orden — misma convención en toda la Agenda. */
export const INICIALES_DIAS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Una celda de día, compartida por `CalendarioMes` (grilla de 5-6 semanas) y
 * `CalendarioSemana` (una sola fila de 7): mismo criterio visual de
 * seleccionado/hoy/con-comida/atenuado en los dos lugares, para que alternar
 * entre vistas no se sienta como una UI distinta.
 */
export function DiaCalendario({
  fecha,
  esHoy,
  seleccionado,
  tieneComida,
  atenuado = false,
  deshabilitado = false,
  onSeleccionar,
}: {
  fecha: string;
  esHoy: boolean;
  seleccionado: boolean;
  tieneComida: boolean;
  /** Días de relleno de meses lindantes en la vista mensual: se ven pero no se pueden tocar. */
  atenuado?: boolean;
  deshabilitado?: boolean;
  onSeleccionar: (fecha: string) => void;
}) {
  const diaNumero = Number(fecha.slice(-2));

  return (
    <button
      type="button"
      disabled={atenuado || deshabilitado}
      onClick={() => onSeleccionar(fecha)}
      aria-current={esHoy ? "date" : undefined}
      aria-pressed={seleccionado}
      className={`relative flex aspect-square w-full flex-col items-center justify-center gap-0.5 rounded-md text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light ${
        atenuado
          ? "text-muted/30"
          : seleccionado
            ? "glow-verde bg-verde text-ink"
            : esHoy
              ? "text-verde-light ring-1 ring-inset ring-verde-light"
              : deshabilitado
                ? "text-muted/40"
                : "text-body hover:bg-surface-high hover:text-ink"
      }`}
    >
      {diaNumero}
      {tieneComida && !atenuado && (
        <span
          aria-hidden="true"
          className={`absolute bottom-1 h-1 w-1 rounded-full ${seleccionado ? "bg-ink" : "bg-verde-light"}`}
        />
      )}
    </button>
  );
}

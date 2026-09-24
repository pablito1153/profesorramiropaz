"use client";

/** Iniciales lunes a domingo, en ese orden — misma convención en toda la Agenda. */
export const INICIALES_DIAS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Encabezado del período (flechas + "21 – 27 septiembre") como franja de
 * borde a borde, separada de los días por una línea. Los márgenes negativos
 * compensan el `p-4` de la tarjeta de la Agenda: sólo sirve dentro de un
 * contenedor con ese padding, por eso es opcional (`CopiarDia` no la usa).
 */
export const CLASE_FRANJA_ENCABEZADO = "-mx-4 -mt-4 mb-1 border-b border-surface-high bg-surface-high/40 px-4 py-2.5";

/** Arriba de esto la fila de puntitos no entra en una celda de ~42px, así que degrada a un punto solo. */
const MAX_PUNTOS = 5;

/**
 * Celdas fantasma mientras se trae un mes que todavía no está en memoria.
 * Antes la grilla quedaba en pantalla con los datos del mes anterior (o
 * vacía) y el único aviso era un spinner chiquito al lado del título: se veía
 * como si el mes nuevo no tuviera nada cargado hasta que llegaba la
 * respuesta.
 */
export function EsqueletoDias({ celdas }: { celdas: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-7 gap-1">
      {Array.from({ length: celdas }, (_, i) => (
        <span key={i} className="h-14 w-full animate-pulse rounded-xl bg-surface-high/60" />
      ))}
    </div>
  );
}

/**
 * Una celda de día, compartida por `CalendarioMes` (grilla de 5-6 semanas) y
 * `CalendarioSemana` (una sola fila de 7): mismo criterio visual de
 * seleccionado/hoy/con-comida/atenuado en los dos lugares, para que alternar
 * entre vistas no se sienta como una UI distinta.
 *
 * El día no dice sólo "tiene algo cargado" sino CUÁNTO: un puntito por
 * categoría del día, verde si ya tiene comida elegida y gris si no. Así se
 * lee de un vistazo qué días quedaron a medias, que es la pregunta real de
 * una agenda de comidas — un único punto hacía ver igual a un día con sólo
 * una colación que a uno completo.
 *
 * El seleccionado es un contorno verde y no un relleno: con los puntitos
 * adentro, un fondo verde lleno se comía el contraste de los grises.
 */
export function DiaCalendario({
  fecha,
  esHoy,
  seleccionado,
  categoriasCubiertas,
  totalCategorias,
  atenuado = false,
  deshabilitado = false,
  onSeleccionar,
}: {
  fecha: string;
  esHoy: boolean;
  seleccionado: boolean;
  /** Cuántas categorías (desayuno, almuerzo…) ya tienen al menos una comida ese día. */
  categoriasCubiertas: number;
  totalCategorias: number;
  /** Días de relleno de meses lindantes en la vista mensual: se ven pero no se pueden tocar. */
  atenuado?: boolean;
  deshabilitado?: boolean;
  onSeleccionar: (fecha: string) => void;
}) {
  const diaNumero = Number(fecha.slice(-2));
  const tieneComida = categoriasCubiertas > 0 && !atenuado;
  const puntos = totalCategorias > 0 && totalCategorias <= MAX_PUNTOS ? totalCategorias : 1;

  return (
    <button
      type="button"
      disabled={atenuado || deshabilitado}
      onClick={() => onSeleccionar(fecha)}
      aria-current={esHoy ? "date" : undefined}
      aria-pressed={seleccionado}
      aria-label={
        tieneComida
          ? `${diaNumero}: ${categoriasCubiertas} de ${totalCategorias} comidas planificadas`
          : `${diaNumero}: sin comidas planificadas`
      }
      className={`flex h-14 w-full flex-col items-center justify-center gap-1.5 rounded-xl text-[0.9375rem] font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light ${
        atenuado
          ? "text-muted/30"
          : seleccionado
            ? "bg-verde/15 text-verde-light ring-1 ring-inset ring-verde-light"
            : esHoy
              ? "text-verde-light hover:bg-surface-high"
              : deshabilitado
                ? "text-muted/40"
                : "text-ink hover:bg-surface-high"
      }`}
    >
      {diaNumero}

      {/* La fila ocupa su alto siempre (vacía en los días sin nada) para que
          todos los números queden a la misma altura. Dibujar puntitos grises
          en cada día vacío llenaría el calendario de ruido sin decir nada. */}
      <span aria-hidden="true" className="flex h-1 items-center gap-[3px]">
        {tieneComida &&
          Array.from({ length: puntos }, (_, i) => {
            const lleno = puntos === 1 ? true : i < categoriasCubiertas;
            return (
              <span
                key={i}
                className={`h-1 w-1 rounded-full ${lleno ? "bg-verde-light" : "bg-muted/40"}`}
              />
            );
          })}
      </span>
    </button>
  );
}

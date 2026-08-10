"use client";

import { combinarTiempo, etiquetaColumnaCarga, type TipoMedida, type UnidadTiempo } from "@/lib/repeticiones";

/**
 * Lo tecleado en una serie. Por repeticiones se usa `repeticiones`; por tiempo,
 * `minutos` y `segundos`. Los tres son texto y no números porque el campo tiene
 * que poder quedar vacío mientras el alumno escribe.
 */
export type ValorSerie = { peso: string; repeticiones: string; minutos: string; segundos: string };

export const SERIE_VACIA: ValorSerie = { peso: "", repeticiones: "", minutos: "", segundos: "" };

/**
 * El número que viaja al servidor por una serie: los segundos totales si el
 * ejercicio es por tiempo, lo tecleado si es por repeticiones. Vacío se
 * mantiene vacío, así una serie sin cargar sigue leyéndose como sin cargar.
 */
export function valorAEnviar(valor: ValorSerie, porTiempo: boolean): string {
  if (!porTiempo) return valor.repeticiones;
  if (valor.minutos.trim() === "" && valor.segundos.trim() === "") return "";
  return String(combinarTiempo(Number(valor.minutos) || 0, Number(valor.segundos) || 0));
}

/**
 * Si a un ejercicio le queda algo por completar: alguna serie sin lo que hizo
 * (reps o tiempo), o sin los kilos — salvo que sea `sinPeso`, donde el campo
 * está deshabilitado y no hay nada que esperar.
 *
 * Lo usa el selector de un grupo alternado para marcar con un punto la pestaña
 * del ejercicio que todavía no se tocó: desde que cada ejercicio del grupo
 * carga adentro de su pestaña, los del fondo no se ven, y sin la marca el
 * alumno puede terminar el día sin enterarse de que existían.
 *
 * "Vacío" se mide con `valorAEnviar`, la misma noción que usa el submit: si
 * esto dice que falta algo, es porque efectivamente hay algo que no va a
 * viajar.
 */
export function faltaCargar(
  ejercicio: { id: string; series: number; tipoMedida: TipoMedida; sinPeso: boolean },
  valores: Record<string, ValorSerie>,
): boolean {
  const porTiempo = ejercicio.tipoMedida === "tiempo";
  for (let numeroSerie = 1; numeroSerie <= ejercicio.series; numeroSerie++) {
    const valor = valores[`${ejercicio.id}-${numeroSerie}`] ?? SERIE_VACIA;
    if (valorAEnviar(valor, porTiempo).trim() === "") return true;
    if (!ejercicio.sinPeso && valor.peso.trim() === "") return true;
  }
  return false;
}

const CAMPO =
  "hover-field w-full min-w-0 rounded-md bg-surface-high px-2 py-1.5 text-center text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light";

/**
 * La celda donde el alumno carga lo que hizo en una serie. Por tiempo son dos
 * casilleros (minutos y segundos) más un hidden con la suma: el servidor recibe
 * un número igual que con repeticiones y no tiene que saber nada de esto.
 *
 * Vive aparte porque lo usan las dos formas de mostrar un día — la lista normal
 * y la tabla por vueltas de las biseries — y son lo bastante distintas como
 * para que valga tener la celda en un solo lugar.
 */
export function CampoCargaSerie({
  ejercicio,
  valor,
  clave,
  numeroSerie,
  etiquetaSerie,
  onCambiar,
}: {
  ejercicio: { id: string; nombre: string; tipoMedida: TipoMedida; unidadTiempo: UnidadTiempo };
  valor: ValorSerie;
  clave: string;
  numeroSerie: number;
  /** "serie" en la lista normal, "vuelta" en las biseries. */
  etiquetaSerie: string;
  onCambiar: (clave: string, campo: keyof ValorSerie, valor: string) => void;
}) {
  const { id, nombre, tipoMedida, unidadTiempo } = ejercicio;
  const porTiempo = tipoMedida === "tiempo";
  const donde = `${etiquetaSerie} ${numeroSerie} de ${nombre}`;

  if (!porTiempo) {
    return (
      <input
        type="number"
        inputMode="numeric"
        min="0"
        name={`reps-${id}-${numeroSerie}`}
        value={valor.repeticiones}
        onChange={(e) => onCambiar(clave, "repeticiones", e.target.value)}
        aria-label={`${etiquetaColumnaCarga({ tipoMedida, unidadTiempo })}, ${donde}`}
        className={CAMPO}
      />
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <input type="hidden" name={`reps-${id}-${numeroSerie}`} value={valorAEnviar(valor, true)} />
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={valor.minutos}
        onChange={(e) => onCambiar(clave, "minutos", e.target.value)}
        placeholder="min"
        aria-label={`Minutos, ${donde}`}
        className={CAMPO}
      />
      <span aria-hidden className="text-xs font-bold text-muted">
        :
      </span>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        value={valor.segundos}
        onChange={(e) => onCambiar(clave, "segundos", e.target.value)}
        placeholder="seg"
        aria-label={`Segundos, ${donde}`}
        className={CAMPO}
      />
    </div>
  );
}

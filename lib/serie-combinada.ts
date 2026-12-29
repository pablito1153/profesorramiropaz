import { formatearBajadas, parsearBajadas, sufijoBajada } from "./drop-set";
import { aSegundos, formatearTiempo, repeticionesDeLaSerie, type TipoMedida, type UnidadTiempo } from "./repeticiones";

/**
 * Dos o más ejercicios adentro de la misma serie ("10 bolitas y, sin parar,
 * 10 crunch"): un grupo marcado como seguido (ver `esGrupoSeguido`). El alumno
 * marca la serie una sola vez, pero cada ejercicio se guarda por separado, con
 * los mismos nombres de campo que si fuera suelto.
 */

export type EjercicioDeSerie = {
  id: string;
  nombre: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  alFallo: boolean;
  bajadas?: string | null;
};

/** "Bolitas + Crunch" */
export function nombreCombinado(grupo: { nombre: string }[]): string {
  return grupo.map((e) => e.nombre).join(" + ");
}

/** Los ejercicios que entran en esa serie: si tienen distinta cantidad, en las últimas sigue sólo el que tiene más. */
export function ejerciciosDeLaSerie<T extends { series: number }>(grupo: T[], numeroSerie: number): T[] {
  return grupo.filter((e) => numeroSerie <= e.series);
}

function objetivoDeUno(e: EjercicioDeSerie, numeroSerie: number): string {
  const lado = e.porLado ? " c/lado" : "";
  const bajadas = parsearBajadas(e.bajadas);
  if (bajadas) return `${e.alFallo ? `${bajadas.length} bajadas al fallo` : formatearBajadas(bajadas)}${lado}`;
  if (e.alFallo) return `al fallo${lado}`;
  const objetivo = repeticionesDeLaSerie(e.repeticiones, numeroSerie);
  if (e.tipoMedida === "tiempo") return `${formatearTiempo(aSegundos(objetivo, e.unidadTiempo))}${lado}`;
  return `${objetivo}${lado}`;
}

/** Lo que pide el profe en esa serie: "10 + 10", "12 + 30s". */
export function objetivoCombinado(grupo: EjercicioDeSerie[], numeroSerie: number): string {
  return ejerciciosDeLaSerie(grupo, numeroSerie)
    .map((e) => objetivoDeUno(e, numeroSerie))
    .join(" + ");
}

/**
 * Los renglones para cargar una serie combinada: uno por ejercicio, o uno por
 * bajada si alguno es un drop set. `clave` es la de los valores y la del nombre
 * de los campos (`reps-<clave>`, `peso-<clave>`), igual que en las otras tablas.
 */
export type RenglonDeSerie<T> = { ejercicio: T; bajada: number | null; clave: string };

export function renglonesDeSerie<T extends EjercicioDeSerie>(grupo: T[], numeroSerie: number): RenglonDeSerie<T>[] {
  return ejerciciosDeLaSerie(grupo, numeroSerie).flatMap((ejercicio): RenglonDeSerie<T>[] => {
    const bajadas = parsearBajadas(ejercicio.bajadas);
    if (!bajadas) return [{ ejercicio, bajada: null, clave: `${ejercicio.id}-${numeroSerie}` }];
    return bajadas.map((_, i) => ({ ejercicio, bajada: i + 1, clave: `${ejercicio.id}-${sufijoBajada(numeroSerie, i + 1)}` }));
  });
}

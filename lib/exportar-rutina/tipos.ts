/**
 * Tipos y valores por defecto de la exportación de rutinas a PDF. Sin React ni
 * Supabase: lo comparten el panel del admin, el endpoint y el generador.
 */

export type Estilo = "profesional" | "lectura-facil";

export type Alcance = "dia" | "semana" | "periodo" | "personalizado";

export type OpcionesExport = {
  estilo: Estilo;
  portada: boolean;
  fotos: boolean;
  qr: boolean;
  anotar: boolean;
};

/** Lo que el admin elige en el panel y viaja al endpoint. */
export type PedidoExport = {
  alumnoId: string;
  /** null = período vigente; con id, un período archivado. */
  periodoArchivadoId: string | null;
  /** Ids de `entrenamiento_dias` a exportar (el orden lo define el plan, no este arreglo). */
  diaIds: string[];
  alcance: Alcance;
  opciones: OpcionesExport;
  /** Materiales que se necesitan, uno por renglón. Texto libre que escribe el admin antes de exportar; no se guarda en la base. */
  materiales: string;
};

export const MAX_TEXTO_MATERIALES = 2000;
export const MAX_DIAS_POR_EXPORT = 120;

/**
 * Opciones de arranque. Lectura fácil es el estilo principal (el público de Rami
 * es en buena parte gente mayor que imprime); anotar viene prendido ahí y
 * apagado en Profesional. La portada sólo tiene sentido con más de un día.
 */
export function opcionesPorDefecto(estilo: Estilo, cantidadDias: number): OpcionesExport {
  return {
    estilo,
    portada: cantidadDias > 1,
    fotos: true,
    qr: false,
    anotar: estilo === "lectura-facil",
  };
}

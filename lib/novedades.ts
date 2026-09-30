/**
 * "Novedades" del área del alumno: la presentación que ve una sola vez
 * después de una actualización importante.
 *
 * Todo lo que cambia de un lanzamiento a otro vive acá: la versión y el
 * contenido de cada slide. Para la próxima actualización grande (la próxima
 * versión mayor de la app, ver lib/version.ts) alcanza con subir
 * `VERSION_NOVEDADES` y reescribir `NOVEDADES` (y, si hace falta un dibujo
 * nuevo, sumar su clave a `VisualNovedad` y el componente en
 * components/novedades/VisualesNovedades.tsx). La lógica de mostrarla una vez
 * y registrarla no se toca.
 *
 * Qué versión vio cada alumno se guarda en `alumnos.novedades_vistas` (ver la
 * migración 20260930120000_novedades_vistas.sql). Los alumnos nuevos nacen con
 * la versión vigente (`crearAlumno`), así que sólo la ven los que ya usaban
 * la app antes del lanzamiento.
 *
 * Sólo datos y funciones puras: lo importan el servidor (layouts, alta de
 * alumnos) y el cliente (la presentación).
 */

/**
 * La versión mayor de la app que presentan estas novedades ("2.0", "3.0"…;
 * tiene que coincidir con la mayor de `VERSION_APP`, lo controla el test).
 * Cambiarla hace que todos los alumnos existentes vean la presentación nueva;
 * las versiones chicas (2.01, 2.02) no la vuelven a mostrar.
 */
export const VERSION_NOVEDADES = "2.0";

/** Qué dibujo acompaña a cada slide (ver components/novedades/VisualesNovedades.tsx). */
export type VisualNovedad = "nutricion" | "historial" | "app";

/** Color de acento de cada slide: el de la sección que presenta. */
export type AcentoNovedad = "verde" | "celeste" | "rojo";

export type Novedad = {
  id: string;
  visual: VisualNovedad;
  acento: AcentoNovedad;
  /** Rótulo chico arriba del título. */
  eyebrow: string;
  titulo: string;
  texto: string;
  /** Lo que hay de nuevo, en pocas palabras. Sólo cosas que existen en la app hoy. */
  puntos: string[];
};

export const NOVEDADES: Novedad[] = [
  {
    id: "nutricion",
    visual: "nutricion",
    acento: "verde",
    eyebrow: "Nuevo",
    titulo: "Nueva sección de Nutrición",
    texto: "Recetas y guías armadas por la nutricionista, según tu objetivo.",
    puntos: [
      "Recetas por objetivo, con cómo armar el plato",
      "Mis comidas: organizá tu semana y tu lista de ingredientes",
      "Tu IMC y cuánta agua tomar",
      "Guía de suplementación",
    ],
  },
  {
    id: "historial",
    visual: "historial",
    acento: "celeste",
    eyebrow: "Renovado",
    titulo: "Todo tu progreso, en un solo lugar",
    texto: "Tus entrenamientos y lo que hacés por tu cuenta, en un calendario.",
    puntos: [
      "Calendario con cada día entrenado",
      "Registrá pádel, running o lo que hagas aparte",
      "Tocá un día y mirá qué hiciste",
      "Récords, fotos de progreso y mediciones",
    ],
  },
  {
    id: "app",
    visual: "app",
    acento: "rojo",
    eyebrow: "Nueva versión",
    titulo: "La app evolucionó",
    texto: "Rediseñamos la experiencia para que entrenar, organizarte y seguir tu progreso sea más simple.",
    puntos: [],
  },
];

/** "2.0" → "Versión 2.0", para el encabezado de la presentación. */
export function etiquetaVersion(version: string): string {
  return `Versión ${version}`;
}

/** Si el alumno tiene que ver la presentación: vio otra versión (o ninguna). */
export function novedadesPendientes(versionVista: string | null): boolean {
  return versionVista !== VERSION_NOVEDADES;
}

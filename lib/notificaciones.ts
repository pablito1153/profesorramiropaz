import { formatearDuracion } from "./actividades-extra";
import { dolorPrimero, leerFichasDeDatos, textoMolestia, type FichaDeEjercicio } from "./fichas";

/**
 * Notificaciones del panel admin (la campana). Genéricas: cada fila tiene un
 * `tipo`, un texto ya armado (`titulo` y `cuerpo`) y unos `datos` livianos para
 * mostrar el renglón y navegar al recurso. Ver
 * docs/superpowers/specs/2026-10-05-notificaciones-admin-design.md.
 *
 * Sumar un tipo nuevo: agregarlo al CHECK de `notificaciones.tipo` (migración),
 * a `DatosPorTipo` y a `REGISTRO_NOTIFICACIONES`, y crearlo desde el servidor
 * con `crearNotificacion` (lib/notificaciones-server.ts).
 *
 * Este archivo no toca la base: lo usan tanto el servidor como el navegador
 * (que mapea con `mapearFilaNotificacion` lo que llega por Realtime).
 */

/** Cuántas no leídas muestra el modal del botón. El badge las cuenta todas, entren o no. */
export const LIMITE_SIN_LEER = 50;

/** Cuántas muestra la página de Comentarios (el historial, leídas incluidas). */
export const LIMITE_HISTORIAL = 200;

/** Largo máximo de la preview del comentario, en caracteres. */
const LARGO_PREVIEW = 140;

export type DatosEntrenamientoCompletado = {
  sesionId: string;
  diaId: string;
  numeroSemana: number;
  numeroDia: number;
  nombreDia: string | null;
  duracionSegundos: number | null;
  /** Fichas rápidas de la sesión (ejercicios y bloques). Las notificaciones anteriores a las fichas no las tienen: []. */
  fichas: FichaDeEjercicio[];
  hayDolor: boolean;
};

/** Un mensaje del alumno en su "Conversación con el profe" (lib/conversaciones.ts). El día solo si lo mandó desde un ejercicio. */
export type DatosMensajeAlumno = {
  conversacionId: string;
  diaId: string | null;
  numeroSemana: number | null;
  numeroDia: number | null;
  nombreDia: string | null;
};

export type DatosPorTipo = {
  entrenamiento_completado: DatosEntrenamientoCompletado;
  mensaje_alumno: DatosMensajeAlumno;
};

export type TipoNotificacion = keyof DatosPorTipo;

export type Notificacion = {
  [T in TipoNotificacion]: {
    id: string;
    tipo: T;
    alumnoId: string | null;
    titulo: string;
    cuerpo: string | null;
    datos: DatosPorTipo[T];
    leida: boolean;
    /** Timestamp completo (ISO) de cuando se creó. */
    creadaEn: string;
  };
}[TipoNotificacion];

/** Una fila de `notificaciones` tal como la devuelve la base (o el `payload.new` de Realtime). */
export type FilaNotificacion = {
  id: string;
  tipo: string;
  alumno_id: string | null;
  titulo: string;
  cuerpo: string | null;
  datos: unknown;
  leida_at: string | null;
  created_at: string;
};

type DefinicionTipo<T extends TipoNotificacion> = {
  /** Valida los `datos` que vienen de la base (jsonb sin tipo); null = la fila no se puede mostrar. */
  leerDatos: (datos: unknown) => DatosPorTipo[T] | null;
  /** A dónde lleva tocar la notificación. */
  href: (alumnoId: string | null, datos: DatosPorTipo[T]) => string;
  /** La línea de contexto debajo del texto, o null si no hay nada que agregar. */
  detalle: (datos: DatosPorTipo[T]) => string | null;
};

export const REGISTRO_NOTIFICACIONES: { [T in TipoNotificacion]: DefinicionTipo<T> } = {
  entrenamiento_completado: {
    leerDatos: leerDatosEntrenamiento,
    href: (alumnoId, datos) =>
      alumnoId
        ? `/admin/entrenamientos/alumnos/${alumnoId}?dia=${encodeURIComponent(datos.diaId)}`
        : "/admin/entrenamientos/alumnos",
    // Mismo formato que el título de ControlDia, más la duración. "duró" para
    // que no se confunda con la hora de la notificación, que va al lado.
    detalle: (datos) =>
      [
        `Semana ${datos.numeroSemana}`,
        `Día ${datos.numeroDia}`,
        datos.nombreDia?.trim() || null,
        datos.duracionSegundos
          ? `duró ${formatearDuracion(Math.max(1, Math.round(datos.duracionSegundos / 60)))}`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
  },
  // La crea conversacion_enviar (en la base): una pendiente por alumno, que se
  // actualiza con el último mensaje mientras no se lea.
  mensaje_alumno: {
    leerDatos: leerDatosMensaje,
    href: (alumnoId) =>
      alumnoId ? `/admin/conversaciones?alumno=${encodeURIComponent(alumnoId)}` : "/admin/conversaciones",
    detalle: (datos) =>
      datos.numeroSemana !== null && datos.numeroDia !== null
        ? [`Semana ${datos.numeroSemana}`, `Día ${datos.numeroDia}`, datos.nombreDia?.trim() || null]
            .filter(Boolean)
            .join(" · ")
        : null,
  },
};

/**
 * La definición de un tipo cualquiera. TypeScript no puede relacionar el
 * `tipo` de una notificación con sus `datos` cuando hay más de un tipo; el
 * registro garantiza que cada definición recibe los datos que leyó ella misma.
 */
function definicionDe(tipo: TipoNotificacion): DefinicionTipo<TipoNotificacion> {
  return REGISTRO_NOTIFICACIONES[tipo] as unknown as DefinicionTipo<TipoNotificacion>;
}

function esTipoNotificacion(tipo: string): tipo is TipoNotificacion {
  return Object.hasOwn(REGISTRO_NOTIFICACIONES, tipo);
}

function leerDatosMensaje(datos: unknown): DatosMensajeAlumno | null {
  if (typeof datos !== "object" || datos === null) return null;
  const d = datos as Record<string, unknown>;
  if (typeof d.conversacionId !== "string") return null;
  return {
    conversacionId: d.conversacionId,
    diaId: typeof d.diaId === "string" ? d.diaId : null,
    numeroSemana: typeof d.numeroSemana === "number" ? d.numeroSemana : null,
    numeroDia: typeof d.numeroDia === "number" ? d.numeroDia : null,
    nombreDia: typeof d.nombreDia === "string" ? d.nombreDia : null,
  };
}

function leerDatosEntrenamiento(datos: unknown): DatosEntrenamientoCompletado | null {
  if (typeof datos !== "object" || datos === null) return null;
  const d = datos as Record<string, unknown>;
  if (typeof d.sesionId !== "string" || typeof d.diaId !== "string") return null;
  if (typeof d.numeroSemana !== "number" || typeof d.numeroDia !== "number") return null;
  const fichas = leerFichasDeDatos(d.fichas);
  return {
    sesionId: d.sesionId,
    diaId: d.diaId,
    numeroSemana: d.numeroSemana,
    numeroDia: d.numeroDia,
    nombreDia: typeof d.nombreDia === "string" ? d.nombreDia : null,
    duracionSegundos: typeof d.duracionSegundos === "number" ? d.duracionSegundos : null,
    fichas,
    hayDolor: fichas.some((f) => f.ficha === "dolor"),
  };
}

/**
 * Pasa una fila de la base al tipo de la app. Devuelve null si el tipo no está
 * en el registro (la base puede ir adelantada al código desplegado) o si los
 * datos no alcanzan para mostrarla: esa fila se saltea en vez de romper la campana.
 */
export function mapearFilaNotificacion(fila: FilaNotificacion): Notificacion | null {
  if (!esTipoNotificacion(fila.tipo)) return null;
  const datos = definicionDe(fila.tipo).leerDatos(fila.datos);
  if (!datos) return null;
  return {
    id: fila.id,
    tipo: fila.tipo,
    alumnoId: fila.alumno_id,
    titulo: fila.titulo,
    cuerpo: fila.cuerpo,
    datos,
    leida: fila.leida_at !== null,
    creadaEn: fila.created_at,
  } as Notificacion;
}

export function hrefNotificacion(notificacion: Notificacion): string {
  return definicionDe(notificacion.tipo).href(notificacion.alumnoId, notificacion.datos);
}

export function detalleNotificacion(notificacion: Notificacion): string | null {
  return definicionDe(notificacion.tipo).detalle(notificacion.datos) || null;
}

/**
 * Texto de "terminó su entrenamiento". Cuenta como comentario tanto el general
 * de la sesión como el de cualquier ejercicio (o bloque AMRAP/EMOM); la
 * preview es el general o, si no hay, el primero de los otros (en el orden del
 * plan) con su nombre adelante: "Sentadilla: me molestó la rodilla".
 */
export function textoEntrenamientoCompletado({
  nombreAlumno,
  comentarioGeneral,
  comentariosEjercicios,
}: {
  nombreAlumno: string;
  comentarioGeneral: string | null;
  /** De ejercicios y bloques AMRAP/EMOM, en el orden del plan, con el nombre que va adelante. */
  comentariosEjercicios: { nombre: string; comentario: string }[];
}): { titulo: string; cuerpo: string | null } {
  const nombre = nombreAlumno.trim().slice(0, 100) || "Un alumno";
  const general = comentarioGeneral?.trim() || null;
  const deEjercicio = comentariosEjercicios.find((c) => c.comentario.trim());

  const preview = general ?? (deEjercicio ? `${deEjercicio.nombre.trim()}: ${deEjercicio.comentario.trim()}` : null);
  if (!preview) return { titulo: `${nombre} terminó su entrenamiento.`, cuerpo: null };
  return {
    titulo: `${nombre} terminó su entrenamiento y te dejó un comentario.`,
    cuerpo: recortarPreview(preview),
  };
}

/**
 * Una sola línea de hasta `LARGO_PREVIEW` caracteres: junta los espacios y
 * saltos de línea, y si sobra corta en el último espacio y agrega "…". Cuenta
 * por caracteres reales (`Array.from`) para no partir un emoji al medio.
 */
export function recortarPreview(texto: string): string {
  const linea = texto.replace(/\s+/g, " ").trim();
  const caracteres = Array.from(linea);
  if (caracteres.length <= LARGO_PREVIEW) return linea;

  const corte = caracteres.slice(0, LARGO_PREVIEW - 1).join("");
  const espacio = corte.lastIndexOf(" ");
  // Si el único espacio está muy al principio, mejor cortar la palabra que perder casi todo.
  const base = espacio > corte.length * 0.6 ? corte.slice(0, espacio) : corte;
  return `${base.trimEnd()}…`;
}

/**
 * Lo que muestra el botón de notificaciones: las no leídas más nuevas (hasta
 * `LIMITE_SIN_LEER`) y cuántas hay sin leer en total. Al marcarla, una
 * notificación sale de acá; el historial completo está en la página de Comentarios.
 */
export type EstadoCampana = { notificaciones: Notificacion[]; noLeidas: number };

/** Suma una que llegó (por Realtime) arriba de todo. Si ya estaba, o ya llega leída, no cambia nada. */
export function agregarNotificacion(estado: EstadoCampana, nueva: Notificacion): EstadoCampana {
  if (nueva.leida || estado.notificaciones.some((n) => n.id === nueva.id)) return estado;
  return {
    notificaciones: [nueva, ...estado.notificaciones].slice(0, LIMITE_SIN_LEER),
    noLeidas: estado.noLeidas + 1,
  };
}

export function marcarLeidaEnEstado(estado: EstadoCampana, id: string): EstadoCampana {
  if (!estado.notificaciones.some((n) => n.id === id)) return estado;
  return {
    notificaciones: estado.notificaciones.filter((n) => n.id !== id),
    noLeidas: Math.max(0, estado.noLeidas - 1),
  };
}

export function marcarTodasEnEstado(): EstadoCampana {
  return { notificaciones: [], noLeidas: 0 };
}

/**
 * Una notificación que cambió en la base (llega por Realtime como UPDATE): si
 * ya se leyó, sale de las no leídas; si sigue sin leer (la de una
 * conversación, actualizada con el último mensaje), pasa arriba de todo sin
 * sumar al badge. Si no estaba, cuenta como nueva.
 */
export function actualizarNotificacion(estado: EstadoCampana, cambiada: Notificacion): EstadoCampana {
  if (cambiada.leida) return marcarLeidaEnEstado(estado, cambiada.id);
  if (!estado.notificaciones.some((n) => n.id === cambiada.id)) return agregarNotificacion(estado, cambiada);
  return {
    notificaciones: [cambiada, ...estado.notificaciones.filter((n) => n.id !== cambiada.id)],
    noLeidas: estado.noLeidas,
  };
}

/** ¿La notificación trae una ficha de molestia? Solo las de entrenamiento completado. */
export function notificacionConDolor(notificacion: Notificacion): boolean {
  return notificacion.tipo === "entrenamiento_completado" && notificacion.datos.hayDolor;
}

/** El aviso sobrio para el profe ("Reportó una molestia en: …"), o null si no hay. */
export function avisoDolor(notificacion: Notificacion): string | null {
  return notificacion.tipo === "entrenamiento_completado" ? textoMolestia(notificacion.datos.fichas) : null;
}

/** Las sin leer con molestia primero, sin cambiar el orden entre las demás. Las leídas ya no urgen. */
export function ordenarDolorPrimero(notificaciones: Notificacion[]): Notificacion[] {
  return dolorPrimero(notificaciones, (n) => !n.leida && notificacionConDolor(n));
}

import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { BUCKET_ANTROPOMETRIA } from "./antropometria";
import { BUCKET_FOTOS_PERFIL } from "./fotos-perfil-server";
import { BUCKET_PROGRESO } from "./fotos-progreso-server";
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp } from "./fecha";
import type {
  BloquePlanificado,
  EjercicioPlanificado,
  HistorialEjercicio,
  MediaEjercicio,
  SesionRegistrada,
} from "./rutinas";
import { aplicaProgresionSemanal, conProgresionSemanal, type TipoMedida, type UnidadTiempo } from "./repeticiones";
import { esCronometrada } from "./bloques-cronometrados";
import { COLUMNAS_SESION_SERIES, mejorPeso, recordsPorSesion, seriesDeFilas, type FilaSesionSerie } from "./progreso";
import {
  COLUMNAS_SESION_BLOQUES,
  mapearSesionBloque,
  type FilaSesionBloque,
  type Modalidad,
} from "./bloques-cronometrados";
import { MAX_DIAS_POR_SEMANA } from "./orden-dias";
import { ultimoUsoPorEjercicio, type FilaUso } from "./ejercicios-recientes";

export type EstadoPeriodo = "vencido" | "proximo" | "activo" | "sin-periodo";

export type AlumnoResumen = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
  /** Meta de entrenamientos por semana que carga el profe; null si todavía no la cargó. */
  entrenamientosPorSemana: number | null;
  /** Cantidad de semanas del ciclo de acceso; `periodoFin` se calcula a partir de esto (ver actualizarPeriodoAction). null si todavía no se cargó ningún período. */
  cantidadSemanas: number | null;
  /** Nota del profe para este período, la ve el alumno en su panel; null si no escribió nada. */
  mensajePeriodo: string | null;
  /**
   * Cuenta de prueba del equipo, no un alumno real. El panel de admin las
   * esconde de todos los filtros salvo el de "Alumnos de prueba", para que no
   * se mezclen con la gente que entrena de verdad.
   */
  esPrueba: boolean;
  /**
   * Alumno de control (lib/alumnos-control.ts): sin acceso a la app, solo para
   * el registro del profe. Cuenta como alumno real; para estos `email` llega
   * vacío, porque el guardado es de relleno y nunca se muestra.
   */
  esControl: boolean;
  /** Paciente de antropometría con acceso a la app, sin plan: no cuenta como alumno hasta que se le asigna un período. */
  soloAntropometria: boolean;
  /** Última vez que el alumno abrió la app (la anota proxy.ts); null si todavía no se registró ninguna. */
  ultimaConexion: string | null;
  /**
   * Admin responsable del alumno: sus cuotas son ingresos de ese admin, no
   * del que ejecute la acción (ver lib/finanzas.ts). null solo en altas
   * hechas antes de que existiera la columna.
   */
  responsableId: string | null;
};
export type Ejercicio = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  media: MediaEjercicio[];
  /** Lo que el profe repite siempre para este ejercicio; se copia a `observaciones` al agregarlo a un día (ver `nuevoDesdeCatalogo`). */
  comentarioDefault: string | null;
};

/**
 * El catálogo completo, que además sabe cuándo se creó cada ejercicio: con eso
 * el cajón arma la sección "Nuevos" sin otra ida al servidor. Las listas cortas
 * (recientes, ya entrenados) salen de funciones SQL que no devuelven
 * `created_at`, así que se quedan con `Ejercicio` a secas.
 */
export type EjercicioCatalogo = Ejercicio & { creadoEn: string };

export type DiaAdmin = {
  id: string;
  numeroSemana: number;
  numeroDia: number;
  nombre: string | null;
  completado: boolean;
  /** Mensaje previo del profe ("Antes de empezar"); null si no hay. */
  mensajePrevio: string | null;
};

/**
 * Deja el motivo real en el log del servidor cuando una consulta falla, y
 * devuelve los datos igual para seguir de largo.
 *
 * Las lecturas de este archivo degradan a lista vacía (o null) si la base
 * contesta mal, porque el panel no tiene dónde mostrar un error de consulta.
 * El problema era que así "falló la consulta" y "no hay nada cargado" quedaban
 * idénticos — en pantalla y también en los logs, donde no aparecía nada. Esto
 * no cambia lo que ve el profe, pero hace que el fallo se pueda encontrar: sale
 * por la terminal del dev y por los logs de Vercel.
 */
function avisar<T>(donde: string, respuesta: { data: T; error: { message: string } | null }): T {
  if (respuesta.error) console.error(`[rutina-admin:${donde}] ${respuesta.error.message}`);
  return respuesta.data;
}

/** Todos los números de semana que existen para el alumno, incluidas las semanas vacías (sin ningún día todavía). */
export async function listarSemanasAlumno(alumnoId: string): Promise<number[]> {
  if (!supabaseAdmin) return [];
  const data = avisar("listarSemanasAlumno", await supabaseAdmin
    .from("entrenamiento_semanas")
    .select("numero_semana")
    .eq("alumno_id", alumnoId)
    .order("numero_semana", { ascending: true }));
  return (data ?? []).map((s: { numero_semana: number }) => s.numero_semana);
}

/**
 * Crea la próxima semana (siguiente número libre, o 1 si el alumno no tiene
 * ninguna todavía) SIN ningún día — a diferencia del modelo viejo, "agregar
 * semana" ya no crea un Día 1 de arranque. Así el profe puede duplicarle un
 * día ya armado (de otra semana) directo a esta semana nueva sin que quede
 * un Día 1 vacío ocupando el lugar del contenido real.
 */
export async function crearSemana(alumnoId: string): Promise<{ numeroSemana: number } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const data = avisar("crearSemana", await supabaseAdmin
    .from("entrenamiento_semanas")
    .select("numero_semana")
    .eq("alumno_id", alumnoId)
    .order("numero_semana", { ascending: false })
    .limit(1)
    .maybeSingle());
  const numeroSemana = (data?.numero_semana ?? 0) + 1;

  const { error } = await supabaseAdmin
    .from("entrenamiento_semanas")
    .insert({ alumno_id: alumnoId, numero_semana: numeroSemana });
  if (error) return { error: "No se pudo crear la semana." };

  return { numeroSemana };
}

/** Borra una semana, sólo si no tiene ningún día cargado (si tiene, hay que borrar sus días primero). */
export async function eliminarSemana(alumnoId: string, numeroSemana: number): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const conteo = await supabaseAdmin
    .from("entrenamiento_dias")
    .select("*", { count: "exact", head: true })
    .eq("alumno_id", alumnoId)
    .eq("numero_semana", numeroSemana)
    .is("periodo_archivado_id", null);
  // Acá el fallo sí se puede frenar: dar por buena una cuenta que no llegó
  // borraría una semana que quizá tiene días adentro.
  if (conteo.error) {
    console.error(`[rutina-admin:eliminarSemana] ${conteo.error.message}`);
    return { error: "No se pudo verificar si la semana tiene días." };
  }
  if ((conteo.count ?? 0) > 0) return { error: "Esta semana todavía tiene días cargados." };

  const { error } = await supabaseAdmin
    .from("entrenamiento_semanas")
    .delete()
    .eq("alumno_id", alumnoId)
    .eq("numero_semana", numeroSemana);
  if (error) return { error: "No se pudo borrar la semana." };

  return { ok: true };
}

/**
 * Borra una semana con todo lo que tenga adentro (días, ejercicios y lo que el
 * alumno haya cargado) y corre las siguientes una posición hacia abajo, para
 * que la numeración quede sin huecos: borrar la 3 de {1,2,3,4,5} deja
 * {1,2,3,4}. Vive en la función `eliminar_semana` de Postgres por el mismo
 * motivo que `mover_dia` (índices únicos no deferrables; ver `moverDia`).
 *
 * `eliminarSemana` sigue existiendo para deshacer un pegado a medias, donde
 * la semana es siempre la última y está vacía.
 */
export async function eliminarSemanaEntera(
  alumnoId: string,
  numeroSemana: number,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.rpc("eliminar_semana", {
    p_alumno_id: alumnoId,
    p_numero_semana: numeroSemana,
  });
  if (!error) return { ok: true };

  console.error(`[rutina-admin:eliminarSemanaEntera] ${error.message}`);
  if (error.message.includes("SEMANA_INEXISTENTE")) return { error: "Esa semana ya no existe." };
  return { error: "No se pudo borrar la semana." };
}

/**
 * Los días de un alumno, con si ya están completados (existe sesión). Por
 * defecto los del período vigente; pasando el id de un período archivado
 * devuelve los de ese, para la vista de sólo lectura del historial.
 */
export async function listarDiasAlumno(
  alumnoId: string,
  periodoArchivadoId: string | null = null,
): Promise<DiaAdmin[]> {
  if (!supabaseAdmin) return [];

  const consultaDias = supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_semana, numero_dia, nombre, mensaje_previo")
    .eq("alumno_id", alumnoId)
    .order("numero_semana", { ascending: true })
    .order("numero_dia", { ascending: true });

  const [respuestaDias, respuestaSesiones] = await Promise.all([
    periodoArchivadoId
      ? consultaDias.eq("periodo_archivado_id", periodoArchivadoId)
      : consultaDias.is("periodo_archivado_id", null),
    supabaseAdmin.from("sesiones").select("dia_id").eq("alumno_id", alumnoId),
  ]);
  const diaRows = avisar("listarDiasAlumno/dias", respuestaDias);
  const sesionRows = avisar("listarDiasAlumno/sesiones", respuestaSesiones);

  const diasCompletados = new Set((sesionRows ?? []).map((s: { dia_id: string }) => s.dia_id));

  return (diaRows ?? []).map((d: { id: string; numero_semana: number; numero_dia: number; nombre: string | null; mensaje_previo: string | null }) => ({
    id: d.id,
    numeroSemana: d.numero_semana,
    numeroDia: d.numero_dia,
    nombre: d.nombre,
    completado: diasCompletados.has(d.id),
    mensajePrevio: d.mensaje_previo ?? null,
  }));
}

/**
 * En qué período está un día del alumno (`periodoArchivadoId` null = el
 * vigente), o null si el día no existe o es de otro alumno. Para abrir el
 * detalle directo en ese día, como hace el link de una notificación.
 */
export async function obtenerPeriodoDelDia(
  alumnoId: string,
  diaId: string,
): Promise<{ periodoArchivadoId: string | null } | null> {
  if (!supabaseAdmin) return null;
  const data = avisar("obtenerPeriodoDelDia", await supabaseAdmin
    .from("entrenamiento_dias")
    .select("periodo_archivado_id")
    .eq("id", diaId)
    .eq("alumno_id", alumnoId)
    .maybeSingle());
  return data ? { periodoArchivadoId: data.periodo_archivado_id } : null;
}

/**
 * Crea un día nuevo. Si `numeroDia` es null, usa el próximo libre de esa
 * semana (tope `MAX_DIAS_POR_SEMANA`). Se usa tanto para "+ Agregar día" en
 * una semana existente (vacía o no) como desde `duplicarRutinaDia`.
 *
 * Asegura de paso que exista la fila de `entrenamiento_semanas` para esa
 * semana (upsert silencioso): normalmente ya existe (toda semana se crea
 * primero vía `crearSemana`), pero esto la deja consistente si algún día
 * hay una que no pasó por ese camino.
 */
export async function crearDia(
  alumnoId: string,
  numeroSemana: number,
  numeroDia: number | null,
  nombre: string | null,
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  await supabaseAdmin
    .from("entrenamiento_semanas")
    .upsert({ alumno_id: alumnoId, numero_semana: numeroSemana }, { onConflict: "alumno_id,numero_semana" });

  let dia = numeroDia;
  if (dia === null) {
    const data = avisar("crearDia", await supabaseAdmin
      .from("entrenamiento_dias")
      .select("numero_dia")
      .eq("alumno_id", alumnoId)
      .eq("numero_semana", numeroSemana)
      .is("periodo_archivado_id", null)
      .order("numero_dia", { ascending: false })
      .limit(1)
      .maybeSingle());
    dia = Number(data?.numero_dia ?? 0) + 1;
  }
  if (dia > MAX_DIAS_POR_SEMANA) return { error: `Esta semana ya tiene el máximo de ${MAX_DIAS_POR_SEMANA} días.` };

  const { data, error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .insert({ alumno_id: alumnoId, numero_semana: numeroSemana, numero_dia: dia, nombre })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear el día." };

  return { id: data.id };
}

/**
 * Crea `cantidad` días seguidos al final de una semana, de una sola vez (un
 * único insert: o se crean todos o ninguno). Para "¿Cuántos días?" en una
 * semana nueva, en lugar de tocar el "+" de a uno. Devuelve los ids en orden.
 */
export async function crearDias(
  alumnoId: string,
  numeroSemana: number,
  cantidad: number,
): Promise<{ ids: string[] } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  await supabaseAdmin
    .from("entrenamiento_semanas")
    .upsert({ alumno_id: alumnoId, numero_semana: numeroSemana }, { onConflict: "alumno_id,numero_semana" });

  const ultimo = avisar("crearDias", await supabaseAdmin
    .from("entrenamiento_dias")
    .select("numero_dia")
    .eq("alumno_id", alumnoId)
    .eq("numero_semana", numeroSemana)
    .is("periodo_archivado_id", null)
    .order("numero_dia", { ascending: false })
    .limit(1)
    .maybeSingle());
  const desde = Number(ultimo?.numero_dia ?? 0) + 1;
  const libres = MAX_DIAS_POR_SEMANA - desde + 1;
  if (cantidad > libres) {
    return {
      error:
        libres <= 0
          ? `Esta semana ya tiene el máximo de ${MAX_DIAS_POR_SEMANA} días.`
          : `Esta semana tiene lugar para ${libres === 1 ? "1 día más" : `${libres} días más`}.`,
    };
  }

  const filas = Array.from({ length: cantidad }, (_, i) => ({
    alumno_id: alumnoId,
    numero_semana: numeroSemana,
    numero_dia: desde + i,
    nombre: null,
  }));
  const { data, error } = await supabaseAdmin.from("entrenamiento_dias").insert(filas).select("id, numero_dia");
  if (error || !data) return { error: "No se pudieron crear los días." };

  return {
    ids: [...data]
      .sort((a: { numero_dia: number }, b: { numero_dia: number }) => a.numero_dia - b.numero_dia)
      .map((d: { id: string }) => d.id),
  };
}

export async function renombrarDia(
  alumnoId: string,
  diaId: string,
  nombre: string | null,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  // Defensa en profundidad: `diaId` ya viene de un selector poblado con los
  // días del propio alumno, pero scopear también por `alumno_id` evita que un
  // id de otro alumno (bug de UI, id manipulado a mano) pueda tocar un día
  // ajeno.
  const { error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .update({ nombre })
    .eq("id", diaId)
    .eq("alumno_id", alumnoId);
  if (error) return { error: "No se pudo renombrar el día." };
  return { ok: true };
}

/**
 * Guarda el mensaje previo de un día (null lo borra). El texto ya viene
 * normalizado (ver lib/mensaje-previo.ts); el CHECK de la base es la red final.
 * Scopeado por `alumno_id` por el mismo motivo que `renombrarDia`.
 */
export async function guardarMensajePrevioDia(
  alumnoId: string,
  diaId: string,
  mensaje: string | null,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { data, error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .update({ mensaje_previo: mensaje })
    .eq("id", diaId)
    .eq("alumno_id", alumnoId)
    .select("id");
  if (error) return { error: "No se pudo guardar el mensaje." };
  if (!data || data.length === 0) return { error: "Ese día no pertenece a este alumno." };
  return { ok: true };
}

/** Borra la sesión del día (irreversible): lo que el alumno cargó se pierde y el día vuelve a estar disponible para completarse de nuevo. */
export async function reabrirDia(alumnoId: string, diaId: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  // `sesiones` no tiene su propia columna alumno_id relevante acá más allá de
  // la propia sesión, así que primero se confirma que el día sea del alumno
  // antes de borrar su sesión (mismo motivo de defensa en profundidad que en
  // renombrarDia).
  const dia = avisar("reabrirDia", await supabaseAdmin
    .from("entrenamiento_dias")
    .select("id")
    .eq("id", diaId)
    .eq("alumno_id", alumnoId)
    .maybeSingle());
  if (!dia) return { error: "Ese día no pertenece a este alumno." };

  const { error } = await supabaseAdmin.from("sesiones").delete().eq("dia_id", diaId);
  if (error) return { error: "No se pudo reabrir el día." };
  return { ok: true };
}

/**
 * Borra un día por completo (irreversible): se lleva puestos sus bloques,
 * ejercicios y, si el alumno ya lo había completado, su sesión — todo vía
 * `ON DELETE CASCADE` desde `entrenamiento_dias`. Después renumera los días
 * que quedaron con `numero_dia` mayor en esa misma semana, corriéndolos uno
 * hacia abajo para no dejar un hueco (ej. borrar el Día 2 de {1,2,3,4} deja
 * {1,2,3}, no {1,3,4}) — necesario porque `crearDia` calcula "el próximo
 * libre" como `max(numero_dia) + 1`, y un hueco además de verse raro rompe
 * el tope de `MAX_DIAS_POR_SEMANA` antes de tiempo.
 */
export async function eliminarDia(alumnoId: string, diaId: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const dia = avisar("eliminarDia", await supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_semana, numero_dia")
    .eq("id", diaId)
    .eq("alumno_id", alumnoId)
    .maybeSingle());
  if (!dia) return { error: "Ese día no pertenece a este alumno." };

  const { error: errorBorrado } = await supabaseAdmin.from("entrenamiento_dias").delete().eq("id", diaId);
  if (errorBorrado) return { error: "No se pudo borrar el día." };

  const siguientes = avisar("eliminarDia/renumerar", await supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_dia")
    .eq("alumno_id", alumnoId)
    .eq("numero_semana", dia.numero_semana)
    .gt("numero_dia", dia.numero_dia)
    .order("numero_dia", { ascending: true }));

  // Secuencial y ascendente a propósito: corrida hacia abajo de a uno para
  // nunca pisar un numero_dia todavía ocupado (unique(alumno_id,
  // numero_semana, numero_dia) en la base).
  for (const siguiente of siguientes ?? []) {
    await supabaseAdmin
      .from("entrenamiento_dias")
      .update({ numero_dia: siguiente.numero_dia - 1 })
      .eq("id", siguiente.id);
  }

  return { ok: true };
}

/**
 * Reubica un día: a otra posición dentro de su semana, o a otra semana
 * (renumerando las dos, sin dejar huecos). El día se lleva puesto todo lo
 * suyo — bloques, ejercicios y la sesión que el alumno haya cargado —, porque
 * nada de eso está atado al número de semana/día sino al id del día.
 *
 * Todo el reacomodo vive en la función `mover_dia` de Postgres y no acá: el
 * índice único `(alumno_id, numero_semana, numero_dia)` no es deferrable, así
 * que renumerar exige pasar por un estado intermedio inválido que sólo es
 * seguro dentro de una transacción. Hacerlo con updates sueltos desde acá
 * (como hace `eliminarDia`, que puede correr los días de a uno sin chocar)
 * dejaría días perdidos si fallara a mitad de camino.
 *
 * `posicionDestino` es un índice base 0 dentro de la semana destino.
 */
export async function moverDia(
  alumnoId: string,
  diaId: string,
  semanaDestino: number,
  posicionDestino: number,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.rpc("mover_dia", {
    p_alumno_id: alumnoId,
    p_dia_id: diaId,
    p_semana_destino: semanaDestino,
    p_posicion_destino: posicionDestino,
  });
  if (!error) return { ok: true };

  // La función levanta códigos propios (no mensajes de usuario) para que la
  // traducción a castellano viva de este lado, junto al resto de los errores
  // que ve el profe.
  if (error.message.includes("SEMANA_LLENA")) {
    return { error: `La Semana ${semanaDestino} ya tiene el máximo de ${MAX_DIAS_POR_SEMANA} días.` };
  }
  if (error.message.includes("SEMANA_INEXISTENTE")) return { error: "Esa semana ya no existe." };
  if (error.message.includes("DIA_INEXISTENTE")) return { error: "Ese día ya no existe." };
  return { error: "No se pudo mover el día." };
}

type MediaRow = { id: string; tipo: "imagen" | "youtube"; valor: string; orden: number };

/** `ejercicio_media.valor` es la URL directa para YouTube, y una key de Storage para imágenes. */
function resolverUrlMedia(m: MediaRow): string {
  return m.tipo === "imagen"
    ? (supabaseAdmin?.storage.from("ejercicio-media").getPublicUrl(m.valor).data.publicUrl ?? "")
    : m.valor;
}

function mapearMedia(filas: MediaRow[] | null): MediaEjercicio[] {
  return (filas ?? [])
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((m) => ({ id: m.id, tipo: m.tipo, url: resolverUrlMedia(m) }));
}

/**
 * Adjunta la media a una lista de ejercicios ya resuelta (para las listas
 * cortas que salen de un RPC con columnas fijas, sin el embed de
 * `ejercicio_media` disponible). Una sola query filtrada por esos ids, no
 * por cada ejercicio.
 */
async function adjuntarMedia(
  base: {
    id: string;
    nombre: string;
    categoria: string | null;
    favorito: boolean;
    comentario_default: string | null;
  }[],
): Promise<Ejercicio[]> {
  const sinMedia = (e: (typeof base)[number]): Ejercicio => ({
    id: e.id,
    nombre: e.nombre,
    categoria: e.categoria,
    favorito: e.favorito,
    comentarioDefault: e.comentario_default,
    media: [],
  });

  if (!supabaseAdmin || base.length === 0) return base.map(sinMedia);

  const data = avisar("adjuntarMedia", await supabaseAdmin
    .from("ejercicio_media")
    .select("id, ejercicio_id, tipo, valor, orden")
    .in(
      "ejercicio_id",
      base.map((e) => e.id),
    )
    .order("orden", { ascending: true }));

  const porEjercicio = new Map<string, MediaRow[]>();
  for (const m of (data ?? []) as (MediaRow & { ejercicio_id: string })[]) {
    const lista = porEjercicio.get(m.ejercicio_id) ?? [];
    lista.push(m);
    porEjercicio.set(m.ejercicio_id, lista);
  }

  return base.map((e) => ({ ...sinMedia(e), media: mapearMedia(porEjercicio.get(e.id) ?? null) }));
}

export const DIAS_AVISO_VENCIMIENTO = 7;

/** "vencido" si ya pasó, "proximo" si vence dentro de 7 días, "activo" si le queda margen, "sin-periodo" si no tiene fecha de fin. */
export function calcularEstadoPeriodo(periodoFin: string | null, hoy = hoyArgentina()): EstadoPeriodo {
  if (!periodoFin) return "sin-periodo";
  const hoyISO = fechaISO(hoy);
  if (periodoFin < hoyISO) return "vencido";
  const limiteAviso = new Date(hoy);
  limiteAviso.setDate(limiteAviso.getDate() + DIAS_AVISO_VENCIMIENTO);
  const limiteISO = fechaISO(limiteAviso);
  return periodoFin <= limiteISO ? "proximo" : "activo";
}

export async function listarAlumnos(): Promise<AlumnoResumen[]> {
  if (!supabaseAdmin) return [];
  const data = avisar("listarAlumnos", await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin, entrenamientos_por_semana, cantidad_semanas, mensaje_periodo, es_prueba, es_control, solo_antropometria, owner_admin_id, ultima_conexion")
    .order("nombre"));
  return (data ?? []).map((a) => ({
    id: a.id,
    nombre: a.nombre,
    email: a.es_control ? "" : a.email,
    activo: a.activo,
    periodoInicio: a.periodo_inicio,
    periodoFin: a.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(a.periodo_fin),
    entrenamientosPorSemana: a.entrenamientos_por_semana,
    cantidadSemanas: a.cantidad_semanas,
    mensajePeriodo: a.mensaje_periodo,
    esPrueba: a.es_prueba,
    esControl: a.es_control,
    soloAntropometria: a.solo_antropometria,
    ultimaConexion: a.ultima_conexion,
    responsableId: a.owner_admin_id,
  }));
}

/**
 * El último `created_at` de cada alumno, para la columna "última actividad" del
 * panel. Sirve para detectar al que dejó de entrenar sin entrar a su ficha.
 *
 * DEUDA CONOCIDA: esto trae *todas* las filas de `sesiones` y se queda con la
 * primera de cada alumno, porque el cliente de Supabase no expone `GROUP BY`.
 * Con la escala actual (decenas de alumnos) no se nota. Si el historial crece,
 * moverlo a un RPC que haga `select alumno_id, max(created_at) group by
 * alumno_id`. Se dejó así a propósito para no sumarle una migración a un cambio
 * que es de UI — ver el spec 2026-08-12-panel-alumnos-desktop-design.md.
 */
export async function listarUltimaActividad(): Promise<Record<string, string>> {
  if (!supabaseAdmin) return {};

  const data = avisar("listarUltimaActividad", await supabaseAdmin
    .from("sesiones")
    .select("alumno_id, created_at")
    .order("created_at", { ascending: false }));

  const ultima: Record<string, string> = {};
  for (const fila of data ?? []) {
    // Vienen ordenadas de más nueva a más vieja: la primera de cada alumno ya
    // es la última que cargó.
    if (fila.alumno_id && !ultima[fila.alumno_id]) ultima[fila.alumno_id] = fila.created_at;
  }

  // Además de entrenar cuenta abrir la app (`alumnos.ultima_conexion`): se
  // queda con lo más reciente de las dos cosas.
  const conexiones = avisar("listarUltimaActividad.conexiones", await supabaseAdmin
    .from("alumnos")
    .select("id, ultima_conexion")
    .not("ultima_conexion", "is", null));
  for (const fila of conexiones ?? []) {
    const actual = ultima[fila.id];
    if (fila.ultima_conexion && (!actual || new Date(fila.ultima_conexion) > new Date(actual))) {
      ultima[fila.id] = fila.ultima_conexion;
    }
  }
  return ultima;
}

export async function obtenerAlumnoPorId(id: string): Promise<AlumnoResumen | null> {
  if (!supabaseAdmin) return null;
  const data = avisar("obtenerAlumnoPorId", await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin, entrenamientos_por_semana, cantidad_semanas, mensaje_periodo, es_prueba, es_control, solo_antropometria, owner_admin_id, ultima_conexion")
    .eq("id", id)
    .maybeSingle());
  if (!data) return null;
  return {
    id: data.id,
    nombre: data.nombre,
    email: data.es_control ? "" : data.email,
    activo: data.activo,
    periodoInicio: data.periodo_inicio,
    periodoFin: data.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(data.periodo_fin),
    entrenamientosPorSemana: data.entrenamientos_por_semana,
    cantidadSemanas: data.cantidad_semanas,
    mensajePeriodo: data.mensaje_periodo,
    esPrueba: data.es_prueba,
    esControl: data.es_control,
    soloAntropometria: data.solo_antropometria,
    ultimaConexion: data.ultima_conexion,
    responsableId: data.owner_admin_id,
  };
}

/** Cambia el admin responsable del alumno. Las cuotas ya creadas quedan con quien eran; las nuevas van al responsable nuevo. */
export async function cambiarResponsableAlumno(
  id: string,
  responsableId: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { error } = await supabaseAdmin.from("alumnos").update({ owner_admin_id: responsableId }).eq("id", id);
  if (error) return { error: "No se pudo cambiar el responsable." };
  return { ok: true };
}

export async function actualizarAlumno(
  id: string,
  nombre: string,
  email: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: actual, error: errorLectura } = await supabaseAdmin
    .from("alumnos")
    .select("es_control")
    .eq("id", id)
    .maybeSingle();
  if (errorLectura) return { error: "No se pudo actualizar el alumno." };
  if (!actual) return { error: "No se encontró el alumno." };

  // Al de control solo se le cambia el nombre: su correo de relleno no se toca
  // (ni se reemplaza por uno real, que le daría un acceso que no tiene).
  if (actual.es_control) {
    const { error } = await supabaseAdmin.from("alumnos").update({ nombre }).eq("id", id);
    if (error) return { error: "No se pudo actualizar el alumno." };
    await supabaseAdmin.auth.admin.updateUserById(id, { user_metadata: { nombre, es_control: true } });
    return { ok: true };
  }
  if (!email) return { error: "El email no puede estar vacío." };

  const { error: errorPerfil } = await supabaseAdmin.from("alumnos").update({ nombre, email }).eq("id", id);
  if (errorPerfil) {
    return {
      error: errorPerfil.code === "23505" ? "Ya hay un alumno con ese email." : "No se pudo actualizar el alumno.",
    };
  }

  const { error: errorAuth } = await supabaseAdmin.auth.admin.updateUserById(id, {
    email,
    user_metadata: { nombre },
  });
  if (errorAuth) return { error: "El perfil se guardó, pero no se pudo actualizar el email de acceso." };

  return { ok: true };
}

export async function cambiarEstadoAlumno(id: string, activo: boolean): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("alumnos").update({ activo }).eq("id", id);
  if (error) return { error: "No se pudo actualizar el estado del alumno." };

  return { ok: true };
}

/**
 * Elimina al alumno y, en cascada, toda su rutina/historial. No se puede deshacer.
 *
 * La cascada de la base no llega a Storage: las fotos de progreso, los PDFs de
 * antropometría y la foto de perfil se juntan ANTES de borrar (después las filas
 * que los nombran ya no existen) y se borran recién cuando el borrado salió.
 * Videos y audios de la conversación no hace falta: el cron diario borra los
 * que ningún mensaje referencia. Las cuotas de Finanzas quedan, con
 * `alumno_id` en null y el nombre guardado en `alumno_nombre`.
 */
export async function eliminarAlumnoPermanente(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const [fotos, pdfs, alumno] = await Promise.all([
    supabaseAdmin.from("progreso_fotos").select("storage_path").eq("alumno_id", id),
    supabaseAdmin.from("antropometria_resultados").select("storage_path").eq("alumno_id", id),
    supabaseAdmin.from("alumnos").select("foto_perfil_path").eq("id", id).maybeSingle(),
  ]);
  const error = fotos.error ?? pdfs.error ?? alumno.error;
  if (error) {
    console.error("[eliminar alumno] leer archivos:", error.message);
    return { error: "No se pudo eliminar al alumno." };
  }

  const { error: errorBorrado } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (errorBorrado) {
    console.error("[eliminar alumno]", errorBorrado.message);
    return { error: "No se pudo eliminar al alumno." };
  }

  const archivos: [string, string[]][] = [
    [BUCKET_PROGRESO, (fotos.data ?? []).map((f) => f.storage_path)],
    [BUCKET_ANTROPOMETRIA, (pdfs.data ?? []).map((p) => p.storage_path)],
    [BUCKET_FOTOS_PERFIL, alumno.data?.foto_perfil_path ? [alumno.data.foto_perfil_path] : []],
  ];
  // El alumno ya no existe: si algún archivo no se puede borrar se avisa en el
  // log, pero no se le devuelve error al profe por algo que ya no puede rehacer.
  await Promise.all(
    archivos
      .filter(([, rutas]) => rutas.length > 0)
      .map(async ([bucket, rutas]) => {
        const { error: errorStorage } = await supabaseAdmin!.storage.from(bucket).remove(rutas);
        if (errorStorage) console.error(`[eliminar alumno] storage ${bucket}:`, errorStorage.message);
      }),
  );

  return { ok: true };
}

type EjercicioRowConMedia = {
  id: string;
  nombre: string;
  categoria: string | null;
  favorito: boolean;
  created_at?: string;
  comentario_default: string | null;
  ejercicio_media: MediaRow[] | null;
};

export async function listarEjercicios(): Promise<EjercicioCatalogo[]> {
  if (!supabaseAdmin) return [];
  // PostgREST corta en 1000 filas por pedido: hay que ir pidiendo por páginas
  // o los ejercicios del final del orden desaparecen del buscador.
  // Las páginas se piden de a tandas en paralelo (no una detrás de otra): con
  // ~1300 ejercicios eran dos idas y vueltas seguidas en cada carga.
  const PAGINA = 1000;
  const EN_PARALELO = 3;
  const cliente = supabaseAdmin;
  const pedirPagina = async (desde: number) =>
    avisar("listarEjercicios", await cliente
      .from("ejercicios")
      .select("id, nombre, categoria, favorito, created_at, comentario_default, ejercicio_media(id, tipo, valor, orden)")
      .order("categoria", { nullsFirst: false })
      .order("nombre")
      .order("id")
      .range(desde, desde + PAGINA - 1)) as EjercicioRowConMedia[] | null;
  const data: EjercicioRowConMedia[] = [];
  for (let tanda = 0; ; tanda += EN_PARALELO) {
    const paginas = await Promise.all(
      Array.from({ length: EN_PARALELO }, (_, i) => pedirPagina((tanda + i) * PAGINA)),
    );
    let completa = true;
    for (const pagina of paginas) {
      data.push(...(pagina ?? []));
      if (!pagina || pagina.length < PAGINA) {
        completa = false;
        break;
      }
    }
    if (!completa) break;
  }
  return data.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    favorito: r.favorito,
    creadoEn: r.created_at ?? "",
    comentarioDefault: r.comentario_default,
    media: mapearMedia(r.ejercicio_media),
  }));
}

/**
 * Un ejercicio suelto con la misma forma que devuelve `listarEjercicios`. Se
 * usa después de crear uno desde el constructor, para sumarlo al catálogo que
 * ya está en pantalla sin volver a bajar las ~1000 filas. Lee la fila recién
 * escrita (y no arma el objeto a mano) porque `categoria` la completa un
 * trigger a partir de `categoria_id`.
 */
export async function obtenerEjercicioPorId(id: string): Promise<EjercicioCatalogo | null> {
  if (!supabaseAdmin) return null;
  const data = avisar("obtenerEjercicioPorId", await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito, created_at, comentario_default, ejercicio_media(id, tipo, valor, orden)")
    .eq("id", id)
    .maybeSingle());
  if (!data) return null;
  const r = data as EjercicioRowConMedia;
  return {
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    favorito: r.favorito,
    creadoEn: r.created_at ?? "",
    comentarioDefault: r.comentario_default,
    media: mapearMedia(r.ejercicio_media),
  };
}

const LIMITE_SUGERENCIAS = 15;

/** Últimos ejercicios usados por el profesor en cualquier planificación (sin duplicados). */
export async function listarEjerciciosRecientes(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const data = avisar("listarEjerciciosRecientes", await supabaseAdmin.rpc("ejercicios_recientes", { p_limit: limite }));
  return adjuntarMedia(data ?? []);
}

/** Ejercicios ordenados por cantidad de veces que fueron agregados a una planificación (contador incremental). */
export async function listarEjerciciosMasUtilizados(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const data = avisar("listarEjerciciosMasUtilizados", await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito, comentario_default, ejercicio_media(id, tipo, valor, orden)")
    .gt("veces_usado", 0)
    .order("veces_usado", { ascending: false })
    .limit(limite));
  return ((data ?? []) as EjercicioRowConMedia[]).map((r) => ({
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    favorito: r.favorito,
    comentarioDefault: r.comentario_default,
    media: mapearMedia(r.ejercicio_media),
  }));
}

/** Ejercicios que un alumno puntual ya entrenó, ordenados por última vez asignado. */
export async function listarEjerciciosEntrenadosAlumno(
  alumnoId: string,
  limite = LIMITE_SUGERENCIAS,
): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const data = avisar("listarEjerciciosEntrenadosAlumno", await supabaseAdmin.rpc("ejercicios_entrenados_alumno", {
    p_alumno_id: alumnoId,
    p_limit: limite,
  }));
  return adjuntarMedia(data ?? []);
}

const SEMANAS_CONSULTA_USO = 12;
const LIMITE_FILAS_USO = 3000;

/**
 * ejercicioId → fecha ("AAAA-MM-DD") del último uso de ese alumno, mirando sus
 * rutinas (`rutina_ejercicios.created_at`) y lo que registró en sesiones
 * (`sesiones.created_at`) en las últimas 12 semanas. Son dos consultas por
 * alumno, no una por ejercicio, con sólo las columnas necesarias y tope de
 * filas. Es ayuda visual: si falla, devuelve un mapa vacío.
 */
export async function obtenerUltimoUsoEjerciciosAlumno(alumnoId: string): Promise<Record<string, string>> {
  if (!supabaseAdmin) return {};
  const hoy = hoyArgentina();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - SEMANAS_CONSULTA_USO * 7).toISOString();

  const [rutina, sesiones] = await Promise.all([
    supabaseAdmin
      .from("rutina_ejercicios")
      .select("ejercicio_id, created_at")
      .eq("alumno_id", alumnoId)
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(LIMITE_FILAS_USO),
    supabaseAdmin
      .from("sesiones")
      .select("created_at, sesion_ejercicios(ejercicio_id)")
      .eq("alumno_id", alumnoId)
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(LIMITE_FILAS_USO),
  ]);

  const filas: FilaUso[] = [];
  for (const r of (avisar("obtenerUltimoUsoEjerciciosAlumno:rutina", rutina) ?? []) as {
    ejercicio_id: string;
    created_at: string;
  }[]) {
    filas.push({ ejercicioId: r.ejercicio_id, fecha: fechaISODesdeTimestamp(r.created_at) });
  }
  for (const s of (avisar("obtenerUltimoUsoEjerciciosAlumno:sesiones", sesiones) ?? []) as {
    created_at: string;
    sesion_ejercicios: { ejercicio_id: string }[] | null;
  }[]) {
    const fecha = fechaISODesdeTimestamp(s.created_at);
    for (const se of s.sesion_ejercicios ?? []) filas.push({ ejercicioId: se.ejercicio_id, fecha });
  }
  return ultimoUsoPorEjercicio(filas);
}

/** Plan de un alumno (bloques con sus ejercicios) agrupado por día (`dia_id`). */
export async function obtenerRutinaAlumno(alumnoId: string): Promise<Record<string, BloquePlanificado[]>> {
  return (await leerRutinaAlumno(alumnoId)) ?? {};
}

/**
 * Como `obtenerRutinaAlumno`, pero distingue "no tiene rutina" (mapa vacío)
 * de "no se pudo leer" (null). Lo usa pegar una semana: con un mapa vacío por
 * error pegaría los días sin ejercicios y diría que salió bien.
 */
async function leerRutinaAlumno(
  alumnoId: string,
  /** Sólo la rutina de estos días. Sin esto, la de todos (también los archivados). */
  diaIds?: string[],
): Promise<Record<string, BloquePlanificado[]> | null> {
  if (!supabaseAdmin) return null;

  const consulta = supabaseAdmin
    .from("rutina_bloques")
    .select(
      "id, dia_id, nombre, orden, modalidad, duracion_segundos, vueltas, rutina_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, seguido_con_anterior, descanso_segundos, progresion_semanal, bajadas, ejercicio_id, ejercicios(nombre))",
    )
    .eq("alumno_id", alumnoId)
    .order("orden", { ascending: true })
    .order("orden", { referencedTable: "rutina_ejercicios", ascending: true });
  const respuesta = await (diaIds ? consulta.in("dia_id", diaIds) : consulta);
  if (respuesta.error) {
    console.error(`[rutina-admin:obtenerRutinaAlumno] ${respuesta.error.message}`);
    return null;
  }
  const data = respuesta.data;

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    por_lado: boolean;
    tipo_medida: TipoMedida;
    unidad_tiempo: UnidadTiempo;
    sin_peso: boolean;
    al_fallo: boolean;
    agrupado_con_anterior: boolean;
    seguido_con_anterior?: boolean | null;
    descanso_segundos: number | null;
    progresion_semanal: number | null;
    bajadas: string | null;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };

  const porDia: Record<string, BloquePlanificado[]> = {};
  for (const row of data ?? []) {
    const r = row as {
      id: string;
      dia_id: string;
      nombre: string;
      orden: number;
      modalidad: Modalidad;
      duracion_segundos: number | null;
      vueltas: number | null;
      rutina_ejercicios: EjercicioRow[] | null;
    };

    const ejercicios: EjercicioPlanificado[] = (r.rutina_ejercicios ?? [])
      .map((re) => {
        const ejercicio = Array.isArray(re.ejercicios) ? re.ejercicios[0] : re.ejercicios;
        return {
          id: re.id,
          ejercicioId: re.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: re.series,
          repeticiones: re.repeticiones,
          orden: re.orden,
          observaciones: re.observaciones,
          porLado: re.por_lado,
          tipoMedida: re.tipo_medida,
          unidadTiempo: re.unidad_tiempo,
          sinPeso: re.sin_peso,
          alFallo: re.al_fallo,
          agrupadoConAnterior: re.agrupado_con_anterior,
          seguidoConAnterior: re.seguido_con_anterior ?? false,
          descansoSegundos: re.descanso_segundos ?? null,
          progresionSemanal: re.progresion_semanal ?? 0,
          bajadas: re.bajadas ?? null,
          media: [], // el calendario de admin no necesita mostrar fotos/videos acá
        };
      })
      .sort((a, b) => a.orden - b.orden);

    (porDia[r.dia_id] ??= []).push({
      id: r.id,
      nombre: r.nombre,
      orden: r.orden,
      modalidad: r.modalidad ?? "normal",
      duracionSegundos: r.duracion_segundos,
      vueltas: r.vueltas,
      ejercicios,
    });
  }
  return porDia;
}

/**
 * Lo que el alumno efectivamente registró (peso/reps/RPE/comentario por
 * ejercicio y serie, más el comentario del día), para todos los días,
 * agrupado por `dia_id`. Es el equivalente admin de las sesiones que
 * `getPlanAlumno` (lib/rutinas.ts) trae para el propio alumno, con
 * `supabaseAdmin` en vez del cliente con RLS. Se usa en el modo "control"
 * del panel de admin, para ver el rendimiento sin entrar a editar.
 */
export async function obtenerSesionesAlumno(alumnoId: string): Promise<Record<string, SesionRegistrada>> {
  if (!supabaseAdmin) return {};

  const data = avisar("obtenerSesionesAlumno", await supabaseAdmin
    .from("sesiones")
    .select(
      `dia_id, comentario, duracion_segundos, created_at, sesion_ejercicios(ejercicio_id, rutina_ejercicio_id, rpe, comentario, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, ejercicios(nombre), sesion_series(${COLUMNAS_SESION_SERIES})), sesion_bloques(${COLUMNAS_SESION_BLOQUES})`,
    )
    .eq("alumno_id", alumnoId)
    // De la más vieja a la más nueva: el orden que necesitan los récords.
    .order("created_at", { ascending: true }));

  type Row = {
    dia_id: string;
    comentario: string | null;
    duracion_segundos: number | null;
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      unidad_tiempo: UnidadTiempo;
      sin_peso: boolean;
      al_fallo: boolean;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: FilaSesionSerie[] | null;
    }[];
    sesion_bloques: FilaSesionBloque[] | null;
  };

  const porDia: Record<string, SesionRegistrada> = {};
  for (const row of (data ?? []) as Row[]) {
    porDia[row.dia_id] = {
      fecha: fechaISODesdeTimestamp(row.created_at),
      comentario: row.comentario,
      duracionSegundos: row.duracion_segundos,
      ejercicios: (row.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
          series: seriesDeFilas(se.sesion_series),
        };
      }),
      bloques: (row.sesion_bloques ?? []).map(mapearSesionBloque).sort((a, b) => a.orden - b.orden),
      records: [],
    };
  }

  const records = recordsPorSesion(
    Object.entries(porDia).map(([clave, sesion]) => ({ clave, ejercicios: sesion.ejercicios })),
  );
  for (const [clave, ids] of records) porDia[clave].records = [...ids];

  return porDia;
}

export type EjercicioBorradorPayload = {
  id: string | null;
  ejercicioId: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  /** true si va alternado con el ejercicio anterior del bloque. El RPC lo fuerza a false si es el primero. */
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  /**
   * Descanso entre series (null = el de siempre). Ausente = no se manda la
   * clave y el RPC conserva lo guardado: es lo que pasa con un bundle viejo.
   */
  descansoSegundos?: number | null;
  /** Repeticiones que suma por semana al copiarse hacia adelante. Ausente = el RPC conserva lo guardado. */
  progresionSemanal?: number;
  /** Drop set: reps por bajada ("8-6-10"), null = no es. Ausente = el RPC conserva lo guardado. */
  bajadas?: string | null;
};

export type BloqueBorradorPayload = {
  id: string | null;
  nombre: string;
  /** Modalidad del bloque y sus parámetros (ver lib/bloques-cronometrados.ts). El RPC los valida otra vez. */
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: EjercicioBorradorPayload[];
};

/**
 * Guarda el día completo en una sola transacción, POR DIFERENCIA.
 *
 * No se puede borrar y recrear: `sesion_ejercicios.rutina_ejercicio_id`
 * referencia estas filas con ON DELETE SET NULL, así que borrarlas dejaría en
 * NULL el vínculo de cada entrenamiento ya registrado con la prescripción que
 * lo originó — sin error, sin constraint violada, en silencio. Los pesos
 * sobreviven pero se cae la comparación planificado/hecho.
 *
 * La diferencia (update de lo existente conservando el id, insert de lo nuevo,
 * delete de lo sobrante al final) vive en el RPC `guardar_rutina_dia`: el
 * cliente JS de Supabase no puede abrir una transacción multi-statement, así
 * que la atomicidad tiene que estar del lado de Postgres. El RPC rechaza el
 * guardado si el día ya tiene una sesión (ya fue completado).
 */
export async function guardarRutinaDia(
  alumnoId: string,
  diaId: string,
  bloques: BloqueBorradorPayload[],
): Promise<{ bloques: BloquePlanificado[] } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.rpc("guardar_rutina_dia", {
    p_alumno_id: alumnoId,
    p_dia_id: diaId,
    p_bloques: bloques,
  });

  if (error) {
    // Los `raise exception` del RPC llegan acá como message; son mensajes
    // pensados para mostrar (validaciones de series/repeticiones, pertenencia).
    return { error: error.message || "No se pudo guardar la rutina." };
  }

  type BloqueRpc = {
    id: string;
    nombre: string;
    orden: number;
    modalidad: Modalidad;
    duracionSegundos: number | null;
    vueltas: number | null;
    ejercicios: {
      id: string;
      ejercicioId: string;
      nombre: string;
      series: number;
      repeticiones: string;
      orden: number;
      observaciones: string | null;
      porLado: boolean;
      tipoMedida: TipoMedida;
      unidadTiempo: UnidadTiempo;
      sinPeso: boolean;
      alFallo: boolean;
      agrupadoConAnterior: boolean;
      /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
      seguidoConAnterior?: boolean;
      descansoSegundos: number | null;
      progresionSemanal?: number | null;
      bajadas?: string | null;
    }[];
  };

  const bloquesFrescos: BloquePlanificado[] = ((data ?? []) as BloqueRpc[]).map((b) => ({
    id: b.id,
    nombre: b.nombre,
    orden: b.orden,
    modalidad: b.modalidad ?? "normal",
    duracionSegundos: b.duracionSegundos,
    vueltas: b.vueltas,
    ejercicios: (b.ejercicios ?? []).map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      nombre: e.nombre,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: e.orden,
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo: e.alFallo,
      agrupadoConAnterior: e.agrupadoConAnterior,
      seguidoConAnterior: e.seguidoConAnterior ?? false,
      descansoSegundos: e.descansoSegundos,
      progresionSemanal: e.progresionSemanal ?? 0,
      bajadas: e.bajadas ?? null,
      media: [],
    })),
  }));

  return { bloques: bloquesFrescos };
}

/**
 * La rutina guardada de un día, lista para volver a guardarse como contenido
 * nuevo en otro día (ids en null: el RPC los crea). La usan duplicar un día y
 * pegar una semana.
 *
 * `semanasAdelante` es la distancia entre la semana de origen y la de destino:
 * los ejercicios con progresión semanal avanzan esa cantidad de pasos. La
 * marca viaja con la copia, así que copiar de nuevo desde ahí sigue sumando.
 */
export function bloquesAPayload(bloques: BloquePlanificado[], semanasAdelante = 0): BloqueBorradorPayload[] {
  return bloques.map((b) => ({
    id: null,
    nombre: b.nombre,
    modalidad: b.modalidad,
    duracionSegundos: b.duracionSegundos,
    vueltas: b.vueltas,
    ejercicios: b.ejercicios.map((e) => ({
      id: null,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: aplicaProgresionSemanal({
        tipoMedida: e.tipoMedida,
        alFallo: e.alFallo,
        cronometrado: esCronometrada(b.modalidad),
        bajadas: e.bajadas,
      })
        ? conProgresionSemanal(e.repeticiones, e.progresionSemanal ?? 0, semanasAdelante)
        : e.repeticiones,
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo: e.alFallo,
      agrupadoConAnterior: e.agrupadoConAnterior,
      seguidoConAnterior: e.seguidoConAnterior ?? false,
      descansoSegundos: e.descansoSegundos,
      progresionSemanal: e.progresionSemanal ?? 0,
      bajadas: e.bajadas,
    })),
  }));
}

/**
 * Duplica la rutina ya guardada de un día del alumno a otras semanas.
 *
 * "Agregar semana" crea esa semana con un Día 1 vacío (así aparece en el
 * navegador semana → día): si cada semana destino ya tiene ese Día 1 sin
 * tocar (sin bloques, no completado), la duplicación lo RELLENA en vez de
 * crear un Día 2 al lado — evita el desfasaje de terminar con un Día 1
 * vacío y la rutina real en el Día 2. Si la semana destino no tiene ningún
 * día vacío disponible (ya tiene contenido, o el único día está
 * completado), se crea un día nuevo en el próximo número libre, como antes.
 * Nunca se sobreescribe un día con contenido propio o ya completado.
 *
 * Los ejercicios con progresión semanal avanzan según cuántas semanas hay
 * entre el día de origen y cada destino (hacia atrás se copian sin cambios).
 */
export async function duplicarRutinaDia(
  alumnoId: string,
  diaIdOrigen: string,
  numerosSemanaDestino: number[],
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (numerosSemanaDestino.length === 0) return { error: "Elegí al menos una semana." };

  const [rutina, diasAlumno] = await Promise.all([obtenerRutinaAlumno(alumnoId), listarDiasAlumno(alumnoId)]);
  const bloquesOrigen = rutina[diaIdOrigen] ?? [];
  if (bloquesOrigen.length === 0) return { error: "Ese día no tiene ninguna rutina cargada para duplicar." };

  const semanaOrigen = diasAlumno.find((d) => d.id === diaIdOrigen)?.numeroSemana ?? null;

  for (const numeroSemana of numerosSemanaDestino) {
    const semanasAdelante = semanaOrigen === null ? 0 : Math.max(0, numeroSemana - semanaOrigen);
    const payload = bloquesAPayload(bloquesOrigen, semanasAdelante);
    const diaVacio = diasAlumno.find(
      (d) => d.numeroSemana === numeroSemana && !d.completado && (rutina[d.id]?.length ?? 0) === 0,
    );

    let diaDestinoId: string;
    if (diaVacio) {
      diaDestinoId = diaVacio.id;
    } else {
      const nuevoDia = await crearDia(alumnoId, numeroSemana, null, null);
      if ("error" in nuevoDia) return { error: `No se pudo duplicar a la semana ${numeroSemana}: ${nuevoDia.error}` };
      diaDestinoId = nuevoDia.id;
    }

    const resultado = await guardarRutinaDia(alumnoId, diaDestinoId, payload);
    if ("error" in resultado) return { error: `No se pudo duplicar a la semana ${numeroSemana}: ${resultado.error}` };
  }

  return { ok: true };
}

/**
 * Pega una semana entera (sus días, con nombre y rutina) en otra semana, del
 * mismo alumno o de otro. Lo copiado son los ids de los días de origen: así
 * sirve también para una semana de un período archivado.
 *
 * El destino es una semana vacía que ya existe o, con `numeroSemanaDestino`
 * null, una semana nueva al final. Nunca se pega encima de días existentes.
 * Los días pegados arrancan pendientes: lo que el alumno registró no viaja.
 */
export async function pegarSemana(params: {
  alumnoOrigenId: string;
  diaIdsOrigen: string[];
  alumnoDestinoId: string;
  numeroSemanaDestino: number | null;
}): Promise<{ numeroSemana: number } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (params.diaIdsOrigen.length === 0) return { error: "La semana copiada no tiene días." };
  if (params.diaIdsOrigen.length > MAX_DIAS_POR_SEMANA) return { error: "La semana copiada tiene demasiados días." };

  const respuestaOrigen = await supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_dia, numero_semana, periodo_archivado_id, nombre")
    .eq("alumno_id", params.alumnoOrigenId)
    .in("id", params.diaIdsOrigen)
    .order("numero_dia", { ascending: true });
  if (respuestaOrigen.error) {
    console.error(`[rutina-admin:pegarSemana] ${respuestaOrigen.error.message}`);
    return { error: "No se pudo leer la semana copiada." };
  }
  const diasOrigen = (respuestaOrigen.data ?? []) as {
    id: string;
    numero_dia: number;
    numero_semana: number;
    periodo_archivado_id: string | null;
    nombre: string | null;
  }[];
  if (diasOrigen.length === 0) return { error: "La semana copiada ya no existe. Copiala de nuevo." };
  // Si borraron o movieron un día desde que se copió, pegar "lo que quede" sería engañoso.
  if (diasOrigen.length !== new Set(params.diaIdsOrigen).size) {
    return { error: "La semana copiada cambió desde que la copiaste. Copiala de nuevo." };
  }
  // Se lee antes de crear nada: si falla, no queda ninguna semana a medio pegar.
  const rutina = await leerRutinaAlumno(params.alumnoOrigenId);
  if (rutina === null) return { error: "No se pudo leer la rutina de la semana copiada. Probá de nuevo." };

  let numeroSemana: number;
  let semanaCreada = false;
  if (params.numeroSemanaDestino === null) {
    const nueva = await crearSemana(params.alumnoDestinoId);
    if ("error" in nueva) return nueva;
    numeroSemana = nueva.numeroSemana;
    semanaCreada = true;
  } else {
    numeroSemana = params.numeroSemanaDestino;
    const conteo = await supabaseAdmin
      .from("entrenamiento_dias")
      .select("*", { count: "exact", head: true })
      .eq("alumno_id", params.alumnoDestinoId)
      .eq("numero_semana", numeroSemana)
      .is("periodo_archivado_id", null);
    if (conteo.error) {
      console.error(`[rutina-admin:pegarSemana] ${conteo.error.message}`);
      return { error: "No se pudo verificar la semana de destino." };
    }
    if ((conteo.count ?? 0) > 0) return { error: `La Semana ${numeroSemana} ya tiene días: pegala en una vacía o en una nueva.` };
  }

  // Todo o nada: si un día falla, se deshace lo pegado (los días creados y la
  // semana, si era nueva) para que la semana quede como estaba y se pueda reintentar.
  const creados: string[] = [];
  async function deshacer(motivo: string): Promise<{ error: string }> {
    const cliente = supabaseAdmin;
    if (cliente && creados.length > 0) {
      const { error } = await cliente.from("entrenamiento_dias").delete().in("id", creados);
      if (error) {
        console.error(`[rutina-admin:pegarSemana/deshacer] ${error.message}`);
        return { error: `No se pudo pegar la semana (${motivo}) y quedaron días a medio pegar en la Semana ${numeroSemana}: borralos y probá de nuevo.` };
      }
    }
    if (semanaCreada) await eliminarSemana(params.alumnoDestinoId, numeroSemana);
    return { error: `No se pudo pegar la semana: ${motivo}` };
  }

  // La progresión semanal sólo tiene sentido dentro de la misma planificación:
  // mismo alumno y período vigente. A otro alumno, o desde un período
  // archivado, el número de semana de origen no dice nada sobre el de destino.
  const mismaPlanificacion =
    params.alumnoOrigenId === params.alumnoDestinoId && diasOrigen.every((d) => d.periodo_archivado_id === null);
  const semanasAdelante = mismaPlanificacion ? Math.max(0, numeroSemana - diasOrigen[0].numero_semana) : 0;

  for (const [indice, diaOrigen] of diasOrigen.entries()) {
    const nuevoDia = await crearDia(params.alumnoDestinoId, numeroSemana, indice + 1, diaOrigen.nombre);
    if ("error" in nuevoDia) return deshacer(nuevoDia.error);
    creados.push(nuevoDia.id);
    const bloques = rutina[diaOrigen.id] ?? [];
    if (bloques.length === 0) continue;
    const guardado = await guardarRutinaDia(params.alumnoDestinoId, nuevoDia.id, bloquesAPayload(bloques, semanasAdelante));
    if ("error" in guardado) return deshacer(guardado.error);
  }

  return { numeroSemana };
}

/** Un día de la rutina de un período, listo para copiarse a otro. */
export type DiaParaCopiar = {
  numeroSemana: number;
  numeroDia: number;
  nombre: string | null;
  bloques: BloquePlanificado[];
};

/**
 * La rutina entera del período vigente, con sus semanas y sus días. Se lee
 * ANTES de archivarlo: si falla (null), no hay que empezar la renovación.
 */
export async function leerRutinaDelPeriodo(alumnoId: string): Promise<DiaParaCopiar[] | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .select("id, numero_semana, numero_dia, nombre")
    .eq("alumno_id", alumnoId)
    .is("periodo_archivado_id", null)
    .order("numero_semana", { ascending: true })
    .order("numero_dia", { ascending: true });
  if (error) {
    console.error(`[rutina-admin:leerRutinaDelPeriodo] ${error.message}`);
    return null;
  }
  const dias = (data ?? []) as { id: string; numero_semana: number; numero_dia: number; nombre: string | null }[];
  if (dias.length === 0) return [];
  const rutina = await leerRutinaAlumno(alumnoId, dias.map((d) => d.id));
  if (rutina === null) return null;
  return dias.map((d) => ({
    numeroSemana: d.numero_semana,
    numeroDia: d.numero_dia,
    nombre: d.nombre,
    bloques: rutina[d.id] ?? [],
  }));
}

/** Cuántos días se guardan a la vez al repetir una rutina. */
const DIAS_EN_PARALELO = 5;

/**
 * Repite en el período nuevo (que tiene que estar vacío) la rutina que tenía el
 * anterior: mismas semanas, mismos días, mismos ejercicios. Las semanas que no
 * entran en el período nuevo no se copian. Los días arrancan pendientes: lo que
 * el alumno registró queda en el historial.
 *
 * Devuelve cuántos días quedaron sin su rutina, para avisarlo: el período ya
 * está creado y un día que falla no tiene que frenar a los demás.
 */
export async function repetirRutina(
  alumnoId: string,
  dias: DiaParaCopiar[],
  cantidadSemanas: number,
): Promise<{ copiados: number; fallidos: number } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const entran = dias.filter((d) => d.numeroSemana <= cantidadSemanas);
  if (entran.length === 0) return { copiados: 0, fallidos: 0 };

  // Todos los días en un solo insert: o se crean todos o ninguno.
  const { data, error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .insert(
      entran.map((d) => ({
        alumno_id: alumnoId,
        numero_semana: d.numeroSemana,
        numero_dia: d.numeroDia,
        nombre: d.nombre,
      })),
    )
    .select("id, numero_semana, numero_dia");
  if (error || !data) {
    if (error) console.error(`[rutina-admin:repetirRutina] ${error.message}`);
    return { error: "No se pudieron crear los días." };
  }
  const idDe = new Map(
    (data as { id: string; numero_semana: number; numero_dia: number }[]).map((d) => [`${d.numero_semana}-${d.numero_dia}`, d.id]),
  );

  const conRutina = entran.filter((d) => d.bloques.length > 0);
  let fallidos = 0;
  for (let i = 0; i < conRutina.length; i += DIAS_EN_PARALELO) {
    const resultados = await Promise.all(
      conRutina.slice(i, i + DIAS_EN_PARALELO).map(async (d) => {
        const diaId = idDe.get(`${d.numeroSemana}-${d.numeroDia}`);
        if (!diaId) return false;
        // Sin avanzar la progresión semanal: es la misma semana del mismo plan.
        const guardado = await guardarRutinaDia(alumnoId, diaId, bloquesAPayload(d.bloques));
        if ("error" in guardado) console.error(`[rutina-admin:repetirRutina] ${guardado.error}`);
        return !("error" in guardado);
      }),
    );
    fallidos += resultados.filter((ok) => !ok).length;
  }
  return { copiados: entran.length - fallidos, fallidos };
}

/**
 * Equivalente admin de `getHistorialEjercicios` (lib/rutinas.ts): los
 * récords reales del alumno (mejor peso por ejercicio, a partir de las
 * sesiones que registró desde su propia app), con `supabaseAdmin`.
 */
export async function obtenerHistorialEjerciciosAlumno(alumnoId: string): Promise<HistorialEjercicio[]> {
  if (!supabaseAdmin) return [];

  const data = avisar("obtenerHistorialEjerciciosAlumno", await supabaseAdmin
    .from("sesiones")
    .select(
      `created_at, sesion_ejercicios(ejercicio_id, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, ejercicios(nombre), sesion_series(${COLUMNAS_SESION_SERIES}))`,
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false }));

  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      unidad_tiempo: UnidadTiempo;
      sin_peso: boolean;
      al_fallo: boolean;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: FilaSesionSerie[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
    const fecha = fechaISODesdeTimestamp(row.created_at);
    for (const se of row.sesion_ejercicios ?? []) {
      const series = seriesDeFilas(se.sesion_series);
      if (series.length === 0) continue;

      const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
      const nombre = ejercicio?.nombre ?? "Ejercicio";
      const maxSerie = mejorPeso(series);

      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({
          fecha,
          series,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
        });
        if (maxSerie !== null) entrada.mejorPeso = Math.max(entrada.mejorPeso ?? 0, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{
          fecha,
          series,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
          unidadTiempo: se.unidad_tiempo,
          sinPeso: se.sin_peso,
          alFallo: se.al_fallo,
        }],
        });
      }
    }
  }

  return Array.from(porEjercicio.values());
}

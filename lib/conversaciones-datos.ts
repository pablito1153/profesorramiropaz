import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mapearConversacion,
  mapearMensaje,
  tieneSinLeer,
  type AnclaMensaje,
  type Conversacion,
  type FilaConversacion,
  type FilaMensaje,
  type LadoConversacion,
  type MensajeConversacion,
} from "./conversaciones";
import { BUCKET_VIDEOS, ErrorVideo, rutaVideo } from "./comprimir-video";
import { armarAvisosDelProfe, type AvisoProfe } from "./avisos-profe";

/*
 * Lecturas y escrituras de la "Conversación con el profe", compartidas entre
 * servidor y navegador. Siempre con un cliente con la SESIÓN de quien mira:
 * la RLS deja ver solo lo propio (el alumno, lo suyo; el admin, solo si es el
 * responsable actual) y solo lo vigente. Las escrituras son las dos funciones
 * de la base, que deciden quién es quién con auth.uid().
 */

const COLUMNAS_CONVERSACION =
  "id, alumno_id, dia_id, ultimo_mensaje_at, ultimo_del_alumno_at, ultimo_del_profe_at, leida_alumno_at, leida_profe_at";
const COLUMNAS_MENSAJE =
  "id, conversacion_id, alumno_id, dia_id, autor, autor_admin_id, texto, created_at, rutina_ejercicio_id, rutina_bloque_id, ejercicio_id_ancla, peso_sugerido, video_path";

/** La conversación vigente de un día (o null si no hay) con sus mensajes en orden. */
export async function consultarConversacionDelDia(
  supabase: SupabaseClient,
  diaId: string,
): Promise<{ conversacion: Conversacion | null; mensajes: MensajeConversacion[] }> {
  const { data: fila, error } = await supabase
    .from("conversaciones")
    .select(COLUMNAS_CONVERSACION)
    .eq("dia_id", diaId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la conversación: ${error.message}`);
  if (!fila) return { conversacion: null, mensajes: [] };

  const { data: filas, error: errorMensajes } = await supabase
    .from("conversacion_mensajes")
    .select(COLUMNAS_MENSAJE)
    .eq("conversacion_id", fila.id)
    .order("created_at", { ascending: true });
  if (errorMensajes) throw new Error(`No se pudieron cargar los mensajes: ${errorMensajes.message}`);

  return {
    conversacion: mapearConversacion(fila as FilaConversacion),
    mensajes: ((filas ?? []) as FilaMensaje[]).map(mapearMensaje).filter((m): m is MensajeConversacion => m !== null),
  };
}

/**
 * Los pesos que el profe sugirió al alumno en TODAS sus conversaciones vigentes
 * (la RLS deja afuera lo vencido), con las fechas de las sesiones del alumno
 * que registraron cada ejercicio del catálogo desde el mensaje más viejo. Con
 * eso `pesoSugeridoVigente` decide qué sugerencia sigue valiendo.
 */
export async function consultarSugerenciasDePeso(
  supabase: SupabaseClient,
  alumnoId: string,
): Promise<{ mensajes: MensajeConversacion[]; sesionesPorEjercicio: Record<string, string[]> }> {
  const { data, error } = await supabase
    .from("conversacion_mensajes")
    .select(COLUMNAS_MENSAJE)
    .eq("alumno_id", alumnoId)
    .eq("autor", "profe")
    .not("peso_sugerido", "is", null)
    .not("ejercicio_id_ancla", "is", null);
  if (error) throw new Error(`No se pudieron cargar las sugerencias: ${error.message}`);
  const mensajes = ((data ?? []) as FilaMensaje[]).map(mapearMensaje).filter((m): m is MensajeConversacion => m !== null);
  const sesionesPorEjercicio: Record<string, string[]> = {};
  if (mensajes.length === 0) return { mensajes, sesionesPorEjercicio };

  const desde = mensajes.reduce((min, m) => (m.creadoEn < min ? m.creadoEn : min), mensajes[0].creadoEn);
  const { data: sesiones, error: errorSesiones } = await supabase
    .from("sesiones")
    .select("created_at, sesion_ejercicios(ejercicio_id)")
    .eq("alumno_id", alumnoId)
    .gte("created_at", desde);
  if (errorSesiones) throw new Error(`No se pudieron cargar las sesiones: ${errorSesiones.message}`);
  for (const sesion of (sesiones ?? []) as { created_at: string; sesion_ejercicios: { ejercicio_id: string }[] | null }[]) {
    for (const e of sesion.sesion_ejercicios ?? []) {
      (sesionesPorEjercicio[e.ejercicio_id] ??= []).push(sesion.created_at);
    }
  }
  return { mensajes, sesionesPorEjercicio };
}

/**
 * Las conversaciones vigentes de unos días (para "Sin responder" del profe).
 * La RLS deja afuera las vencidas y las de alumnos que ya no son del admin.
 * En tandas, para no armar una URL gigante.
 */
export async function consultarConversacionesDeDias(
  supabase: SupabaseClient,
  diaIds: string[],
): Promise<Conversacion[]> {
  const unicos = [...new Set(diaIds)];
  const resultado: Conversacion[] = [];
  for (let i = 0; i < unicos.length; i += 50) {
    const { data, error } = await supabase
      .from("conversaciones")
      .select(COLUMNAS_CONVERSACION)
      .in("dia_id", unicos.slice(i, i + 50));
    if (error) throw new Error(`No se pudieron cargar las conversaciones: ${error.message}`);
    resultado.push(...((data ?? []) as FilaConversacion[]).map(mapearConversacion));
  }
  return resultado;
}

/** Los días del alumno con algo del profe que todavía no leyó. */
export async function consultarDiasSinLeerAlumno(supabase: SupabaseClient, alumnoId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("conversaciones")
    .select(COLUMNAS_CONVERSACION)
    .eq("alumno_id", alumnoId);
  if (error) throw new Error(`No se pudieron cargar las conversaciones: ${error.message}`);
  return ((data ?? []) as FilaConversacion[])
    .map(mapearConversacion)
    .filter((c) => tieneSinLeer(c, "alumno"))
    .map((c) => c.diaId);
}

/**
 * Los avisos del Inicio: una entrada por conversación con algo del profe sin
 * leer, con "Semana X · Día Y" del día. Se puede llamar desde el servidor y
 * desde el navegador (con la sesión del alumno, la RLS deja ver solo lo suyo).
 */
export async function consultarAvisosDelProfe(supabase: SupabaseClient, alumnoId: string): Promise<AvisoProfe[]> {
  const { data, error } = await supabase
    .from("conversaciones")
    .select(COLUMNAS_CONVERSACION)
    .eq("alumno_id", alumnoId);
  if (error) throw new Error(`No se pudieron cargar las conversaciones: ${error.message}`);
  const sinLeer = ((data ?? []) as FilaConversacion[]).map(mapearConversacion).filter((c) => tieneSinLeer(c, "alumno"));
  if (sinLeer.length === 0) return [];

  const { data: dias, error: errorDias } = await supabase
    .from("entrenamiento_dias")
    .select("id, numero_semana, numero_dia")
    .in(
      "id",
      sinLeer.map((c) => c.diaId),
    );
  // Sin los días igual se avisa, con la etiqueta genérica.
  const lista = errorDias
    ? []
    : ((dias ?? []) as { id: string; numero_semana: number; numero_dia: number }[]).map((d) => ({
        id: d.id,
        numeroSemana: d.numero_semana,
        numeroDia: d.numero_dia,
      }));
  return armarAvisosDelProfe(sinLeer, lista);
}

/** Manda un mensaje. Si la base lo rechaza, el Error trae su código (ver `mensajeDeError`). */
export async function enviarMensaje(
  supabase: SupabaseClient,
  diaId: string,
  texto: string,
  como: LadoConversacion,
  ancla?: AnclaMensaje,
): Promise<MensajeConversacion> {
  const { data, error } = await supabase.rpc("enviar_mensaje_conversacion", {
    p_dia_id: diaId,
    p_texto: texto,
    p_como: como,
    p_rutina_ejercicio_id: ancla?.rutinaEjercicioId ?? null,
    p_rutina_bloque_id: ancla?.rutinaBloqueId ?? null,
    p_peso_sugerido: ancla?.pesoSugerido ?? null,
    p_video_path: ancla?.videoPath ?? null,
  });
  if (error) throw new Error(error.message);
  const mensaje = mapearMensaje(data as FilaMensaje);
  if (!mensaje) throw new Error("respuesta_invalida");
  return mensaje;
}

export async function marcarConversacionLeida(
  supabase: SupabaseClient,
  diaId: string,
  como: LadoConversacion,
): Promise<void> {
  const { error } = await supabase.rpc("marcar_conversacion_leida", { p_dia_id: diaId, p_como: como });
  if (error) throw new Error(error.message);
}

/**
 * Escucha los mensajes nuevos de las conversaciones de un alumno (la RLS hace
 * que solo lleguen si quien escucha es ese alumno o su responsable). Antes de
 * suscribirse le da a Realtime el token de la sesión: si no, se une como
 * `anon` y la base rechaza el filtro (ver la nota en useNotificaciones).
 * Devuelve la función para dejar de escuchar.
 */
export function suscribirMensajesDelAlumno(
  supabase: SupabaseClient,
  alumnoId: string,
  alLlegar: (mensaje: MensajeConversacion) => void,
): () => void {
  let terminado = false;
  let canal: ReturnType<SupabaseClient["channel"]> | null = null;

  void (async () => {
    try {
      await supabase.realtime.setAuth();
    } catch {
      return;
    }
    if (terminado) return;
    canal = supabase
      .channel(`conversaciones-${alumnoId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversacion_mensajes", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const mensaje = mapearMensaje(payload.new as FilaMensaje);
          if (mensaje) alLlegar(mensaje);
        },
      )
      .subscribe();
  })();

  return () => {
    terminado = true;
    if (canal) void supabase.removeChannel(canal);
  };
}

/** Cuánto vale el link de un video: lo justo para que cargue y se mire; no se guarda en ninguna caché. */
export const SEGUNDOS_LINK_VIDEO = 300;

/**
 * Sube el video ya comprimido a la carpeta del alumno y devuelve su ruta. Con
 * la sesión del alumno: la policy de Storage solo deja escribir en su carpeta
 * (y hasta 5 archivos sin enviar). Nunca pisa un archivo existente.
 */
export async function subirVideoConversacion(supabase: SupabaseClient, alumnoId: string, video: Blob): Promise<string> {
  const ruta = rutaVideo(alumnoId, crypto.randomUUID());
  const { error } = await supabase.storage
    .from(BUCKET_VIDEOS)
    .upload(ruta, video, { contentType: "video/mp4", upsert: false, cacheControl: "3600" });
  if (error) {
    const texto = `${error.message} ${(error as { statusCode?: string }).statusCode ?? ""}`.toLowerCase();
    // La policy rechaza al pasar el tope de subidas sin enviar: se avisa como cuota.
    if (texto.includes("row-level security") || texto.includes("403") || texto.includes("unauthorized")) {
      throw new ErrorVideo("cuota");
    }
    if (texto.includes("too large") || texto.includes("413") || texto.includes("size")) throw new ErrorVideo("tamano");
    throw new ErrorVideo("red");
  }
  return ruta;
}

/** Link firmado de corta vida para mirar un video (alumno dueño o su responsable, según la RLS de Storage). */
export async function urlFirmadaVideo(supabase: SupabaseClient, ruta: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET_VIDEOS).createSignedUrl(ruta, SEGUNDOS_LINK_VIDEO);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

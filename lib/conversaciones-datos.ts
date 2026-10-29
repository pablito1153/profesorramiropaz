import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CONVERSACIONES_POR_PAGINA,
  MENSAJES_POR_PAGINA,
  mapearBandeja,
  mapearConversacion,
  mapearEvento,
  mapearMensaje,
  type AnclaMensaje,
  type Conversacion,
  type EventoMensaje,
  type FilaBandeja,
  type FilaConversacion,
  type FilaMensajeVista,
  type ItemBandeja,
  type LadoConversacion,
  type MensajeConversacion,
  type SugerenciaPeso,
} from "./conversaciones";
import { BUCKET_VIDEOS, ErrorVideo, rutaVideo } from "./comprimir-video";
import { BUCKET_AUDIOS, ErrorAudio, rutaAudio, type AudioGrabado } from "./grabar-audio";

/*
 * Lecturas y escrituras de la "Conversación con el profe", compartidas entre
 * servidor y navegador. Siempre con un cliente con la SESIÓN de quien mira: las
 * funciones de la base deciden quién es quién con auth.uid() y la RLS deja ver
 * solo lo propio (el alumno, lo suyo; el admin, solo si es el responsable actual).
 */

const COLUMNAS_CONVERSACION =
  "id, alumno_id, ultimo_mensaje_at, ultimo_del_alumno_at, ultimo_del_profe_at, leida_alumno_at, leida_profe_at";

function mapearFilas(data: unknown): MensajeConversacion[] {
  return ((data ?? []) as FilaMensajeVista[]).map(mapearMensaje).filter((m): m is MensajeConversacion => m !== null);
}

/** Mensajes en orden cronológico: la última página, la anterior a un cursor, los de un día o unos ids puntuales. */
export async function listarMensajes(
  supabase: SupabaseClient,
  p: {
    alumnoId: string;
    como: LadoConversacion;
    antes?: { creadoEn: string; id: string };
    limite?: number;
    diaId?: string;
    ids?: string[];
  },
): Promise<MensajeConversacion[]> {
  const { data, error } = await supabase.rpc("conversacion_listar", {
    p_alumno_id: p.alumnoId,
    p_como: p.como,
    p_antes_at: p.antes?.creadoEn ?? null,
    p_antes_id: p.antes?.id ?? null,
    p_limite: p.limite ?? MENSAJES_POR_PAGINA,
    p_dia_id: p.diaId ?? null,
    p_ids: p.ids ?? null,
  });
  if (error) throw new Error(error.message);
  return mapearFilas(data);
}

export type EnvioMensaje = AnclaMensaje & {
  /** Lo genera el navegador (crypto.randomUUID): un reintento con el mismo id no duplica. */
  id: string;
  alumnoId: string;
  como: LadoConversacion;
  texto: string;
};

/** Manda un mensaje. Si la base lo rechaza, el Error trae su código (ver `mensajeDeError`). */
export async function enviarMensaje(supabase: SupabaseClient, envio: EnvioMensaje): Promise<MensajeConversacion> {
  const { data, error } = await supabase.rpc("conversacion_enviar", {
    p_id: envio.id,
    p_alumno_id: envio.alumnoId,
    p_como: envio.como,
    p_texto: envio.texto,
    p_dia_id: envio.diaId ?? null,
    p_rutina_ejercicio_id: envio.rutinaEjercicioId ?? null,
    p_rutina_bloque_id: envio.rutinaBloqueId ?? null,
    p_peso_sugerido: envio.pesoSugerido ?? null,
    p_video_path: envio.videoPath ?? null,
    p_responde_a_id: envio.respondeAId ?? null,
    // Solo si hay audio: así un mensaje común no depende de la versión nueva de la función.
    ...(envio.audioPath ? { p_audio_path: envio.audioPath, p_audio_segundos: envio.audioSegundos ?? null } : {}),
  });
  if (error) throw new Error(error.message);
  const [mensaje] = mapearFilas(data);
  if (!mensaje) throw new Error("respuesta_invalida");
  return mensaje;
}

/** Corrige el texto de un mensaje propio (hasta 15 minutos después). Si la base lo rechaza, el Error trae su código. */
export async function editarMensaje(
  supabase: SupabaseClient,
  edicion: { id: string; alumnoId: string; como: LadoConversacion; texto: string },
): Promise<MensajeConversacion> {
  const { data, error } = await supabase.rpc("conversacion_editar", {
    p_id: edicion.id,
    p_alumno_id: edicion.alumnoId,
    p_como: edicion.como,
    p_texto: edicion.texto,
  });
  if (error) throw new Error(error.message);
  const [mensaje] = mapearFilas(data);
  if (!mensaje) throw new Error("no_editable");
  return mensaje;
}

export async function marcarLeida(supabase: SupabaseClient, alumnoId: string, como: LadoConversacion): Promise<void> {
  const { error } = await supabase.rpc("conversacion_marcar_leida", { p_alumno_id: alumnoId, p_como: como });
  if (error) throw new Error(error.message);
}

/** La cabecera de la conversación (lecturas y últimos de cada lado), o null si todavía no hay. */
export async function consultarConversacion(supabase: SupabaseClient, alumnoId: string): Promise<Conversacion | null> {
  const { data, error } = await supabase
    .from("conversaciones")
    .select(COLUMNAS_CONVERSACION)
    .eq("alumno_id", alumnoId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la conversación: ${error.message}`);
  return data ? mapearConversacion(data as FilaConversacion) : null;
}

/**
 * Cuántos mensajes del profe el alumno todavía no leyó (el número del sobre).
 * Mismo criterio que el `sin_leer` de la bandeja, del otro lado: lo importado no cuenta.
 */
export async function contarSinLeerDelProfe(
  supabase: SupabaseClient,
  alumnoId: string,
  leidaAlumnoAt: string | null,
): Promise<number> {
  let consulta = supabase
    .from("conversacion_mensajes")
    .select("id", { count: "exact", head: true })
    .eq("alumno_id", alumnoId)
    .eq("autor", "profe")
    .eq("importado", false);
  if (leidaAlumnoAt) consulta = consulta.gt("created_at", leidaAlumnoAt);
  const { count, error } = await consulta;
  if (error) throw new Error(`No se pudieron contar los mensajes sin leer: ${error.message}`);
  return count ?? 0;
}

/** Las conversaciones de unos alumnos (para "Sin responder"). En tandas, para no armar una URL gigante. */
export async function consultarConversacionesDeAlumnos(
  supabase: SupabaseClient,
  alumnoIds: string[],
): Promise<Conversacion[]> {
  const unicos = [...new Set(alumnoIds)];
  const resultado: Conversacion[] = [];
  for (let i = 0; i < unicos.length; i += 50) {
    const { data, error } = await supabase
      .from("conversaciones")
      .select(COLUMNAS_CONVERSACION)
      .in("alumno_id", unicos.slice(i, i + 50));
    if (error) throw new Error(`No se pudieron cargar las conversaciones: ${error.message}`);
    resultado.push(...((data ?? []) as FilaConversacion[]).map(mapearConversacion));
  }
  return resultado;
}

/** Una página de la bandeja del profe, por actividad reciente (`limite`: cuántas, hasta 100). */
export async function consultarBandeja(
  supabase: SupabaseClient,
  antes?: { ultimoMensajeAt: string; alumnoId: string },
  limite: number = CONVERSACIONES_POR_PAGINA,
): Promise<ItemBandeja[]> {
  const { data, error } = await supabase.rpc("conversaciones_bandeja", {
    p_limite: limite,
    p_antes_at: antes?.ultimoMensajeAt ?? null,
    p_antes_alumno_id: antes?.alumnoId ?? null,
  });
  if (error) throw new Error(error.message);
  return ((data ?? []) as FilaBandeja[]).map(mapearBandeja);
}

/**
 * Los pesos que el profe sugirió al alumno (en cualquier día), con las fechas
 * de las sesiones que registraron cada ejercicio desde la sugerencia más vieja.
 * Con eso `pesoSugeridoVigente` decide cuál sigue valiendo.
 */
export async function consultarSugerenciasDePeso(
  supabase: SupabaseClient,
  alumnoId: string,
): Promise<{ sugerencias: SugerenciaPeso[]; sesionesPorEjercicio: Record<string, string[]> }> {
  const { data, error } = await supabase
    .from("conversacion_mensajes")
    .select("autor, peso_sugerido, ejercicio_id_ancla, created_at")
    .eq("alumno_id", alumnoId)
    .eq("autor", "profe")
    .not("peso_sugerido", "is", null)
    .not("ejercicio_id_ancla", "is", null);
  if (error) throw new Error(`No se pudieron cargar las sugerencias: ${error.message}`);
  const sugerencias: SugerenciaPeso[] = (
    (data ?? []) as { autor: string; peso_sugerido: number | string; ejercicio_id_ancla: string; created_at: string }[]
  ).map((f) => ({
    autor: f.autor === "profe" ? "profe" : "alumno",
    pesoSugerido: Number(f.peso_sugerido),
    ejercicioIdAncla: f.ejercicio_id_ancla,
    creadoEn: f.created_at,
  }));
  const sesionesPorEjercicio: Record<string, string[]> = {};
  if (sugerencias.length === 0) return { sugerencias, sesionesPorEjercicio };

  const desde = sugerencias.reduce((min, m) => (m.creadoEn < min ? m.creadoEn : min), sugerencias[0].creadoEn);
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
  return { sugerencias, sesionesPorEjercicio };
}

/**
 * Un canal por alumno: los mensajes nuevos (INSERT), los que cambiaron
 * (UPDATE: una edición, o un comentario que se archivó) y los cambios de su
 * cabecera (lecturas, para el "visto"). La RLS hace que solo lleguen si quien
 * escucha es ese alumno o su responsable. Antes de suscribirse le da a
 * Realtime el token de la sesión: si no, se une como `anon` y la base rechaza
 * el filtro (ver la nota en useNotificaciones). `alConectar` corre cada vez que
 * la suscripción queda activa (también al reconectar): ahí conviene ponerse al día.
 */
export function suscribirConversacion(
  supabase: SupabaseClient,
  alumnoId: string,
  manejadores: {
    alInsertar?: (evento: EventoMensaje) => void;
    alCambiarMensaje?: (evento: EventoMensaje) => void;
    alActualizar?: (conversacion: Conversacion) => void;
    alConectar?: () => void;
  },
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
      .channel(`conversacion-${alumnoId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversacion_mensajes", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const evento = mapearEvento(payload.new);
          if (evento) manejadores.alInsertar?.(evento);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversacion_mensajes", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const evento = mapearEvento(payload.new);
          if (evento) manejadores.alCambiarMensaje?.(evento);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversaciones", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const fila = payload.new as FilaConversacion | undefined;
          if (fila?.id) manejadores.alActualizar?.(mapearConversacion(fila));
        },
      )
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") manejadores.alConectar?.();
      });
  })();

  return () => {
    terminado = true;
    if (canal) void supabase.removeChannel(canal);
  };
}

/**
 * La bandeja del profe: cualquier cambio en las conversaciones de sus alumnos
 * (la RLS deja pasar solo esas). Sin filtro de columna porque Realtime filtra
 * por una sola y el responsable no está en la tabla. Un solo canal.
 */
export function suscribirBandeja(supabase: SupabaseClient, alCambiar: () => void): () => void {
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
      .channel(`bandeja-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversaciones" }, () => alCambiar())
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") alCambiar();
      });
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

/**
 * Sube un audio a la carpeta del alumno (lo mande él o su profe: la policy de
 * Storage deja a los dos) y devuelve su ruta. Nunca pisa un archivo existente.
 */
export async function subirAudioConversacion(supabase: SupabaseClient, alumnoId: string, audio: AudioGrabado): Promise<string> {
  const ruta = rutaAudio(alumnoId, crypto.randomUUID(), audio.formato.extension);
  const { error } = await supabase.storage
    .from(BUCKET_AUDIOS)
    .upload(ruta, audio.blob, { contentType: audio.formato.tipo, upsert: false, cacheControl: "3600" });
  if (error) {
    const texto = `${error.message} ${(error as { statusCode?: string }).statusCode ?? ""}`.toLowerCase();
    if (texto.includes("row-level security") || texto.includes("403") || texto.includes("unauthorized")) {
      throw new ErrorAudio("cuota");
    }
    if (texto.includes("too large") || texto.includes("413") || texto.includes("size")) throw new ErrorAudio("tamano");
    throw new ErrorAudio("red");
  }
  return ruta;
}

/** Link firmado de corta vida para escuchar un audio (alumno dueño o su responsable, según la RLS de Storage). */
export async function urlFirmadaAudio(supabase: SupabaseClient, ruta: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET_AUDIOS).createSignedUrl(ruta, SEGUNDOS_LINK_VIDEO);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Link firmado de corta vida para mirar un video (alumno dueño o su responsable, según la RLS de Storage). */
export async function urlFirmadaVideo(supabase: SupabaseClient, ruta: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET_VIDEOS).createSignedUrl(ruta, SEGUNDOS_LINK_VIDEO);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

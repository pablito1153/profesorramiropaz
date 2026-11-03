/**
 * Conversación con el profe: UNA conversación permanente por alumno con su
 * profesor responsable. Los comentarios que el alumno deja al terminar un
 * entrenamiento entran como renglones con su origen (el texto sigue viviendo
 * en la sesión). Las reglas viven en la base (conversacion_enviar,
 * conversacion_listar, conversacion_marcar_leida, conversaciones_bandeja y la
 * RLS); acá están los tipos, los mapeos y los textos de error. Ver
 * docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md.
 */

/** Mismo tope que el CHECK de `conversacion_mensajes` para los mensajes directos. */
export const LARGO_MAXIMO_MENSAJE = 1000;
/** Mismo número que el ritmo de `conversacion_enviar` (solo el alumno, solo mensajes directos). */
export const SEGUNDOS_ENTRE_MENSAJES = 15;
/** Mismo plazo que `conversacion_editar`: después el mensaje queda como está. */
export const MINUTOS_PARA_EDITAR = 15;
/** Cuánto vive el archivo de un video: después el mensaje queda con "Video no disponible". */
export const DIAS_DE_VIDEO = 15;
/** Cuántos mensajes trae cada página del historial. */
export const MENSAJES_POR_PAGINA = 40;
/** Cuántas conversaciones trae cada página de la bandeja del profe. */
export const CONVERSACIONES_POR_PAGINA = 30;

/** Desde qué lado se mira o se escribe. Lo declara la vista; la base verifica que corresponda. */
export type LadoConversacion = "alumno" | "profe";

/** Qué es cada renglón: un mensaje directo o un comentario del entrenamiento. */
export type OrigenMensaje = "mensaje" | "comentario_general" | "comentario_ejercicio" | "comentario_bloque";

const ORIGENES: readonly string[] = ["mensaje", "comentario_general", "comentario_ejercicio", "comentario_bloque"];

export type MensajeConversacion = {
  id: string;
  alumnoId: string;
  autor: LadoConversacion;
  /** Qué admin escribió un mensaje del profe (para su foto); null en los del alumno o en los viejos. */
  autorAdminId?: string | null;
  origen: OrigenMensaje;
  /** Null en un comentario cuya fuente ya no está (solo por una falla) o en un mensaje que es solo video o peso. */
  texto: string | null;
  /** Comentario de un entrenamiento que se reabrió: el texto quedó congelado. */
  archivado: boolean;
  /** Comentario anterior a la conversación única: sin hora de escritura confiable y nunca "sin leer". */
  importado: boolean;
  creadoEn: string;
  diaId: string | null;
  dia: { numeroSemana: number; numeroDia: number; nombre: string | null } | null;
  rutinaEjercicioId: string | null;
  rutinaBloqueId: string | null;
  /** El ejercicio del catálogo: sobrevive si el profe saca el ejercicio de la rutina. */
  ejercicioIdAncla: string | null;
  /** Nombre del ejercicio o bloque al que se refiere, si hay. */
  nombreAncla: string | null;
  /** Solo lo pone el profe, anclado a un ejercicio. Una referencia: el alumno carga lo que quiera. */
  pesoSugerido: number | null;
  /** Ruta en el bucket privado, solo mientras el archivo vive (15 días). */
  videoPath: string | null;
  /** Tenía video y el archivo ya se borró: "Video no disponible". */
  videoVencido: boolean;
  /** Audio grabado por cualquiera de los dos lados: ruta en el bucket privado, solo mientras vive (15 días). */
  audioPath: string | null;
  /** Lo que dura el audio, aunque el archivo ya no esté (para el optimista y el "Audio no disponible"). */
  audioSegundos: number | null;
  audioVencido: boolean;
  respondeA: { id: string; autor: LadoConversacion | null; texto: string | null } | null;
  /** Cuándo se corrigió el texto por última vez (la marca "editado"), o null. */
  editadoEn: string | null;
  /** Solo en el navegador: el envío optimista mientras viaja o si falló. */
  estadoEnvio?: "enviando" | "error";
};

/** Una fila de `conversacion_listar` / `conversacion_enviar` (tipo `conversacion_mensaje_vista`). */
export type FilaMensajeVista = {
  id: string;
  alumno_id: string;
  autor: string;
  autor_admin_id: string | null;
  origen: string;
  texto: string | null;
  archivado: boolean | null;
  importado: boolean | null;
  created_at: string;
  dia_id: string | null;
  numero_semana: number | null;
  numero_dia: number | null;
  nombre_dia: string | null;
  rutina_ejercicio_id: string | null;
  rutina_bloque_id: string | null;
  ejercicio_id_ancla: string | null;
  nombre_ancla: string | null;
  /** numeric: PostgREST lo puede devolver como número o como texto. */
  peso_sugerido: number | string | null;
  video_path: string | null;
  video_vencido: boolean | null;
  responde_a_id: string | null;
  responde_a_autor: string | null;
  responde_a_texto: string | null;
  /** Falta en las filas de antes de la migración de mensajes editables. */
  editado_at?: string | null;
  /** Faltan en las filas de antes de la migración de audios. */
  audio_path?: string | null;
  audio_vencido?: boolean | null;
  audio_segundos?: number | null;
};

function esLado(valor: unknown): valor is LadoConversacion {
  return valor === "alumno" || valor === "profe";
}

function esOrigen(valor: unknown): valor is OrigenMensaje {
  return typeof valor === "string" && ORIGENES.includes(valor);
}

function numeroONull(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

export function mapearMensaje(fila: FilaMensajeVista): MensajeConversacion | null {
  if (!fila || !esLado(fila.autor) || !esOrigen(fila.origen)) return null;
  const semana = numeroONull(fila.numero_semana);
  const dia = numeroONull(fila.numero_dia);
  return {
    id: fila.id,
    alumnoId: fila.alumno_id,
    autor: fila.autor,
    autorAdminId: fila.autor_admin_id ?? null,
    origen: fila.origen,
    texto: fila.texto ?? null,
    archivado: Boolean(fila.archivado),
    importado: Boolean(fila.importado),
    creadoEn: fila.created_at,
    diaId: fila.dia_id ?? null,
    dia: semana !== null && dia !== null ? { numeroSemana: semana, numeroDia: dia, nombre: fila.nombre_dia ?? null } : null,
    rutinaEjercicioId: fila.rutina_ejercicio_id ?? null,
    rutinaBloqueId: fila.rutina_bloque_id ?? null,
    ejercicioIdAncla: fila.ejercicio_id_ancla ?? null,
    nombreAncla: fila.nombre_ancla ?? null,
    pesoSugerido: numeroONull(fila.peso_sugerido),
    videoPath: fila.video_path ?? null,
    videoVencido: Boolean(fila.video_vencido),
    audioPath: fila.audio_path ?? null,
    audioSegundos: numeroONull(fila.audio_segundos),
    audioVencido: Boolean(fila.audio_vencido),
    respondeA: fila.responde_a_id
      ? { id: fila.responde_a_id, autor: esLado(fila.responde_a_autor) ? fila.responde_a_autor : null, texto: fila.responde_a_texto ?? null }
      : null,
    editadoEn: fila.editado_at ?? null,
  };
}

/**
 * Lo que avisa Realtime de un INSERT en `conversacion_mensajes`. La fila cruda
 * no trae el texto de los comentarios (vive en la sesión): con esto solo se
 * decide qué pedir después por `conversacion_listar`.
 */
export type EventoMensaje = {
  id: string;
  alumnoId: string;
  autor: LadoConversacion;
  origen: OrigenMensaje;
  diaId: string | null;
  conPeso: boolean;
};

export function mapearEvento(fila: unknown): EventoMensaje | null {
  if (typeof fila !== "object" || fila === null) return null;
  const f = fila as Record<string, unknown>;
  if (typeof f.id !== "string" || typeof f.alumno_id !== "string" || !esLado(f.autor)) return null;
  return {
    id: f.id,
    alumnoId: f.alumno_id,
    autor: f.autor,
    // Una fila escrita por un cliente viejo puede no traer origen: es un mensaje.
    origen: esOrigen(f.origen) ? f.origen : "mensaje",
    diaId: typeof f.dia_id === "string" ? f.dia_id : null,
    conPeso: f.peso_sugerido !== null && f.peso_sugerido !== undefined,
  };
}

export type Conversacion = {
  id: string;
  alumnoId: string;
  ultimoMensajeAt: string;
  ultimoDelAlumnoAt: string | null;
  ultimoDelProfeAt: string | null;
  leidaAlumnoAt: string | null;
  leidaProfeAt: string | null;
};

export type FilaConversacion = {
  id: string;
  alumno_id: string;
  ultimo_mensaje_at: string;
  ultimo_del_alumno_at: string | null;
  ultimo_del_profe_at: string | null;
  leida_alumno_at: string | null;
  leida_profe_at: string | null;
};

export function mapearConversacion(fila: FilaConversacion): Conversacion {
  return {
    id: fila.id,
    alumnoId: fila.alumno_id,
    ultimoMensajeAt: fila.ultimo_mensaje_at,
    ultimoDelAlumnoAt: fila.ultimo_del_alumno_at,
    ultimoDelProfeAt: fila.ultimo_del_profe_at,
    leidaAlumnoAt: fila.leida_alumno_at,
    leidaProfeAt: fila.leida_profe_at,
  };
}

/** Si el otro lado escribió algo después de la última vez que `lado` la leyó. */
export function tieneSinLeer(conversacion: Conversacion, lado: LadoConversacion): boolean {
  const delOtro = lado === "alumno" ? conversacion.ultimoDelProfeAt : conversacion.ultimoDelAlumnoAt;
  const leida = lado === "alumno" ? conversacion.leidaAlumnoAt : conversacion.leidaProfeAt;
  if (!delOtro) return false;
  return !leida || new Date(delOtro).getTime() > new Date(leida).getTime();
}

/** El número del globito del sobre: "1"…"9" y, de ahí para arriba, "9+". */
export function etiquetaSinLeer(cantidad: number): string {
  return cantidad > 9 ? "9+" : String(Math.max(cantidad, 0));
}

/** Un renglón de la bandeja del profe. */
export type ItemBandeja = {
  alumnoId: string;
  nombre: string;
  ultimoMensajeAt: string;
  sinLeer: number;
  /** Hasta dónde leyó el alumno: el "visto" del último mensaje del profe. */
  leidaAlumnoAt: string | null;
  ultimo: MensajeConversacion | null;
};

export type FilaBandeja = {
  alumno_id: string;
  nombre: string;
  ultimo_mensaje_at: string;
  sin_leer: number | null;
  leida_alumno_at: string | null;
  ultimo: FilaMensajeVista | null;
};

export function mapearBandeja(fila: FilaBandeja): ItemBandeja {
  return {
    alumnoId: fila.alumno_id,
    nombre: fila.nombre,
    ultimoMensajeAt: fila.ultimo_mensaje_at,
    sinLeer: Number(fila.sin_leer ?? 0),
    leidaAlumnoAt: fila.leida_alumno_at,
    // Un último sin id viene de un `select v from …` sin filas: no hay mensaje.
    ultimo: fila.ultimo?.id ? mapearMensaje(fila.ultimo) : null,
  };
}

/** A qué se refiere un mensaje al enviarlo. Todo opcional; ejercicio y bloque son excluyentes y piden día. */
export type AnclaMensaje = {
  diaId?: string;
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  pesoSugerido?: number;
  videoPath?: string;
  /** Van juntos: la base pide la duración de todo audio. */
  audioPath?: string;
  audioSegundos?: number;
  respondeAId?: string;
};

/**
 * Si un mensaje tiene algo que mandar. El texto vacío solo vale si hay ficha,
 * peso sugerido, video o audio (misma regla que el CHECK y `conversacion_enviar`).
 */
export function mensajeTieneContenido(m: {
  texto: string;
  ficha?: string | null;
  pesoSugerido?: number | null;
  videoPath?: string | null;
  audioPath?: string | null;
}): boolean {
  if (m.texto.trim().length > 0) return true;
  return (
    Boolean(m.ficha) ||
    (m.pesoSugerido !== null && m.pesoSugerido !== undefined) ||
    Boolean(m.videoPath) ||
    Boolean(m.audioPath)
  );
}

/** Lo que hace falta de un mensaje del profe para saber si su peso sugerido sigue valiendo. */
export type SugerenciaPeso = Pick<MensajeConversacion, "autor" | "pesoSugerido" | "ejercicioIdAncla" | "creadoEn">;

/**
 * El peso que el profe sugirió para un ejercicio del catálogo, si todavía vale:
 * el de su último mensaje con peso para ese ejercicio, en cualquier día o
 * semana, mientras no haya una sesión posterior que ya registró el ejercicio.
 * `sesionesPosteriores` son las fechas (ISO) de esas sesiones.
 */
export function pesoSugeridoVigente(
  sugerencias: SugerenciaPeso[],
  ejercicioId: string,
  sesionesPosteriores: string[],
): number | null {
  if (!ejercicioId) return null;
  let ultimo: SugerenciaPeso | null = null;
  for (const m of sugerencias) {
    if (m.autor !== "profe" || m.pesoSugerido === null || m.ejercicioIdAncla !== ejercicioId) continue;
    if (!ultimo || m.creadoEn >= ultimo.creadoEn) ultimo = m;
  }
  if (!ultimo) return null;
  const desde = new Date(ultimo.creadoEn).getTime();
  if (sesionesPosteriores.some((fecha) => new Date(fecha).getTime() > desde)) return null;
  return ultimo.pesoSugerido;
}

/** ¿El mensaje está anclado a ese ejercicio o bloque? Sin ancla indicada, nunca. */
export function coincideConAncla(
  mensaje: Pick<MensajeConversacion, "rutinaEjercicioId" | "rutinaBloqueId">,
  ancla: { rutinaEjercicioId?: string; rutinaBloqueId?: string },
): boolean {
  if (ancla.rutinaEjercicioId) return mensaje.rutinaEjercicioId === ancla.rutinaEjercicioId;
  if (ancla.rutinaBloqueId) return mensaje.rutinaBloqueId === ancla.rutinaBloqueId;
  return false;
}

/** El último mensaje del profe anclado a un ejercicio o bloque, para el renglón "Rami: …". */
export function ultimoDelProfeAnclado(
  mensajes: MensajeConversacion[],
  ancla: { rutinaEjercicioId?: string; rutinaBloqueId?: string },
): MensajeConversacion | null {
  let ultimo: MensajeConversacion | null = null;
  for (const m of mensajes) {
    if (m.autor === "profe" && coincideConAncla(m, ancla) && (!ultimo || m.creadoEn >= ultimo.creadoEn)) ultimo = m;
  }
  return ultimo;
}

/**
 * Si quien mira puede corregir este mensaje: uno propio, directo, ya
 * confirmado y dentro de los 15 minutos (la base vuelve a verificar todo).
 */
export function puedeEditar(m: MensajeConversacion, lado: LadoConversacion, ahora: number): boolean {
  if (m.autor !== lado || m.origen !== "mensaje" || m.estadoEnvio) return false;
  return ahora - Date.parse(m.creadoEn) < MINUTOS_PARA_EDITAR * 60_000;
}

/** Los errores que levanta `conversacion_enviar`, en palabras del alumno o del profe. */
export function mensajeDeError(error: string): string {
  if (error.includes("ritmo_limitado")) return "Esperá unos segundos antes de mandar otro mensaje.";
  if (error.includes("fuera_de_periodo")) {
    return "Ese día ya no es de tu período actual. Escribile al profe sin elegir un ejercicio.";
  }
  if (error.includes("alumno_inactivo")) return "Tu cuenta está pausada: por ahora no podés mandar mensajes.";
  if (error.includes("no_es_responsable")) return "Solo el profe responsable del alumno puede escribir en esta conversación.";
  if (error.includes("texto_invalido")) return `El mensaje tiene que tener entre 1 y ${LARGO_MAXIMO_MENSAJE} caracteres.`;
  if (error.includes("ancla_invalida")) return "Ese ejercicio ya no está en este día.";
  if (error.includes("respuesta_invalida")) return "El mensaje que querías responder ya no está.";
  if (error.includes("cuota_videos")) {
    return `Ya tenés 3 videos enviados que el profe todavía puede ver. Se borran solos a los ${DIAS_DE_VIDEO} días.`;
  }
  if (error.includes("video_invalido")) return "No pudimos adjuntar ese video. Probá de nuevo con otro.";
  if (error.includes("cuota_audios")) {
    return `Ya mandaste muchos audios en estos días. Se borran solos a los ${DIAS_DE_VIDEO} días; mientras, escribile.`;
  }
  if (error.includes("audio_invalido")) return "No pudimos mandar ese audio. Probá grabarlo de nuevo.";
  if (error.includes("edicion_vencida")) return `Los mensajes se pueden editar hasta ${MINUTOS_PARA_EDITAR} minutos después de mandarlos.`;
  if (error.includes("no_editable")) return "Ese mensaje no se puede editar.";
  return "No se pudo mandar el mensaje. Probá de nuevo.";
}

const CODIGOS_DE_REGLA = [
  "ritmo_limitado",
  "fuera_de_periodo",
  "alumno_inactivo",
  "no_es_responsable",
  "no_autorizado",
  "texto_invalido",
  "ancla_invalida",
  "respuesta_invalida",
  "cuota_videos",
  "video_invalido",
  "cuota_audios",
  "audio_invalido",
  "peso_invalido",
  "id_invalido",
  "edicion_vencida",
  "no_editable",
];

/**
 * Si la base rechazó el mensaje por una regla (reintentarlo daría lo mismo):
 * el texto vuelve al compositor con el aviso. Si no, fue la red: el mensaje
 * queda en la lista con "Reintentar".
 */
export function esErrorDeRegla(error: string): boolean {
  return CODIGOS_DE_REGLA.some((codigo) => error.includes(codigo));
}

/** El prefijo de los avisos de sincronización de comentarios (triggers en Postgres y la app). */
export const PREFIJO_ERROR_SINCRONIZACION = "conversacion_sync_error";

/** Una línea de log de la sincronización, con el mismo prefijo que los avisos de la base. */
export function lineaDeLogSincronizacion(que: string, detalle: string): string {
  return `${PREFIJO_ERROR_SINCRONIZACION} ${que}: ${detalle}`;
}

/**
 * Quien mira ya no tiene acceso a esa conversación (por ejemplo, reasignaron
 * al alumno a otro profe): se deja de mostrar en vez de reintentar.
 */
export function esPerdidaDeAcceso(error: string): boolean {
  return error.includes("no_es_responsable") || error.includes("no_autorizado");
}

/**
 * Cuántas conversaciones pedir al refrescar la bandeja: todas las que ya se
 * ven (así la lista se reemplaza entera y desaparecen los alumnos que ya no
 * son de este profe), con el mínimo de una página y el tope de la base (100).
 */
export function cuantasConversacionesPedir(cargadas: number): number {
  return Math.min(Math.max(cargadas, CONVERSACIONES_POR_PAGINA), 100);
}

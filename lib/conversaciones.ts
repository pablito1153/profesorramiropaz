/**
 * Conversación con el profe: una conversación por día de entrenamiento entre
 * el alumno y su profesor responsable, que vence 15 días después del último
 * mensaje. Las reglas viven en la base (enviar_mensaje_conversacion,
 * marcar_conversacion_leida y la RLS); acá están los tipos y la lógica pura
 * que usan las dos vistas. Ver
 * docs/superpowers/specs/2026-10-05-conversacion-con-el-profe-design.md.
 */

/** Mismo tope que el CHECK de `conversacion_mensajes.texto`. */
export const LARGO_MAXIMO_MENSAJE = 1000;
/** Mismo número que el límite de `enviar_mensaje_conversacion` (solo para el alumno). */
export const SEGUNDOS_ENTRE_MENSAJES = 15;
/** Mismo plazo que la RLS y la limpieza de `pg_cron`. */
export const DIAS_DE_VIGENCIA = 15;

/** Desde qué lado se mira o se escribe. Lo declara la vista; la base verifica que corresponda. */
export type LadoConversacion = "alumno" | "profe";

export type MensajeConversacion = {
  id: string;
  diaId: string;
  autor: LadoConversacion;
  texto: string;
  creadoEn: string;
  /** Ancla: el ejercicio (o el bloque AMRAP/EMOM) del día al que se refiere. Null = del día en general, o el ejercicio se borró. */
  rutinaEjercicioId: string | null;
  rutinaBloqueId: string | null;
  /** El ejercicio del catálogo del ancla, fijado al escribir: sobrevive si el profe saca el ejercicio de la rutina. */
  ejercicioIdAncla: string | null;
  /** Solo lo pone el profe, anclado a un ejercicio. Una referencia: el alumno carga lo que quiera. */
  pesoSugerido: number | null;
  /** Ruta del video de técnica del alumno en el bucket privado (ver la parte E del spec). */
  videoPath: string | null;
};

/** A qué se ancla un mensaje al enviarlo. Todo opcional; ejercicio y bloque son excluyentes. */
export type AnclaMensaje = {
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  pesoSugerido?: number;
  videoPath?: string;
};

export type Conversacion = {
  id: string;
  diaId: string;
  ultimoMensajeAt: string;
  ultimoDelAlumnoAt: string | null;
  ultimoDelProfeAt: string | null;
  leidaAlumnoAt: string | null;
  leidaProfeAt: string | null;
};

export type FilaMensaje = {
  id: string;
  conversacion_id: string;
  alumno_id: string;
  dia_id: string;
  autor: string;
  autor_admin_id: string | null;
  texto: string;
  created_at: string;
  rutina_ejercicio_id: string | null;
  rutina_bloque_id: string | null;
  ejercicio_id_ancla: string | null;
  /** numeric(6,2): PostgREST lo puede devolver como número o como texto. */
  peso_sugerido: number | string | null;
  video_path: string | null;
};

export type FilaConversacion = {
  id: string;
  alumno_id: string;
  dia_id: string;
  ultimo_mensaje_at: string;
  ultimo_del_alumno_at: string | null;
  ultimo_del_profe_at: string | null;
  leida_alumno_at: string | null;
  leida_profe_at: string | null;
};

export function mapearMensaje(fila: FilaMensaje): MensajeConversacion | null {
  if (fila.autor !== "alumno" && fila.autor !== "profe") return null;
  const peso = fila.peso_sugerido === null || fila.peso_sugerido === undefined ? null : Number(fila.peso_sugerido);
  return {
    id: fila.id,
    diaId: fila.dia_id,
    autor: fila.autor,
    texto: fila.texto,
    creadoEn: fila.created_at,
    rutinaEjercicioId: fila.rutina_ejercicio_id ?? null,
    rutinaBloqueId: fila.rutina_bloque_id ?? null,
    ejercicioIdAncla: fila.ejercicio_id_ancla ?? null,
    pesoSugerido: peso !== null && Number.isFinite(peso) ? peso : null,
    videoPath: fila.video_path ?? null,
  };
}

/**
 * Si un mensaje tiene algo que mandar. El texto vacío solo vale si hay ficha,
 * peso sugerido o video (misma regla que el CHECK y `enviar_mensaje_conversacion`).
 */
export function mensajeTieneContenido(m: {
  texto: string;
  ficha?: string | null;
  pesoSugerido?: number | null;
  videoPath?: string | null;
}): boolean {
  if (m.texto.trim().length > 0) return true;
  return Boolean(m.ficha) || (m.pesoSugerido !== null && m.pesoSugerido !== undefined) || Boolean(m.videoPath);
}

/**
 * El peso que el profe sugirió para un ejercicio del catálogo, si todavía vale:
 * el del último mensaje del profe con peso cuyo `ejercicioIdAncla` coincide,
 * en cualquier día o semana, mientras no haya una sesión posterior a ese
 * mensaje que ya registró el ejercicio. `sesionesPosteriores` son las fechas
 * (ISO) de las sesiones del alumno que registraron ese ejercicio. El
 * vencimiento del hilo (15 días) ya lo aplica la RLS: lo vencido no llega en
 * `mensajes`, que tienen que ser los de TODAS las conversaciones vigentes.
 */
export function pesoSugeridoVigente(
  mensajes: MensajeConversacion[],
  ejercicioId: string,
  sesionesPosteriores: string[],
): number | null {
  if (!ejercicioId) return null;
  let ultimo: MensajeConversacion | null = null;
  for (const m of mensajes) {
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
  mensaje: MensajeConversacion,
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

export function mapearConversacion(fila: FilaConversacion): Conversacion {
  return {
    id: fila.id,
    diaId: fila.dia_id,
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

/** Suma un mensaje (el propio recién mandado o uno que llegó por Realtime) sin duplicar y en orden. */
export function agregarMensaje(lista: MensajeConversacion[], nuevo: MensajeConversacion): MensajeConversacion[] {
  if (lista.some((m) => m.id === nuevo.id)) return lista;
  return [...lista, nuevo].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

/** Los errores que levanta `enviar_mensaje_conversacion`, en palabras del alumno o del profe. */
export function mensajeDeError(error: string): string {
  if (error.includes("ritmo_limitado")) return "Esperá unos segundos antes de mandar otro mensaje.";
  if (error.includes("fuera_de_periodo")) return "Solo podés escribir sobre los días de tu período actual.";
  if (error.includes("no_es_responsable")) return "Solo el profe responsable del alumno puede escribir en esta conversación.";
  if (error.includes("texto_invalido")) return `El mensaje tiene que tener entre 1 y ${LARGO_MAXIMO_MENSAJE} caracteres.`;
  if (error.includes("ancla_invalida")) return "Ese ejercicio ya no está en este día.";
  if (error.includes("cuota_videos")) return "Ya tenés 3 videos enviados que el profe todavía puede ver. Se borran solos a los 15 días.";
  if (error.includes("video_invalido")) return "No pudimos adjuntar ese video. Probá de nuevo con otro.";
  return "No se pudo mandar el mensaje. Probá de nuevo.";
}

/**
 * Las conversaciones por día. `respondidosAca` son los días que el profe
 * contestó en esta pantalla (día -> ISO): se refleja como su último mensaje
 * sin esperar a recargar.
 */
export function mapearConversacionesPorDia(
  conversaciones: Conversacion[],
  respondidosAca: Record<string, string> = {},
): Record<string, Conversacion | undefined> {
  const porDia: Record<string, Conversacion | undefined> = {};
  for (const c of conversaciones) porDia[c.diaId] = c;
  for (const [diaId, cuando] of Object.entries(respondidosAca)) {
    const base = porDia[diaId];
    porDia[diaId] = {
      id: base?.id ?? diaId,
      diaId,
      ultimoMensajeAt: cuando,
      ultimoDelAlumnoAt: base?.ultimoDelAlumnoAt ?? null,
      ultimoDelProfeAt: cuando,
      leidaAlumnoAt: base?.leidaAlumnoAt ?? null,
      leidaProfeAt: base?.leidaProfeAt ?? null,
    };
  }
  return porDia;
}

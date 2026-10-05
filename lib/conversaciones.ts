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
  return { id: fila.id, diaId: fila.dia_id, autor: fila.autor, texto: fila.texto, creadoEn: fila.created_at };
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
  return "No se pudo mandar el mensaje. Probá de nuevo.";
}

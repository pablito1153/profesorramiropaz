import { fechaISODesdeTimestamp, horaArgentina } from "./fecha";
import type { Conversacion, LadoConversacion, MensajeConversacion } from "./conversaciones";

/*
 * Lógica pura de la vista de la conversación (los dos lados): cómo se unen
 * las páginas, dónde van los separadores y qué rótulos lleva cada mensaje.
 */

/** Orden cronológico como el de la base: fecha y, a igual fecha, id. */
export function compararMensajes(a: MensajeConversacion, b: MensajeConversacion): number {
  const diferencia = Date.parse(a.creadoEn) - Date.parse(b.creadoEn);
  if (diferencia !== 0) return diferencia;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Suma mensajes (una página, lo que avisó Realtime o el propio recién mandado)
 * sin duplicar: el que llega pisa al que estaba con el mismo id (así el del
 * servidor reemplaza al optimista) y la lista queda en orden.
 */
export function unirMensajes(actual: MensajeConversacion[], nuevos: MensajeConversacion[]): MensajeConversacion[] {
  const porId = new Map(actual.map((m) => [m.id, m]));
  for (const m of nuevos) porId.set(m.id, m);
  return [...porId.values()].sort(compararMensajes);
}

/**
 * Mensajes que cambiaron (una edición): pisan a los que estaban y las citas
 * que los muestran pasan al texto nuevo (con el mismo corte que la base).
 */
export function aplicarCambios(actual: MensajeConversacion[], cambiados: MensajeConversacion[]): MensajeConversacion[] {
  const porId = new Map(cambiados.map((m) => [m.id, m]));
  return unirMensajes(actual, cambiados).map((m) => {
    const citado = m.respondeA ? porId.get(m.respondeA.id) : undefined;
    if (!m.respondeA || !citado) return m;
    return { ...m, respondeA: { ...m.respondeA, texto: citado.texto?.slice(0, 200) ?? null } };
  });
}

export function quitarMensaje(lista: MensajeConversacion[], id: string): MensajeConversacion[] {
  return lista.filter((m) => m.id !== id);
}

/**
 * Une la última página (al volver a la pestaña o reconectarse) sin dejar un
 * hueco silencioso: si vino llena y no comparte ningún mensaje con lo cargado,
 * entre las dos hay mensajes que no se vieron. En ese caso se reemplaza lo
 * cargado por la página (conservando los envíos pendientes) y `recortada`
 * avisa que hay anteriores para cargar al subir.
 */
export function unirPagina(
  actual: MensajeConversacion[],
  pagina: MensajeConversacion[],
  tamanoPagina: number,
): { lista: MensajeConversacion[]; recortada: boolean } {
  const cargados = new Set(actual.filter((m) => !m.estadoEnvio).map((m) => m.id));
  const hayHueco = cargados.size > 0 && pagina.length >= tamanoPagina && !pagina.some((m) => cargados.has(m.id));
  if (!hayHueco) return { lista: unirMensajes(actual, pagina), recortada: false };
  return { lista: unirMensajes(actual.filter((m) => m.estadoEnvio), pagina), recortada: true };
}

/**
 * Suma lo que avisó Realtime. Si todavía hay páginas anteriores sin cargar, un
 * mensaje más viejo que lo cargado (un comentario que creó la reconciliación
 * con su fecha real) no se mete en el medio: aparece en su lugar al subir.
 */
export function unirSueltos(
  actual: MensajeConversacion[],
  nuevos: MensajeConversacion[],
  hayAnteriores: boolean,
): MensajeConversacion[] {
  const primero = actual.find((m) => !m.estadoEnvio);
  if (!hayAnteriores || !primero) return unirMensajes(actual, nuevos);
  return unirMensajes(
    actual,
    nuevos.filter((m) => compararMensajes(m, primero) >= 0),
  );
}

/** Si el mensaje ya llegó confirmado del servidor (por la respuesta o por Realtime). */
export function yaConfirmado(lista: MensajeConversacion[], id: string): boolean {
  return lista.some((m) => m.id === id && !m.estadoEnvio);
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Hoy", "Ayer", "lun 5 de oct." (y "de 2025" si es de otro año). Fechas "YYYY-MM-DD" de Argentina. */
export function etiquetaFecha(fecha: string, hoy: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split("-").map(Number);
  const dias = Math.round((Date.UTC(anioHoy, mesHoy - 1, diaHoy) - Date.UTC(anio, mes - 1, dia)) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const base = `${DIAS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()]} ${dia} de ${MESES[mes - 1]}.`;
  return anio === anioHoy ? base : `${base} de ${anio}`;
}

export type ItemChat =
  | { tipo: "fecha"; clave: string; etiqueta: string }
  | { tipo: "sin-leer"; clave: "sin-leer" }
  | { tipo: "mensaje"; clave: string; mensaje: MensajeConversacion };

/** La lista que se dibuja: un separador cada vez que cambia el día y "Mensajes sin leer" antes del primero nuevo. */
export function armarItems(
  mensajes: MensajeConversacion[],
  opciones: { hoy: string; primerSinLeerId?: string | null },
): ItemChat[] {
  const items: ItemChat[] = [];
  let fechaAnterior: string | null = null;
  for (const mensaje of mensajes) {
    const fecha = fechaISODesdeTimestamp(mensaje.creadoEn);
    if (fecha !== fechaAnterior) {
      items.push({ tipo: "fecha", clave: `fecha-${fecha}`, etiqueta: etiquetaFecha(fecha, opciones.hoy) });
      fechaAnterior = fecha;
    }
    if (opciones.primerSinLeerId && mensaje.id === opciones.primerSinLeerId) {
      items.push({ tipo: "sin-leer", clave: "sin-leer" });
    }
    items.push({ tipo: "mensaje", clave: mensaje.id, mensaje });
  }
  return items;
}

/** El primer mensaje del otro lado posterior a la última lectura de `lado` (lo importado no cuenta). */
export function primerSinLeer(
  mensajes: MensajeConversacion[],
  lado: LadoConversacion,
  leidaAt: string | null,
): string | null {
  const desde = leidaAt ? Date.parse(leidaAt) : -Infinity;
  for (const m of mensajes) {
    if (m.autor !== lado && !m.importado && !m.estadoEnvio && Date.parse(m.creadoEn) > desde) return m.id;
  }
  return null;
}

/**
 * El rótulo chico de arriba de la burbuja: "Press de banca · Sem 2 · Día 1",
 * "Entrenamiento del día · Sem 2 · Día 1", "Sobre Press de banca" (o "Sobre
 * Sem 2 · Día 1") para un mensaje directo con contexto, o null si no tiene.
 */
export function etiquetaOrigen(m: MensajeConversacion): string | null {
  if (m.origen === "mensaje") {
    if (m.nombreAncla) return `Sobre ${m.nombreAncla}`;
    return m.dia ? `Sobre Sem ${m.dia.numeroSemana} · Día ${m.dia.numeroDia}` : null;
  }
  const que =
    m.origen === "comentario_general"
      ? "Entrenamiento del día"
      : (m.nombreAncla ?? (m.origen === "comentario_bloque" ? "Bloque" : "Ejercicio"));
  return m.dia ? `${que} · Sem ${m.dia.numeroSemana} · Día ${m.dia.numeroDia}` : que;
}

/**
 * La hora del pie. Los comentarios se registran al finalizar el entrenamiento;
 * los históricos (anteriores a la conversación única) no tienen una hora de
 * escritura confiable, así que no se muestra ninguna.
 */
export function horaDelMensaje(m: MensajeConversacion): string {
  if (m.origen === "mensaje") return horaArgentina(m.creadoEn);
  if (m.importado) return "Al finalizar el entrenamiento";
  return `Al finalizar · ${horaArgentina(m.creadoEn)}`;
}

/** ¿El otro lado ya vio este mensaje propio? */
export function estaVisto(
  m: MensajeConversacion,
  conversacion: Conversacion | null,
  lado: LadoConversacion,
): boolean {
  if (!conversacion || m.autor !== lado || m.estadoEnvio) return false;
  const leida = lado === "alumno" ? conversacion.leidaProfeAt : conversacion.leidaAlumnoAt;
  return leida !== null && Date.parse(leida) >= Date.parse(m.creadoEn);
}

/** Una línea, sin espacios de más, cortada con "…". */
export function extracto(texto: string | null, largo = 120): string {
  const limpio = (texto ?? "").replace(/\s+/g, " ").trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
}

/** Lo que muestra la bandeja (y una cita) de un mensaje. */
export function resumenUltimo(m: MensajeConversacion | null): string {
  if (!m) return "";
  if (m.archivado) return "Comentario de un entrenamiento reabierto";
  if (m.texto) return extracto(m.texto);
  if (m.videoPath || m.videoVencido) return "Video";
  if (m.audioPath || m.audioVencido || m.audioSegundos !== null) return "Audio";
  if (m.pesoSugerido !== null) return `Peso sugerido: ${String(m.pesoSugerido).replace(".", ",")} kg`;
  return "Comentario no disponible";
}

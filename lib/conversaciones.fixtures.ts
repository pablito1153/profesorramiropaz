import type { FilaMensajeVista } from "./conversaciones";

/** Una fila de `conversacion_listar` con valores por defecto, para los tests. */
export function filaVista(cambios: Partial<FilaMensajeVista> = {}): FilaMensajeVista {
  return {
    id: "m1",
    alumno_id: "a1",
    autor: "alumno",
    autor_admin_id: null,
    origen: "mensaje",
    texto: "¿Va con barra?",
    archivado: false,
    importado: false,
    created_at: "2026-10-05T12:00:00+00:00",
    dia_id: null,
    numero_semana: null,
    numero_dia: null,
    nombre_dia: null,
    rutina_ejercicio_id: null,
    rutina_bloque_id: null,
    ejercicio_id_ancla: null,
    nombre_ancla: null,
    peso_sugerido: null,
    video_path: null,
    video_vencido: false,
    responde_a_id: null,
    responde_a_autor: null,
    responde_a_texto: null,
    ...cambios,
  };
}

import "server-only";
import { createClient } from "./supabase/server";
import { primero, type UnoOMuchos } from "./nutricion";
import type { EstadoMensaje, TipoMensaje } from "./mensajes-alumnos";

export type MensajeAlumno = {
  id: string;
  tipo: TipoMensaje;
  mensaje: string;
  estado: EstadoMensaje;
  versionApp: string | null;
  pantalla: string | null;
  dispositivo: string | null;
  /** Timestamp completo (ISO) de cuando lo envió el alumno. */
  creadoEn: string;
  alumno: { nombre: string; email: string } | null;
};

const SELECT_MENSAJE = `
  id, tipo, mensaje, estado, version_app, pantalla, dispositivo, created_at,
  alumno:alumnos(nombre, email)
`;

type FilaMensaje = {
  id: string;
  tipo: TipoMensaje;
  mensaje: string;
  estado: EstadoMensaje;
  version_app: string | null;
  pantalla: string | null;
  dispositivo: string | null;
  created_at: string;
  alumno: UnoOMuchos<{ nombre: string; email: string }>;
};

/** Tope de seguridad: la bandeja es chica (alumnos de un solo profe) y se filtra en el cliente. */
const MAXIMO_MENSAJES = 500;

/** Todos los mensajes, para la bandeja del admin — RLS solo devuelve filas si quien pide es admin. */
export async function listarMensajesAdmin(): Promise<MensajeAlumno[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("app_comentarios")
    .select(SELECT_MENSAJE)
    .order("created_at", { ascending: false })
    .limit(MAXIMO_MENSAJES);
  if (error) {
    console.error("[mensajes-alumnos] listar:", error.message);
    throw new Error("No se pudieron cargar los mensajes.");
  }

  return ((data ?? []) as unknown as FilaMensaje[]).map((fila) => {
    const alumno = primero(fila.alumno);
    return {
      id: fila.id,
      tipo: fila.tipo,
      mensaje: fila.mensaje,
      estado: fila.estado,
      versionApp: fila.version_app,
      pantalla: fila.pantalla,
      dispositivo: fila.dispositivo,
      creadoEn: fila.created_at,
      alumno: alumno ? { nombre: alumno.nombre, email: alumno.email } : null,
    };
  });
}

/** Cuántos mensajes están sin ver — para la tarjeta del Inicio del admin. */
export async function contarMensajesNuevos(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;

  const { count, error } = await supabase
    .from("app_comentarios")
    .select("id", { count: "exact", head: true })
    .eq("estado", "nuevo");
  if (error) return 0;
  return count ?? 0;
}

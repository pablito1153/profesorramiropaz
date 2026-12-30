import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { esCorreoDeControl } from "./alumnos-control";
import { crearAlumno } from "./alumnos";
import { esMail } from "./validacion-paciente";

export type ResultadoAccesoPaciente =
  /** Cuenta nueva: `password` es la clave temporal para pasarle. */
  | { ok: true; nueva: true; nombre: string; email: string; password: string }
  /** Ya era alumno: no se crea nada, el paciente queda vinculado a su cuenta. */
  | { ok: true; nueva: false; nombre: string; email: string }
  /** Ese mail es de un alumno: hay que confirmar que es la misma persona. */
  | { ok: false; yaEsAlumno: string }
  | { ok: false; error: string };

const NO_SE_PUDO = "No se pudo crear el acceso. Probá de nuevo.";

/**
 * Un paciente de antropometría que empieza a entrenar: se le crea una cuenta de
 * alumno como cualquier otra, con el mail como único dato, y queda vinculada
 * para que vea sus antropometrías. Si el mail ya es de un alumno no
 * se vincula sin `confirmado`: esa cuenta pasaría a ver los PDFs del paciente,
 * y un mail mal escrito se los mostraría a otra persona.
 */
export async function darAccesoPaciente(
  cliente: SupabaseClient,
  p: { clienteId: string; email: string; adminId: string; confirmado: boolean },
  crear: typeof crearAlumno = crearAlumno,
): Promise<ResultadoAccesoPaciente> {
  const email = p.email.trim().toLowerCase();
  if (!esMail(email) || esCorreoDeControl(email)) return { ok: false, error: "Revisá el mail." };

  const { data: paciente, error: errorPaciente } = await cliente
    .from("antropometria_clientes")
    .select("id, nombre, alumno_id")
    .eq("id", p.clienteId)
    .maybeSingle();
  if (errorPaciente) return { ok: false, error: NO_SE_PUDO };
  if (!paciente) return { ok: false, error: "No se encontró el paciente." };
  if (paciente.alumno_id) return { ok: false, error: "Este paciente ya tiene acceso a la app." };

  const { data: alumno, error: errorAlumno } = await cliente
    .from("alumnos")
    .select("id, nombre")
    .eq("email", email)
    .maybeSingle();
  if (errorAlumno) return { ok: false, error: NO_SE_PUDO };

  if (alumno) {
    if (!p.confirmado) return { ok: false, yaEsAlumno: alumno.nombre };
    const error = await vincular(cliente, p.clienteId, alumno.id, email);
    return error ? { ok: false, error } : { ok: true, nueva: false, nombre: paciente.nombre, email };
  }

  let cuenta: { id: string; password: string };
  try {
    cuenta = await crear(paciente.nombre, email, p.adminId);
  } catch (err) {
    console.error("[acceso paciente] crear:", err instanceof Error ? err.message : err);
    return { ok: false, error: "No se pudo crear la cuenta. Fijate que ese mail no se use ya en otra." };
  }

  const error = await vincular(cliente, p.clienteId, cuenta.id, email);
  if (error) {
    // Recién creada y sin vincular no le sirve a nadie: se deshace para poder reintentar con el mismo mail.
    await cliente.auth.admin.deleteUser(cuenta.id);
    return { ok: false, error };
  }
  return { ok: true, nueva: true, nombre: paciente.nombre, email, password: cuenta.password };
}

/** Devuelve el error, o null si quedó vinculado. Guarda el mail en el paciente: es a donde se mandan los PDFs. */
async function vincular(cliente: SupabaseClient, clienteId: string, alumnoId: string, email: string): Promise<string | null> {
  const { data, error } = await cliente
    .from("antropometria_clientes")
    .update({ alumno_id: alumnoId, email })
    .eq("id", clienteId)
    // Dos toques seguidos no pisan el vínculo.
    .is("alumno_id", null)
    .select("id");
  if (error?.code === "23505") return "Esa cuenta ya está vinculada a otro paciente.";
  if (error) return NO_SE_PUDO;
  return data && data.length > 0 ? null : "Este paciente ya tiene acceso a la app.";
}

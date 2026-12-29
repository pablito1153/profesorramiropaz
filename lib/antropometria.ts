import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { enviarResultadoAntropometria } from "./resend";

export type ResultadoAntropometria = {
  id: string;
  nombreArchivo: string;
  creadoEn: string;
  enviadoEn: string | null;
};

export type ResultadoAntropometriaConsultable = ResultadoAntropometria & {
  url: string | null;
};

export const BUCKET_ANTROPOMETRIA = "antropometria-resultados";
const BUCKET = BUCKET_ANTROPOMETRIA;

/**
 * Un paciente con cuenta en la app son dos filas vinculadas
 * (antropometria_clientes.alumno_id) y sus PDFs pueden estar a nombre de
 * cualquiera de las dos, según desde dónde los subió el profe. Estos filtros
 * los juntan. Los ids salen de la base, nunca del navegador. Si el vínculo no
 * se puede leer, quedan los propios.
 */
export function filtroResultados(alumnoId: string | null, clienteId: string | null): string {
  return [alumnoId && `alumno_id.eq.${alumnoId}`, clienteId && `cliente_id.eq.${clienteId}`].filter(Boolean).join(",");
}

async function filtroDeAlumno(alumnoId: string): Promise<string> {
  const { data } = await supabaseAdmin!
    .from("antropometria_clientes")
    .select("id, alumno_id")
    .eq("alumno_id", alumnoId)
    .maybeSingle();
  return filtroResultados(data?.alumno_id ?? null, data?.id ?? null);
}

async function filtroDeCliente(clienteId: string): Promise<string> {
  const { data } = await supabaseAdmin!
    .from("antropometria_clientes")
    .select("id, alumno_id")
    .eq("id", clienteId)
    .maybeSingle();
  return filtroResultados(data?.alumno_id ?? null, data?.id ?? null);
}

export async function listarResultadosAntropometria(alumnoId: string): Promise<ResultadoAntropometria[]> {
  if (!supabaseAdmin) return [];

  const filtro = await filtroDeAlumno(alumnoId);
  const consulta = supabaseAdmin.from("antropometria_resultados").select("id, nombre_archivo, creado_en, enviado_en");
  const { data } = await (filtro ? consulta.or(filtro) : consulta.eq("alumno_id", alumnoId)).order("creado_en", {
    ascending: false,
  });

  return (data ?? []).map((r) => ({
    id: r.id,
    nombreArchivo: r.nombre_archivo,
    creadoEn: r.creado_en,
    enviadoEn: r.enviado_en,
  }));
}

/** Último resultado que el profesor cargó para un alumno, con acceso temporal al PDF privado. */
export async function obtenerUltimoResultadoAntropometria(
  alumnoId: string,
): Promise<ResultadoAntropometriaConsultable | null> {
  if (!supabaseAdmin) return null;

  const filtro = await filtroDeAlumno(alumnoId);
  const consulta = supabaseAdmin
    .from("antropometria_resultados")
    .select("id, nombre_archivo, creado_en, enviado_en, storage_path");
  const { data: resultado } = await (filtro ? consulta.or(filtro) : consulta.eq("alumno_id", alumnoId))
    .order("creado_en", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!resultado) return null;

  const { data: enlace } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(resultado.storage_path, 60 * 60);

  return {
    id: resultado.id,
    nombreArchivo: resultado.nombre_archivo,
    creadoEn: resultado.creado_en,
    enviadoEn: resultado.enviado_en,
    url: enlace?.signedUrl ?? null,
  };
}

export async function subirResultadoAntropometria(
  alumnoId: string,
  archivo: Blob,
  nombreArchivo: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const path = `${alumnoId}/${crypto.randomUUID()}.pdf`;
  const { error: errorSubida } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, archivo, { contentType: "application/pdf" });
  if (errorSubida) return { error: "No se pudo subir el archivo." };

  const { error } = await supabaseAdmin
    .from("antropometria_resultados")
    .insert({ alumno_id: alumnoId, storage_path: path, nombre_archivo: nombreArchivo });
  if (error) {
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    return { error: "No se pudo guardar el registro." };
  }

  return { ok: true };
}

export async function eliminarResultadoAntropometria(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: fila } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("storage_path")
    .eq("id", id)
    .single();
  if (!fila) return { error: "No se encontró el archivo." };

  const { error } = await supabaseAdmin.from("antropometria_resultados").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar." };

  await supabaseAdmin.storage.from(BUCKET).remove([fila.storage_path]);
  return { ok: true };
}

/**
 * Mismas operaciones que arriba, pero para un cliente de antropometría
 * suelto (tabla antropometria_clientes) en vez de un alumno de
 * entrenamiento — ver lib/turnos.ts. Un cliente puede o no ser también
 * alumno; esto no depende de eso.
 */
export async function listarResultadosAntropometriaCliente(clienteId: string): Promise<ResultadoAntropometria[]> {
  if (!supabaseAdmin) return [];

  const filtro = await filtroDeCliente(clienteId);
  if (!filtro) return [];
  const { data } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("id, nombre_archivo, creado_en, enviado_en")
    .or(filtro)
    .order("creado_en", { ascending: false });

  return (data ?? []).map((r) => ({
    id: r.id,
    nombreArchivo: r.nombre_archivo,
    creadoEn: r.creado_en,
    enviadoEn: r.enviado_en,
  }));
}

export async function subirResultadoAntropometriaCliente(
  clienteId: string,
  archivo: Blob,
  nombreArchivo: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const path = `cliente-${clienteId}/${crypto.randomUUID()}.pdf`;
  const { error: errorSubida } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, archivo, { contentType: "application/pdf" });
  if (errorSubida) return { error: "No se pudo subir el archivo." };

  const { error } = await supabaseAdmin
    .from("antropometria_resultados")
    .insert({ cliente_id: clienteId, storage_path: path, nombre_archivo: nombreArchivo });
  if (error) {
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    return { error: "No se pudo guardar el registro." };
  }

  return { ok: true };
}

type PersonaContacto = { nombre: string; email: string | null; es_control?: boolean };
type ResultadoConDestinatario = {
  storage_path: string;
  nombre_archivo: string;
  alumnos: PersonaContacto | PersonaContacto[] | null;
  antropometria_clientes: PersonaContacto | PersonaContacto[] | null;
};

/** El primer objeto de una relación embebida de Supabase (a veces array, a veces objeto según la cardinalidad inferida). */
function unaSola<T>(valor: T | T[] | null): T | null {
  return Array.isArray(valor) ? (valor[0] ?? null) : valor;
}

export async function enviarResultadoPorMailAntropometria(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: resultado } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("storage_path, nombre_archivo, alumnos(nombre, email, es_control), antropometria_clientes(nombre, email)")
    .eq("id", id)
    .maybeSingle<ResultadoConDestinatario>();
  if (!resultado) return { error: "No se encontró el archivo." };

  const destinatario = unaSola(resultado.alumnos) ?? unaSola(resultado.antropometria_clientes);
  if (!destinatario) return { error: "No se encontró el destinatario." };
  // El de un alumno de control es de relleno (lib/alumnos-control.ts): no se le manda nada.
  if (destinatario.es_control) return { error: "Es un alumno de control: no tiene mail. Bajá el PDF y pasáselo a mano." };
  if (!destinatario.email) return { error: "Ese cliente no tiene mail cargado." };
  const email = destinatario.email;

  const { data: archivo, error: errorDescarga } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(resultado.storage_path);
  if (errorDescarga || !archivo) return { error: "No se pudo descargar el archivo." };

  try {
    await enviarResultadoAntropometria({
      nombre: destinatario.nombre,
      email,
      archivo: Buffer.from(await archivo.arrayBuffer()),
      nombreArchivo: resultado.nombre_archivo,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo enviar el mail." };
  }

  await supabaseAdmin.from("antropometria_resultados").update({ enviado_en: new Date().toISOString() }).eq("id", id);

  return { ok: true };
}

/**
 * Link temporal (10 minutos) para descargar un resultado. Sirve para mandarlo
 * a mano por WhatsApp a un cliente que no tiene mail cargado.
 */
export async function urlDescargaResultadoAntropometria(id: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const { data: resultado } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("storage_path, nombre_archivo")
    .eq("id", id)
    .maybeSingle();
  if (!resultado) return null;
  const { data: enlace } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(resultado.storage_path, 10 * 60, { download: resultado.nombre_archivo });
  return enlace?.signedUrl ?? null;
}

import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { enviarResultadoAntropometria } from "./resend";

export type ResultadoAntropometria = {
  id: string;
  nombreArchivo: string;
  creadoEn: string;
  enviadoEn: string | null;
};

const BUCKET = "antropometria-resultados";

export async function listarResultadosAntropometria(alumnoId: string): Promise<ResultadoAntropometria[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("id, nombre_archivo, creado_en, enviado_en")
    .eq("alumno_id", alumnoId)
    .order("creado_en", { ascending: false });

  return (data ?? []).map((r) => ({
    id: r.id,
    nombreArchivo: r.nombre_archivo,
    creadoEn: r.creado_en,
    enviadoEn: r.enviado_en,
  }));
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

type ResultadoConAlumno = {
  storage_path: string;
  nombre_archivo: string;
  alumnos: { nombre: string; email: string } | { nombre: string; email: string }[] | null;
};

export async function enviarResultadoPorMailAntropometria(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: resultado } = await supabaseAdmin
    .from("antropometria_resultados")
    .select("storage_path, nombre_archivo, alumnos(nombre, email)")
    .eq("id", id)
    .maybeSingle<ResultadoConAlumno>();
  if (!resultado) return { error: "No se encontró el archivo." };

  const alumno = Array.isArray(resultado.alumnos) ? resultado.alumnos[0] : resultado.alumnos;
  if (!alumno) return { error: "No se encontró el alumno." };

  const { data: archivo, error: errorDescarga } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(resultado.storage_path);
  if (errorDescarga || !archivo) return { error: "No se pudo descargar el archivo." };

  try {
    await enviarResultadoAntropometria({
      nombre: alumno.nombre,
      email: alumno.email,
      archivo: Buffer.from(await archivo.arrayBuffer()),
      nombreArchivo: resultado.nombre_archivo,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo enviar el mail." };
  }

  await supabaseAdmin.from("antropometria_resultados").update({ enviado_en: new Date().toISOString() }).eq("id", id);

  return { ok: true };
}

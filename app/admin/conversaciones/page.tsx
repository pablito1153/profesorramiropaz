import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { consultarBandeja } from "@/lib/conversaciones-datos";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { obtenerFotosBandeja } from "@/lib/fotos-perfil-server";
import { BandejaConversaciones, type AlumnoElegido } from "./BandejaConversaciones";

export const metadata = { title: "Conversaciones" };

/**
 * La bandeja del profe: una conversación por alumno, por actividad reciente.
 * `?alumno=<id>` abre una (viene de la notificación o de la ficha del alumno,
 * aunque todavía no tenga mensajes). La bandeja se lee con la sesión del admin
 * (solo sus alumnos); el nombre del alumno pedido, con la clave de servicio,
 * para poder decir "es entre X y su responsable" si no es suyo.
 */
export default async function ConversacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ alumno?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");
  const { alumno: alumnoPedido } = await searchParams;

  const supabase = await createClient();
  const [bandeja, fotos] = await Promise.all([
    supabase ? consultarBandeja(supabase).catch(() => null) : null,
    obtenerFotosBandeja(admin.id),
  ]);

  let elegido: AlumnoElegido | null = null;
  if (alumnoPedido && supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from("alumnos")
      .select("id, nombre, owner_admin_id")
      .eq("id", alumnoPedido)
      .maybeSingle();
    if (data) {
      let responsable: string | null = null;
      if (data.owner_admin_id && data.owner_admin_id !== admin.id) {
        const { data: otro } = await supabaseAdmin.from("admins").select("nombre").eq("id", data.owner_admin_id).maybeSingle();
        responsable = otro?.nombre ?? null;
      }
      elegido = { id: data.id, nombre: data.nombre, esMio: data.owner_admin_id === admin.id, responsable };
    }
  }

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Conversaciones"
          descripcion="Una conversación por alumno, con sus mensajes y los comentarios que deja en los entrenamientos. Las más recientes arriba."
        />
        <BandejaConversaciones inicial={bandeja} elegidoInicial={elegido} fotos={fotos} />
      </div>
    </main>
  );
}

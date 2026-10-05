import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerHistorialAdmin } from "@/lib/notificaciones-server";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { ListaComentarios } from "./ListaComentarios";

export default async function ComentariosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const historial = await obtenerHistorialAdmin(admin.id);

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Comentarios"
          descripcion="Los comentarios que te dejaron tus alumnos al terminar un entrenamiento y los mensajes de la conversación de cada día, leídos o no. Tocá uno para ir a ese día y contestar."
        />

        {historial === null ? (
          <p className="rounded-lg bg-surface p-5 text-center text-sm text-danger">
            No se pudieron cargar los comentarios. Probá recargar la página.
          </p>
        ) : (
          <ListaComentarios historial={historial} />
        )}
      </div>
    </main>
  );
}

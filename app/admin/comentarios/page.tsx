import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerContextoSinResponder, obtenerHistorialAdmin } from "@/lib/notificaciones-server";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import Link from "next/link";
import { ListaComentarios } from "./ListaComentarios";

export default async function ComentariosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const historial = await obtenerHistorialAdmin(admin.id);
  const contexto = historial ? await obtenerContextoSinResponder(admin.id, historial) : null;

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Comentarios"
          descripcion="Los comentarios que te dejaron tus alumnos al terminar un entrenamiento y sus mensajes, leídos o no. Contestá desde acá; la conversación completa de cada alumno está en Conversaciones."
        />

        {historial === null ? (
          <p className="rounded-lg bg-surface p-5 text-center text-sm text-danger">
            No se pudieron cargar los comentarios. Probá recargar la página.
          </p>
        ) : (
          <>
            <Link
              href="/admin/respuestas"
              prefetch={false}
              className="-mt-4 text-center text-sm font-bold text-blue-light hover:underline lg:text-left"
            >
              Tus respuestas frecuentes
            </Link>
            <ListaComentarios
              historial={historial}
              conversaciones={contexto?.conversaciones ?? null}
              alumnosAjenos={contexto?.alumnosAjenos ?? []}
            />
          </>
        )}
      </div>
    </main>
  );
}

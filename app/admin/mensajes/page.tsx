import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarMensajesAdmin } from "@/lib/mensajes-alumnos-datos";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PanelMensajes } from "./PanelMensajes";

export default async function MensajesPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const mensajes = await listarMensajesAdmin();

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Mensajes"
          descripcion="Sugerencias y problemas que te mandan los alumnos desde la app. Marcá cada uno según lo que hagas con él."
        />

        <PanelMensajes mensajesIniciales={mensajes} />
      </div>
    </main>
  );
}

import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { listarRespuestas } from "@/lib/respuestas-frecuentes-datos";
import type { RespuestaFrecuente } from "@/lib/respuestas-frecuentes";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PanelRespuestas } from "./PanelRespuestas";

export default async function RespuestasPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  // Con la sesión del admin: la RLS devuelve solo las suyas.
  let iniciales: RespuestaFrecuente[] | null = null;
  try {
    const supabase = await createClient();
    if (supabase) iniciales = await listarRespuestas(supabase, admin.id);
  } catch (error) {
    console.error("[respuestas] listar:", error instanceof Error ? error.message : error);
  }

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Respuestas frecuentes"
          descripcion="Tus frases de siempre para contestarle a los alumnos. Son solo tuyas: las elegís desde el cuadro de respuesta y se insertan en el texto, sin enviarse."
        />

        {iniciales === null ? (
          <p className="rounded-lg bg-surface p-5 text-center text-sm text-danger">
            No se pudieron cargar tus respuestas. Probá recargar la página.
          </p>
        ) : (
          <PanelRespuestas adminId={admin.id} iniciales={iniciales} />
        )}
      </div>
    </main>
  );
}

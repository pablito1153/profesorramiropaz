import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion } from "@/lib/nutricion";
import { obtenerSugerenciaAdmin } from "@/lib/nutricion-sugerencias";
import { FormularioReceta } from "../FormularioReceta";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

export default async function NuevaRecetaPage({
  searchParams,
}: {
  searchParams: Promise<{ sugerencia?: string }>;
}) {
  if (!(await getAdminActual())) redirect("/admin/login");

  const { sugerencia: sugerenciaId } = await searchParams;
  const [catalogos, sugerencia] = await Promise.all([
    listarCatalogosNutricion(),
    sugerenciaId ? obtenerSugerenciaAdmin(sugerenciaId) : Promise.resolve(null),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10 lg:px-6">
      <div className="mb-6">
        <EncabezadoAdmin
          eyebrow="Nutrición"
          titulo="Nueva receta"
          descripcion="Cargá una receta una sola vez y asignala a todos los objetivos y categorías necesarios."
        />
      </div>
      <FormularioReceta
        catalogos={catalogos}
        prellenado={sugerencia ? { nombre: sugerencia.nombre, ingredientes: sugerencia.ingredientes, pasos: sugerencia.pasos } : undefined}
        sugerenciaId={sugerencia?.id}
        sugerenciaAlumno={sugerencia?.alumno?.nombre}
      />
    </main>
  );
}

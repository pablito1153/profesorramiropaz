import { notFound, redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion, obtenerRecetaAdmin } from "@/lib/nutricion";
import { FormularioReceta } from "../../FormularioReceta";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

export default async function EditarRecetaPage({ params }: PageProps<"/admin/nutricion/[id]/editar">) {
  if (!(await getAdminActual())) redirect("/admin/login");
  const { id } = await params;

  const [catalogos, receta] = await Promise.all([
    listarCatalogosNutricion(),
    obtenerRecetaAdmin(id),
  ]);
  if (!receta) notFound();

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10 lg:px-6">
      <div className="mb-6">
        <EncabezadoAdmin eyebrow="Nutrición" titulo="Editar receta" descripcion={receta.nombre} />
      </div>
      <FormularioReceta catalogos={catalogos} receta={receta} />
    </main>
  );
}

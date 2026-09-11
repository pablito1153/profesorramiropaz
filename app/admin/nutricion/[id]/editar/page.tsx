import { notFound, redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion, obtenerRecetaAdmin } from "@/lib/nutricion";
import { FormularioReceta } from "../../FormularioReceta";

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
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Nutrición</p>
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">Editar receta</h1>
        <p className="mt-2 text-body">{receta.nombre}</p>
      </header>
      <FormularioReceta catalogos={catalogos} receta={receta} />
    </main>
  );
}

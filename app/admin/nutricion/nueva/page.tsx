import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion } from "@/lib/nutricion";
import { obtenerSugerenciaAdmin } from "@/lib/nutricion-sugerencias";
import { FormularioReceta } from "../FormularioReceta";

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
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Nutrición</p>
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">Nueva receta</h1>
        <p className="mt-2 text-body">Cargá una receta una sola vez y asignala a todos los objetivos y categorías necesarios.</p>
      </header>
      <FormularioReceta
        catalogos={catalogos}
        prellenado={sugerencia ? { nombre: sugerencia.nombre, ingredientes: sugerencia.ingredientes, pasos: sugerencia.pasos } : undefined}
        sugerenciaId={sugerencia?.id}
        sugerenciaAlumno={sugerencia?.alumno?.nombre}
      />
    </main>
  );
}

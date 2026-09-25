import Link from "next/link";
import { redirect } from "next/navigation";
import { Lightbulb, Plus, Sparkles } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { listarCatalogosNutricion, listarRecetasAdmin } from "@/lib/nutricion";
import { contarSugerenciasPendientes } from "@/lib/nutricion-sugerencias";
import { PanelRecetas } from "./PanelRecetas";

export default async function AdminNutricionPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const [catalogos, recetas, sugerenciasPendientes] = await Promise.all([
    listarCatalogosNutricion(),
    listarRecetasAdmin(),
    contarSugerenciasPendientes(),
  ]);

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Nutrición"
          descripcion="Administrá la biblioteca de recetas que ven los alumnos."
          acciones={
            <>
              <Link href="/admin/nutricion/sugerencias" className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-surface-high px-5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
                <Lightbulb className="h-4 w-4" />
                Sugerencias
                {sugerenciasPendientes > 0 && (
                  <span className="glow-blue flex h-5 min-w-5 items-center justify-center rounded-full bg-blue px-1 text-xs font-bold text-ink">
                    {sugerenciasPendientes}
                  </span>
                )}
              </Link>
              <Link href="/admin/nutricion/tips" className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-surface-high px-5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light">
                <Sparkles className="h-4 w-4" />
                Tips
              </Link>
              <Link href="/admin/nutricion/nueva" className="glow-blue flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5">
                <Plus className="h-4 w-4" />Nueva receta
              </Link>
            </>
          }
        />

        <PanelRecetas recetasIniciales={recetas} objetivos={catalogos.objetivos} categorias={catalogos.categorias} />
      </div>
    </main>
  );
}

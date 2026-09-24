import Link from "next/link";
import { redirect } from "next/navigation";
import { Lightbulb, LogOut, Plus, Sparkles } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion, listarRecetasAdmin } from "@/lib/nutricion";
import { contarSugerenciasPendientes } from "@/lib/nutricion-sugerencias";
import { logout } from "@/app/admin/login/actions";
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
        <header className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
              <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">Nutrición</h1>
              <p className="mt-2 text-body">Administrá la biblioteca de recetas que ven los alumnos.</p>
            </div>
            <form action={logout} className="hidden sm:block">
              <button type="submit" className="flex min-h-10 items-center gap-1.5 rounded-full border border-surface-high px-3 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light">
                <LogOut className="h-3.5 w-3.5" />Salir
              </button>
            </form>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:self-end">
            <Link href="/admin/nutricion/sugerencias" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-surface-high px-5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light sm:w-fit">
              <Lightbulb className="h-4 w-4" />
              Sugerencias
              {sugerenciasPendientes > 0 && (
                <span className="glow-blue flex h-5 min-w-5 items-center justify-center rounded-full bg-blue px-1 text-xs font-bold text-ink">
                  {sugerenciasPendientes}
                </span>
              )}
            </Link>
            <Link href="/admin/nutricion/tips" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-surface-high px-5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light sm:w-fit">
              <Sparkles className="h-4 w-4" />
              Tips
            </Link>
            <Link href="/admin/nutricion/nueva" className="glow-blue flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 sm:w-fit">
              <Plus className="h-4 w-4" />Nueva receta
            </Link>
          </div>
        </header>

        <PanelRecetas recetasIniciales={recetas} objetivos={catalogos.objetivos} categorias={catalogos.categorias} />
      </div>
    </main>
  );
}

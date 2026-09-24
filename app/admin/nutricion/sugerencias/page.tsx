import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarSugerenciasAdmin } from "@/lib/nutricion-sugerencias";
import { PanelSugerencias } from "./PanelSugerencias";

export default async function SugerenciasNutricionPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const sugerencias = await listarSugerenciasAdmin();

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <Link
            href="/admin/nutricion"
            className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Nutrición
          </Link>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
          <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">
            Sugerencias
          </h1>
          <p className="text-body">Recetas que proponen los alumnos. Formalizá las que te sirvan o rechazalas.</p>
        </header>

        <PanelSugerencias sugerenciasIniciales={sugerencias} />
      </div>
    </main>
  );
}

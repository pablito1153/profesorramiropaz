import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion } from "@/lib/nutricion";
import { listarTipsAdmin } from "@/lib/nutricion-tips";
import { esSeccionTip, type SeccionTip } from "@/lib/tips";
import { PanelTips } from "./PanelTips";

export default async function AdminTipsPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string; objetivo?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { seccion: seccionCruda, objetivo: slugObjetivo } = await searchParams;
  const seccion: SeccionTip = esSeccionTip(seccionCruda) ? seccionCruda : "contenido";

  // En la sección "objetivo" se trabaja de a un objetivo por vez (el de la
  // URL, o el primero). Suplementación queda afuera: tiene su propia sección.
  const { objetivos: todos } = await listarCatalogosNutricion();
  const objetivos = todos.filter((o) => o.slug !== "suplementacion");
  const objetivo =
    seccion === "objetivo" ? (objetivos.find((o) => o.slug === slugObjetivo) ?? objetivos[0] ?? null) : null;

  const tips = await listarTipsAdmin(seccion, objetivo?.id ?? null);

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-4">
          <Link href="/admin/nutricion" className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light">
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver
          </Link>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
            <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">Tips</h1>
            <p className="mt-2 text-body">Consejos cortos que ven los alumnos en Nutrición.</p>
          </div>
        </header>

        <PanelTips
          // Remonta el panel al cambiar de sección u objetivo: la lista local arranca de nuevo con lo del server.
          key={`${seccion}-${objetivo?.id ?? ""}`}
          tipsIniciales={tips}
          seccion={seccion}
          objetivos={objetivos.map((o) => ({ id: o.id, slug: o.slug, nombre: o.nombre }))}
          objetivo={objetivo ? { id: objetivo.id, slug: objetivo.slug, nombre: objetivo.nombre } : null}
        />
      </div>
    </main>
  );
}

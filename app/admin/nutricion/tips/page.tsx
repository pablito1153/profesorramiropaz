import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarTipsAdmin } from "@/lib/nutricion-tips";
import { esSeccionTip, type SeccionTip } from "@/lib/tips";
import { PanelTips } from "./PanelTips";

export default async function AdminTipsPage({ searchParams }: { searchParams: Promise<{ seccion?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { seccion: seccionCruda } = await searchParams;
  const seccion: SeccionTip = esSeccionTip(seccionCruda) ? seccionCruda : "contenido";
  const tips = await listarTipsAdmin(seccion);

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

        <PanelTips tipsIniciales={tips} seccion={seccion} />
      </div>
    </main>
  );
}

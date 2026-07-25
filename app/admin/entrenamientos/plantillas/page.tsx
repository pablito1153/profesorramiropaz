import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { logout } from "@/app/admin/login/actions";
import { GestionPlantillas } from "./GestionPlantillas";
import { GestionPlantillasDia } from "./GestionPlantillasDia";

export default async function AdminPlantillasPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl xl:max-w-5xl">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/admin/entrenamientos"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </form>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
            <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">Plantillas</h1>
          </div>
          <p className="text-body">
            Grupos de ejercicios y días completos reutilizables para no armar la rutina de cada alumno desde cero.
          </p>
        </header>

        <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-10">
          <div className="flex flex-1 flex-col gap-6 xl:min-w-0">
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
                Plantillas de bloque
              </h2>
              <p className="text-sm text-body">
                Un grupo de ejercicios reutilizable (ej: &quot;Calentamiento tren superior&quot;). Al aplicarla en
                el constructor, se carga como un bloque más, suelto y editable, sin depender de la plantilla
                original.
              </p>
            </div>

            <GestionPlantillas />
          </div>

          <div className="flex flex-1 flex-col gap-6 border-t border-surface-high pt-8 xl:min-w-0 xl:border-l xl:border-t-0 xl:pl-10 xl:pt-0">
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
                Plantillas de día
              </h2>
              <p className="text-sm text-body">
                Días completos guardados desde el constructor de rutinas de un alumno (&quot;Guardar día como
                plantilla&quot;), con todos sus bloques. Acá sólo se ven, renombran y borran.
              </p>
            </div>

            <GestionPlantillasDia />
          </div>
        </div>
      </div>
    </main>
  );
}

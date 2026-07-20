import Link from "next/link";
import { redirect } from "next/navigation";
import { Dumbbell, LayoutTemplate, LogOut, Users } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { logout } from "@/app/admin/login/actions";
import { CargarRutina } from "./CargarRutina";

export default async function AdminEntrenamientosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
              <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
                Entrenamientos
              </h1>
            </div>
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
          <p className="text-body">Gestioná alumnos y cargales su rutina.</p>
        </header>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/admin/entrenamientos/alumnos"
            className="flex flex-1 items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
              <Users className="h-6 w-6" />
            </span>
            <span className="flex flex-col text-left">
              <span className="text-lg font-extrabold text-ink">Alumnos</span>
              <span className="text-sm text-muted">
                Altas, bajas, edición y período de acceso.
              </span>
            </span>
          </Link>

          <Link
            href="/admin/entrenamientos/ejercicios"
            className="flex flex-1 items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
              <Dumbbell className="h-6 w-6" />
            </span>
            <span className="flex flex-col text-left">
              <span className="text-lg font-extrabold text-ink">Base de ejercicios</span>
              <span className="text-sm text-muted">
                Creá ejercicios y cargales fotos o videos de referencia.
              </span>
            </span>
          </Link>
        </div>

        <Link
          href="/admin/entrenamientos/plantillas"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <LayoutTemplate className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Plantillas</span>
            <span className="text-sm text-muted">
              Grupos de ejercicios reutilizables para armar rutinas más rápido.
            </span>
          </span>
        </Link>

        <CargarRutina />
      </div>
    </main>
  );
}

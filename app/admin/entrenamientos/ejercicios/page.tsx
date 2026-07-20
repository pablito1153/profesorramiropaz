import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { logout } from "@/app/admin/login/actions";
import { GestionEjercicios } from "./GestionEjercicios";

export default async function AdminEjerciciosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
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
            <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
              Base de ejercicios
            </h1>
          </div>
          <p className="text-body">
            Creá ejercicios y cargales fotos, videos o gifs de referencia — el alumno los va a ver
            desde su panel de entrenamientos.
          </p>
        </header>

        <GestionEjercicios />
      </div>
    </main>
  );
}

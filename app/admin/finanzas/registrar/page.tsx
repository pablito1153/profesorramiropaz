import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { logout } from "@/app/admin/login/actions";
import { RegistrarIngresoForm } from "./RegistrarIngresoForm";

export default async function AdminFinanzasRegistrarPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/admin/finanzas"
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
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Finanzas</p>
            <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Registrar ingreso</h1>
          </div>
        </header>
        <RegistrarIngresoForm />
      </div>
    </main>
  );
}

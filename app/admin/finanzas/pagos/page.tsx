import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarEstadoDePagos } from "@/lib/finanzas";
import { parsearMes, MESES } from "@/lib/fecha";
import { logout } from "@/app/admin/login/actions";
import { NavegacionMes } from "../NavegacionMes";
import { ErrorCarga } from "../ErrorCarga";
import { PagosPanel } from "./PagosPanel";

export default async function AdminFinanzasPagosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);

  const estado = await listarEstadoDePagos(admin.id, anio, mes);

  const claveMesUrl = `${anio}-${String(mes).padStart(2, "0")}`;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-4xl">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <Link
              href={`/admin/finanzas?mes=${claveMesUrl}`}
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
            <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Estado de pagos</h1>
          </div>
        </header>
        <NavegacionMes ruta="/admin/finanzas/pagos" anio={anio} mes={mes} />
        {estado.ok ? (
          <PagosPanel estado={estado.data} nombreMes={MESES[mes - 1].toLowerCase()} />
        ) : (
          <ErrorCarga mensaje={estado.error} />
        )}
      </div>
    </main>
  );
}

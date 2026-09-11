import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerResumenFinanciero } from "@/lib/finanzas";
import { hoyArgentina } from "@/lib/fecha";
import { logout } from "@/app/admin/login/actions";
import { ResumenMensual } from "./ResumenMensual";

function parsearMes(mesParam: string | undefined): { anio: number; mes: number } {
  const hoy = hoyArgentina();
  if (!mesParam || !/^\d{4}-\d{2}$/.test(mesParam)) {
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 };
  }
  const [anio, mes] = mesParam.split("-").map(Number);
  if (mes < 1 || mes > 12) {
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 };
  }
  return { anio, mes };
}

export default async function AdminFinanzasPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const resumen = await obtenerResumenFinanciero(admin.id, anio, mes);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
              <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">Finanzas</h1>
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
          <p className="text-body">Cómo viene el mes: ingresos, pagos y antropometrías.</p>
        </header>

        <ResumenMensual resumen={resumen} />
      </div>
    </main>
  );
}

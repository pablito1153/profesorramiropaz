import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut, PlusCircle } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarIngresosExtraEntre, rangoMes } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { logout } from "@/app/admin/login/actions";
import { NavegacionMes } from "../NavegacionMes";
import { ErrorCarga } from "../ErrorCarga";
import { IngresosPanel } from "./IngresosPanel";

export default async function AdminFinanzasIngresosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const { desde, hasta } = rangoMes(anio, mes);
  const ingresos = await listarIngresosExtraEntre(admin.id, desde, hasta);

  const claveMesUrl = `${anio}-${String(mes).padStart(2, "0")}`;
  const claseBoton =
    "flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <Link href={`/admin/finanzas?mes=${claveMesUrl}`} className={claseBoton}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </Link>
            <form action={logout}>
              <button type="submit" className={claseBoton}>
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </form>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Finanzas</p>
            <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Ingresos extra</h1>
          </div>
          <p className="text-body">Antropometrías y otros ingresos cargados a mano. Podés corregirlos o borrarlos.</p>
        </header>
        <NavegacionMes ruta="/admin/finanzas/ingresos" anio={anio} mes={mes} />
        {ingresos.ok ? <IngresosPanel ingresos={ingresos.data} /> : <ErrorCarga mensaje={ingresos.error} />}
        <Link
          href="/admin/finanzas/registrar"
          className="flex items-center gap-2 self-start rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink"
        >
          <PlusCircle className="h-4 w-4" />
          Registrar ingreso
        </Link>
      </div>
    </main>
  );
}

import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarGastosEntre, rangoMes } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { ErrorCarga } from "../ErrorCarga";
import { GastosPanel } from "./GastosPanel";

export default async function AdminFinanzasGastosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const { desde, hasta } = rangoMes(anio, mes);
  const gastos = await listarGastosEntre(admin.id, desde, hasta);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="text-sm text-muted">Lo que se gastó cada mes, para ver cuánto queda. Podés corregir o borrar cualquiera.</p>
      {gastos.ok ? <GastosPanel gastos={gastos.data} /> : <ErrorCarga mensaje={gastos.error} />}
    </div>
  );
}

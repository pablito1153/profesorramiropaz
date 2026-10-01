import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarIngresosExtraEntre, rangoMes } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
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

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="text-sm text-muted">Antropometrías y otros ingresos cargados a mano. Podés corregirlos o borrarlos.</p>
      {ingresos.ok ? <IngresosPanel ingresos={ingresos.data} /> : <ErrorCarga mensaje={ingresos.error} />}
    </div>
  );
}

import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerHistorialFinanciero, obtenerResumenFinanciero } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { ResumenMensual } from "./ResumenMensual";
import { ErrorCarga } from "./ErrorCarga";

export default async function AdminFinanzasPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const [resumen, historial] = await Promise.all([
    obtenerResumenFinanciero(admin.id, anio, mes),
    obtenerHistorialFinanciero(admin.id, 6),
  ]);

  return resumen.ok && historial.ok ? (
    <ResumenMensual resumen={resumen.data} historial={historial.data} />
  ) : (
    <ErrorCarga mensaje={!resumen.ok ? resumen.error : !historial.ok ? historial.error : ""} />
  );
}

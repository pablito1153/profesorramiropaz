import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerComplementoMes, obtenerHistorialFinanciero, obtenerResumenFinanciero } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { ResumenMensual } from "./ResumenMensual";
import { ErrorCarga } from "./ErrorCarga";

export default async function AdminFinanzasPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const [resumen, historial, complemento] = await Promise.all([
    obtenerResumenFinanciero(admin.id, anio, mes),
    obtenerHistorialFinanciero(admin.id, 6),
    obtenerComplementoMes(admin.id, anio, mes),
  ]);

  return resumen.ok && historial.ok ? (
    // El complemento (ahorro y dólares) es un extra: si falla, el Resumen se muestra sin él.
    <ResumenMensual resumen={resumen.data} historial={historial.data} complemento={complemento.ok ? complemento.data : null} />
  ) : (
    <ErrorCarga mensaje={!resumen.ok ? resumen.error : !historial.ok ? historial.error : ""} />
  );
}

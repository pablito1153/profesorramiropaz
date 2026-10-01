import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "./PestanasFinanzas";
import { obtenerHistorialFinanciero, obtenerResumenFinanciero } from "@/lib/finanzas";
import { claveMes, parsearMes } from "@/lib/fecha";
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

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-5xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Finanzas"
          descripcion="Cómo viene el mes: lo cobrado, lo gastado, cuánto queda y lo que falta cobrar."
        />
        <PestanasFinanzas activa="resumen" mes={claveMes(anio, mes)} />

        {resumen.ok && historial.ok ? (
          <ResumenMensual resumen={resumen.data} historial={historial.data} />
        ) : (
          <ErrorCarga mensaje={!resumen.ok ? resumen.error : !historial.ok ? historial.error : ""} />
        )}
      </div>
    </main>
  );
}

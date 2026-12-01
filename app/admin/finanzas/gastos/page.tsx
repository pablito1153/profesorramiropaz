import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarGastosEntre, rangoMes } from "@/lib/finanzas";
import { fechaPorDefectoDelMes, parsearMes } from "@/lib/fecha";
import { ErrorCarga } from "../ErrorCarga";
import { GastosPanel } from "./GastosPanel";
import { GraficoGastos } from "./GraficoGastos";

export default async function AdminFinanzasGastosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const { desde, hasta } = rangoMes(anio, mes);
  const gastos = await listarGastosEntre(admin.id, desde, hasta);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">Lo que se gastó cada mes, para ver cuánto queda. Tocá una celda para corregirla (se guarda al salir) y cargá uno nuevo en la última fila.</p>
      {gastos.ok ? (
        <>
          <GraficoGastos gastos={gastos.data} />
          <GastosPanel gastos={gastos.data} fechaPorDefecto={fechaPorDefectoDelMes(anio, mes)} />
        </>
      ) : (
        <ErrorCarga mensaje={gastos.error} />
      )}
    </div>
  );
}

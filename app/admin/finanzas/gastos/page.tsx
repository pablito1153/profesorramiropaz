import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCategoriasPropias } from "@/lib/finanzas-categorias";
import { listarGastosEntre, rangoMes } from "@/lib/finanzas";
import { fechaPorDefectoDelMes, parsearMes } from "@/lib/fecha";
import { ErrorCarga } from "../ErrorCarga";
import { GastosPanel } from "./GastosPanel";
import { GraficoGastos } from "./GraficoGastos";
import { MisCategorias } from "./MisCategorias";

export default async function AdminFinanzasGastosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const { desde, hasta } = rangoMes(anio, mes);
  const [gastos, propias] = await Promise.all([listarGastosEntre(admin.id, desde, hasta), listarCategoriasPropias(admin.id)]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p className="text-sm text-muted">Lo que se gastó cada mes, para ver cuánto queda. Tocá una celda para corregirla (se guarda al salir) y cargá uno nuevo en la última fila.</p>
        {propias.ok && <MisCategorias propias={propias.data} />}
      </div>
      {gastos.ok && propias.ok ? (
        <>
          <GraficoGastos gastos={gastos.data} propias={propias.data} />
          <GastosPanel gastos={gastos.data} propias={propias.data} fechaPorDefecto={fechaPorDefectoDelMes(anio, mes)} />
        </>
      ) : (
        <ErrorCarga mensaje={!gastos.ok ? gastos.error : !propias.ok ? propias.error : ""} />
      )}
    </div>
  );
}

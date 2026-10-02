import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarEstadoDePagos } from "@/lib/finanzas";
import { parsearMes, MESES } from "@/lib/fecha";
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

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="text-sm text-muted">Cobrá cuotas, corregí montos y fechas de pago, creá las que falten y borrá las que sobren. Lo pendiente va primero.</p>
      {estado.ok ? (
        <PagosPanel estado={estado.data} nombreMes={MESES[mes - 1].toLowerCase()} />
      ) : (
        <ErrorCarga mensaje={estado.error} />
      )}
    </div>
  );
}

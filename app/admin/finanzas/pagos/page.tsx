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
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">Tocá un monto o una fecha para corregirlos: se guardan al salir de la celda. Cobrá con el botón de Estado, creá las cuotas que falten y borrá las que sobren.</p>
      {estado.ok ? (
        <PagosPanel estado={estado.data} nombreMes={MESES[mes - 1].toLowerCase()} />
      ) : (
        <ErrorCarga mensaje={estado.error} />
      )}
    </div>
  );
}

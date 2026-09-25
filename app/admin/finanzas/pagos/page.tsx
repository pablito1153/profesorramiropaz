import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "../PestanasFinanzas";
import { listarEstadoDePagos } from "@/lib/finanzas";
import { parsearMes, MESES } from "@/lib/fecha";
import { NavegacionMes } from "../NavegacionMes";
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

  const claveMesUrl = `${anio}-${String(mes).padStart(2, "0")}`;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-4xl">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin eyebrow="Finanzas" titulo="Estado de pagos" />
        <PestanasFinanzas activa="pagos" mes={claveMesUrl} />
        <NavegacionMes ruta="/admin/finanzas/pagos" anio={anio} mes={mes} />
        {estado.ok ? (
          <PagosPanel estado={estado.data} nombreMes={MESES[mes - 1].toLowerCase()} />
        ) : (
          <ErrorCarga mensaje={estado.error} />
        )}
      </div>
    </main>
  );
}

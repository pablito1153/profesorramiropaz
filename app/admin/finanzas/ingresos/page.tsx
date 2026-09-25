import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "../PestanasFinanzas";
import { listarIngresosExtraEntre, rangoMes } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { NavegacionMes } from "../NavegacionMes";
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

  const claveMesUrl = `${anio}-${String(mes).padStart(2, "0")}`;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin
          eyebrow="Finanzas"
          titulo="Ingresos extra"
          descripcion="Antropometrías y otros ingresos cargados a mano. Podés corregirlos o borrarlos."
        />
        <PestanasFinanzas activa="ingresos" mes={claveMesUrl} />
        <NavegacionMes ruta="/admin/finanzas/ingresos" anio={anio} mes={mes} />
        {ingresos.ok ? <IngresosPanel ingresos={ingresos.data} /> : <ErrorCarga mensaje={ingresos.error} />}
      </div>
    </main>
  );
}

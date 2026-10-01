import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "../PestanasFinanzas";
import { listarGastosEntre, rangoMes } from "@/lib/finanzas";
import { parsearMes } from "@/lib/fecha";
import { NavegacionMes } from "../NavegacionMes";
import { ErrorCarga } from "../ErrorCarga";
import { GastosPanel } from "./GastosPanel";

export default async function AdminFinanzasGastosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const { desde, hasta } = rangoMes(anio, mes);
  const gastos = await listarGastosEntre(admin.id, desde, hasta);

  const claveMesUrl = `${anio}-${String(mes).padStart(2, "0")}`;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin
          eyebrow="Finanzas"
          titulo="Gastos"
          descripcion="Lo que se gastó cada mes, para ver cuánto queda. Podés corregir o borrar cualquiera."
        />
        <PestanasFinanzas activa="gastos" mes={claveMesUrl} />
        <NavegacionMes ruta="/admin/finanzas/gastos" anio={anio} mes={mes} />
        {gastos.ok ? <GastosPanel gastos={gastos.data} /> : <ErrorCarga mensaje={gastos.error} />}
      </div>
    </main>
  );
}

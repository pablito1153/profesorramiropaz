import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarAhorros, obtenerResumenFinanciero, resumirAhorros } from "@/lib/finanzas";
import { claveMes, parsearMes } from "@/lib/fecha";
import { ErrorCarga } from "../ErrorCarga";
import { AhorroPanel } from "./AhorroPanel";

export default async function AdminFinanzasAhorroPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const { anio, mes } = parsearMes(mesParam);
  const [ahorros, resumenMes] = await Promise.all([
    listarAhorros(admin.id),
    obtenerResumenFinanciero(admin.id, anio, mes),
  ]);

  if (!ahorros.ok) return <ErrorCarga mensaje={ahorros.error} />;
  const clave = claveMes(anio, mes);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        Lo que de verdad sobró cada mes, escrito a mano: cuenta lo que la app no ve. Elegí el mes arriba y anotalo.
      </p>
      <AhorroPanel
        key={clave}
        anio={anio}
        mes={mes}
        anotado={ahorros.data.find((a) => a.mes === clave) ?? null}
        ahorros={ahorros.data}
        resumen={resumirAhorros(ahorros.data)}
        // Sólo de referencia; si esa cuenta falla, el panel sigue sirviendo.
        cuentaApp={resumenMes.ok ? resumenMes.data.gananciaNeta : null}
      />
    </div>
  );
}

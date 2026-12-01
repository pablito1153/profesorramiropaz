import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarComprasUsd } from "@/lib/finanzas";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { ErrorCarga } from "../ErrorCarga";
import { DolaresPanel } from "./DolaresPanel";

export default async function AdminFinanzasDolaresPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const compras = await listarComprasUsd(admin.id);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        Los dólares que vas comprando, cada uno con la cotización a la que lo compraste. Poné la cotización de hoy y ves
        cuánto ganaste o perdiste. Tocá una celda para corregirla (se guarda al salir) y cargá una compra nueva en la última
        fila.
      </p>
      {compras.ok ? (
        <DolaresPanel compras={compras.data} fechaPorDefecto={fechaISO(hoyArgentina())} />
      ) : (
        <ErrorCarga mensaje={compras.error} />
      )}
    </div>
  );
}

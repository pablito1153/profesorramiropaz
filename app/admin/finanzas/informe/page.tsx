import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerInformes } from "@/lib/finanzas";
import { listarCategoriasPropias } from "@/lib/finanzas-categorias";
import { ErrorCarga } from "../ErrorCarga";
import { InformeMensual } from "./InformeMensual";

export default async function AdminFinanzasInformePage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const propias = await listarCategoriasPropias(admin.id);
  const informes = propias.ok ? await obtenerInformes(admin.id, propias.data) : propias;

  return informes.ok ? <InformeMensual informes={informes.data} /> : <ErrorCarga mensaje={informes.error} />;
}

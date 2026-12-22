import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarSugerenciasAdmin } from "@/lib/nutricion-sugerencias";
import { PanelSugerencias } from "./PanelSugerencias";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

export default async function SugerenciasNutricionPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const sugerencias = await listarSugerenciasAdmin();

  return (
    <main className="w-full flex-1 px-4 py-5 sm:py-7 lg:px-6">
      <div className="flex flex-col gap-5">
        <EncabezadoAdmin
          titulo="Sugerencias"
          descripcion="Recetas que proponen los alumnos. Formalizá las que te sirvan o rechazalas."
        />

        <PanelSugerencias sugerenciasIniciales={sugerencias} />
      </div>
    </main>
  );
}

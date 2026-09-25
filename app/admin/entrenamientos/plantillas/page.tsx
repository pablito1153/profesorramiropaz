import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { listarPlantillas } from "@/lib/plantillas-admin";
import { listarPlantillasDia } from "@/lib/plantillas-dia-admin";
import { PanelPlantillas } from "./PanelPlantillas";

export default async function AdminPlantillasPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const [plantillas, plantillasDia] = await Promise.all([listarPlantillas(), listarPlantillasDia()]);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl xl:max-w-5xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Plantillas"
          descripcion="Grupos de ejercicios y días completos reutilizables para no armar la rutina de cada alumno desde cero."
        />

        <PanelPlantillas plantillasIniciales={plantillas} plantillasDiaIniciales={plantillasDia} />
      </div>
    </main>
  );
}

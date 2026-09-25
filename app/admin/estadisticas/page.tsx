import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { EstadisticasPanel } from "./EstadisticasPanel";

export default async function AdminEstadisticasPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Estadísticas"
          descripcion="Un vistazo general a alumnos, antropometrías y entrenamientos."
        />

        <EstadisticasPanel />
      </div>
    </main>
  );
}

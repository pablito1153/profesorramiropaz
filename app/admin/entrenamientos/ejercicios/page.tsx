import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { listarEjerciciosConMedia } from "@/lib/ejercicios-admin";
import { listarCategorias } from "@/lib/categorias-admin";
import { PlanillaEjercicios } from "./PlanillaEjercicios";

export default async function AdminEjerciciosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const [ejercicios, categorias] = await Promise.all([listarEjerciciosConMedia(), listarCategorias()]);

  return (
    <main className="w-full flex-1 px-4 py-5 sm:py-7 lg:px-6">
      <div className="flex flex-col gap-5">
        <EncabezadoAdmin
          titulo="Base de ejercicios"
          descripcion="Toda la base en una planilla: categoría, nombre y video de cada ejercicio, editables en la misma celda. El alumno ve estos videos desde su panel de entrenamientos."
        />

        <PlanillaEjercicios ejerciciosIniciales={ejercicios} categoriasIniciales={categorias} />
      </div>
    </main>
  );
}

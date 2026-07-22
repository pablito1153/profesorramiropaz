import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerAlumnoPorId } from "@/lib/rutina-admin";
import { AlumnoDetalle } from "./AlumnoDetalle";

export default async function AdminAlumnoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { id } = await params;
  const alumno = await obtenerAlumnoPorId(id);
  if (!alumno) redirect("/admin/entrenamientos/alumnos");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-5xl">
      <AlumnoDetalle alumnoInicial={alumno} />
    </main>
  );
}

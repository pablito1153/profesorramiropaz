import { redirect } from "next/navigation";
import { getAdminActual, listarAdmins } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { AlumnosPanel } from "./AlumnosPanel";
import { FILTROS, type Filtro } from "./tipos";

export default async function AdminAlumnosPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");
  const [admins, { filtro }] = await Promise.all([listarAdmins(), searchParams]);
  const filtroInicial = FILTROS.find((f) => f.valor === filtro)?.valor ?? ("todos" satisfies Filtro);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-7xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          titulo="Alumnos"
          descripcion="Dá de alta cuentas nuevas, gestioná el período de acceso de cada alumno y date de baja a los que dejaron de entrenar."
        />

        {/* La key hace que al llegar con otro ?filtro= (desde el Inicio) el panel arranque en ese filtro. */}
        <AlumnosPanel key={filtroInicial} admins={admins} adminActualId={admin.id} filtroInicial={filtroInicial} />
      </div>
    </main>
  );
}

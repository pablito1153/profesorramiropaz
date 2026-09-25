import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { CambiarPassword } from "@/app/admin/login/CambiarPassword";
import { AdminsPanel } from "./AdminsPanel";

export default async function AdminAdminsPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin titulo="Administradores" descripcion="Quién puede entrar al panel del profesor." />

        <AdminsPanel currentAdminId={admin.id} />

        <CambiarPassword />
      </div>
    </main>
  );
}

import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "../PestanasFinanzas";
import { RegistrarIngresoForm } from "./RegistrarIngresoForm";

export default async function AdminFinanzasRegistrarPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin eyebrow="Finanzas" titulo="Registrar ingreso" />
        <PestanasFinanzas activa="registrar" />
        <RegistrarIngresoForm />
      </div>
    </main>
  );
}

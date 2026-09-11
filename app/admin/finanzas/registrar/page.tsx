import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { RegistrarIngresoForm } from "./RegistrarIngresoForm";

export default async function AdminFinanzasRegistrarPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Finanzas</p>
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Registrar ingreso</h1>
        </header>
        <RegistrarIngresoForm />
      </div>
    </main>
  );
}

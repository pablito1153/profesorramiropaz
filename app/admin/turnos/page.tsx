import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { TurnosPanel } from "./TurnosPanel";
import { ClientesAntropometria } from "./ClientesAntropometria";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getTurnosAdmin } from "@/lib/turnos";

export default async function AdminTurnosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");
  const turnosIniciales = supabaseAdmin ? await getTurnosAdmin(supabaseAdmin) : [];

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-5xl">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin eyebrow="Antropometrías" titulo="Turnos" />

        <TurnosPanel turnosIniciales={turnosIniciales} />
        <ClientesAntropometria />
      </div>
    </main>
  );
}

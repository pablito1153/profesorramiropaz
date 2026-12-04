import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { ahoraArgentina, rangoMes } from "@/lib/fecha";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getProximosReservados, getTurnosPorRango, listarClientesAntropometria } from "@/lib/turnos";
import { AgendaTurnos } from "./AgendaTurnos";
import { ClientesAntropometria } from "./ClientesAntropometria";

export default async function AdminTurnosPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const [anio, mes] = ahoraArgentina().fecha.split("-").map(Number);
  const { desde, hasta } = rangoMes(anio, mes);
  const [proximos, turnosMes, clientes] = await Promise.all([
    getProximosReservados(supabaseAdmin),
    getTurnosPorRango(supabaseAdmin, desde, hasta),
    listarClientesAntropometria(supabaseAdmin),
  ]);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-6xl">
      <div className="flex flex-col gap-12">
        <AgendaTurnos proximosIniciales={proximos} turnosMesIniciales={turnosMes} clientesIniciales={clientes} />
        <ClientesAntropometria />
      </div>
    </main>
  );
}

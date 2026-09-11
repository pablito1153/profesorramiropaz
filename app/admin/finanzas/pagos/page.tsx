import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarEstadoDePagos } from "@/lib/finanzas";
import { hoyArgentina } from "@/lib/fecha";
import { PagosPanel } from "./PagosPanel";

export default async function AdminFinanzasPagosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { mes: mesParam } = await searchParams;
  const hoy = hoyArgentina();
  let anio = hoy.getFullYear();
  let mes = hoy.getMonth() + 1;
  if (mesParam && /^\d{4}-\d{2}$/.test(mesParam)) {
    [anio, mes] = mesParam.split("-").map(Number);
  }

  const filas = await listarEstadoDePagos(admin.id, anio, mes);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Finanzas</p>
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Estado de pagos</h1>
        </header>
        <PagosPanel filasIniciales={filas} />
      </div>
    </main>
  );
}

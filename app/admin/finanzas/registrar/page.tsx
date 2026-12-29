import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCategoriasPropias } from "@/lib/finanzas-categorias";
import { RegistrarGastoForm } from "./RegistrarGastoForm";
import { RegistrarIngresoForm } from "./RegistrarIngresoForm";

/** Ingreso | Gasto: dos links (la elección vive en la URL), mismo estilo que las pestañas. */
function SelectorTipo({ esGasto }: { esGasto: boolean }) {
  const clase = (activo: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-center text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light ${
      activo ? "bg-blue/15 text-blue-light" : "text-muted hover:text-blue-light"
    }`;
  return (
    <nav aria-label="Qué registrar" className="flex gap-1 rounded-full border border-surface-high p-1">
      <Link href="/admin/finanzas/registrar" aria-current={esGasto ? undefined : "page"} className={clase(!esGasto)}>
        Ingreso
      </Link>
      <Link href="/admin/finanzas/registrar?tipo=gasto" aria-current={esGasto ? "page" : undefined} className={clase(esGasto)}>
        Gasto
      </Link>
    </nav>
  );
}

export default async function AdminFinanzasRegistrarPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { tipo } = await searchParams;
  const esGasto = tipo === "gasto";
  // Si no se pueden leer las propias, igual se puede cargar con las generales.
  const propias = esGasto ? await listarCategoriasPropias(admin.id) : null;

  return (
    <div className="flex max-w-lg flex-col gap-4">
      <SelectorTipo esGasto={esGasto} />
      {esGasto ? <RegistrarGastoForm propias={propias?.ok ? propias.data : []} /> : <RegistrarIngresoForm />}
    </div>
  );
}

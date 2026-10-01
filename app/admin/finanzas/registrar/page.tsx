import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PestanasFinanzas } from "../PestanasFinanzas";
import { RegistrarGastoForm } from "./RegistrarGastoForm";
import { RegistrarIngresoForm } from "./RegistrarIngresoForm";

/** Ingreso | Gasto: dos links (la elección vive en la URL), mismo estilo que las pestañas. */
function SelectorTipo({ esGasto }: { esGasto: boolean }) {
  const clase = (activo: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-center text-sm font-bold transition-colors ${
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

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin eyebrow="Finanzas" titulo={esGasto ? "Registrar gasto" : "Registrar ingreso"} />
        <PestanasFinanzas activa="registrar" />
        <SelectorTipo esGasto={esGasto} />
        {esGasto ? <RegistrarGastoForm /> : <RegistrarIngresoForm />}
      </div>
    </main>
  );
}

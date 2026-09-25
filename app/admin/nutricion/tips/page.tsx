import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion } from "@/lib/nutricion";
import { listarTipsAdmin } from "@/lib/nutricion-tips";
import { esSeccionTip, type SeccionTip } from "@/lib/tips";
import { PanelTips } from "./PanelTips";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";

export default async function AdminTipsPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string; objetivo?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { seccion: seccionCruda, objetivo: slugObjetivo } = await searchParams;
  const seccion: SeccionTip = esSeccionTip(seccionCruda) ? seccionCruda : "contenido";

  // En la sección "objetivo" se trabaja de a un objetivo por vez (el de la
  // URL, o el primero). Suplementación queda afuera: tiene su propia sección.
  const { objetivos: todos } = await listarCatalogosNutricion();
  const objetivos = todos.filter((o) => o.slug !== "suplementacion");
  const objetivo =
    seccion === "objetivo" ? (objetivos.find((o) => o.slug === slugObjetivo) ?? objetivos[0] ?? null) : null;

  const tips = await listarTipsAdmin(seccion, objetivo?.id ?? null);

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin eyebrow="Nutrición" titulo="Tips" descripcion="Consejos cortos que ven los alumnos en Nutrición." />

        <PanelTips
          // Remonta el panel al cambiar de sección u objetivo: la lista local arranca de nuevo con lo del server.
          key={`${seccion}-${objetivo?.id ?? ""}`}
          tipsIniciales={tips}
          seccion={seccion}
          objetivos={objetivos.map((o) => ({ id: o.id, slug: o.slug, nombre: o.nombre }))}
          objetivo={objetivo ? { id: objetivo.id, slug: objetivo.slug, nombre: objetivo.nombre } : null}
        />
      </div>
    </main>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion } from "@/lib/nutricion";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { AvisoSuplementos } from "@/components/nutricion/suplementos/AvisoSuplementos";
import { GuiaSuplementos } from "@/components/nutricion/suplementos/GuiaSuplementos";
import { resumirFichas } from "@/components/nutricion/suplementos/resumir";

/**
 * Guía de suplementos: una tarjeta por ficha de la nutricionista, cada una con
 * su página. No es un recetario: las fichas dicen qué es cada suplemento, para
 * qué sirve, cuándo y cuánto (ver lib/ficha-suplemento.ts).
 */
export default async function SuplementacionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const catalogos = await listarCatalogosNutricion();
  const objetivo = catalogos.objetivos.find((item) => item.slug === "suplementacion");
  if (!objetivo) notFound();

  const suplementos = resumirFichas(await listarTipsPublicados("suplementacion"));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-3xl">
      <header className="flex flex-col gap-3 items-center text-center lg:items-start lg:text-left">
        <Link
          prefetch={false}
          href="/nutricion"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Nutrición
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Guía</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            {objetivo.nombre}
          </h1>
        </div>
        <p className="text-body">Qué es cada suplemento, para qué sirve, cuándo y cuánto se consume.</p>
      </header>

      <AvisoSuplementos />

      {suplementos.length > 0 ? (
        <GuiaSuplementos suplementos={suplementos} />
      ) : (
        <p className="rounded-lg border border-surface-high p-8 text-center text-sm text-muted">
          Todavía no hay fichas de suplementos.
        </p>
      )}
    </main>
  );
}

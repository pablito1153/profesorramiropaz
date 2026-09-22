import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { ListaTipsSuplementacion } from "@/components/nutricion/ListaTipsSuplementacion";
import { ExploradorRecetas } from "../ExploradorRecetas";

export default async function SuplementacionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const catalogos = await listarCatalogosNutricion();
  const objetivo = catalogos.objetivos.find((item) => item.slug === "suplementacion");
  if (!objetivo) notFound();

  const [recetas, tips] = await Promise.all([
    listarRecetasPublicadas(objetivo.id),
    listarTipsPublicados("suplementacion"),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-3 pr-12 lg:pr-0">
        <Link
          href="/nutricion"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Nutrición
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Sección</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            {objetivo.nombre}
          </h1>
        </div>
        <p className="text-body">{objetivo.descripcion}</p>
      </header>

      <ListaTipsSuplementacion tips={tips} />

      {recetas.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-ink">Recetas con suplementos</h2>
          <ExploradorRecetas recetas={recetas} categorias={catalogos.categorias} />
        </section>
      )}

      <DisclaimerNutricion />
    </main>
  );
}

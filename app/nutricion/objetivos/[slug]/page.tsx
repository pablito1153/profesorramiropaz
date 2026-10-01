import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarTipsDeObjetivo } from "@/lib/nutricion-tips";
import { explicacionDeObjetivo } from "@/lib/guia-objetivo";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { GuiaObjetivo } from "@/components/nutricion/GuiaObjetivo";
import { PlatoObjetivo } from "@/components/nutricion/PlatoObjetivo";
import { platoDeObjetivo } from "@/lib/plato-objetivo";
import { ExploradorRecetas } from "../../ExploradorRecetas";

export default async function ObjetivoNutricionPage({ params }: PageProps<"/nutricion/objetivos/[slug]">) {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const { slug } = await params;

  // La página propia de Suplementación muestra tips además de recetas, así que
  // es la única puerta: los chips de objetivo del detalle de receta linkean acá.
  if (slug === "suplementacion") redirect("/nutricion/suplementacion");

  const catalogos = await listarCatalogosNutricion();
  const objetivo = catalogos.objetivos.find((item) => item.slug === slug);
  if (!objetivo) notFound();

  const [recetas, tips] = await Promise.all([
    listarRecetasPublicadas(objetivo.id),
    listarTipsDeObjetivo(objetivo.id),
  ]);
  const plato = platoDeObjetivo(objetivo.slug);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-2xl">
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
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Objetivo</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            {objetivo.nombre}
          </h1>
        </div>
        <p className="text-body">{objetivo.descripcion}</p>
      </header>

      <GuiaObjetivo
        explicacion={explicacionDeObjetivo(objetivo.slug)}
        tips={tips.map((t) => ({ id: t.id, titulo: t.titulo, contenido: t.contenido }))}
      />
      {/* El plato va antes de las recetas: primero cómo armar la comida, después ideas concretas. */}
      {plato && <PlatoObjetivo opciones={plato} objetivo={objetivo.slug} />}
      <ExploradorRecetas recetas={recetas} categorias={catalogos.categorias} objetivo={objetivo.slug} />
      <DisclaimerNutricion />
    </main>
  );
}

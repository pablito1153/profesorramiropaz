import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { ExploradorRecetas } from "../ExploradorRecetas";

export default async function TodasLasRecetasPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [catalogos, recetas] = await Promise.all([
    listarCatalogosNutricion(),
    listarRecetasPublicadas(),
  ]);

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
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Biblioteca</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            Todas las recetas
          </h1>
        </div>
        <p className="text-body">Buscá por nombre o elegí el momento del día que más te sirva.</p>
      </header>

      <ExploradorRecetas recetas={recetas} categorias={catalogos.categorias} conBusqueda />
      <DisclaimerNutricion />
    </main>
  );
}

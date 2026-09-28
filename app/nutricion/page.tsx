import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { ModuloImc } from "@/components/nutricion/ModuloImc";
import { NutrientesNutricion } from "@/components/nutricion/NutrientesNutricion";
import { TipsNutricion } from "@/components/nutricion/TipsNutricion";
import { VideoGuiaNutricion } from "@/components/nutricion/VideoGuiaNutricion";
import { BibliotecaNutricion } from "./BibliotecaNutricion";
import { TabsNutricion } from "./TabsNutricion";

export default async function NutricionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [catalogos, recetas, medicionImc, tips] = await Promise.all([
    listarCatalogosNutricion(),
    listarRecetasPublicadas(),
    obtenerUltimaMedicionImc(),
    listarTipsPublicados("contenido"),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Ideas para tu día</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Nutrición
        </h1>
        {/* En un solo renglón también en celulares chicos: el tamaño baja con el ancho en vez de partir la frase. */}
        <p className="whitespace-nowrap text-[clamp(0.8125rem,3.6vw,1rem)] text-body">
          Recetas, nutrientes, tips y tu IMC.
        </p>
        <VideoGuiaNutricion />
      </header>

      <TabsNutricion activo="contenido" />

      <ModuloImc medicionInicial={medicionImc} objetivos={catalogos.objetivos} />

      <BibliotecaNutricion objetivos={catalogos.objetivos} recetas={recetas} />

      <NutrientesNutricion />

      <TipsNutricion tips={tips} />
    </main>
  );
}

import { PortadaTitulo } from "@/components/ritmo/Portada";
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
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 pb-8 lg:max-w-2xl">
      <PortadaTitulo verde titulo="Nutrición" bajada="Recetas, nutrientes, tips y tu IMC.">
        <VideoGuiaNutricion />
      </PortadaTitulo>

      <TabsNutricion activo="contenido" />

      <ModuloImc medicionInicial={medicionImc} objetivos={catalogos.objetivos} />

      <BibliotecaNutricion objetivos={catalogos.objetivos} recetas={recetas} />

      <NutrientesNutricion />

      <TipsNutricion tips={tips} />
    </main>
  );
}

import { PortadaTitulo } from "@/components/ritmo/Portada";
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { TipsNutricion } from "@/components/nutricion/TipsNutricion";
import { VideoGuiaNutricion } from "@/components/nutricion/VideoGuiaNutricion";
import { ahoraArgentina } from "@/lib/fecha";
import { comidaDeLaHora } from "@/lib/recetas-recomendadas";
import { ContenidoNutricion } from "./ContenidoNutricion";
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
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
      <PortadaTitulo verde titulo="Nutrición" bajada="Recetas, nutrientes, tips y tu IMC.">
        <VideoGuiaNutricion />
      </PortadaTitulo>

      <TabsNutricion activo="contenido" />

      <ContenidoNutricion
        medicionInicial={medicionImc}
        catalogos={catalogos}
        recetas={recetas}
        comidaInicial={comidaDeLaHora(ahoraArgentina().hora)}
        tips={<TipsNutricion tips={tips} />}
      />
    </main>
  );
}

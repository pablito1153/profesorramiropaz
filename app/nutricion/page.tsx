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
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
      <PortadaTitulo verde titulo="Nutrición" bajada="Recetas, nutrientes, tips y tu IMC.">
        <VideoGuiaNutricion />
      </PortadaTitulo>

      <TabsNutricion activo="contenido" />

      {/* En compu, las recetas a la izquierda y el IMC con los nutrientes al costado. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-2"><BibliotecaNutricion objetivos={catalogos.objetivos} recetas={recetas} /></div>
          <div className="order-4 empty:hidden"><TipsNutricion tips={tips} /></div>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-1"><ModuloImc medicionInicial={medicionImc} objetivos={catalogos.objetivos} /></div>
          <div className="order-3"><NutrientesNutricion /></div>
        </div>
      </div>
    </main>
  );
}

import { BibliotecaNutricion } from "@/app/nutricion/BibliotecaNutricion";
import { TabsNutricion } from "@/app/nutricion/TabsNutricion";
import { ModuloImc } from "@/components/nutricion/ModuloImc";
import { NutrientesNutricion } from "@/components/nutricion/NutrientesNutricion";
import { PortadaTitulo } from "@/components/ritmo/Portada";
import { CATALOGOS_DEMO, RECETAS_DEMO, hoyDemo, mover } from "../datos";

export default function ComidasDemo() {
  const fecha = mover(hoyDemo(), -6);
  return (
    <>
      <PortadaTitulo verde titulo="Nutrición" bajada="Recetas, nutrientes, tips y tu IMC." />
      <TabsNutricion activo="contenido" />
      <ModuloImc
        medicionInicial={{ id: "imc-demo", pesoKg: 63.4, alturaCm: 167, fecha, creadoEn: `${fecha}T12:00:00Z` }}
        objetivos={CATALOGOS_DEMO.objetivos}
      />
      <BibliotecaNutricion objetivos={CATALOGOS_DEMO.objetivos} recetas={RECETAS_DEMO} />
      <NutrientesNutricion />
    </>
  );
}

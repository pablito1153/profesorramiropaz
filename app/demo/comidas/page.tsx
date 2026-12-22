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
      {/* En compu, las recetas a la izquierda y el IMC con los nutrientes al costado. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-2"><BibliotecaNutricion objetivos={CATALOGOS_DEMO.objetivos} recetas={RECETAS_DEMO} /></div>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
          <div className="order-1"><ModuloImc
        medicionInicial={{ id: "imc-demo", pesoKg: 63.4, alturaCm: 167, fecha, creadoEn: `${fecha}T12:00:00Z` }}
        objetivos={CATALOGOS_DEMO.objetivos}
      /></div>
          <div className="order-3"><NutrientesNutricion /></div>
        </div>
      </div>
    </>
  );
}

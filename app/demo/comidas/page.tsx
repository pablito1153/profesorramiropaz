import { ContenidoNutricion } from "@/app/nutricion/ContenidoNutricion";
import { TabsNutricion } from "@/app/nutricion/TabsNutricion";
import { PortadaTitulo } from "@/components/ritmo/Portada";
import { ahoraArgentina } from "@/lib/fecha";
import { comidaDeLaHora } from "@/lib/recetas-recomendadas";
import { CATALOGOS_DEMO, RECETAS_DEMO, hoyDemo, mover } from "../datos";

export default function ComidasDemo() {
  const fecha = mover(hoyDemo(), -6);
  return (
    <>
      <PortadaTitulo verde titulo="Nutrición" bajada="Recetas, nutrientes, tips y tu IMC." />
      <TabsNutricion activo="contenido" />
      <ContenidoNutricion
        medicionInicial={{ id: "imc-demo", pesoKg: 63.4, alturaCm: 167, fecha, creadoEn: `${fecha}T12:00:00Z` }}
        catalogos={CATALOGOS_DEMO}
        recetas={RECETAS_DEMO}
        comidaInicial={comidaDeLaHora(ahoraArgentina().hora)}
      />
    </>
  );
}

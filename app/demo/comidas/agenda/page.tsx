import { AgendaNutricion } from "@/app/nutricion/agenda/AgendaNutricion";
import { TabsNutricion } from "@/app/nutricion/TabsNutricion";
import { PortadaTitulo } from "@/components/ritmo/Portada";
import { CATALOGOS_DEMO, RECETAS_DEMO, agendaDemo, hoyDemo } from "../../datos";

export default function AgendaDemo() {
  const hoy = hoyDemo();
  return (
    <>
      <PortadaTitulo verde titulo="Mis comidas" bajada="Organizá tu semana." />
      <TabsNutricion activo="agenda" />
      <AgendaNutricion
        categorias={CATALOGOS_DEMO.categorias}
        recetas={RECETAS_DEMO}
        comidasInicialesPorMes={agendaDemo(hoy)}
        hoy={hoy}
        suplementosDisponibles={[]}
        rutinaInicial={[]}
      />
    </>
  );
}

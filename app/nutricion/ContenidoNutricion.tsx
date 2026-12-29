"use client";

import { useState } from "react";
import type { CatalogosNutricion, RecetaNutricion } from "@/lib/nutricion";
import type { MedicionImc } from "@/lib/nutricion-imc";
import { objetivoDeMedicion } from "@/lib/recetas-recomendadas";
import { ModuloImc } from "@/components/nutricion/ModuloImc";
import { NutrientesNutricion } from "@/components/nutricion/NutrientesNutricion";
import { RecetasParaVos } from "@/components/nutricion/RecetasParaVos";
import { BibliotecaNutricion } from "./BibliotecaNutricion";

/**
 * La pestaña "Contenido" de Nutrición. Con el IMC cargado abre con las recetas
 * que le van; sin él, abre pidiéndolo, y al guardarlo las recetas aparecen ahí
 * mismo. En compu, las recetas a la izquierda y el IMC con los nutrientes al costado.
 */
export function ContenidoNutricion({
  medicionInicial,
  catalogos,
  recetas,
  comidaInicial,
  tips,
}: {
  medicionInicial: MedicionImc | null;
  catalogos: CatalogosNutricion;
  recetas: RecetaNutricion[];
  comidaInicial: string;
  tips?: React.ReactNode;
}) {
  const [medicion, setMedicion] = useState(medicionInicial);
  const objetivo = medicion && objetivoDeMedicion(medicion, catalogos.objetivos);

  return (
    <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
        {objetivo && (
          <div className="order-1 min-w-0 empty:hidden">
            <RecetasParaVos objetivo={objetivo} categorias={catalogos.categorias} recetas={recetas} comidaInicial={comidaInicial} />
          </div>
        )}
        <div className="order-3 min-w-0"><BibliotecaNutricion objetivos={catalogos.objetivos} recetas={recetas} /></div>
        <div className="order-5 min-w-0 empty:hidden">{tips}</div>
      </div>
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10">
        <div className="order-2 min-w-0"><ModuloImc medicionInicial={medicionInicial} alMedir={setMedicion} /></div>
        <div className="order-4 min-w-0"><NutrientesNutricion /></div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { GestionPlantillas } from "./GestionPlantillas";
import { GestionPlantillasDia } from "./GestionPlantillasDia";
import { ModalNuevaPlantilla } from "./ModalNuevaPlantilla";
import { listarPlantillasAction, listarPlantillasDiaAction } from "./actions";

/**
 * Las dos listas de plantillas y el botón que abre el creador. Tiene las
 * listas en un solo lugar porque el modal también las necesita, para ofrecer
 * de cuál partir al crear "desde otra plantilla".
 */
export function PanelPlantillas({
  plantillasIniciales,
  plantillasDiaIniciales,
}: {
  plantillasIniciales: Plantilla[];
  plantillasDiaIniciales: PlantillaDia[];
}) {
  const { confirm, dialog } = useConfirm();
  const [plantillas, setPlantillas] = useState(plantillasIniciales);
  const [plantillasDia, setPlantillasDia] = useState(plantillasDiaIniciales);
  const [modalAbierto, setModalAbierto] = useState(false);

  function recargarBloques() {
    listarPlantillasAction().then(setPlantillas);
  }

  function recargarDias() {
    listarPlantillasDiaAction().then(setPlantillasDia);
  }

  return (
    <div className="flex flex-col gap-8">
      {dialog}

      <button
        type="button"
        onClick={() => setModalAbierto(true)}
        className="glow-blue flex w-fit items-center gap-2 rounded-full bg-blue px-5 py-3 font-extrabold text-ink transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
      >
        <Plus className="h-4 w-4" />
        Nueva plantilla
      </button>

      <div className="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-10">
        <div className="flex flex-1 flex-col gap-6 xl:min-w-0">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
              Plantillas de bloque
            </h2>
            <p className="text-sm text-body">
              Un grupo de ejercicios reutilizable (ej: &quot;Calentamiento tren superior&quot;). Al aplicarla en el
              constructor, se carga como un bloque más, suelto y editable, sin depender de la plantilla original.
            </p>
          </div>

          <GestionPlantillas plantillas={plantillas} onCambio={recargarBloques} confirm={confirm} />
        </div>

        <div className="flex flex-1 flex-col gap-6 border-t border-surface-high pt-8 xl:min-w-0 xl:border-l xl:border-t-0 xl:pl-10 xl:pt-0">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Plantillas de día</h2>
            <p className="text-sm text-body">
              Días completos con todos sus bloques. Se arman acá, o desde el constructor de rutinas de un alumno con
              &quot;Guardar día como plantilla&quot;.
            </p>
          </div>

          <GestionPlantillasDia plantillas={plantillasDia} onCambio={recargarDias} confirm={confirm} />
        </div>
      </div>

      <ModalNuevaPlantilla
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        plantillas={plantillas}
        plantillasDia={plantillasDia}
      />
    </div>
  );
}

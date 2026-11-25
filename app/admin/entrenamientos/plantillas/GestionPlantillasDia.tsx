"use client";

import { Calendar, Layers } from "lucide-react";
import type { useConfirm } from "@/components/useConfirm";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { formatearRepeticiones } from "@/lib/repeticiones";
import { FilaPlantilla } from "./FilaPlantilla";
import { eliminarPlantillaDiaAction, renombrarPlantillaDiaAction } from "./actions";

/** Lista de plantillas de día completo: varios bloques con su nombre y orden. */
export function GestionPlantillasDia({
  plantillas,
  onCambio,
  confirm,
}: {
  plantillas: PlantillaDia[];
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  if (plantillas.length === 0) {
    return (
      <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
        Todavía no hay plantillas de día. Creá una con &quot;Nueva plantilla&quot;, o guardá un día armado desde el
        constructor de un alumno.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {plantillas.map((p) => {
        const totalEjercicios = p.bloques.reduce((n, b) => n + b.ejercicios.length, 0);
        return (
          <FilaPlantilla
            key={p.id}
            icono={Calendar}
            nombre={p.nombre}
            resumen={`${p.bloques.length} bloque${p.bloques.length === 1 ? "" : "s"} · ${totalEjercicios} ejercicio${
              totalEjercicios === 1 ? "" : "s"
            }`}
            hrefEditar={`/admin/entrenamientos/plantillas/editor?tipo=dia&id=${p.id}`}
            hrefDuplicar={`/admin/entrenamientos/plantillas/editor?tipo=dia&desde=${p.id}`}
            descripcionBorrado={`Se va a borrar "${p.nombre}" y sus ${p.bloques.length} bloque(s). No afecta rutinas ya asignadas a alumnos.`}
            onRenombrar={(nombre) => renombrarPlantillaDiaAction(p.id, nombre)}
            onEliminar={() => eliminarPlantillaDiaAction(p.id)}
            onCambio={onCambio}
            confirm={confirm}
          >
            {p.bloques.map((bloque) => (
              <div key={bloque.id} className="flex flex-col gap-1.5 rounded-md bg-surface-high p-3 text-sm">
                <span className="flex items-center gap-1.5 font-bold text-ink">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-blue-light" />
                  {bloque.nombre}
                </span>
                <ul className="flex flex-col gap-1 pl-5 text-body">
                  {bloque.ejercicios.map((ej) => (
                    <li key={ej.id}>
                      {ej.nombre}{" "}
                      <span className="text-muted">
                        ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida, alFallo: ej.alFallo, bajadas: ej.bajadas })}
                        {ej.sinPeso ? ", sin peso" : ""})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </FilaPlantilla>
        );
      })}
    </div>
  );
}

"use client";

import { Layers } from "lucide-react";
import type { useConfirm } from "@/components/useConfirm";
import type { Plantilla } from "@/lib/plantillas-admin";
import { formatearRepeticiones } from "@/lib/repeticiones";
import { FilaPlantilla } from "./FilaPlantilla";
import { eliminarPlantillaAction, renombrarPlantillaAction } from "./actions";

/**
 * Lista de plantillas de bloque: un grupo de ejercicios reutilizable. Acá se
 * ven, renombran, duplican y borran; para cambiarles el contenido se entra al
 * editor, igual que las de día.
 */
export function GestionPlantillas({
  plantillas,
  onCambio,
  confirm,
}: {
  plantillas: Plantilla[];
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  if (plantillas.length === 0) {
    return (
      <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
        Todavía no hay plantillas de bloque. Creá una con &quot;Nueva plantilla&quot;.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {plantillas.map((p) => (
        <FilaPlantilla
          key={p.id}
          icono={Layers}
          nombre={p.nombre}
          resumen={`${p.ejercicios.length} ejercicio${p.ejercicios.length === 1 ? "" : "s"}`}
          hrefEditar={`/admin/entrenamientos/plantillas/editor?tipo=bloque&id=${p.id}`}
          hrefDuplicar={`/admin/entrenamientos/plantillas/editor?tipo=bloque&desde=${p.id}`}
          descripcionBorrado={`Se va a borrar "${p.nombre}" y sus ${p.ejercicios.length} ejercicio(s). No afecta rutinas ya asignadas a alumnos.`}
          onRenombrar={(nombre) => renombrarPlantillaAction(p.id, nombre)}
          onEliminar={() => eliminarPlantillaAction(p.id)}
          onCambio={onCambio}
          confirm={confirm}
        >
          {p.ejercicios.length === 0 ? (
            <p className="text-sm text-muted">Sin ejercicios en esta plantilla.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {p.ejercicios.map((ej) => (
                <li key={ej.id} className="rounded-md bg-surface-high px-3 py-2 text-ink">
                  {ej.nombre}{" "}
                  <span className="text-muted">
                    ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida, alFallo: ej.alFallo, bajadas: ej.bajadas })}
                    {ej.sinPeso ? ", sin peso" : ""})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </FilaPlantilla>
      ))}
    </div>
  );
}

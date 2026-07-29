"use client";

import { useEffect, useState, useTransition } from "react";
import { Calendar, ChevronDown, Layers, Loader2, Pencil, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { formatearRepeticiones } from "@/lib/repeticiones";
import { eliminarPlantillaDiaAction, listarPlantillasDiaAction, renombrarPlantillaDiaAction } from "./actions";

/**
 * Gestión de plantillas de día completo: a diferencia de las de bloque, acá
 * la composición (qué bloques y ejercicios tiene) es de sólo lectura — se
 * arma desde el constructor de rutinas ("Guardar día como plantilla"), no
 * desde acá. Esta pantalla es para ver qué hay, renombrar y borrar.
 */
export function GestionPlantillasDia() {
  const { confirm, dialog } = useConfirm();
  const [plantillas, setPlantillas] = useState<PlantillaDia[] | null>(null);
  const [expandidaId, setExpandidaId] = useState<string | null>(null);

  function recargar() {
    listarPlantillasDiaAction().then(setPlantillas);
  }

  useEffect(() => {
    recargar();
  }, []);

  if (!plantillas) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-lg bg-surface p-8 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
        Cargando plantillas de día…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      {plantillas.length === 0 ? (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Todavía no hay plantillas de día. Se crean desde el constructor de rutinas de un alumno, con
          &quot;Guardar día como plantilla&quot;.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {plantillas.map((p) => (
            <FilaPlantillaDia
              key={p.id}
              plantilla={p}
              expandida={expandidaId === p.id}
              onToggle={() => setExpandidaId(expandidaId === p.id ? null : p.id)}
              onCambio={recargar}
              confirm={confirm}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FilaPlantillaDia({
  plantilla,
  expandida,
  onToggle,
  onCambio,
  confirm,
}: {
  plantilla: PlantillaDia;
  expandida: boolean;
  onToggle: () => void;
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(plantilla.nombre);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const totalEjercicios = plantilla.bloques.reduce((n, b) => n + b.ejercicios.length, 0);

  function guardarNombre() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("El nombre no puede estar vacío.");
      return;
    }
    if (limpio === plantilla.nombre) {
      setEditando(false);
      return;
    }
    startTransition(async () => {
      const res = await renombrarPlantillaDiaAction(plantilla.id, limpio);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar plantilla de día?",
      description: `Se va a borrar "${plantilla.nombre}" y sus ${plantilla.bloques.length} bloque(s). No afecta rutinas ya asignadas a alumnos.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarPlantillaDiaAction(plantilla.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardarNombre()}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm font-bold text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        ) : (
          <button onClick={onToggle} className="flex flex-1 items-center gap-2 text-left font-bold text-ink">
            <Calendar className="h-4 w-4 shrink-0 text-blue-light" />
            {plantilla.nombre}
            <span className="text-xs font-normal normal-case text-muted">
              {plantilla.bloques.length} bloque{plantilla.bloques.length === 1 ? "" : "s"} · {totalEjercicios}{" "}
              ejercicio{totalEjercicios === 1 ? "" : "s"}
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${expandida ? "rotate-180" : ""}`} />
          </button>
        )}
        <div className="flex shrink-0 items-center gap-4">
          {editando ? (
            <button
              onClick={guardarNombre}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <button
              onClick={() => setEditando(true)}
              aria-label={`Renombrar ${plantilla.nombre}`}
              className="p-1.5 text-muted transition-colors hover:text-blue-light"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${plantilla.nombre}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {expandida && (
        <div className="flex flex-col gap-2 border-t border-surface-high pt-3">
          {plantilla.bloques.map((bloque) => (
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
                      ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida })}
                      {ej.sinPeso ? ", sin peso" : ""})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

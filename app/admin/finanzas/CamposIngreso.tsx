"use client";

import type { ConceptoIngreso } from "@/lib/finanzas";

export type ValoresIngreso = {
  concepto: ConceptoIngreso;
  cantidad: string;
  descripcion: string;
  monto: string;
  fecha: string;
};

const claseCampo =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light";

export function valoresAFormData(v: ValoresIngreso): FormData {
  const formData = new FormData();
  formData.set("concepto", v.concepto);
  formData.set("monto", v.monto);
  formData.set("fecha", v.fecha);
  if (v.concepto === "antropometria") formData.set("cantidad", v.cantidad);
  else formData.set("descripcion", v.descripcion);
  return formData;
}

/** Los campos de un ingreso extra, compartidos por el alta y la edición. */
export function CamposIngreso({
  valores,
  onChange,
}: {
  valores: ValoresIngreso;
  onChange: (valores: ValoresIngreso) => void;
}) {
  const set = (cambios: Partial<ValoresIngreso>) => onChange({ ...valores, ...cambios });

  return (
    <>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Concepto</span>
        <select
          value={valores.concepto}
          onChange={(e) => set({ concepto: e.target.value as ConceptoIngreso })}
          className={claseCampo}
        >
          <option value="antropometria">Antropometrías</option>
          <option value="otro">Otro</option>
        </select>
      </label>

      {valores.concepto === "antropometria" ? (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Cantidad realizadas</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            placeholder="Ej: 4"
            value={valores.cantidad}
            onChange={(e) => set({ cantidad: e.target.value })}
            className={claseCampo}
          />
        </label>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Descripción</span>
          <input
            type="text"
            placeholder="Ej: Venta de suplemento"
            value={valores.descripcion}
            onChange={(e) => set({ descripcion: e.target.value })}
            className={claseCampo}
          />
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Monto total</span>
        <input
          type="number"
          inputMode="numeric"
          min="1"
          placeholder="Ej: 80000"
          value={valores.monto}
          onChange={(e) => set({ monto: e.target.value })}
          className={claseCampo}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Fecha</span>
        <input type="date" value={valores.fecha} onChange={(e) => set({ fecha: e.target.value })} className={claseCampo} />
      </label>
    </>
  );
}

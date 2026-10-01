"use client";

import { CATEGORIAS_GASTO, NOTA_GASTO_MAX, type CategoriaGasto } from "@/lib/finanzas-gastos";

export type ValoresGasto = {
  categoria: CategoriaGasto;
  nota: string;
  monto: string;
  fecha: string;
};

const claseCampo =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light";

export function valoresGastoAFormData(v: ValoresGasto): FormData {
  const formData = new FormData();
  formData.set("categoria", v.categoria);
  formData.set("nota", v.nota);
  formData.set("monto", v.monto);
  formData.set("fecha", v.fecha);
  return formData;
}

/** Los campos de un gasto, compartidos por el alta y la edición. */
export function CamposGasto({
  valores,
  onChange,
}: {
  valores: ValoresGasto;
  onChange: (valores: ValoresGasto) => void;
}) {
  const set = (cambios: Partial<ValoresGasto>) => onChange({ ...valores, ...cambios });
  const notaObligatoria = valores.categoria === "otros";

  return (
    <>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Categoría</span>
        <select
          value={valores.categoria}
          onChange={(e) => set({ categoria: e.target.value as CategoriaGasto })}
          className={claseCampo}
        >
          {CATEGORIAS_GASTO.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.etiqueta}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Monto</span>
        <input
          type="number"
          inputMode="numeric"
          min="1"
          placeholder="Ej: 150000"
          value={valores.monto}
          onChange={(e) => set({ monto: e.target.value })}
          className={claseCampo}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">{notaObligatoria ? "Nota (obligatoria en Otros)" : "Nota (opcional)"}</span>
        <input
          type="text"
          maxLength={NOTA_GASTO_MAX}
          placeholder={notaObligatoria ? "Ej: Lapiceras y carpetas" : "Ej: Barras nuevas"}
          value={valores.nota}
          onChange={(e) => set({ nota: e.target.value })}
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

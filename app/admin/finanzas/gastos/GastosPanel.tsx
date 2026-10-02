"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { CATEGORIAS_GASTO, NOTA_GASTO_MAX, etiquetaCategoriaGasto, type CategoriaGasto } from "@/lib/finanzas-gastos";
import type { Gasto } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import { actualizarGastoAction, eliminarGastoAction, registrarGastoAction } from "../actions";
import { valoresGastoAFormData, type ValoresGasto } from "../CamposGasto";
import {
  CampoMonto,
  claseCampo,
  claseCelda,
  claseEncabezado,
  claseFila,
  claseFilaNueva,
  claseFilaTotal,
  FilaAviso,
  Planilla,
  teclasDeCelda,
  useBorradorFila,
} from "../planilla";

const COLUMNAS = 5;

/** Lo que se lee de un gasto en los avisos: la nota si la tiene, si no la categoría. */
function titulo(gasto: Gasto): string {
  return gasto.nota ?? etiquetaCategoriaGasto(gasto.categoria);
}

function valoresDe(gasto: Gasto): ValoresGasto {
  return { categoria: gasto.categoria, nota: gasto.nota ?? "", monto: String(gasto.monto), fecha: gasto.fecha };
}

function SelectorCategoria({
  valor,
  onChange,
  ariaLabel,
}: {
  valor: CategoriaGasto;
  onChange: (categoria: CategoriaGasto) => void;
  ariaLabel: string;
}) {
  return (
    <select
      value={valor}
      onChange={(e) => onChange(e.target.value as CategoriaGasto)}
      aria-label={ariaLabel}
      className={claseCampo}
    >
      {CATEGORIAS_GASTO.map((c) => (
        <option key={c.codigo} value={c.codigo}>
          {c.etiqueta}
        </option>
      ))}
    </select>
  );
}

/**
 * Un gasto como fila de planilla: cada celda guarda al salir de ella (la
 * categoría, al elegirla). Si el servidor la rechaza, el borrador se queda
 * para corregirlo — p. ej. pasar a "Otros" pide escribir la nota — y el aviso
 * ofrece volver a lo guardado.
 */
function FilaGasto({ gasto, confirm }: { gasto: Gasto; confirm: ReturnType<typeof useConfirm>["confirm"] }) {
  const guardado = valoresDe(gasto);
  const { borrador, setBorrador, sinCambios, deshacer } = useBorradorFila(guardado);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nombre = titulo(gasto);

  function guardar(valores: ValoresGasto) {
    setError(null);
    startTransition(async () => {
      const res = await actualizarGastoAction(gasto.id, valoresGastoAFormData(valores));
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar el gasto.");
    });
  }

  function confirmarCelda() {
    if (!sinCambios) guardar(borrador);
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar gasto?",
      description: `Se borra "${nombre}" por ${formatearPesos(gasto.monto)} del ${fechaCorta(gasto.fecha)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarGastoAction(gasto.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar el gasto.");
    });
  }

  function deshacerTodo() {
    deshacer();
    setError(null);
  }

  return (
    <>
      <tr className={claseFila}>
        <td className={claseCelda}>
          <input
            type="date"
            value={borrador.fecha}
            onChange={(e) => setBorrador((v) => ({ ...v, fecha: e.target.value }))}
            onBlur={confirmarCelda}
            onKeyDown={teclasDeCelda(() => setBorrador((v) => ({ ...v, fecha: guardado.fecha })))}
            aria-label={`Fecha de ${nombre}`}
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <SelectorCategoria
            valor={borrador.categoria}
            onChange={(categoria) => {
              const valores = { ...borrador, categoria };
              setBorrador(valores);
              guardar(valores);
            }}
            ariaLabel={`Categoría de ${nombre}`}
          />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            value={borrador.nota}
            maxLength={NOTA_GASTO_MAX}
            onChange={(e) => setBorrador((v) => ({ ...v, nota: e.target.value }))}
            onBlur={confirmarCelda}
            onKeyDown={teclasDeCelda(() => setBorrador((v) => ({ ...v, nota: guardado.nota })))}
            placeholder={borrador.categoria === "otros" ? "Obligatoria en Otros" : "—"}
            aria-label={`Nota de ${nombre}`}
            className={claseCampo}
          />
        </td>
        <td className={claseCelda}>
          <CampoMonto
            valor={borrador.monto}
            onChange={(monto) => setBorrador((v) => ({ ...v, monto }))}
            onConfirmar={confirmarCelda}
            onCancelar={() => setBorrador((v) => ({ ...v, monto: guardado.monto }))}
            ariaLabel={`Monto de ${nombre}`}
          />
        </td>
        <td className={`${claseCelda} w-10 text-center`}>
          {pending ? (
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted" />
          ) : (
            <button
              type="button"
              onClick={eliminar}
              aria-label={`Eliminar gasto: ${nombre}`}
              className="p-1.5 text-muted transition-colors hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </td>
      </tr>
      {error && <FilaAviso columnas={COLUMNAS} mensaje={error} onDeshacer={sinCambios ? undefined : deshacerTodo} />}
    </>
  );
}

/** La última fila: cargar un gasto sin salir de la planilla. Fecha y categoría se quedan para cargar el siguiente. */
function FilaNuevoGasto({ fechaPorDefecto }: { fechaPorDefecto: string }) {
  const [valores, setValores] = useState<ValoresGasto>({ categoria: "alquiler", nota: "", monto: "", fecha: fechaPorDefecto });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (cambios: Partial<ValoresGasto>) => setValores((v) => ({ ...v, ...cambios }));

  function crear() {
    if (!valores.monto.trim() || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await registrarGastoAction(undefined, valoresGastoAFormData(valores));
      if (res?.ok) set({ nota: "", monto: "" });
      else setError(res?.error ?? "No se pudo registrar el gasto.");
    });
  }

  const alEnter = (e: React.KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && crear();

  return (
    <>
      <tr className={claseFilaNueva}>
        <td className={claseCelda}>
          <input
            type="date"
            value={valores.fecha}
            onChange={(e) => set({ fecha: e.target.value })}
            onKeyDown={alEnter}
            aria-label="Fecha del gasto nuevo"
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <SelectorCategoria
            valor={valores.categoria}
            onChange={(categoria) => set({ categoria })}
            ariaLabel="Categoría del gasto nuevo"
          />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            value={valores.nota}
            maxLength={NOTA_GASTO_MAX}
            onChange={(e) => set({ nota: e.target.value })}
            onKeyDown={alEnter}
            placeholder={valores.categoria === "otros" ? "Nota (obligatoria en Otros)" : "Nota (opcional)"}
            aria-label="Nota del gasto nuevo"
            className={claseCampo}
          />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            inputMode="numeric"
            value={valores.monto}
            onChange={(e) => set({ monto: e.target.value })}
            onKeyDown={alEnter}
            placeholder="Monto"
            aria-label="Monto del gasto nuevo"
            className={`${claseCampo} text-right tabular-nums`}
          />
        </td>
        <td className={`${claseCelda} text-center`}>
          <button
            type="button"
            onClick={crear}
            disabled={pending || !valores.monto.trim()}
            aria-label="Agregar gasto"
            className="p-1.5 text-blue-light transition-opacity disabled:opacity-30"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </button>
        </td>
      </tr>
      {error && <FilaAviso columnas={COLUMNAS} mensaje={error} />}
    </>
  );
}

export function GastosPanel({ gastos, fechaPorDefecto }: { gastos: Gasto[]; fechaPorDefecto: string }) {
  const { confirm, dialog } = useConfirm();
  const total = gastos.reduce((acc, g) => acc + g.monto, 0);

  return (
    <>
      <Planilla anchoMinimo="44rem">
        <thead>
          <tr>
            <th className={`${claseEncabezado} w-40`}>Fecha</th>
            <th className={`${claseEncabezado} w-48`}>Categoría</th>
            <th className={claseEncabezado}>Nota</th>
            <th className={`${claseEncabezado} w-36 text-right`}>Monto</th>
            <th className={`${claseEncabezado} w-10`} aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {gastos.map((g) => (
            <FilaGasto key={g.id} gasto={g} confirm={confirm} />
          ))}
          {gastos.length === 0 && (
            <tr className="border-b border-surface-high">
              <td colSpan={COLUMNAS} className="px-3 py-4 text-center text-sm text-muted">
                Todavía no registraste gastos este mes. Cargá el primero en la fila de abajo.
              </td>
            </tr>
          )}
          {/* La clave la reinicia al cambiar de mes: arranca con una fecha de ese mes. */}
          <FilaNuevoGasto key={fechaPorDefecto} fechaPorDefecto={fechaPorDefecto} />
        </tbody>
        <tfoot>
          <tr className={claseFilaTotal}>
            <td colSpan={3} className="px-2 py-2">
              Total · {gastos.length} {gastos.length === 1 ? "gasto" : "gastos"}
            </td>
            <td className="px-2 py-2 text-right tabular-nums">{formatearPesos(total)}</td>
            <td />
          </tr>
        </tfoot>
      </Planilla>
      {dialog}
    </>
  );
}

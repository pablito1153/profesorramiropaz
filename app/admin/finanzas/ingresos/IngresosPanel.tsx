"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { ConceptoIngreso, IngresoExtra } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import { actualizarIngresoExtraAction, eliminarIngresoExtraAction, registrarIngresoExtraAction } from "../actions";
import { valoresAFormData, type ValoresIngreso } from "../CamposIngreso";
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

function titulo(ingreso: IngresoExtra): string {
  if (ingreso.concepto === "antropometria") {
    return `${ingreso.cantidad} ${ingreso.cantidad === 1 ? "antropometría" : "antropometrías"}`;
  }
  return ingreso.descripcion ?? "Otro ingreso";
}

function valoresDe(ingreso: IngresoExtra): ValoresIngreso {
  return {
    concepto: ingreso.concepto,
    cantidad: ingreso.cantidad === null ? "" : String(ingreso.cantidad),
    descripcion: ingreso.descripcion ?? "",
    monto: String(ingreso.monto),
    fecha: ingreso.fecha,
  };
}

function SelectorConcepto({
  valor,
  onChange,
  ariaLabel,
}: {
  valor: ConceptoIngreso;
  onChange: (concepto: ConceptoIngreso) => void;
  ariaLabel: string;
}) {
  return (
    <select
      value={valor}
      onChange={(e) => onChange(e.target.value as ConceptoIngreso)}
      aria-label={ariaLabel}
      className={claseCampo}
    >
      <option value="antropometria">Antropometrías</option>
      <option value="otro">Otro</option>
    </select>
  );
}

/**
 * La celda "Detalle" cambia según el concepto: cuántas antropometrías se
 * hicieron, o qué fue el ingreso cuando es "Otro". Es la misma columna para
 * no dejar media planilla vacía.
 */
function CampoDetalle({
  valores,
  onChange,
  onBlur,
  onKeyDown,
  ariaLabel,
}: {
  valores: ValoresIngreso;
  onChange: (cambios: Partial<ValoresIngreso>) => void;
  onBlur?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  ariaLabel: string;
}) {
  if (valores.concepto === "antropometria") {
    return (
      <div className="flex items-center">
        <input
          type="text"
          inputMode="numeric"
          value={valores.cantidad}
          onChange={(e) => onChange({ cantidad: e.target.value })}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          placeholder="Cantidad"
          aria-label={`${ariaLabel}: cantidad de antropometrías`}
          className={`${claseCampo.replace("w-full", "w-16")} tabular-nums`}
        />
        <span className="shrink-0 pr-2 text-sm text-muted">{valores.cantidad.trim() === "1" ? "realizada" : "realizadas"}</span>
      </div>
    );
  }
  return (
    <input
      type="text"
      value={valores.descripcion}
      onChange={(e) => onChange({ descripcion: e.target.value })}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      placeholder="Ej: Venta de suplemento"
      aria-label={`${ariaLabel}: descripción`}
      className={claseCampo}
    />
  );
}

/**
 * Un ingreso como fila de planilla: cada celda guarda al salir de ella (el
 * concepto, al elegirlo). Si el servidor la rechaza — p. ej. pasar a "Otro"
 * sin descripción — el borrador se queda para completarlo y el aviso ofrece
 * volver a lo guardado.
 */
function FilaIngreso({ ingreso, confirm }: { ingreso: IngresoExtra; confirm: ReturnType<typeof useConfirm>["confirm"] }) {
  const guardado = valoresDe(ingreso);
  const { borrador, setBorrador, sinCambios, deshacer } = useBorradorFila(guardado);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nombre = titulo(ingreso);
  const set = (cambios: Partial<ValoresIngreso>) => setBorrador((v) => ({ ...v, ...cambios }));

  function guardar(valores: ValoresIngreso) {
    setError(null);
    startTransition(async () => {
      const res = await actualizarIngresoExtraAction(ingreso.id, valoresAFormData(valores));
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar el ingreso.");
    });
  }

  function confirmarCelda() {
    if (!sinCambios) guardar(borrador);
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar ingreso?",
      description: `Se borra "${nombre}" por ${formatearPesos(ingreso.monto)} del ${fechaCorta(ingreso.fecha)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarIngresoExtraAction(ingreso.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar el ingreso.");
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
            onChange={(e) => set({ fecha: e.target.value })}
            onBlur={confirmarCelda}
            onKeyDown={teclasDeCelda(() => set({ fecha: guardado.fecha }))}
            aria-label={`Fecha de ${nombre}`}
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <SelectorConcepto
            valor={borrador.concepto}
            onChange={(concepto) => {
              const valores = { ...borrador, concepto };
              setBorrador(valores);
              guardar(valores);
            }}
            ariaLabel={`Concepto de ${nombre}`}
          />
        </td>
        <td className={claseCelda}>
          <CampoDetalle
            valores={borrador}
            onChange={set}
            onBlur={confirmarCelda}
            onKeyDown={teclasDeCelda(() => set({ cantidad: guardado.cantidad, descripcion: guardado.descripcion }))}
            ariaLabel={nombre}
          />
        </td>
        <td className={claseCelda}>
          <CampoMonto
            valor={borrador.monto}
            onChange={(monto) => set({ monto })}
            onConfirmar={confirmarCelda}
            onCancelar={() => set({ monto: guardado.monto })}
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
              aria-label={`Eliminar ingreso: ${nombre}`}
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

/** La última fila: cargar un ingreso sin salir de la planilla. Fecha y concepto se quedan para cargar el siguiente. */
function FilaNuevoIngreso({ fechaPorDefecto }: { fechaPorDefecto: string }) {
  const [valores, setValores] = useState<ValoresIngreso>({
    concepto: "antropometria",
    cantidad: "",
    descripcion: "",
    monto: "",
    fecha: fechaPorDefecto,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (cambios: Partial<ValoresIngreso>) => setValores((v) => ({ ...v, ...cambios }));

  function crear() {
    if (!valores.monto.trim() || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await registrarIngresoExtraAction(undefined, valoresAFormData(valores));
      if (res?.ok) set({ cantidad: "", descripcion: "", monto: "" });
      else setError(res?.error ?? "No se pudo registrar el ingreso.");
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
            aria-label="Fecha del ingreso nuevo"
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <SelectorConcepto
            valor={valores.concepto}
            onChange={(concepto) => set({ concepto })}
            ariaLabel="Concepto del ingreso nuevo"
          />
        </td>
        <td className={claseCelda}>
          <CampoDetalle valores={valores} onChange={set} onKeyDown={alEnter} ariaLabel="Ingreso nuevo" />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            inputMode="numeric"
            value={valores.monto}
            onChange={(e) => set({ monto: e.target.value })}
            onKeyDown={alEnter}
            placeholder="Monto total"
            aria-label="Monto del ingreso nuevo"
            className={`${claseCampo} text-right tabular-nums`}
          />
        </td>
        <td className={`${claseCelda} text-center`}>
          <button
            type="button"
            onClick={crear}
            disabled={pending || !valores.monto.trim()}
            aria-label="Agregar ingreso"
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

export function IngresosPanel({ ingresos, fechaPorDefecto }: { ingresos: IngresoExtra[]; fechaPorDefecto: string }) {
  const { confirm, dialog } = useConfirm();
  const total = ingresos.reduce((acc, i) => acc + i.monto, 0);

  return (
    <>
      <Planilla anchoMinimo="44rem">
        <thead>
          <tr>
            <th className={`${claseEncabezado} w-40`}>Fecha</th>
            <th className={`${claseEncabezado} w-44`}>Concepto</th>
            <th className={claseEncabezado}>Detalle</th>
            <th className={`${claseEncabezado} w-36 text-right`}>Monto</th>
            <th className={`${claseEncabezado} w-10`} aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {ingresos.map((i) => (
            <FilaIngreso key={i.id} ingreso={i} confirm={confirm} />
          ))}
          {ingresos.length === 0 && (
            <tr className="border-b border-surface-high">
              <td colSpan={COLUMNAS} className="px-3 py-4 text-center text-sm text-muted">
                No hay ingresos extra cargados este mes. Cargá el primero en la fila de abajo.
              </td>
            </tr>
          )}
          {/* La clave la reinicia al cambiar de mes: arranca con una fecha de ese mes. */}
          <FilaNuevoIngreso key={fechaPorDefecto} fechaPorDefecto={fechaPorDefecto} />
        </tbody>
        <tfoot>
          <tr className={claseFilaTotal}>
            <td colSpan={3} className="px-2 py-2">
              Total · {ingresos.length} {ingresos.length === 1 ? "ingreso" : "ingresos"}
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

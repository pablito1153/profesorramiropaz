"use client";

import { useRef, useState, useTransition } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import type { EstadoDePagos, FilaCuota, PeriodoSinCuota } from "@/lib/finanzas";
import { esMontoAtipico } from "@/lib/finanzas-montos";
import { MODALIDADES, esModalidad } from "@/lib/finanzas-modalidad";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import {
  actualizarFechaPagoCuotaAction,
  actualizarModalidadCuotaAction,
  actualizarMontoCuotaAction,
  cambiarEstadoCuotaAction,
  crearCuotaDelPeriodoActualAction,
  eliminarCuotaAction,
} from "../actions";
import {
  CampoMonto,
  claseCampo,
  claseCelda,
  claseEncabezado,
  claseFila,
  FilaAviso,
  Planilla,
  teclasDeCelda,
  useBorradorFila,
} from "../planilla";

type Confirmar = ReturnType<typeof useConfirm>["confirm"];

const COLUMNAS = 7;

/** "" → null; entero ≥ 0 → número; cualquier otra cosa → undefined (inválido). */
function leerMonto(texto: string): number | null | undefined {
  const limpio = texto.trim();
  if (limpio === "") return null;
  const n = Number(limpio);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

async function confirmarSiAtipico(confirm: Confirmar, monto: number | null, referencia: number | null) {
  if (!esMontoAtipico(monto, referencia)) return true;
  return confirm({
    title: "¿Monto correcto?",
    description: `${formatearPesos(monto)} es muy distinto a la cuota anterior de este alumno (${formatearPesos(referencia)}). ¿Lo guardamos igual?`,
    confirmLabel: "Sí, guardar",
  });
}

function CeldaAlumno({ nombre, eliminado }: { nombre: string; eliminado?: boolean }) {
  return (
    <td className={`${claseCelda} px-2 py-1.5 text-sm font-bold text-ink`}>
      {nombre}
      {eliminado && <span className="ml-1.5 text-xs font-normal text-muted">(alumno eliminado)</span>}
    </td>
  );
}

function CeldaPeriodo({ inicio }: { inicio: string }) {
  return <td className={`${claseCelda} px-2 py-1.5 text-sm tabular-nums text-muted`}>Desde el {fechaCorta(inicio)}</td>;
}

/**
 * Una cuota como fila de planilla: monto y fecha de cobro se editan en la celda
 * y se guardan al salir de ella; el estado es un botón que alterna. Después de
 * cada acción el servidor revalida la página y la fila puede cambiar de grupo.
 */
function FilaDeCuota({ cuota, confirm }: { cuota: FilaCuota; confirm: Confirmar }) {
  const guardado = { monto: cuota.monto === null ? "" : String(cuota.monto), fechaPago: cuota.fechaPago ?? "" };
  const { borrador, setBorrador, deshacer } = useBorradorFila(guardado);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Blur y Enter pueden dispararse juntos: esto evita mandar el mismo monto dos veces.
  const guardando = useRef(false);
  const pagada = cuota.estadoPago === "pagado";
  const montoSinGuardar = borrador.monto.trim() !== guardado.monto;

  async function guardarMonto() {
    if (!montoSinGuardar || guardando.current) return;
    const monto = leerMonto(borrador.monto);
    if (monto === undefined) {
      setError("El monto tiene que ser un número entero mayor o igual a 0.");
      return;
    }
    guardando.current = true;
    if (!(await confirmarSiAtipico(confirm, monto, cuota.montoReferencia))) {
      guardando.current = false;
      setBorrador((v) => ({ ...v, monto: guardado.monto }));
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await actualizarMontoCuotaAction(cuota.id, monto);
      guardando.current = false;
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar el monto.");
    });
  }

  function cambiarModalidad(valor: string) {
    if (valor !== "" && !esModalidad(valor)) return;
    setError(null);
    startTransition(async () => {
      const res = await actualizarModalidadCuotaAction(cuota.id, valor === "" ? "" : (valor as "presencial" | "online"));
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar la modalidad.");
    });
  }

  function guardarFechaPago() {
    const fecha = borrador.fechaPago;
    if (!fecha || fecha === guardado.fechaPago) {
      setBorrador((v) => ({ ...v, fechaPago: guardado.fechaPago }));
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await actualizarFechaPagoCuotaAction(cuota.id, fecha);
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar la fecha de pago.");
    });
  }

  function alternarEstado() {
    if (!pagada) {
      if (montoSinGuardar) {
        setError("Guardá el monto antes de marcar la cuota como pagada.");
        return;
      }
      if (!(cuota.monto !== null && cuota.monto > 0)) {
        setError("Cargá un monto mayor a $0 antes de marcar la cuota como pagada.");
        return;
      }
    }
    setError(null);
    startTransition(async () => {
      const res = await cambiarEstadoCuotaAction(cuota.id, pagada ? "pendiente" : "pagado");
      if (!res?.ok) setError(res?.error ?? "No se pudo cambiar el estado.");
    });
  }

  async function eliminar() {
    const cobrada =
      pagada && cuota.fechaPago
        ? ` Estaba cobrada el ${fechaCorta(cuota.fechaPago)}${cuota.monto ? ` por ${formatearPesos(cuota.monto)}` : ""}: deja de contar como ingreso.`
        : "";
    const actual =
      cuota.vigente && cuota.alumnoId
        ? " Si es la del período actual del alumno, vuelve a aparecer en \"Períodos actuales sin cuota\"."
        : "";
    const ok = await confirm({
      title: "¿Eliminar cuota?",
      description: `Se borra la cuota de ${cuota.alumnoNombre} del período que arrancó el ${fechaCorta(cuota.periodoInicio)}.${cobrada}${actual} No se puede deshacer.`,
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarCuotaAction(cuota.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar la cuota.");
    });
  }

  return (
    <>
      <tr className={claseFila}>
        <CeldaAlumno nombre={cuota.alumnoNombre} eliminado={cuota.alumnoId === null} />
        <CeldaPeriodo inicio={cuota.periodoInicio} />
        <td className={claseCelda}>
          <select
            value={cuota.modalidad ?? ""}
            onChange={(e) => cambiarModalidad(e.target.value)}
            disabled={pending}
            aria-label={`Modalidad de la cuota de ${cuota.alumnoNombre}`}
            className={`${claseCampo} ${cuota.modalidad ? "" : "text-muted"}`}
          >
            <option value="">Sin marcar</option>
            {MODALIDADES.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.etiqueta}
              </option>
            ))}
          </select>
        </td>
        <td className={claseCelda}>
          <CampoMonto
            valor={borrador.monto}
            onChange={(monto) => setBorrador((v) => ({ ...v, monto }))}
            onConfirmar={guardarMonto}
            onCancelar={() => setBorrador((v) => ({ ...v, monto: guardado.monto }))}
            ariaLabel={`Monto de la cuota de ${cuota.alumnoNombre}`}
            placeholder="Sin monto"
          />
        </td>
        <td className={`${claseCelda} px-1.5 py-1`}>
          <button
            type="button"
            onClick={alternarEstado}
            disabled={pending}
            aria-pressed={pagada}
            aria-label={`Cuota de ${cuota.alumnoNombre}: ${pagada ? "pagada, marcar como pendiente" : "pendiente, marcar como pagada"}`}
            // Lo pendiente pide una acción (borde coral); lo pagado ya está resuelto y descansa (superficie alta).
            className={`flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light disabled:opacity-50 ${
              pagada
                ? "bg-surface-high text-ink hover:bg-surface-high/70"
                : "border border-blue-light/60 text-blue-light hover:bg-blue/10"
            }`}
          >
            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : pagada && <Check className="h-3 w-3 text-blue-light" />}
            {pagada ? "Pagada" : "Pendiente"}
          </button>
        </td>
        <td className={claseCelda}>
          {pagada && cuota.fechaPago ? (
            <input
              type="date"
              value={borrador.fechaPago}
              onChange={(e) => setBorrador((v) => ({ ...v, fechaPago: e.target.value }))}
              onBlur={guardarFechaPago}
              onKeyDown={teclasDeCelda(() => setBorrador((v) => ({ ...v, fechaPago: guardado.fechaPago })))}
              aria-label={`Fecha de pago de la cuota de ${cuota.alumnoNombre}`}
              className={`${claseCampo} tabular-nums`}
            />
          ) : (
            <span className="block px-2 text-sm text-muted">—</span>
          )}
        </td>
        <td className={`${claseCelda} w-10 text-center`}>
          <button
            type="button"
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar la cuota de ${cuota.alumnoNombre}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </td>
      </tr>
      {error && (
        <FilaAviso
          columnas={COLUMNAS}
          mensaje={error}
          onDeshacer={
            montoSinGuardar
              ? () => {
                  deshacer();
                  setError(null);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

function FilaSinCuota({ periodo }: { periodo: PeriodoSinCuota }) {
  const [borrador, setBorrador] = useState(periodo.montoSugerido === null ? "" : String(periodo.montoSugerido));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function crear() {
    const monto = leerMonto(borrador);
    if (monto === undefined) {
      setError("El monto tiene que ser un número entero mayor o igual a 0.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await crearCuotaDelPeriodoActualAction(periodo.alumnoId, monto);
      if (!res?.ok) setError(res?.error ?? "No se pudo crear la cuota.");
    });
  }

  return (
    <>
      <tr className={claseFila}>
        <CeldaAlumno nombre={periodo.alumnoNombre} />
        <CeldaPeriodo inicio={periodo.periodoInicio} />
        <td className={claseCelda}>
          <span className="block px-2 text-sm text-muted" title="Hereda la modalidad de la cuota anterior del alumno">
            Hereda
          </span>
        </td>
        <td className={claseCelda}>
          <CampoMonto
            valor={borrador}
            onChange={setBorrador}
            ariaLabel={`Monto de la cuota de ${periodo.alumnoNombre}`}
            placeholder="Sin monto"
          />
        </td>
        <td className={`${claseCelda} px-1.5 py-1`}>
          <button
            type="button"
            onClick={crear}
            disabled={pending}
            className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-surface-high px-3 py-1 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            Crear cuota
          </button>
        </td>
        <td className={claseCelda}>
          <span className="block px-2 text-sm text-muted">—</span>
        </td>
        <td className={claseCelda} />
      </tr>
      {error && <FilaAviso columnas={COLUMNAS} mensaje={error} />}
    </>
  );
}

/** El título de un bloque de la planilla, como una fila separadora de Excel. */
function FilaGrupo({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <tr className="border-b border-surface-high bg-night">
      <th colSpan={COLUMNAS} scope="colgroup" className="px-2 pb-2 pt-5 text-left font-normal">
        <span className="block text-sm font-bold text-ink">{titulo}</span>
        <span className="block text-xs text-muted">{detalle}</span>
      </th>
    </tr>
  );
}

function FilaVacia({ texto }: { texto: string }) {
  return (
    <tr className="border-b border-surface-high">
      <td colSpan={COLUMNAS} className="px-3 py-3 text-sm text-muted">
        {texto}
      </td>
    </tr>
  );
}

function cuantas(cuotas: { monto: number | null }[]): string {
  const total = cuotas.reduce((acc, c) => acc + (c.monto ?? 0), 0);
  return `${cuotas.length} ${cuotas.length === 1 ? "cuota" : "cuotas"}${total > 0 ? ` · ${formatearPesos(total)}` : ""}`;
}

/**
 * Estado de pagos como una sola planilla con cuatro bloques (cuotas del mes,
 * cobradas de otros períodos, pendientes anteriores y períodos sin cuota).
 * Cada bloque es su propio `<tbody>`: cuando una cuota cambia de bloque, la
 * fila se vuelve a armar en su lugar nuevo.
 */
export function PagosPanel({ estado, nombreMes }: { estado: EstadoDePagos; nombreMes: string }) {
  const { confirm, dialog } = useConfirm();
  const pagadasDelMes = estado.cuotasDelMes.filter((c) => c.estadoPago === "pagado");

  return (
    <>
      <Planilla anchoMinimo="54rem">
        <thead>
          <tr>
            <th className={claseEncabezado}>Alumno</th>
            <th className={`${claseEncabezado} w-36`}>Período</th>
            <th className={`${claseEncabezado} w-36`}>Modalidad</th>
            <th className={`${claseEncabezado} w-36 text-right`}>Monto</th>
            <th className={`${claseEncabezado} w-40 text-center`}>Estado</th>
            <th className={`${claseEncabezado} w-40`}>Cobrada el</th>
            <th className={`${claseEncabezado} w-10`} aria-label="Acciones" />
          </tr>
        </thead>

        <tbody>
          <FilaGrupo
            titulo={`Cuotas de ${nombreMes}`}
            detalle={
              estado.cuotasDelMes.length === 0
                ? "Cuotas de los períodos que arrancan este mes."
                : `${cuantas(estado.cuotasDelMes)} · ${pagadasDelMes.length} ${pagadasDelMes.length === 1 ? "pagada" : "pagadas"}. Pendientes primero.`
            }
          />
          {estado.cuotasDelMes.length === 0 && <FilaVacia texto="No arrancó ningún período con cuota este mes." />}
          {estado.cuotasDelMes.map((c) => (
            <FilaDeCuota key={c.id} cuota={c} confirm={confirm} />
          ))}
        </tbody>

        {estado.cobradasDeOtrosPeriodos.length > 0 && (
          <tbody>
            <FilaGrupo
              titulo={`Cobradas en ${nombreMes} de otros períodos`}
              detalle={`${cuantas(estado.cobradasDeOtrosPeriodos)}. Cuentan como cobrado en ${nombreMes} por su fecha de pago. Si alguna se cobró en otro momento, corregí la fecha.`}
            />
            {estado.cobradasDeOtrosPeriodos.map((c) => (
              <FilaDeCuota key={c.id} cuota={c} confirm={confirm} />
            ))}
          </tbody>
        )}

        <tbody>
          <FilaGrupo
            titulo="Pendientes de meses anteriores"
            detalle={
              estado.pendientesAnteriores.length === 0
                ? "Nada sin cobrar de períodos anteriores."
                : `${cuantas(estado.pendientesAnteriores)} sin cobrar. Siguen acá aunque el alumno ya haya renovado.`
            }
          />
          {estado.pendientesAnteriores.map((c) => (
            <FilaDeCuota key={c.id} cuota={c} confirm={confirm} />
          ))}
        </tbody>

        {estado.periodosSinCuota.length > 0 && (
          <tbody>
            <FilaGrupo
              titulo="Períodos actuales sin cuota"
              detalle="Alumnos activos a tu cargo cuyo período actual todavía no tiene cuota registrada. Creala para poder cobrarla."
            />
            {estado.periodosSinCuota.map((p) => (
              <FilaSinCuota key={`${p.alumnoId}-${p.periodoInicio}`} periodo={p} />
            ))}
          </tbody>
        )}
      </Planilla>
      {dialog}
    </>
  );
}

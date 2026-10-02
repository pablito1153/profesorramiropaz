"use client";

import { useRef, useState, useTransition } from "react";
import { AlertCircle, Check, Loader2, Plus, Trash2 } from "lucide-react";
import type { EstadoDePagos, FilaCuota, PeriodoSinCuota } from "@/lib/finanzas";
import { esMontoAtipico } from "@/lib/finanzas-montos";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import {
  actualizarFechaPagoCuotaAction,
  actualizarMontoCuotaAction,
  cambiarEstadoCuotaAction,
  crearCuotaDelPeriodoActualAction,
  eliminarCuotaAction,
} from "../actions";

type Confirmar = ReturnType<typeof useConfirm>["confirm"];

const claseInput =
  "hover-field rounded-md bg-surface-high px-2 py-1 text-sm tabular-nums text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-50";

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

/**
 * Una cuota: monto editable, cobrar / volver a pendiente, fecha de pago y borrar.
 * Después de cada acción el servidor revalida la página y la fila se vuelve a
 * pintar con los datos reales (puede cambiar de lugar en la lista).
 */
function FilaDeCuota({ cuota, confirm, mostrarPeriodo }: { cuota: FilaCuota; confirm: Confirmar; mostrarPeriodo: boolean }) {
  const montoGuardado = cuota.monto === null ? "" : String(cuota.monto);
  const [borrador, setBorrador] = useState(montoGuardado);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Blur y submit (Enter o el botón ✓) pueden dispararse juntos: esto evita
  // mandar el mismo monto dos veces.
  const guardando = useRef(false);
  const pagada = cuota.estadoPago === "pagado";
  const sinGuardar = borrador.trim() !== montoGuardado;

  async function guardarMonto() {
    if (!sinGuardar || pending || guardando.current) return;
    const monto = leerMonto(borrador);
    if (monto === undefined) {
      setError("El monto tiene que ser un número entero mayor o igual a 0.");
      return;
    }
    guardando.current = true;
    if (!(await confirmarSiAtipico(confirm, monto, cuota.montoReferencia))) {
      guardando.current = false;
      setBorrador(montoGuardado);
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await actualizarMontoCuotaAction(cuota.id, monto);
      guardando.current = false;
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar el monto.");
    });
  }

  function alternarEstado() {
    if (!pagada) {
      if (sinGuardar) {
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

  function cambiarFechaPago(fecha: string) {
    if (!fecha || fecha === cuota.fechaPago) return;
    setError(null);
    startTransition(async () => {
      const res = await actualizarFechaPagoCuotaAction(cuota.id, fecha);
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar la fecha de pago.");
    });
  }

  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-bold text-ink">
            {cuota.alumnoNombre}
            {cuota.alumnoId === null && <span className="ml-1.5 text-xs font-normal text-muted">(alumno eliminado)</span>}
          </span>
          {mostrarPeriodo && (
            <span className="text-xs text-muted">Período desde el {fechaCorta(cuota.periodoInicio)}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              guardarMonto();
            }}
          >
            <span className="text-sm text-muted">$</span>
            <input
              type="number"
              inputMode="numeric"
              min="0"
              placeholder="Sin monto"
              aria-label={`Monto de la cuota de ${cuota.alumnoNombre}`}
              value={borrador}
              disabled={pending}
              onChange={(e) => setBorrador(e.target.value)}
              onBlur={guardarMonto}
              className={`${claseInput} w-28`}
            />
            {sinGuardar && (
              <button
                type="submit"
                aria-label="Guardar monto"
                disabled={pending}
                className="rounded-full bg-blue p-1.5 text-ink disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={alternarEstado}
            disabled={pending}
            aria-pressed={pagada}
            aria-label={`Cuota de ${cuota.alumnoNombre}: ${pagada ? "pagada, marcar como pendiente" : "pendiente, marcar como pagada"}`}
            // Lo pendiente pide una acción (borde coral); lo pagado ya está resuelto y descansa (superficie alta).
            className={`flex min-w-[6.5rem] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light disabled:opacity-50 ${
              pagada
                ? "bg-surface-high text-ink hover:bg-surface-high/70"
                : "border border-blue-light/60 text-blue-light hover:bg-blue/10"
            }`}
          >
            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : pagada && <Check className="h-3 w-3 text-blue-light" />}
            {pagada ? "Pagada" : "Pendiente"}
          </button>

          <button
            type="button"
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar la cuota de ${cuota.alumnoNombre}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {pagada && cuota.fechaPago && (
        <label className="flex items-center gap-2 self-end text-xs text-muted">
          Cobrada el
          <input
            type="date"
            value={cuota.fechaPago}
            disabled={pending}
            onChange={(e) => cambiarFechaPago(e.target.value)}
            aria-label={`Fecha de pago de la cuota de ${cuota.alumnoNombre}`}
            className={claseInput}
          />
        </label>
      )}
      {sinGuardar && !error && <p className="self-end text-xs text-muted">Monto sin guardar.</p>}
      {error && (
        <p role="alert" className="flex items-start gap-1.5 self-end text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </li>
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
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-sm font-bold text-ink">{periodo.alumnoNombre}</span>
          <span className="text-xs text-muted">Período desde el {fechaCorta(periodo.periodoInicio)}</span>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            crear();
          }}
        >
          <span className="text-sm text-muted">$</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            placeholder="Sin monto"
            aria-label={`Monto de la cuota de ${periodo.alumnoNombre}`}
            value={borrador}
            disabled={pending}
            onChange={(e) => setBorrador(e.target.value)}
            className={`${claseInput} w-28`}
          />
          <button
            type="submit"
            disabled={pending}
            className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            Crear cuota
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-1.5 self-end text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </li>
  );
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-bold text-ink">{titulo}</h2>
        <p className="text-xs text-muted">{descripcion}</p>
      </div>
      {children}
    </section>
  );
}

export function PagosPanel({ estado, nombreMes }: { estado: EstadoDePagos; nombreMes: string }) {
  const { confirm, dialog } = useConfirm();
  const totalAnteriores = estado.pendientesAnteriores.reduce((acc, c) => acc + (c.monto ?? 0), 0);
  const totalCobradasOtros = estado.cobradasDeOtrosPeriodos.reduce((acc, c) => acc + (c.monto ?? 0), 0);

  return (
    <div className="flex flex-col gap-8">
      <Seccion
        titulo={`Cuotas de ${nombreMes}`}
        descripcion="Cuotas de los períodos que arrancan este mes. Pendientes primero."
      >
        {estado.cuotasDelMes.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-sm text-muted">No arrancó ningún período con cuota este mes.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
            {estado.cuotasDelMes.map((c) => (
              <FilaDeCuota key={`${c.id}-${c.monto}-${c.estadoPago}`} cuota={c} confirm={confirm} mostrarPeriodo />
            ))}
          </ul>
        )}
      </Seccion>

      {estado.cobradasDeOtrosPeriodos.length > 0 && (
        <Seccion
          titulo={`Cobradas en ${nombreMes} de otros períodos`}
          descripcion={`${estado.cobradasDeOtrosPeriodos.length} ${
            estado.cobradasDeOtrosPeriodos.length === 1 ? "cuota" : "cuotas"
          } · ${formatearPesos(totalCobradasOtros)}. Cuentan como cobrado en ${nombreMes} por su fecha de pago. Si alguna se cobró en otro momento, corregí la fecha.`}
        >
          <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
            {estado.cobradasDeOtrosPeriodos.map((c) => (
              <FilaDeCuota key={`${c.id}-${c.monto}-${c.estadoPago}-${c.fechaPago}`} cuota={c} confirm={confirm} mostrarPeriodo />
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion
        titulo="Pendientes de meses anteriores"
        descripcion={
          estado.pendientesAnteriores.length === 0
            ? "Nada sin cobrar de períodos anteriores."
            : `${estado.pendientesAnteriores.length} ${
                estado.pendientesAnteriores.length === 1 ? "cuota" : "cuotas"
              } sin cobrar${totalAnteriores > 0 ? ` · ${formatearPesos(totalAnteriores)}` : ""}. Siguen acá aunque el alumno ya haya renovado.`
        }
      >
        {estado.pendientesAnteriores.length > 0 && (
          <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
            {estado.pendientesAnteriores.map((c) => (
              <FilaDeCuota key={`${c.id}-${c.monto}-${c.estadoPago}`} cuota={c} confirm={confirm} mostrarPeriodo />
            ))}
          </ul>
        )}
      </Seccion>

      {estado.periodosSinCuota.length > 0 && (
        <Seccion
          titulo="Períodos actuales sin cuota"
          descripcion="Alumnos activos a tu cargo cuyo período actual todavía no tiene cuota registrada. Creala para poder cobrarla."
        >
          <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
            {estado.periodosSinCuota.map((p) => (
              <FilaSinCuota key={`${p.alumnoId}-${p.periodoInicio}`} periodo={p} />
            ))}
          </ul>
        </Seccion>
      )}

      {dialog}
    </div>
  );
}

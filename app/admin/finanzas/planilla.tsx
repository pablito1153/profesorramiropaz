"use client";

import { useState } from "react";
import { AlertCircle, Undo2 } from "lucide-react";
import { formatearPesos } from "@/lib/formato";

/*
 * Piezas compartidas por las planillas de Finanzas (Estado de pagos, Ingresos
 * extra y Gastos): mismo encabezado, mismas celdas y mismos campos, así las
 * tres se ven como hojas del mismo Excel. Siguen el estilo de la planilla de
 * Ejercicios: se edita en la celda y se guarda al salir de ella.
 */

export const claseEncabezado =
  "border-b border-r border-surface-high bg-surface-high px-2 py-2 text-left text-[0.65rem] font-bold uppercase tracking-wide text-muted last:border-r-0";
export const claseFila = "border-b border-surface-high odd:bg-surface even:bg-surface/40 hover:bg-surface-high/50";
export const claseCelda = "border-r border-surface-high last:border-r-0";
export const claseCampo =
  "w-full bg-transparent px-2 py-1.5 text-sm text-ink outline-none placeholder:text-muted focus:bg-surface-high focus:ring-2 focus:ring-inset focus:ring-blue-light disabled:opacity-50";
/** La fila de abajo de todo, para dar de alta sin salir de la planilla. */
export const claseFilaNueva = "border-b border-surface-high bg-surface-high/40";
export const claseFilaTotal = "bg-surface-high/70 text-sm font-bold text-ink";

/** El marco: borde redondeado y scroll de costado cuando la pantalla no alcanza. */
export function Planilla({ anchoMinimo, children }: { anchoMinimo: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-surface-high">
      <table className="w-full border-collapse" style={{ minWidth: anchoMinimo }}>
        {children}
      </table>
    </div>
  );
}

/**
 * Un monto en la celda: con formato ("$20.000") mientras no se edita y el
 * número pelado al entrar, para tipear sin pelearse con los puntos.
 */
export function CampoMonto({
  valor,
  onChange,
  onConfirmar,
  onCancelar,
  ariaLabel,
  placeholder = "Monto",
  disabled,
}: {
  valor: string;
  onChange: (valor: string) => void;
  onConfirmar?: () => void;
  onCancelar?: () => void;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [enfocado, setEnfocado] = useState(false);
  const limpio = valor.trim();
  const mostrado = enfocado || !/^\d+$/.test(limpio) ? valor : formatearPesos(Number(limpio));

  return (
    <input
      type="text"
      inputMode="numeric"
      value={mostrado}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      onFocus={() => setEnfocado(true)}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => {
        setEnfocado(false);
        onConfirmar?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onCancelar?.();
      }}
      className={`${claseCampo} text-right tabular-nums`}
    />
  );
}

/** Enter confirma la celda (sale de ella, y salir guarda); Escape vuelve a lo guardado. */
export function teclasDeCelda(onCancelar: () => void) {
  return (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") onCancelar();
  };
}

/** El aviso de una fila que no se pudo guardar, ocupando el ancho de la planilla debajo de ella. */
export function FilaAviso({
  columnas,
  mensaje,
  onDeshacer,
}: {
  columnas: number;
  mensaje: string;
  onDeshacer?: () => void;
}) {
  return (
    <tr className="border-b border-surface-high bg-danger/10">
      <td colSpan={columnas} className="px-3 py-1.5">
        <div role="alert" className="flex items-center justify-between gap-3 text-xs text-danger">
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {mensaje}
          </span>
          {onDeshacer && (
            <button
              type="button"
              onClick={onDeshacer}
              className="flex shrink-0 items-center gap-1 font-bold uppercase tracking-wide text-muted hover:text-ink"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Deshacer
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

/**
 * Cuando el servidor devuelve la fila guardada, actualiza el borrador sin pisar
 * lo que el usuario está tipeando en otra celda de la misma fila: cada campo
 * que todavía era igual a lo guardado antes toma el valor nuevo; los que ya se
 * tocaron se quedan como están.
 */
export function fusionarBorrador<T extends Record<string, string>>(borrador: T, anterior: T, nuevo: T): T {
  const resultado = { ...nuevo };
  for (const campo of Object.keys(nuevo) as (keyof T)[]) {
    if (borrador[campo] !== anterior[campo]) resultado[campo] = borrador[campo];
  }
  return resultado;
}

export function mismosValores<T extends Record<string, string>>(a: T, b: T): boolean {
  return (Object.keys(a) as (keyof T)[]).every((campo) => a[campo].trim() === b[campo].trim());
}

/**
 * El borrador de una fila editable. Cuando cambia lo guardado (el servidor
 * revalidó la página), lo fusiona con `fusionarBorrador` en vez de remontar la
 * fila: remontarla le sacaría el foco a la celda a la que se acaba de pasar.
 */
export function useBorradorFila<T extends Record<string, string>>(guardado: T) {
  const [borrador, setBorrador] = useState(guardado);
  const [anterior, setAnterior] = useState(guardado);
  if (!mismosValores(anterior, guardado)) {
    setAnterior(guardado);
    setBorrador((b) => fusionarBorrador(b, anterior, guardado));
  }
  return {
    borrador,
    setBorrador,
    sinCambios: mismosValores(borrador, guardado),
    deshacer: () => setBorrador(guardado),
  };
}

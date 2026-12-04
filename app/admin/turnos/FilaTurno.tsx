"use client";

import { useState } from "react";
import { ArrowRightLeft, Check, Copy, Loader2, MoreHorizontal, UserRoundPen, Wallet, X } from "lucide-react";
import type { Turno } from "@/lib/turnos";
import { armarRecordatorio, linkChatWhatsapp, primerNombre } from "@/lib/recordatorio-antropometria";
import { ANILLO, BOTON_ICONO, pesos, WhatsappIcon } from "./piezas";

/** Lo que una fila puede pedirle a la agenda. Cada una devuelve cuando terminó. */
export type AccionesTurno = {
  copiarRecordatorio: (t: Turno) => Promise<void>;
  /** Se abrió WhatsApp con el recordatorio ya escrito: queda marcado como enviado. */
  abrioWhatsapp: (t: Turno) => void;
  desmarcarRecordatorio: (t: Turno) => Promise<void>;
  cobrar: (t: Turno) => void;
  deshacerCobro: (t: Turno) => Promise<void>;
  cambiarPaciente: (t: Turno) => void;
  mover: (t: Turno) => void;
  cancelar: (t: Turno) => Promise<void>;
};

/**
 * Un turno con paciente. Arriba lo que se lee de un vistazo (hora, nombre,
 * celular, si falta el recordatorio, si está cobrado); a la derecha las dos
 * acciones de todos los días (copiar el recordatorio, o abrir WhatsApp con el
 * recordatorio ya escrito). Cambiar,
 * mover y cancelar quedan a un toque más, en "Más", para no tocarlas sin querer.
 * Un turno que ya pasó sólo deja cobrar.
 */
export function FilaTurno({
  turno,
  modificable,
  acciones,
  mostrarFecha,
}: {
  turno: Turno;
  modificable: boolean;
  acciones: AccionesTurno;
  /** Para listas de varios días: la etiqueta del día ya está en el grupo, así que normalmente no. */
  mostrarFecha?: string;
}) {
  const [masAbierto, setMasAbierto] = useState(false);
  const [ocupado, setOcupado] = useState<null | "copiar" | "desmarcar" | "deshacer" | "cancelar">(null);
  const cliente = turno.cliente;
  if (!cliente) return null;

  async function correr(tipo: NonNullable<typeof ocupado>, fn: () => Promise<void>) {
    setOcupado(tipo);
    try {
      await fn();
    } finally {
      setOcupado(null);
    }
  }

  const enviado = Boolean(turno.recordatorioEnviadoEn);

  return (
    <li className="flex flex-col gap-3 rounded-lg bg-surface-high p-3.5 sm:p-4">
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-2.5">
        <div className="flex w-14 shrink-0 flex-col pt-0.5">
          <span className="text-xl font-extrabold tabular-nums leading-none text-ink">{turno.hora}</span>
          {mostrarFecha && <span className="mt-1 text-xs text-muted">{mostrarFecha}</span>}
        </div>

        <div className="flex min-w-0 flex-col">
          <span className="line-clamp-2 font-bold leading-snug text-ink [overflow-wrap:anywhere]">{cliente.nombre}</span>
          <span className="text-sm tabular-nums text-muted">{formatearCelular(cliente.telefono)}</span>
        </div>

        {modificable && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => correr("copiar", () => acciones.copiarRecordatorio(turno))}
              disabled={ocupado !== null}
              aria-label={`Copiar recordatorio para ${primerNombre(cliente.nombre)}`}
              title="Copiar recordatorio"
              className={`${BOTON_ICONO} bg-surface ${enviado ? "" : "text-blue-light"}`}
            >
              {ocupado === "copiar" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Copy className="h-5 w-5" />}
            </button>
            <a
              href={linkChatWhatsapp(
                cliente.telefono,
                armarRecordatorio({ nombre: cliente.nombre, fecha: turno.fecha, hora: turno.hora }),
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => acciones.abrioWhatsapp(turno)}
              aria-label={`Mandarle el recordatorio por WhatsApp a ${cliente.nombre}`}
              title="Mandar recordatorio por WhatsApp"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-night transition-transform hover:scale-105 ${ANILLO}`}
            >
              <WhatsappIcon className="h-5 w-5" />
            </a>
          </div>
        )}
        <div className="col-span-3 flex flex-wrap gap-1.5 sm:col-span-2 sm:col-start-2">
          {modificable &&
            (enviado ? (
              <button
                type="button"
                onClick={() => correr("desmarcar", () => acciones.desmarcarRecordatorio(turno))}
                disabled={ocupado !== null}
                title="Tocá para marcarlo como no enviado"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-body transition-colors hover:text-ink ${ANILLO}`}
              >
                <Check className="h-3.5 w-3.5 text-blue-light" />
                Recordatorio enviado
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-blue-light/70 px-2.5 py-1 text-xs font-bold text-blue-light">
                Falta recordatorio
              </span>
            ))}
          {turno.cobro ? (
            <button
              type="button"
              onClick={() => correr("deshacer", () => acciones.deshacerCobro(turno))}
              disabled={ocupado !== null}
              title="Tocá para deshacer el cobro"
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface px-2.5 py-1 text-xs font-bold tabular-nums text-body transition-colors hover:text-ink ${ANILLO}`}
            >
              {ocupado === "deshacer" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5 text-blue-light" />}
              Cobrado {pesos(turno.cobro.monto)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => acciones.cobrar(turno)}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:bg-blue ${ANILLO}`}
            >
              <Wallet className="h-3.5 w-3.5" />
              Cobrar
            </button>
          )}
        </div>
      </div>

      {modificable && (
        <div className="flex flex-col gap-2 border-t border-surface pt-2.5">
          <button
            type="button"
            onClick={() => setMasAbierto((v) => !v)}
            aria-expanded={masAbierto}
            className={`inline-flex items-center gap-1.5 self-start rounded-full px-1 text-xs font-bold text-muted transition-colors hover:text-ink ${ANILLO}`}
          >
            {masAbierto ? <X className="h-3.5 w-3.5" /> : <MoreHorizontal className="h-3.5 w-3.5" />}
            {masAbierto ? "Cerrar" : "Cambiar, mover o cancelar"}
          </button>
          {masAbierto && (
            <div className="grid grid-cols-3 gap-2">
              <AccionChica icono={UserRoundPen} texto="Cambiar paciente" onClick={() => acciones.cambiarPaciente(turno)} />
              <AccionChica icono={ArrowRightLeft} texto="Mover" onClick={() => acciones.mover(turno)} />
              <AccionChica
                icono={ocupado === "cancelar" ? Loader2 : X}
                texto="Cancelar turno"
                peligro
                disabled={ocupado !== null}
                onClick={() => correr("cancelar", () => acciones.cancelar(turno))}
              />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function AccionChica({
  icono: Icono,
  texto,
  onClick,
  peligro,
  disabled,
}: {
  icono: typeof X;
  texto: string;
  onClick: () => void;
  peligro?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-md bg-surface px-2 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${ANILLO} ${
        peligro ? "text-danger hover:bg-danger hover:text-night" : "text-body hover:text-ink"
      }`}
    >
      <Icono className={`h-4 w-4 ${Icono === Loader2 ? "animate-spin" : ""}`} />
      {texto}
    </button>
  );
}

/** "3525412345" → "3525 41-2345" para leerlo de un vistazo. */
export function formatearCelular(telefono: string): string {
  return telefono.length === 10 ? `${telefono.slice(0, 4)} ${telefono.slice(4, 6)}-${telefono.slice(6)}` : telefono;
}


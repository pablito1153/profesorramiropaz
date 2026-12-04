"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Loader2, Search, UserPlus } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { diaLargo } from "@/lib/fecha";
import type { ClienteAntropometria, Turno } from "@/lib/turnos";
import { formatearCelular } from "./FilaTurno";
import { ANILLO, BOTON_PRIMARIO, CAMPO, diaEnFrase, TituloHoja } from "./piezas";

export type DatosPacienteForm = { nombre: string; telefono: string; email: string; dni: string };

/** Sin tildes ni mayúsculas, para buscar "martin" y encontrar "Martín". */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Anotar a alguien en un horario (o cambiar el paciente de un turno): primero
 * buscar entre los que ya vinieron; si no está, cargarlo con nombre y celular.
 * Mail y DNI quedan plegados porque casi nunca hacen falta.
 */
export function HojaAnotarPaciente({
  turno,
  cambiar,
  clientes,
  proximos,
  onCerrar,
  onElegir,
  onCrear,
}: {
  turno: Turno | null;
  cambiar: boolean;
  clientes: ClienteAntropometria[];
  /** Para avisar si el paciente ya tiene otro turno. */
  proximos: Turno[];
  onCerrar: () => void;
  onElegir: (clienteId: string) => Promise<boolean>;
  onCrear: (datos: DatosPacienteForm) => Promise<boolean>;
}) {
  return (
    <HojaInferior abierto={turno !== null} etiqueta={cambiar ? "Cambiar paciente" : "Anotar paciente"} onCerrar={onCerrar}>
      {turno && (
        <Contenido
          turno={turno}
          cambiar={cambiar}
          clientes={clientes}
          proximos={proximos}
          onElegir={onElegir}
          onCrear={onCrear}
        />
      )}
    </HojaInferior>
  );
}

function Contenido({
  turno,
  cambiar,
  clientes,
  proximos,
  onElegir,
  onCrear,
}: {
  turno: Turno;
  cambiar: boolean;
  clientes: ClienteAntropometria[];
  proximos: Turno[];
  onElegir: (clienteId: string) => Promise<boolean>;
  onCrear: (datos: DatosPacienteForm) => Promise<boolean>;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [nuevo, setNuevo] = useState(clientes.length === 0);
  const [eligiendoId, setEligiendoId] = useState<string | null>(null);

  const candidatos = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const digitos = busqueda.replace(/\D/g, "");
    const lista = clientes.filter((c) => c.id !== turno.cliente?.id);
    if (!q) return lista.slice(0, 6);
    return lista
      .filter((c) => normalizar(c.nombre).includes(q) || (digitos.length >= 3 && c.telefono.includes(digitos)))
      .slice(0, 8);
  }, [busqueda, clientes, turno.cliente?.id]);

  function otroTurno(clienteId: string): Turno | undefined {
    return proximos.find((t) => t.cliente?.id === clienteId && t.id !== turno.id);
  }

  const detalle = `${diaLargo(turno.fecha)} · ${turno.hora} hs${cambiar && turno.cliente ? ` · hoy: ${turno.cliente.nombre}` : ""}`;

  return (
    <div className="flex flex-col gap-5">
      <TituloHoja titulo={cambiar ? "Cambiar paciente" : "Anotar paciente"} detalle={detalle} />

      {!nuevo && (
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o celular"
              aria-label="Buscar paciente"
              autoFocus
              className={`${CAMPO} pl-10`}
            />
          </div>

          {candidatos.length === 0 ? (
            <p className="px-1 text-sm text-muted">No hay nadie con ese nombre o celular.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {candidatos.map((c) => {
                const otro = otroTurno(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={eligiendoId !== null}
                      onClick={async () => {
                        setEligiendoId(c.id);
                        await onElegir(c.id);
                        setEligiendoId(null);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-md bg-surface px-3.5 py-3 text-left transition-colors hover:bg-night disabled:opacity-60 ${ANILLO}`}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-bold text-ink">{c.nombre}</span>
                        <span className="text-sm tabular-nums text-muted">{formatearCelular(c.telefono)}</span>
                        {otro && (
                          <span className="text-xs font-bold text-blue-light">
                            Ya tiene turno el {diaEnFrase(otro.fecha)} a las {otro.hora}
                          </span>
                        )}
                      </span>
                      {eligiendoId === c.id && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            onClick={() => setNuevo(true)}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-dashed border-muted/50 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-ink ${ANILLO}`}
          >
            <UserPlus className="h-4 w-4" />
            Paciente nuevo
          </button>
        </div>
      )}

      {nuevo && (
        <FormularioNuevo
          nombreInicial={/\d/.test(busqueda) ? "" : busqueda.trim()}
          celularInicial={/\d/.test(busqueda) ? busqueda.trim() : ""}
          onVolver={clientes.length > 0 ? () => setNuevo(false) : undefined}
          onCrear={onCrear}
        />
      )}
    </div>
  );
}

function FormularioNuevo({
  nombreInicial,
  celularInicial,
  onVolver,
  onCrear,
}: {
  nombreInicial: string;
  celularInicial: string;
  onVolver?: () => void;
  onCrear: (datos: DatosPacienteForm) => Promise<boolean>;
}) {
  const [datos, setDatos] = useState<DatosPacienteForm>({ nombre: nombreInicial, telefono: celularInicial, email: "", dni: "" });
  const [masDatos, setMasDatos] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    await onCrear(datos);
    setGuardando(false);
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3.5">
      <CamposPaciente datos={datos} onCambio={setDatos} masDatos={masDatos} onMasDatos={() => setMasDatos((v) => !v)} />
      <button type="submit" disabled={guardando || !datos.nombre.trim() || !datos.telefono.trim()} className={BOTON_PRIMARIO}>
        {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
        Anotar
      </button>
      {onVolver && (
        <button type="button" onClick={onVolver} className={`self-center rounded-full px-3 py-2 text-sm font-bold text-muted hover:text-ink ${ANILLO}`}>
          Buscar entre los que ya vinieron
        </button>
      )}
    </form>
  );
}

/** Campos de un paciente; también los usa la edición de clientes. */
export function CamposPaciente({
  datos,
  onCambio,
  masDatos,
  onMasDatos,
}: {
  datos: DatosPacienteForm;
  onCambio: (d: DatosPacienteForm) => void;
  masDatos: boolean;
  onMasDatos: () => void;
}) {
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-muted">Nombre y apellido</span>
        <input
          value={datos.nombre}
          onChange={(e) => onCambio({ ...datos, nombre: e.target.value })}
          autoComplete="off"
          autoCapitalize="words"
          autoFocus
          className={CAMPO}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-muted">Celular, con característica, sin 0 ni 15</span>
        <input
          value={datos.telefono}
          onChange={(e) => onCambio({ ...datos, telefono: e.target.value })}
          inputMode="tel"
          autoComplete="off"
          placeholder="3525 412345"
          className={`${CAMPO} tabular-nums`}
        />
      </label>
      <button
        type="button"
        onClick={onMasDatos}
        aria-expanded={masDatos}
        className={`inline-flex items-center gap-1.5 self-start rounded-full px-1 text-sm font-bold text-muted hover:text-ink ${ANILLO}`}
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${masDatos ? "rotate-180" : ""}`} />
        Mail y DNI (opcional)
      </button>
      {masDatos && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-muted">Mail</span>
            <input
              type="email"
              value={datos.email}
              onChange={(e) => onCambio({ ...datos, email: e.target.value })}
              inputMode="email"
              autoComplete="off"
              className={CAMPO}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-muted">DNI</span>
            <input
              value={datos.dni}
              onChange={(e) => onCambio({ ...datos, dni: e.target.value })}
              inputMode="numeric"
              autoComplete="off"
              className={`${CAMPO} tabular-nums`}
            />
          </label>
        </div>
      )}
    </>
  );
}

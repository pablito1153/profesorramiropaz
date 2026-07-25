"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, Loader2, Search, User } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { AntropometriaResultados } from "@/components/admin/AntropometriaResultados";
import type { ResultadoAntropometria } from "@/lib/antropometria";
import { fechaLegible, type ClienteAntropometria } from "@/lib/turnos";
import {
  eliminarResultadoAntropometriaClienteAction,
  enviarResultadoAntropometriaClienteAction,
  listarClientesAntropometriaAction,
  listarResultadosAntropometriaClienteAction,
  subirResultadoAntropometriaClienteAction,
} from "./actions";

/**
 * Clientes de antropometría (identidad persistente por DNI, ver
 * lib/turnos.ts): acá el admin les manda resultados por mail sin depender
 * de que también sean alumnos de entrenamiento — a diferencia de la lista
 * de "Turnos reservados" de arriba, incluye a todo el que alguna vez sacó
 * un turno, tenga uno reservado ahora o no.
 */
export function ClientesAntropometria() {
  const { confirm, dialog } = useConfirm();
  const [clientes, setClientes] = useState<ClienteAntropometria[] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [expandidoId, setExpandidoId] = useState<string | null>(null);

  useEffect(() => {
    listarClientesAntropometriaAction().then(setClientes);
  }, []);

  const filtrados = useMemo(() => {
    if (!clientes) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.telefono.includes(q) ||
        c.dni?.includes(q),
    );
  }, [clientes, busqueda]);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      {dialog}
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <User className="h-5 w-5 text-blue-light" />
        Clientes
      </h2>
      <p className="text-sm text-muted">
        Todos los que alguna vez sacaron un turno, tengan uno reservado o no. Desde acá les subís y
        mandás sus resultados por mail.
      </p>

      {clientes && clientes.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, mail, teléfono o DNI"
            className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </div>
      )}

      {!clientes ? (
        <div className="flex items-center justify-center gap-3 py-12 text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-blue-light" />
          Cargando…
        </div>
      ) : clientes.length === 0 ? (
        <div className="rounded-lg bg-surface-high p-8 text-center text-muted">
          Todavía no hay clientes de antropometría.
        </div>
      ) : filtrados.length === 0 ? (
        <div className="rounded-lg bg-surface-high p-8 text-center text-muted">
          Ningún cliente coincide con “{busqueda}”.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtrados.map((c) => (
            <FilaCliente
              key={c.id}
              cliente={c}
              expandido={expandidoId === c.id}
              onToggle={() => setExpandidoId(expandidoId === c.id ? null : c.id)}
              confirm={confirm}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function FilaCliente({
  cliente,
  expandido,
  onToggle,
  confirm,
}: {
  cliente: ClienteAntropometria;
  expandido: boolean;
  onToggle: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [resultados, setResultados] = useState<ResultadoAntropometria[] | null>(null);

  function recargar() {
    listarResultadosAntropometriaClienteAction(cliente.id).then(setResultados);
  }

  useEffect(() => {
    if (expandido && resultados === null) recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandido]);

  return (
    <li className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
      <button onClick={onToggle} className="flex items-center justify-between gap-3 text-left">
        <div className="flex min-w-0 flex-col">
          <span className="font-bold text-ink">{cliente.nombre}</span>
          <span className="text-sm text-muted">
            {cliente.telefono} · {cliente.email}
            {cliente.dni && ` · DNI ${cliente.dni}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {cliente.ultimoTurno && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <CalendarDays className="h-3.5 w-3.5 text-blue-light" />
              {fechaLegible(cliente.ultimoTurno.fecha)} · {cliente.ultimoTurno.hora} hs
            </span>
          )}
          <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${expandido ? "rotate-180" : ""}`} />
        </div>
      </button>

      {expandido &&
        (resultados === null ? (
          <div className="flex items-center justify-center gap-3 py-6 text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-blue-light" />
            Cargando resultados…
          </div>
        ) : (
          <div className="border-t border-surface pt-3">
            <AntropometriaResultados
              resultados={resultados}
              confirm={confirm}
              onSubir={(archivo) => {
                const formData = new FormData();
                formData.set("clienteId", cliente.id);
                formData.set("archivo", archivo);
                return subirResultadoAntropometriaClienteAction(formData);
              }}
              onEnviar={(id) => enviarResultadoAntropometriaClienteAction(id)}
              onEliminar={(id) => eliminarResultadoAntropometriaClienteAction(id)}
              onCambio={recargar}
            />
          </div>
        ))}
    </li>
  );
}

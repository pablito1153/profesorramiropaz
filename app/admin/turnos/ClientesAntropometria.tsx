"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, Loader2, Pencil, Search, User } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { HojaInferior } from "@/components/HojaInferior";
import { AntropometriaResultados } from "@/components/admin/AntropometriaResultados";
import type { ResultadoAntropometria } from "@/lib/antropometria";
import { fechaLegible, type ClienteAntropometria } from "@/lib/turnos";
import { CamposPaciente, type DatosPacienteForm } from "./HojaAnotarPaciente";
import { BotonAccesoPaciente, HojaAccesoPaciente } from "./AccesoPaciente";
import { formatearCelular } from "./FilaTurno";
import { BOTON_PRIMARIO, TituloHoja } from "./piezas";
import {
  actualizarClienteAction,
  eliminarResultadoAntropometriaClienteAction,
  enviarResultadoAntropometriaClienteAction,
  listarResultadosAntropometriaClienteAction,
  subirResultadoAntropometriaClienteAction,
  urlDescargaResultadoAction,
} from "./actions";

/**
 * Pacientes de antropometría (los que Rami fue anotando, ver lib/turnos.ts):
 * acá se corrigen sus datos y se les suben y mandan los resultados, sin que
 * tengan que ser alumnos de entrenamiento. Sin mail cargado, el PDF se
 * descarga para mandarlo a mano.
 */
export function ClientesAntropometria({
  clientes,
  onCambio,
}: {
  /** Los mismos que usa la agenda: al corregir un celular, el botón de WhatsApp ya usa el nuevo. */
  clientes: ClienteAntropometria[];
  onCambio: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [busqueda, setBusqueda] = useState("");
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [editando, setEditando] = useState<ClienteAntropometria | null>(null);
  const [dandoAcceso, setDandoAcceso] = useState<ClienteAntropometria | null>(null);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.telefono.includes(q) ||
        c.dni?.includes(q),
    );
  }, [clientes, busqueda]);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      {dialog}
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
        <User className="h-5 w-5 text-blue-light" />
        Pacientes
      </h2>
      <p className="text-sm text-body">
        Todos los que anotaste alguna vez. Tocá uno para corregir sus datos, subirle los resultados o, si va a entrenar con vos, darle acceso a la app.
      </p>

      {clientes.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, mail, celular o DNI"
            className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </div>
      )}

      {clientes.length === 0 ? (
        <div className="rounded-lg bg-surface-high p-8 text-center text-muted">
          Todavía no anotaste a nadie.
        </div>
      ) : filtrados.length === 0 ? (
        <div className="rounded-lg bg-surface-high p-8 text-center text-muted">
          Nadie coincide con “{busqueda}”.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtrados.map((c) => (
            <FilaCliente
              key={c.id}
              cliente={c}
              expandido={expandidoId === c.id}
              onToggle={() => setExpandidoId(expandidoId === c.id ? null : c.id)}
              onEditar={() => setEditando(c)}
              onDarAcceso={() => setDandoAcceso(c)}
              confirm={confirm}
            />
          ))}
        </ul>
      )}

      <HojaInferior abierto={editando !== null} etiqueta="Editar paciente" onCerrar={() => setEditando(null)}>
        {editando && (
          <EditarPaciente
            cliente={editando}
            onGuardado={() => {
              setEditando(null);
              onCambio();
            }}
          />
        )}
      </HojaInferior>

      <HojaInferior abierto={dandoAcceso !== null} etiqueta="Acceso a la app" onCerrar={() => setDandoAcceso(null)}>
        {/* No se cierra sola al crearlo: ahí queda la clave para compartir. */}
        {dandoAcceso && <HojaAccesoPaciente cliente={dandoAcceso} onCreado={onCambio} />}
      </HojaInferior>
    </section>
  );
}

function FilaCliente({
  cliente,
  expandido,
  onToggle,
  onEditar,
  onDarAcceso,
  confirm,
}: {
  cliente: ClienteAntropometria;
  expandido: boolean;
  onToggle: () => void;
  onEditar: () => void;
  onDarAcceso: () => void;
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
          <span className="text-sm tabular-nums text-muted">
            {formatearCelular(cliente.telefono)}
            {cliente.email && ` · ${cliente.email}`}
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
          <div className="flex flex-col gap-4 border-t border-surface pt-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onEditar}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-light/60 px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:bg-blue hover:text-ink"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar datos
              </button>
              <BotonAccesoPaciente cliente={cliente} onAbrir={onDarAcceso} />
            </div>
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
              sinMail={!cliente.email}
              onDescargar={urlDescargaResultadoAction}
            />
          </div>
        ))}
    </li>
  );
}

function EditarPaciente({ cliente, onGuardado }: { cliente: ClienteAntropometria; onGuardado: () => void }) {
  const [datos, setDatos] = useState<DatosPacienteForm>({
    nombre: cliente.nombre,
    telefono: cliente.telefono,
    email: cliente.email ?? "",
    dni: cliente.dni ?? "",
  });
  const [masDatos, setMasDatos] = useState(Boolean(cliente.email || cliente.dni));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    const r = await actualizarClienteAction(cliente.id, datos);
    setGuardando(false);
    if (r.ok) onGuardado();
    else setError(r.error);
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3.5">
      <TituloHoja titulo="Editar paciente" />
      <CamposPaciente datos={datos} onCambio={setDatos} masDatos={masDatos} onMasDatos={() => setMasDatos((v) => !v)} />
      {error && (
        <p role="alert" className="text-sm font-bold text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={guardando} className={BOTON_PRIMARIO}>
        {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
        Guardar
      </button>
    </form>
  );
}

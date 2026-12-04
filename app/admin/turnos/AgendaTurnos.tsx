"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { HelpButton } from "@/components/HelpButton";
import { useConfirm } from "@/components/useConfirm";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { ahoraArgentina, rangoMes } from "@/lib/fecha";
import { resumenPorDia, type Ahora } from "@/lib/agenda-antropometria";
import { armarRecordatorio, primerNombre } from "@/lib/recordatorio-antropometria";
import type { ClienteAntropometria, Turno } from "@/lib/turnos";
import {
  agregarHorarioAction,
  anotarPacienteAction,
  cancelarTurnoAction,
  cobrarTurnoAction,
  crearTurnosParaDiasAction,
  deshacerCobroAction,
  eliminarTurnosDiaAction,
  getProximosReservadosAction,
  getTurnosPorRangoAction,
  listarClientesAntropometriaAction,
  marcarRecordatorioAction,
  moverTurnoAction,
  quitarHorarioAction,
} from "./actions";
import { CalendarioTurnos } from "./CalendarioTurnos";
import { ClientesAntropometria } from "./ClientesAntropometria";
import { DetalleDia } from "./DetalleDia";
import type { AccionesTurno } from "./FilaTurno";
import { HojaAnotarPaciente, type DatosPacienteForm } from "./HojaAnotarPaciente";
import { HojaCargarHorarios } from "./HojaCargarHorarios";
import { HojaCobrar } from "./HojaCobrar";
import { HojaMoverTurno } from "./HojaMoverTurno";
import { ProximosTurnos } from "./ProximosTurnos";
import { AvisoFlotante, BOTON_PRIMARIO, diaEnFrase, pesos, type Aviso } from "./piezas";

type Hoja =
  | { tipo: "cargar"; dias: string[] }
  | { tipo: "anotar"; turno: Turno; cambiar: boolean }
  | { tipo: "mover"; turno: Turno }
  | { tipo: "cobrar"; turno: Turno }
  | null;

type Mes = { anio: number; mes: number };

function mesDe(fecha: string): Mes {
  const [anio, mes] = fecha.split("-").map(Number);
  return { anio, mes };
}

function claveDe({ anio, mes }: Mes): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/**
 * Agenda de antropometrías: Rami carga los horarios, anota a sus pacientes,
 * le manda el recordatorio por WhatsApp (ya escrito) y registra el cobro. Los
 * datos vienen del servidor (page.tsx) y, después de cada cambio, se vuelven a
 * pedir los tres juegos (próximos, mes a la vista, clientes): son pocos y así
 * nunca queda una vista vieja al lado de otra nueva.
 */
export function AgendaTurnos({
  proximosIniciales,
  turnosMesIniciales,
  clientesIniciales,
}: {
  proximosIniciales: Turno[];
  turnosMesIniciales: Turno[];
  clientesIniciales: ClienteAntropometria[];
}) {
  const { confirm, dialog } = useConfirm();
  const [ahora, setAhora] = useState<Ahora>(() => ahoraArgentina());
  const [mesVisible, setMesVisible] = useState<Mes>(() => {
    const [anio, mes] = ahora.fecha.split("-").map(Number);
    return { anio, mes };
  });
  const [turnosPorMes, setTurnosPorMes] = useState<Map<string, Turno[]>>(
    () => new Map([[ahora.fecha.slice(0, 7), turnosMesIniciales]]),
  );
  const [proximos, setProximos] = useState(proximosIniciales);
  const [clientes, setClientes] = useState(clientesIniciales);
  // El día abierto arranca en el próximo turno si cae en el mes que vino cargado; si no, hoy.
  const [fecha, setFecha] = useState(() => {
    const proximo = proximosIniciales[0]?.fecha;
    return proximo && proximo.startsWith(ahora.fecha.slice(0, 7)) ? proximo : ahora.fecha;
  });
  const [hoja, setHoja] = useState<Hoja>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [cargandoMes, setCargandoMes] = useState(false);

  // "Ya pasó" se recalcula solo: dejar la pestaña abierta no deja turnos viejos tocables.
  useEffect(() => {
    const id = setInterval(() => setAhora(ahoraArgentina()), 60_000);
    return () => clearInterval(id);
  }, []);

  const cerrarAviso = useCallback(() => setAviso(null), []);
  const ok = (texto: string) => setAviso({ tipo: "ok", texto });
  const error = (texto: string) => setAviso({ tipo: "error", texto });

  const cargarMes = useCallback(async (m: Mes) => {
    const { desde, hasta } = rangoMes(m.anio, m.mes);
    setCargandoMes(true);
    try {
      const turnos = await getTurnosPorRangoAction(desde, hasta);
      setTurnosPorMes((prev) => new Map(prev).set(claveDe(m), turnos));
    } finally {
      setCargandoMes(false);
    }
  }, []);

  /**
   * Vuelve a pedir todo lo que se ve. Los meses ya visitados se descartan salvo
   * el que queda a la vista. Con `destino` (el día donde se crearon horarios o
   * adonde se movió un turno) ese día pasa a ser el abierto, con su mes recién
   * pedido: así nunca se ve un mes viejo después de un cambio.
   */
  const recargar = useCallback(
    async (destino?: string) => {
      const visible = destino ? mesDe(destino) : mesVisible;
      const { desde, hasta } = rangoMes(visible.anio, visible.mes);
      const [turnosMes, nuevosProximos, nuevosClientes] = await Promise.all([
        getTurnosPorRangoAction(desde, hasta),
        getProximosReservadosAction(),
        listarClientesAntropometriaAction(),
      ]);
      setTurnosPorMes(new Map([[claveDe(visible), turnosMes]]));
      setProximos(nuevosProximos);
      setClientes(nuevosClientes);
      if (destino) {
        setMesVisible(visible);
        setFecha(destino);
      }
    },
    [mesVisible],
  );

  function verMes(m: Mes) {
    setMesVisible(m);
    if (!turnosPorMes.has(claveDe(m))) void cargarMes(m);
  }

  function cambiarMes(delta: -1 | 1) {
    const d = new Date(mesVisible.anio, mesVisible.mes - 1 + delta, 1);
    verMes({ anio: d.getFullYear(), mes: d.getMonth() + 1 });
  }

  function irAFecha(f: string) {
    setFecha(f);
    const [anio, mes] = f.split("-").map(Number);
    if (anio !== mesVisible.anio || mes !== mesVisible.mes) verMes({ anio, mes });
  }

  const resumen = useMemo(() => {
    const todos = [...turnosPorMes.values()].flat();
    return resumenPorDia(todos);
  }, [turnosPorMes]);
  const turnosDelDia = useMemo(
    () => (turnosPorMes.get(fecha.slice(0, 7)) ?? []).filter((t) => t.fecha === fecha),
    [turnosPorMes, fecha],
  );

  /**
   * Corre una action; si salió bien recarga y avisa, si no muestra el error.
   * Devuelve si salió bien. Un corte de red no deja la hoja trabada: avisa y
   * recarga lo que pueda, para que la pantalla muestre lo que de verdad quedó.
   */
  async function hacer(
    accion: () => Promise<{ ok: true } | { ok: false; error: string }>,
    exito: string,
    destino?: string,
  ): Promise<boolean> {
    let r: { ok: true } | { ok: false; error: string };
    try {
      r = await accion();
    } catch {
      error("No hubo conexión. Revisá internet y probá de nuevo.");
      void recargar().catch(() => {});
      return false;
    }
    if (!r.ok) {
      error(r.error);
      return false;
    }
    try {
      await recargar(destino);
    } catch {
      error("Se guardó, pero no se pudo actualizar la pantalla. Recargá la página.");
      return true;
    }
    if (exito) ok(exito);
    return true;
  }

  const acciones: AccionesTurno = {
    async copiarRecordatorio(t) {
      if (!t.cliente) return;
      try {
        await navigator.clipboard.writeText(armarRecordatorio({ nombre: t.cliente.nombre, fecha: t.fecha, hora: t.hora }));
      } catch {
        error("No se pudo copiar. Probá de nuevo.");
        return;
      }
      ok(`Mensaje copiado para ${primerNombre(t.cliente.nombre)}`);
      try {
        const r = await marcarRecordatorioAction(t.id, true);
        if (r.ok) await recargar();
      } catch {
        // Ya está copiado: si no se pudo marcar, sólo queda sin el tilde.
      }
    },
    abrioWhatsapp(t) {
      if (t.recordatorioEnviadoEn) return;
      marcarRecordatorioAction(t.id, true)
        .then((r) => (r.ok ? recargar() : undefined))
        .catch(() => {
          // El chat ya se abrió: si no se pudo marcar, sólo queda sin el tilde.
        });
    },
    async desmarcarRecordatorio(t) {
      await hacer(() => marcarRecordatorioAction(t.id, false), "Marcado como no enviado");
    },
    cobrar(t) {
      setHoja({ tipo: "cobrar", turno: t });
    },
    async deshacerCobro(t) {
      const confirmado = await confirm({
        title: "¿Deshacer el cobro?",
        description: `Se borra el ingreso de ${pesos(t.cobro?.monto ?? 0)} de Finanzas.`,
        confirmLabel: "Deshacer",
      });
      if (confirmado) await hacer(() => deshacerCobroAction(t.id), "Cobro deshecho");
    },
    cambiarPaciente(t) {
      setHoja({ tipo: "anotar", turno: t, cambiar: true });
    },
    mover(t) {
      setHoja({ tipo: "mover", turno: t });
    },
    async cancelar(t) {
      const confirmado = await confirm({
        title: "¿Cancelar el turno?",
        description: `${t.cliente?.nombre}, ${diaEnFrase(t.fecha)} a las ${t.hora}. El horario vuelve a quedar libre.${
          t.cobro ? ` También se borra el cobro de ${pesos(t.cobro.monto)} en Finanzas.` : ""
        }`,
        confirmLabel: "Cancelar turno",
        cancelLabel: "Volver",
      });
      if (confirmado) await hacer(() => cancelarTurnoAction(t.id), "Turno cancelado");
    },
  };

  async function anotar(p: { clienteId?: string; datos?: DatosPacienteForm }) {
    if (hoja?.tipo !== "anotar") return false;
    const { turno, cambiar } = hoja;
    const listo = await hacer(
      () => anotarPacienteAction({ turnoId: turno.id, cambiar, ...p }),
      cambiar ? "Paciente cambiado" : `Anotado a las ${turno.hora}`,
    );
    if (listo) setHoja(null);
    return listo;
  }

  async function quitarLibres(f: string) {
    const confirmado = await confirm({
      title: "¿Quitar los horarios libres?",
      description: `Se borran los horarios sin paciente del ${diaEnFrase(f)}. Los turnos con paciente quedan.`,
      confirmLabel: "Quitar",
    });
    if (confirmado) await hacer(() => eliminarTurnosDiaAction(f), "Horarios libres quitados");
  }

  return (
    <div className="flex flex-col gap-8">
      {dialog}
      <EncabezadoAdmin
        eyebrow="Antropometrías"
        titulo="Turnos"
        acciones={
          <>
            <button type="button" onClick={() => setHoja({ tipo: "cargar", dias: fecha >= ahora.fecha ? [fecha] : [] })} className={BOTON_PRIMARIO}>
              <CalendarPlus className="h-4 w-4" />
              Cargar horarios
            </button>
            <HelpButton
              titulo="Cómo usar la agenda"
              pasos={[
                'Tocá "Cargar horarios", elegí los días, desde qué hora hasta cuál y cuánto dura cada turno.',
                "En el calendario, tocá un día y después un horario libre para anotar al paciente.",
                "El botón verde abre WhatsApp con el recordatorio ya escrito (nombre, día y hora): sólo tocás enviar. Si preferís pegarlo vos, el ícono de al lado lo copia.",
                'Después del turno, tocá "Cobrar": queda en Finanzas como antropometría. Ya no hace falta cargar el total del día a mano.',
                'Para cambiar de paciente, mover o cancelar, tocá "Cambiar, mover o cancelar" en el turno.',
              ]}
            />
          </>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-10">
        <ProximosTurnos
          turnos={proximos}
          ahora={ahora}
          acciones={acciones}
          onCargarHorarios={() => setHoja({ tipo: "cargar", dias: [] })}
        />

        <div className="flex flex-col gap-6 rounded-lg bg-surface p-4 sm:p-5 lg:sticky lg:top-6">
          <CalendarioTurnos
            anio={mesVisible.anio}
            mes={mesVisible.mes}
            hoy={ahora.fecha}
            resumen={resumen}
            seleccion={new Set([fecha])}
            onTocarDia={irAFecha}
            onCambiarMes={cambiarMes}
            onIrAHoy={() => irAFecha(ahora.fecha)}
            cargando={cargandoMes}
          />
          <div className="border-t border-surface-high pt-5">
            <DetalleDia
              fecha={fecha}
              turnos={turnosDelDia}
              ahora={ahora}
              acciones={acciones}
              onAnotar={(t) => setHoja({ tipo: "anotar", turno: t, cambiar: false })}
              onQuitarHorario={async (t) => {
                await hacer(() => quitarHorarioAction(t.id), `Horario de las ${t.hora} quitado`);
              }}
              onAgregarHorario={(f, h) => hacer(() => agregarHorarioAction(f, h), `Horario de las ${h} agregado`)}
              onQuitarLibres={quitarLibres}
              onCargarHorarios={(f) => setHoja({ tipo: "cargar", dias: [f] })}
            />
          </div>
        </div>
      </div>

      <HojaCargarHorarios
        abierto={hoja?.tipo === "cargar"}
        onCerrar={() => setHoja(null)}
        hoy={ahora.fecha}
        resumen={resumen}
        diasIniciales={hoja?.tipo === "cargar" ? hoja.dias : []}
        onCambiarMesVisible={(anio, mes) => {
          if (!turnosPorMes.has(claveDe({ anio, mes }))) void cargarMes({ anio, mes });
        }}
        onCrear={async (fechas, desde, hasta, duracion) => {
          let creados = 0;
          const listo = await hacer(
            async () => {
              const r = await crearTurnosParaDiasAction(fechas, desde, hasta, duracion);
              if (r.ok) creados = r.creados;
              return r.ok ? { ok: true } : r;
            },
            "",
            fechas[0],
          );
          if (listo) ok(creados > 0 ? `Se crearon ${creados} horarios` : "Esos horarios ya estaban cargados");
          return listo;
        }}
      />

      <HojaAnotarPaciente
        turno={hoja?.tipo === "anotar" ? hoja.turno : null}
        cambiar={hoja?.tipo === "anotar" && hoja.cambiar}
        clientes={clientes}
        proximos={proximos}
        onCerrar={() => setHoja(null)}
        onElegir={(clienteId) => anotar({ clienteId })}
        onCrear={(datos) => anotar({ datos })}
      />

      <HojaMoverTurno
        turno={hoja?.tipo === "mover" ? hoja.turno : null}
        ahora={ahora}
        onCerrar={() => setHoja(null)}
        onMover={async (destino) => {
          if (hoja?.tipo !== "mover") return false;
          const listo = await hacer(
            () => moverTurnoAction(hoja.turno.id, destino.id),
            `Movido al ${diaEnFrase(destino.fecha)} a las ${destino.hora}`,
            destino.fecha,
          );
          if (listo) setHoja(null);
          return listo;
        }}
      />

      <HojaCobrar
        turno={hoja?.tipo === "cobrar" ? hoja.turno : null}
        onCerrar={() => setHoja(null)}
        onCobrar={async (monto) => {
          if (hoja?.tipo !== "cobrar") return false;
          const listo = await hacer(() => cobrarTurnoAction(hoja.turno.id, monto), "Cobro registrado en Finanzas");
          if (listo) setHoja(null);
          return listo;
        }}
      />

      <ClientesAntropometria clientes={clientes} onCambio={() => void recargar().catch(() => {})} />

      <AvisoFlotante aviso={aviso} onCerrar={cerrarAviso} />
    </div>
  );
}

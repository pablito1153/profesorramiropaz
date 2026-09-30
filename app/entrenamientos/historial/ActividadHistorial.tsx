"use client";

import { useMemo, useState } from "react";
import { HojaActividad } from "@/components/actividades/HojaActividad";
import type { ActividadExtra } from "@/lib/actividades-extra";
import type { SesionReciente } from "@/lib/actividades-extra-server";
import { lineaDeTiempo, marcasPorDia, mesDeFecha, rangoMeses, resumenMes, type Mes } from "@/lib/historial-actividad";
import { CalendarioActividad } from "./CalendarioActividad";
import { HojaDiaActividad } from "./HojaDiaActividad";
import { UltimasActividades } from "./UltimasActividades";

type Edicion = { actividad: ActividadExtra | null; fechaInicial?: string } | null;

/**
 * Historial unificado de actividad física: rutinas del profe + actividades
 * que el alumno hizo por su cuenta. Recibe las dos listas completas (ya
 * ordenadas de más nueva a más vieja) y de ahí deriva todo: el resumen del
 * mes, los puntos del calendario y las últimas actividades. Tocar un día —en
 * el calendario o en la lista— abre su detalle en una hoja; desde ahí se
 * edita una actividad extra o se agrega una para ese día, con la hoja de
 * registro de siempre.
 */
export function ActividadHistorial({
  sesiones,
  actividades,
  hoyISO,
}: {
  sesiones: SesionReciente[];
  actividades: ActividadExtra[];
  hoyISO: string;
}) {
  const [mes, setMes] = useState<Mes>(() => mesDeFecha(hoyISO));
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null);
  const [edicion, setEdicion] = useState<Edicion>(null);

  const rango = useMemo(
    () => rangoMeses([...sesiones.map((s) => s.fecha), ...actividades.map((a) => a.fecha)], hoyISO),
    [sesiones, actividades, hoyISO],
  );
  const marcas = useMemo(() => marcasPorDia(sesiones, actividades), [sesiones, actividades]);
  const items = useMemo(() => lineaDeTiempo(sesiones, actividades), [sesiones, actividades]);
  const resumen = resumenMes(sesiones, actividades, mes);

  function abrirDia(fecha: string) {
    setMes(mesDeFecha(fecha));
    setSeleccionado(fecha);
    setDiaAbierto(fecha);
  }

  return (
    <>
      <CalendarioActividad
        mes={mes}
        rango={rango}
        onCambiarMes={setMes}
        resumen={resumen}
        marcas={marcas}
        hoyISO={hoyISO}
        seleccionado={seleccionado}
        onElegirDia={abrirDia}
      />
      <UltimasActividades items={items} hoyISO={hoyISO} onElegirDia={abrirDia} />

      <HojaDiaActividad
        fecha={diaAbierto}
        onCerrar={() => setDiaAbierto(null)}
        sesiones={diaAbierto ? sesiones.filter((s) => s.fecha === diaAbierto) : []}
        actividades={diaAbierto ? actividades.filter((a) => a.fecha === diaAbierto) : []}
        hoyISO={hoyISO}
        onEditar={(actividad) => {
          setDiaAbierto(null);
          setEdicion({ actividad });
        }}
        onAgregar={(fecha) => {
          setDiaAbierto(null);
          setEdicion({ actividad: null, fechaInicial: fecha });
        }}
      />
      <HojaActividad
        abierto={edicion !== null}
        onCerrar={() => setEdicion(null)}
        hoyISO={hoyISO}
        actividad={edicion?.actividad ?? null}
        fechaInicial={edicion?.fechaInicial}
      />
    </>
  );
}

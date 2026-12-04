import { diaLargo, fechaISO } from "./fecha";
import type { Turno } from "./turnos";

/** Momento de referencia en hora de Argentina (ver `ahoraArgentina` en lib/fecha.ts). */
export type Ahora = { fecha: string; hora: string };

function aMinutos(hora: string): number {
  const [hh, mm] = hora.split(":").map(Number);
  return hh * 60 + mm;
}

function aHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Horarios de una franja: desde `horaInicio`, cada `duracionMin`, mientras el turno entre completo antes de `horaFin`. */
export function horariosDelBloque(horaInicio: string, horaFin: string, duracionMin: number): string[] {
  if (!(duracionMin > 0)) return [];
  const horarios: string[] = [];
  for (let t = aMinutos(horaInicio); t + duracionMin <= aMinutos(horaFin); t += duracionMin) {
    horarios.push(aHora(t));
  }
  return horarios;
}

/** Si el turno todavía no pasó (fecha y hora estrictamente posteriores a `ahora`). */
export function esModificable(t: Pick<Turno, "fecha" | "hora">, ahora: Ahora): boolean {
  return `${t.fecha} ${t.hora}` > `${ahora.fecha} ${ahora.hora}`;
}

function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return fechaISO(new Date(anio, mes - 1, dia + dias));
}

export type GrupoDia = { fecha: string; etiqueta: string; turnos: Turno[] };

/** Reservados que todavía no pasaron, en orden y agrupados por día ("Hoy", "Mañana" o "Miércoles 9 de diciembre"). */
export function agruparProximos(turnos: Turno[], ahora: Ahora): GrupoDia[] {
  const manana = sumarDias(ahora.fecha, 1);
  const proximos = turnos
    .filter((t) => t.estado === "reservado" && esModificable(t, ahora))
    .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));

  const grupos: GrupoDia[] = [];
  for (const t of proximos) {
    let grupo = grupos.at(-1);
    if (!grupo || grupo.fecha !== t.fecha) {
      const etiqueta = t.fecha === ahora.fecha ? "Hoy" : t.fecha === manana ? "Mañana" : diaLargo(t.fecha);
      grupo = { fecha: t.fecha, etiqueta, turnos: [] };
      grupos.push(grupo);
    }
    grupo.turnos.push(t);
  }
  return grupos;
}

export type EstadoDia = "libre" | "parcial" | "completo";
export type ResumenDia = { libres: number; reservados: number; estado: EstadoDia };

/** Por fecha: cuántos horarios libres y reservados tiene, para pintar el calendario. */
export function resumenPorDia(turnos: Turno[]): Map<string, ResumenDia> {
  const resumen = new Map<string, ResumenDia>();
  for (const t of turnos) {
    if (t.estado !== "disponible" && t.estado !== "reservado") continue;
    const dia = resumen.get(t.fecha) ?? { libres: 0, reservados: 0, estado: "libre" as EstadoDia };
    if (t.estado === "disponible") dia.libres++;
    else dia.reservados++;
    dia.estado = dia.reservados === 0 ? "libre" : dia.libres === 0 ? "completo" : "parcial";
    resumen.set(t.fecha, dia);
  }
  return resumen;
}

/**
 * Por qué no se puede anotar (o cambiar) al paciente de este turno, o null si
 * se puede. Se mira ANTES de crear un paciente nuevo: si el horario ya se
 * ocupó desde otra pantalla, no queda un paciente huérfano en la lista.
 */
export function motivoNoAnotable(turno: Pick<Turno, "estado">, cambiar: boolean): string | null {
  if (cambiar) return turno.estado === "reservado" ? null : "Ese turno ya no está reservado.";
  return turno.estado === "disponible" ? null : "Ese horario ya está ocupado.";
}

/** Lo que cuesta una consulta si Rami no decide otra cosa. Si aumenta, se cambia acá. */
export const PRECIO_BASE_ANTROPOMETRIA = 70000;

export type MontoInicial = { monto: number; origen: "ultimo" | "base" };

/** Con qué monto arranca la hoja de Cobrar: lo que pagó ese paciente la última vez, o el precio base. */
export function montoInicialCobro(ultimoDelPaciente: number | null): MontoInicial {
  return ultimoDelPaciente != null
    ? { monto: ultimoDelPaciente, origen: "ultimo" }
    : { monto: PRECIO_BASE_ANTROPOMETRIA, origen: "base" };
}

/** Horas que ofrece el selector (de 6 a 23). Los turnos siempre caen en punto o y media. */
export const HORAS_DEL_SELECTOR = Array.from({ length: 18 }, (_, i) => String(i + 6).padStart(2, "0"));

export type MinutosTurno = "00" | "30";

/** "14:30" → { hora: "14", minutos: "30" }. Minutos sueltos van a :00 (antes de y media) o :30. */
export function partirHora(valor: string): { hora: string; minutos: MinutosTurno } {
  const [hora, minutos] = valor.split(":");
  return { hora, minutos: Number(minutos) >= 30 ? "30" : "00" };
}

/** El horario que conviene proponer para agregar uno suelto: media hora después del último del día. */
export function siguienteMediaHora(horasDelDia: string[], porDefecto = "14:00"): string {
  if (horasDelDia.length === 0) return porDefecto;
  const ultima = [...horasDelDia].sort().at(-1)!;
  return aHora(Math.min(aMinutos(ultima) + 30, 23 * 60 + 30));
}

import { describe, expect, it } from "vitest";
import {
  agruparProximos,
  esModificable,
  horariosDelBloque,
  montoInicialCobro,
  partirHora,
  siguienteMediaHora,
  motivoNoAnotable,
  PRECIO_BASE_ANTROPOMETRIA,
  resumenPorDia,
} from "./agenda-antropometria";
import type { EstadoTurno, Turno } from "./turnos";

function turno(fecha: string, hora: string, estado: EstadoTurno = "reservado"): Turno {
  return {
    id: `${fecha}-${hora}`,
    fecha,
    hora,
    estado,
    cliente: estado === "reservado" ? { id: "c1", nombre: "Martín", email: null, telefono: "3525412345", dni: null } : null,
    recordatorioEnviadoEn: null,
    cobro: null,
  };
}

const AHORA = { fecha: "2026-12-04", hora: "10:00" };

describe("horariosDelBloque", () => {
  it("parte la franja en turnos que entran completos", () => {
    expect(horariosDelBloque("12:00", "15:00", 30)).toEqual(["12:00", "12:30", "13:00", "13:30", "14:00", "14:30"]);
    expect(horariosDelBloque("12:00", "12:20", 30)).toEqual([]);
    expect(horariosDelBloque("14:00", "15:00", 45)).toEqual(["14:00"]);
  });
});

describe("agruparProximos", () => {
  it("agrupa los reservados que no pasaron, con Hoy, Mañana o el día largo", () => {
    const grupos = agruparProximos(
      [
        turno("2026-12-09", "11:00"),
        turno("2026-12-04", "09:00"),
        turno("2026-12-05", "10:00"),
        turno("2026-12-04", "12:30"),
        turno("2026-12-04", "13:00", "disponible"),
      ],
      AHORA,
    );
    expect(grupos.map((g) => g.etiqueta)).toEqual(["Hoy", "Mañana", "Miércoles 9 de diciembre"]);
    expect(grupos[0].turnos.map((t) => t.hora)).toEqual(["12:30"]);
    expect(grupos.flatMap((g) => g.turnos).every((t) => t.estado === "reservado")).toBe(true);
  });
});

describe("resumenPorDia", () => {
  it("marca cada día como libre, parcial o completo", () => {
    const resumen = resumenPorDia([
      turno("2026-12-10", "12:00", "disponible"),
      turno("2026-12-10", "12:30", "disponible"),
      turno("2026-12-10", "13:00", "disponible"),
      turno("2026-12-11", "12:00", "disponible"),
      turno("2026-12-11", "12:30", "disponible"),
      turno("2026-12-11", "13:00"),
      turno("2026-12-12", "12:00"),
    ]);
    expect(resumen.get("2026-12-10")).toEqual({ libres: 3, reservados: 0, estado: "libre" });
    expect(resumen.get("2026-12-11")).toEqual({ libres: 2, reservados: 1, estado: "parcial" });
    expect(resumen.get("2026-12-12")).toEqual({ libres: 0, reservados: 1, estado: "completo" });
  });
});

describe("esModificable", () => {
  it("sólo deja tocar lo que todavía no pasó", () => {
    expect(esModificable({ fecha: "2026-12-04", hora: "09:00" }, AHORA)).toBe(false);
    expect(esModificable({ fecha: "2026-12-04", hora: "10:30" }, AHORA)).toBe(true);
    expect(esModificable({ fecha: "2026-12-03", hora: "23:00" }, AHORA)).toBe(false);
  });
});

describe("motivoNoAnotable", () => {
  it("frena antes de crear al paciente si el horario ya no está como se esperaba", () => {
    expect(motivoNoAnotable({ estado: "reservado" }, false)).toBe("Ese horario ya está ocupado.");
    expect(motivoNoAnotable({ estado: "disponible" }, true)).toBe("Ese turno ya no está reservado.");
    expect(motivoNoAnotable({ estado: "disponible" }, false)).toBeNull();
    expect(motivoNoAnotable({ estado: "reservado" }, true)).toBeNull();
  });
});

describe("montoInicialCobro", () => {
  it("arranca en lo que pagó ese paciente la última vez, o en el precio base si es su primera consulta", () => {
    expect(PRECIO_BASE_ANTROPOMETRIA).toBe(70000);
    expect(montoInicialCobro(55000)).toEqual({ monto: 55000, origen: "ultimo" });
    expect(montoInicialCobro(null)).toEqual({ monto: 70000, origen: "base" });
  });
});

describe("partirHora", () => {
  it("separa la hora de los minutos, llevando los minutos a :00 o :30", () => {
    expect(partirHora("14:30")).toEqual({ hora: "14", minutos: "30" });
    expect(partirHora("09:00")).toEqual({ hora: "09", minutos: "00" });
    expect(partirHora("10:15")).toEqual({ hora: "10", minutos: "00" });
    expect(partirHora("10:45")).toEqual({ hora: "10", minutos: "30" });
  });
});

describe("siguienteMediaHora", () => {
  it("propone la media hora después del último horario del día, o 14:00 si no hay ninguno", () => {
    expect(siguienteMediaHora(["14:00", "15:30", "15:00"])).toBe("16:00");
    expect(siguienteMediaHora(["17:00"])).toBe("17:30");
    expect(siguienteMediaHora([])).toBe("14:00");
    expect(siguienteMediaHora(["23:30"])).toBe("23:30");
  });
});

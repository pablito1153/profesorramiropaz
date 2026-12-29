import { describe, expect, it } from "vitest";
import { acabaDeTerminar, avanceFestejo, cifrasDeSesion, nombreEnDisco, recordsDeSesion } from "./festejo";
import type { EntrenamientoSemana, SesionRegistrada } from "./rutinas";

const sesion: SesionRegistrada = {
  fecha: "2026-12-26",
  comentario: null,
  duracionSegundos: 3420,
  bloques: [],
  records: ["press"],
  ejercicios: [
    {
      rutinaEjercicioId: "re1",
      ejercicioId: "press",
      nombre: "Press de banca",
      rpe: 7,
      comentario: null,
      porLado: false,
      tipoMedida: "repeticiones",
      unidadTiempo: "segundos",
      sinPeso: false,
      alFallo: false,
      series: [
        { numeroSerie: 1, peso: 30, repeticiones: 10 },
        { numeroSerie: 2, peso: 30, repeticiones: 10 },
      ],
    },
  ],
};

/** Un plan de semanas con los días hechos (1) o no (0): plan([1, 0], [0, 0]). */
function plan(...semanas: number[][]): EntrenamientoSemana[] {
  return semanas.map((dias, i) => ({
    numeroSemana: i + 1,
    estado: "activa",
    dias: dias.map((hecho, j) => ({
      id: `d${i + 1}${j + 1}`,
      numeroDia: j + 1,
      nombre: null,
      bloques: [],
      sesion: hecho ? sesion : null,
    })),
  }));
}

describe("acabaDeTerminar", () => {
  it("sólo cuando ese día pasa de no tener sesión a tenerla", () => {
    expect(acabaDeTerminar(plan([1, 0]), plan([1, 1]), "d12")).toBe(true);
    expect(acabaDeTerminar(plan([1, 0]), plan([1, 0]), "d12")).toBe(false);
    expect(acabaDeTerminar(plan([1, 0]), plan([1, 1]), "d11")).toBe(false);
  });

  it("no festeja un día que antes no estaba en el plan, ni sin día elegido", () => {
    expect(acabaDeTerminar(plan([1]), plan([1, 1]), "d12")).toBe(false);
    expect(acabaDeTerminar(plan([0]), plan([1]), null)).toBe(false);
  });
});

describe("avanceFestejo", () => {
  it("dice cuántos días faltan para cerrar la semana", () => {
    expect(avanceFestejo(plan([1, 0, 0], [0]), "d11")).toEqual({
      titulo: "¡Día terminado!",
      detalle: "Te quedan 2 días para cerrar la semana 1.",
      numeroSemana: 1,
      hechos: 1,
      total: 3,
    });
    expect(avanceFestejo(plan([1, 1, 0]), "d12")?.detalle).toBe("Te queda 1 día para cerrar la semana 1.");
  });

  it("festeja distinto la semana y el período completos", () => {
    expect(avanceFestejo(plan([1, 1], [0]), "d12")?.titulo).toBe("¡Semana completa!");
    expect(avanceFestejo(plan([1, 1], [1]), "d21")?.titulo).toBe("¡Período completo!");
  });

  it("no inventa nada si el día no está", () => {
    expect(avanceFestejo(plan([1]), "otro")).toBeNull();
  });
});

describe("cifrasDeSesion", () => {
  it("muestra tiempo, series y kilos, y el esfuerzo si se lo piden", () => {
    expect(cifrasDeSesion(sesion).map((c) => c.etiqueta)).toEqual(["de entrenamiento", "series", "movidos"]);
    expect(cifrasDeSesion(sesion, true).at(-1)).toEqual({ valor: "7", etiqueta: "esfuerzo promedio" });
    expect(recordsDeSesion(sesion)).toEqual(["Press de banca"]);
  });

  it("omite lo que no se cargó", () => {
    const vacia = { ...sesion, duracionSegundos: null, ejercicios: [] };
    expect(cifrasDeSesion(vacia, true)).toEqual([]);
  });
});

describe("nombreEnDisco", () => {
  it("el nombre completo en mayúsculas, con acentos y eñes", () => {
    expect(nombreEnDisco("  Martina  Gómez ")).toBe("MARTINA GÓMEZ");
    expect(nombreEnDisco("Iñaki Núñez")).toBe("IÑAKI NÚÑEZ");
  });
  it("si no entra en el arco, sólo el primero", () => {
    expect(nombreEnDisco("María de los Ángeles Fernández")).toBe("MARÍA");
  });
  it("de un correo, lo de antes de la arroba; sin nombre, null", () => {
    expect(nombreEnDisco("martina@ejemplo.com")).toBe("MARTINA");
    expect(nombreEnDisco("  ")).toBeNull();
    expect(nombreEnDisco(undefined)).toBeNull();
  });
});

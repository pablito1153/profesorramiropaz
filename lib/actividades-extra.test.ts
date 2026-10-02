import { describe, expect, it } from "vitest";
import {
  describirDias,
  diaDeLaSemana,
  etiquetaSesion,
  formatearDuracion,
  leerActividadFijaFormulario,
  leerActividadFormulario,
  minutosPersonalizados,
  nombreActividad,
} from "./actividades-extra";

const HOY = "2026-09-28";
function form(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}
const base = { tipo: "padel", fecha: HOY, duracion: "120", intensidad: "2" };

describe("leerActividadFormulario", () => {
  it("acepta una actividad del catálogo y limpia lo opcional", () => {
    expect(leerActividadFormulario(form({ ...base, nombre: "ignorado", notas: "  " }), HOY)).toEqual({
      ok: true,
      datos: { fecha: HOY, tipo: "padel", nombre: null, duracionMinutos: 120, intensidad: 2, notas: null },
    });
  });

  it("'otro' pide nombre y lo guarda recortado", () => {
    expect(leerActividadFormulario(form({ ...base, tipo: "otro", nombre: "   " }), HOY)).toEqual({
      ok: false,
      error: "Contanos qué actividad hiciste.",
    });
    const ok = leerActividadFormulario(form({ ...base, tipo: "otro", nombre: "  Escalada " }), HOY);
    expect(ok.ok && ok.datos.nombre).toBe("Escalada");
  });

  it("rechaza tipos fuera del catálogo", () => {
    expect(leerActividadFormulario(form({ ...base, tipo: "hackeo" }), HOY).ok).toBe(false);
  });

  it("rechaza duraciones fuera de rango o mal escritas", () => {
    for (const duracion of ["", "0", "1,5", "abc", "1441", "-5"]) {
      expect(leerActividadFormulario(form({ ...base, duracion }), HOY)).toEqual({
        ok: false,
        error: "Elegí cuánto duró (entre 1 minuto y 24 horas).",
      });
    }
  });

  it("rechaza intensidades inválidas", () => {
    expect(leerActividadFormulario(form({ ...base, intensidad: "5" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, intensidad: "" }), HOY).ok).toBe(false);
  });

  it("no acepta fechas futuras, inexistentes ni de hace más de un año", () => {
    expect(leerActividadFormulario(form({ ...base, fecha: "2026-09-29" }), HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
    expect(leerActividadFormulario(form({ ...base, fecha: "2026-02-30" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "0202-09-28" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "2025-09-27" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "2025-09-28" }), HOY).ok).toBe(true);
  });

  it("recorta notas y limita el largo", () => {
    const ok = leerActividadFormulario(form({ ...base, notas: " Partido con amigos " }), HOY);
    expect(ok.ok && ok.datos.notas).toBe("Partido con amigos");
    expect(leerActividadFormulario(form({ ...base, notas: "x".repeat(281) }), HOY).ok).toBe(false);
  });
});

describe("formatearDuracion", () => {
  it("minutos, horas justas y combinadas", () => {
    expect(formatearDuracion(45)).toBe("45 min");
    expect(formatearDuracion(60)).toBe("1 h");
    expect(formatearDuracion(90)).toBe("1 h 30 min");
    expect(formatearDuracion(125)).toBe("2 h 5 min");
  });
});

describe("nombreActividad", () => {
  it("usa el catálogo, el nombre de 'otro' o un genérico", () => {
    expect(nombreActividad("padel", null)).toBe("Pádel");
    expect(nombreActividad("otro", "Escalada")).toBe("Escalada");
    expect(nombreActividad("hockey", "Hockey")).toBe("Hockey");
    expect(nombreActividad("hockey", null)).toBe("Actividad");
  });
});

describe("etiquetaSesion", () => {
  it("prefiere el nombre del día y si no, semana y día", () => {
    expect(etiquetaSesion({ numeroSemana: 3, numeroDia: 2, nombre: "Piernas" })).toBe("Piernas");
    expect(etiquetaSesion({ numeroSemana: 3, numeroDia: 2, nombre: null })).toBe("Semana 3 · Día 2");
    expect(etiquetaSesion(null)).toBe("Rutina");
  });
});

describe("minutosPersonalizados", () => {
  it("suma horas y minutos enteros; vacío cuenta como cero", () => {
    expect(minutosPersonalizados("1", "15")).toBe(75);
    expect(minutosPersonalizados("", "40")).toBe(40);
    expect(minutosPersonalizados("2", "")).toBe(120);
  });

  it("no inventa una duración con valores negativos, decimales o fuera de rango", () => {
    expect(minutosPersonalizados("-1", "90")).toBeNull();
    expect(minutosPersonalizados("1.5", "0")).toBeNull();
    expect(minutosPersonalizados("1", "60")).toBeNull();
    expect(minutosPersonalizados("25", "0")).toBeNull();
  });
});

describe("leerActividadFijaFormulario", () => {
  const fija = { tipo: "rugby", dias: "4,2", duracion: "120", intensidad: "3" };

  it("ordena los días y saca repetidos", () => {
    expect(leerActividadFijaFormulario(form({ ...fija, dias: "4,2,4" }))).toEqual({
      ok: true,
      datos: { tipo: "rugby", nombre: null, diasSemana: [2, 4], duracionMinutos: 120, intensidad: 3 },
    });
  });

  it("pide al menos un día válido", () => {
    for (const dias of ["", ",", "0", "8", "2,x", "1.5"]) {
      expect(leerActividadFijaFormulario(form({ ...fija, dias }))).toEqual({ ok: false, error: "Elegí qué días la hacés." });
    }
  });

  it("valida actividad, duración e intensidad como la carga suelta", () => {
    expect(leerActividadFijaFormulario(form({ ...fija, tipo: "otro" })).ok).toBe(false);
    expect(leerActividadFijaFormulario(form({ ...fija, duracion: "0" })).ok).toBe(false);
    expect(leerActividadFijaFormulario(form({ ...fija, intensidad: "5" })).ok).toBe(false);
    const otro = leerActividadFijaFormulario(form({ ...fija, tipo: "otro", nombre: " Hockey " }));
    expect(otro.ok && otro.datos.nombre).toBe("Hockey");
  });
});

describe("describirDias", () => {
  it("uno o dos días van completos; tres o más, abreviados", () => {
    expect(describirDias([2])).toBe("Martes");
    expect(describirDias([2, 4])).toBe("Martes y jueves");
    expect(describirDias([1, 3, 5])).toBe("Lun, mié y vie");
    expect(describirDias([1, 2, 3, 4, 5, 6, 7])).toBe("Todos los días");
    expect(describirDias([])).toBe("");
  });

  it("respeta el orden de la semana aunque lleguen desordenados", () => {
    expect(describirDias([7, 6])).toBe("Sábado y domingo");
  });
});

describe("diaDeLaSemana", () => {
  it("1 = lunes … 7 = domingo", () => {
    expect(diaDeLaSemana("2026-09-28")).toBe(1);
    expect(diaDeLaSemana("2026-10-02")).toBe(5);
    expect(diaDeLaSemana("2026-10-04")).toBe(7);
  });
});

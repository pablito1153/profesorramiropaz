import { describe, expect, it } from "vitest";
import { FILTROS, pasaElFiltro, reordenarVisibles, separarFijados, type Alumno, type Filtro } from "./tipos";

function alumno(parcial: Partial<Alumno> = {}): Alumno {
  return {
    id: "1",
    nombre: "Ana Garcia",
    email: "ana@example.com",
    activo: true,
    periodoInicio: "2026-06-02",
    periodoFin: "2026-09-02",
    estadoPeriodo: "activo",
    cantidadSemanas: 4,
    esPrueba: false,
    esControl: false,
    soloAntropometria: false,
    ...parcial,
  };
}

const TODOS_LOS_FILTROS = FILTROS.map((f) => f.valor);

describe("pasaElFiltro", () => {
  it("un paciente de antropometría sólo aparece en su filtro, y nadie más en ese", () => {
    for (const activo of [true, false]) {
      const paciente = alumno({ soloAntropometria: true, activo, estadoPeriodo: "sin-periodo" });
      expect(TODOS_LOS_FILTROS.filter((f) => pasaElFiltro(paciente, f))).toEqual(["antropometria"]);
    }
    expect(pasaElFiltro(alumno(), "antropometria")).toBe(false);
  });

  it("trata al alumno de control como uno real: aparece en todos los filtros de las cuentas dadas de alta", () => {
    const control = alumno({ esControl: true, email: "" });
    expect(pasaElFiltro(control, "todos")).toBe(true);
    expect(pasaElFiltro(control, "prueba")).toBe(false);
    expect(pasaElFiltro(alumno({ esControl: true, estadoPeriodo: "vencido" }), "vencido")).toBe(true);
    expect(pasaElFiltro(alumno({ esControl: true, activo: false }), "baja")).toBe(true);
  });

  it("muestra a un alumno activo en Todos", () => {
    expect(pasaElFiltro(alumno(), "todos")).toBe(true);
  });

  it("separa por estado de período dentro de las cuentas dadas de alta", () => {
    const porVencer = alumno({ estadoPeriodo: "proximo" });
    expect(pasaElFiltro(porVencer, "proximo")).toBe(true);
    expect(pasaElFiltro(porVencer, "vencido")).toBe(false);
    // Sigue contando como dado de alta, así que también está en Todos.
    expect(pasaElFiltro(porVencer, "todos")).toBe(true);
  });

  it("saca de Todos al que está dado de baja y lo pone en su propio filtro", () => {
    const baja = alumno({ activo: false });
    expect(pasaElFiltro(baja, "todos")).toBe(false);
    expect(pasaElFiltro(baja, "baja")).toBe(true);
  });

  describe("cuentas de prueba", () => {
    it("aparecen sólo en el filtro de prueba y en ningún otro", () => {
      const prueba = alumno({ nombre: "zzzpablo vozzi", esPrueba: true });
      for (const filtro of TODOS_LOS_FILTROS) {
        expect(pasaElFiltro(prueba, filtro)).toBe(filtro === "prueba");
      }
    });

    it("no se cuelan en Vence pronto ni en Vencidos, que es donde más molestarían", () => {
      expect(pasaElFiltro(alumno({ esPrueba: true, estadoPeriodo: "proximo" }), "proximo")).toBe(false);
      expect(pasaElFiltro(alumno({ esPrueba: true, estadoPeriodo: "vencido" }), "vencido")).toBe(false);
    });

    it("siguen escondidas aunque estén dadas de baja", () => {
      expect(pasaElFiltro(alumno({ esPrueba: true, activo: false }), "baja")).toBe(false);
      expect(pasaElFiltro(alumno({ esPrueba: true, activo: false }), "prueba")).toBe(true);
    });

    it("el filtro de prueba no deja pasar a ningún alumno real", () => {
      expect(pasaElFiltro(alumno(), "prueba")).toBe(false);
      expect(pasaElFiltro(alumno({ activo: false }), "prueba")).toBe(false);
    });
  });

  it("todo alumno real cae en exactamente uno de Todos o Dados de baja", () => {
    const casos: Alumno[] = [
      alumno(),
      alumno({ activo: false }),
      alumno({ estadoPeriodo: "vencido" }),
      alumno({ estadoPeriodo: "sin-periodo", periodoInicio: null, periodoFin: null }),
    ];
    for (const caso of casos) {
      const excluyentes: Filtro[] = ["todos", "baja"];
      expect(excluyentes.filter((f) => pasaElFiltro(caso, f))).toHaveLength(1);
    }
  });
});

describe("separarFijados", () => {
  const ana = alumno({ id: "a", nombre: "Ana" });
  const beto = alumno({ id: "b", nombre: "Beto" });
  const caro = alumno({ id: "c", nombre: "Caro" });
  const dani = alumno({ id: "d", nombre: "Dani" });

  it("pone arriba a los fijados en el orden guardado y deja el resto como venía", () => {
    const { fijados, resto } = separarFijados([ana, beto, caro, dani], ["c", "a"]);
    expect(fijados.map((a) => a.id)).toEqual(["c", "a"]);
    expect(resto.map((a) => a.id)).toEqual(["b", "d"]);
  });

  it("ignora fijados que no están en la lista visible (filtrados o buscados)", () => {
    const { fijados, resto } = separarFijados([beto, dani], ["c", "b"]);
    expect(fijados.map((a) => a.id)).toEqual(["b"]);
    expect(resto.map((a) => a.id)).toEqual(["d"]);
  });

  it("sin fijados, todo queda en el resto", () => {
    const { fijados, resto } = separarFijados([ana, beto], []);
    expect(fijados).toEqual([]);
    expect(resto.map((a) => a.id)).toEqual(["a", "b"]);
  });
});

describe("reordenarVisibles", () => {
  it("reordena los visibles dejando a los escondidos en su lugar", () => {
    // Fijados a, b, c, d; el filtro esconde a b. Se arrastra d arriba de a.
    expect(reordenarVisibles(["a", "b", "c", "d"], ["d", "a", "c"])).toEqual(["d", "b", "a", "c"]);
  });

  it("con todos visibles, el orden nuevo es el arrastrado", () => {
    expect(reordenarVisibles(["a", "b", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });
});

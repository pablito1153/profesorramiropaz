import { describe, expect, it } from "vitest";
import { FILTROS, pasaElFiltro, type Alumno, type Filtro } from "./tipos";

function alumno(parcial: Partial<Alumno> = {}): Alumno {
  return {
    id: "1",
    nombre: "Ana Garcia",
    email: "ana@example.com",
    activo: true,
    periodoInicio: "2026-06-02",
    periodoFin: "2026-09-02",
    estadoPeriodo: "activo",
    esPrueba: false,
    ...parcial,
  };
}

const TODOS_LOS_FILTROS = FILTROS.map((f) => f.valor);

describe("pasaElFiltro", () => {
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

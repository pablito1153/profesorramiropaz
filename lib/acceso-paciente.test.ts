import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));
vi.mock("./alumnos", () => ({ crearAlumno: vi.fn() }));

import { darAccesoPaciente } from "./acceso-paciente";

type Fila = Record<string, string | null>;

function base(alumnos: Fila[] = [], { alumnoId = null, falla }: { alumnoId?: string | null; falla?: string } = {}) {
  const tablas: Record<string, Fila[]> = {
    alumnos,
    antropometria_clientes: [{ id: "p1", nombre: "Ana Paz", email: null, alumno_id: alumnoId }],
  };
  const borrados: string[] = [];
  const cliente = {
    auth: { admin: { deleteUser: async (id: string) => void borrados.push(id) } },
    from(tabla: string) {
      const filtros: [string, string | null][] = [];
      let cambios: Fila | null = null;
      const correr = () => {
        const filas = tablas[tabla].filter((f) => filtros.every(([c, v]) => f[c] === v));
        if (cambios && falla) return { data: null, error: { code: falla } };
        if (cambios) filas.forEach((f) => Object.assign(f, cambios));
        return { data: filas, error: null };
      };
      const q = {
        select: () => q,
        update: (c: Fila) => ((cambios = c), q),
        eq: (c: string, v: string) => (filtros.push([c, v]), q),
        is: (c: string, v: null) => (filtros.push([c, v]), q),
        maybeSingle: async () => ({ data: correr().data?.[0] ?? null, error: null }),
        then: (listo: (r: unknown) => unknown) => Promise.resolve(correr()).then(listo),
      };
      return q;
    },
  };
  return { cliente: cliente as unknown as SupabaseClient, paciente: tablas.antropometria_clientes[0], borrados };
}

const pedido = { clienteId: "p1", email: " Ana@Mail.com ", adminId: "rami", confirmado: false };
const crear = () => vi.fn(async () => ({ id: "nueva", password: "clave123" }));

describe("darAccesoPaciente", () => {
  it("crea la cuenta como paciente de antropometría y la vincula", async () => {
    const { cliente, paciente } = base();
    const alta = crear();
    expect(await darAccesoPaciente(cliente, pedido, alta)).toEqual({
      ok: true, nueva: true, nombre: "Ana Paz", email: "ana@mail.com", password: "clave123",
    });
    expect(alta).toHaveBeenCalledWith("Ana Paz", "ana@mail.com", "rami", { soloAntropometria: true });
    expect(paciente).toMatchObject({ alumno_id: "nueva", email: "ana@mail.com" });
  });

  it("si el mail ya es de un alumno pide confirmar antes de mostrarle los PDFs", async () => {
    const { cliente, paciente } = base([{ id: "a1", nombre: "Ana P.", email: "ana@mail.com" }]);
    const alta = crear();
    expect(await darAccesoPaciente(cliente, pedido, alta)).toEqual({ ok: false, yaEsAlumno: "Ana P." });
    expect(paciente.alumno_id).toBeNull();
    expect(await darAccesoPaciente(cliente, { ...pedido, confirmado: true }, alta)).toMatchObject({ ok: true, nueva: false });
    expect(paciente.alumno_id).toBe("a1");
    expect(alta).not.toHaveBeenCalled();
  });

  it("no crea nada con un mail inválido ni si ya tiene acceso", async () => {
    const alta = crear();
    expect(await darAccesoPaciente(base().cliente, { ...pedido, email: "ana" }, alta)).toHaveProperty("error");
    expect(await darAccesoPaciente(base([], { alumnoId: "a1" }).cliente, pedido, alta)).toHaveProperty("error");
    expect(alta).not.toHaveBeenCalled();
  });

  it("si no se puede vincular, borra la cuenta recién creada", async () => {
    const { cliente, borrados } = base([], { falla: "XX000" });
    expect(await darAccesoPaciente(cliente, pedido, crear())).toHaveProperty("error");
    expect(borrados).toEqual(["nueva"]);
  });

  it("nunca borra la cuenta de un alumno que ya existía", async () => {
    const { cliente, borrados } = base([{ id: "a1", nombre: "Ana P.", email: "ana@mail.com" }], { falla: "23505" });
    expect(await darAccesoPaciente(cliente, { ...pedido, confirmado: true }, crear())).toEqual({
      ok: false, error: "Esa cuenta ya está vinculada a otro paciente.",
    });
    expect(borrados).toEqual([]);
  });
});

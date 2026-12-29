import { describe, expect, it } from "vitest";
import type { ClienteFinanzas } from "./finanzas";
import { crearCategoriaPropia, renombrarCategoriaPropia, sacarCategoriaPropia } from "./finanzas-categorias";

type Fila = { id: string; admin_id: string; nombre: string; archivada: boolean };

/** Una tabla en memoria con las dos reglas que importan: la FK de los gastos y el admin de cada fila. */
function crearClienteFalso(filas: Fila[], enUso: string[] = []) {
  const estado = { filas: filas.map((f) => ({ ...f })) };
  const cliente = {
    from() {
      let operacion: "select" | "insert" | "update" | "delete" = "select";
      let payload: Partial<Fila> = {};
      const filtros: [keyof Fila, string][] = [];
      const ejecutar = () => {
        if (operacion === "insert") {
          const nueva = { id: "nueva", archivada: false, ...payload } as Fila;
          estado.filas.push(nueva);
          return { data: [nueva], error: null };
        }
        const objetivo = estado.filas.filter((f) => filtros.every(([campo, valor]) => f[campo] === valor));
        if (operacion === "delete") {
          if (objetivo.some((f) => enUso.includes(f.id))) return { data: null, error: { code: "23503", message: "en uso" } };
          estado.filas = estado.filas.filter((f) => !objetivo.includes(f));
        }
        if (operacion === "update") objetivo.forEach((f) => Object.assign(f, payload));
        return { data: objetivo, error: null };
      };
      const con = (op: typeof operacion) => (datos: Partial<Fila> = {}) => {
        operacion = op;
        payload = datos;
        return builder;
      };
      const builder = {
        select: () => builder,
        order: () => builder,
        insert: con("insert"),
        update: con("update"),
        delete: con("delete"),
        eq(campo: keyof Fila, valor: string) {
          filtros.push([campo, valor]);
          return builder;
        },
        single() {
          const { data, error } = ejecutar();
          return Promise.resolve({ data: data?.[0] ?? null, error });
        },
        then: (listo: (r: unknown) => unknown) => Promise.resolve(ejecutar()).then(listo),
      };
      return builder;
    },
  };
  return { cliente: cliente as unknown as ClienteFinanzas, estado };
}

const OCIO: Fila = { id: "c1", admin_id: "rami", nombre: "Ocio", archivada: false };

describe("categorías propias", () => {
  it("crea una nueva, y no deja repetir", async () => {
    const { cliente, estado } = crearClienteFalso([OCIO]);
    expect(await crearCategoriaPropia({ adminId: "rami", nombre: " Mercadería " }, cliente)).toMatchObject({
      ok: true,
      data: { id: "nueva", nombre: "Mercadería" },
    });
    expect((await crearCategoriaPropia({ adminId: "rami", nombre: "ocio" }, cliente)).ok).toBe(false);
    expect(estado.filas).toHaveLength(2);
  });

  it("dos admins pueden tener una con el mismo nombre", async () => {
    const { cliente } = crearClienteFalso([OCIO]);
    expect((await crearCategoriaPropia({ adminId: "pablo", nombre: "Ocio" }, cliente)).ok).toBe(true);
  });

  it("sacar una sin gastos la borra; con gastos, la archiva, y crearla de nuevo la recupera", async () => {
    const libre = crearClienteFalso([OCIO]);
    expect(await sacarCategoriaPropia({ adminId: "rami", id: "c1" }, libre.cliente)).toEqual({ ok: true });
    expect(libre.estado.filas).toHaveLength(0);

    const usada = crearClienteFalso([OCIO], ["c1"]);
    expect(await sacarCategoriaPropia({ adminId: "rami", id: "c1" }, usada.cliente)).toEqual({ ok: true });
    expect(usada.estado.filas[0].archivada).toBe(true);
    expect(await crearCategoriaPropia({ adminId: "rami", nombre: "ocio" }, usada.cliente)).toMatchObject({ ok: true, data: { id: "c1" } });
    expect(usada.estado.filas).toMatchObject([{ id: "c1", archivada: false }]);
  });

  it("no se puede renombrar ni sacar la de otro admin", async () => {
    const { cliente, estado } = crearClienteFalso([OCIO]);
    expect(await renombrarCategoriaPropia({ adminId: "pablo", id: "c1", nombre: "X" }, cliente)).toHaveProperty("error");
    expect(await sacarCategoriaPropia({ adminId: "pablo", id: "c1" }, cliente)).toHaveProperty("error");
    expect(estado.filas).toEqual([OCIO]);
  });
});

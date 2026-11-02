import { beforeEach, describe, expect, it, vi } from "vitest";
import { diaCorto, PERIODO_VIGENTE } from "@/lib/exportar-rutina/fixtures";
import { opcionesPorDefecto } from "@/lib/exportar-rutina/tipos";

const getAdminActual = vi.fn();
const cargarDatosExport = vi.fn();
vi.mock("@/lib/admin-auth", () => ({ getAdminActual: () => getAdminActual() }));
vi.mock("@/lib/exportar-rutina/datos", () => ({ cargarDatosExport: (p: unknown) => cargarDatosExport(p) }));

import { POST } from "./route";

const A = "11111111-1111-4111-8111-111111111111";
const D1 = "22222222-2222-4222-8222-222222222222";
const pedido = { alumnoId: A, periodoArchivadoId: null, diaIds: [D1], alcance: "dia", opciones: opcionesPorDefecto("profesional", 1) };
const pedir = (cuerpo: unknown) =>
  POST(new Request("http://x/api/admin/exportar-rutina", { method: "POST", body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));
const ADMIN = { id: "a", nombre: "Rami", email: "r@x.com" };

beforeEach(() => {
  getAdminActual.mockReset();
  cargarDatosExport.mockReset();
});

describe("POST /api/admin/exportar-rutina", () => {
  it("401 sin admin, y no toca la base", async () => {
    getAdminActual.mockResolvedValue(null);
    const r = await pedir(pedido);
    expect(r.status).toBe(401);
    expect(cargarDatosExport).not.toHaveBeenCalled();
  });
  it("400 con un cuerpo roto o inválido", async () => {
    getAdminActual.mockResolvedValue(ADMIN);
    expect((await pedir("{no es json")).status).toBe(400);
    expect((await pedir({ ...pedido, diaIds: [] })).status).toBe(400);
    expect((await pedir({ ...pedido, diaIds: ["x"] })).status).toBe(400);
    expect(cargarDatosExport).not.toHaveBeenCalled();
  });
  it("devuelve el error (404) cuando los días no son del alumno", async () => {
    getAdminActual.mockResolvedValue(ADMIN);
    cargarDatosExport.mockResolvedValue({ ok: false, estado: 404, error: "Alguno de los días no existe en este período." });
    const r = await pedir(pedido);
    expect(r.status).toBe(404);
    expect((await r.json()).error).toContain("días");
  });
  it("200 con un PDF real, nombre de archivo con tildes y sin caché", async () => {
    getAdminActual.mockResolvedValue(ADMIN);
    cargarDatosExport.mockResolvedValue({ ok: true, datos: { alumno: "Marta Gómez", periodo: PERIODO_VIGENTE, dias: [diaCorto()] } });
    const r = await pedir(pedido);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(decodeURIComponent(r.headers.get("content-disposition") ?? "")).toContain("Rutina - Marta Gómez - Semana 1 Día 1.pdf");
    const bytes = Buffer.from(await r.arrayBuffer());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  }, 60_000);
});

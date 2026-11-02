import { describe, expect, it } from "vitest";
import { validarPedido } from "./pedido";
import { MAX_DIAS_POR_EXPORT, opcionesPorDefecto } from "./tipos";

const A = "11111111-1111-4111-8111-111111111111";
const D1 = "22222222-2222-4222-8222-222222222222";
const D2 = "33333333-3333-4333-8333-333333333333";
const bueno = { alumnoId: A, periodoArchivadoId: null, diaIds: [D1, D2], alcance: "semana", opciones: opcionesPorDefecto("lectura-facil", 2) };

describe("validarPedido", () => {
  it("acepta un pedido correcto y lo deja limpio", () => {
    const r = validarPedido({ ...bueno, extra: "se descarta" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.pedido.diaIds).toEqual([D1, D2]);
      expect(r.pedido.opciones).toEqual({ estilo: "lectura-facil", portada: true, fotos: true, qr: false, anotar: true });
      expect("extra" in r.pedido).toBe(false);
    }
  });
  it("sin días o con ids inválidos se rechaza", () => {
    expect(validarPedido({ ...bueno, diaIds: [] }).ok).toBe(false);
    expect(validarPedido({ ...bueno, diaIds: ["no-es-uuid"] }).ok).toBe(false);
    expect(validarPedido({ ...bueno, diaIds: "x" }).ok).toBe(false);
    expect(validarPedido({ ...bueno, diaIds: [D1, 5] }).ok).toBe(false);
  });
  it("repetidos se colapsan y hay un tope de días", () => {
    const r = validarPedido({ ...bueno, diaIds: [D1, D1, D1] });
    expect(r.ok && r.pedido.diaIds).toEqual([D1]);
    const muchos = Array.from({ length: MAX_DIAS_POR_EXPORT + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect(validarPedido({ ...bueno, diaIds: muchos }).ok).toBe(false);
  });
  it("alumno, período, alcance y estilo inválidos se rechazan", () => {
    expect(validarPedido({ ...bueno, alumnoId: "x" }).ok).toBe(false);
    expect(validarPedido({ ...bueno, periodoArchivadoId: "x" }).ok).toBe(false);
    expect(validarPedido({ ...bueno, alcance: "todo" }).ok).toBe(false);
    expect(validarPedido({ ...bueno, opciones: { ...bueno.opciones, estilo: "otro" } }).ok).toBe(false);
    expect(validarPedido(null).ok).toBe(false);
    expect(validarPedido([]).ok).toBe(false);
  });
  it("las opciones que no son exactamente true quedan apagadas", () => {
    const r = validarPedido({ ...bueno, opciones: { estilo: "profesional", portada: "true", fotos: 1, qr: true } });
    expect(r.ok && r.pedido.opciones).toEqual({ estilo: "profesional", portada: false, fotos: false, qr: true, anotar: false });
  });
  it("acepta un período archivado", () => {
    const r = validarPedido({ ...bueno, periodoArchivadoId: D2 });
    expect(r.ok && r.pedido.periodoArchivadoId).toBe(D2);
  });
});

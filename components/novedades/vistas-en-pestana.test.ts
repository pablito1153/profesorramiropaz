import { beforeEach, describe, expect, it, vi } from "vitest";

// Entrenamientos y Nutrición montan cada uno su propio menú, y el de Nutrición
// puede llegar con el "pendiente" de antes (Next reusa su layout desde la
// caché del navegador). Lo que se vio en esta pestaña tiene que valer para
// los dos.
describe("novedades vistas en la pestaña", () => {
  beforeEach(() => vi.resetModules());

  it("arranca sin ver: la abre sola si el server dice que está pendiente", async () => {
    const { abrirNovedadesSola } = await import("./vistas-en-pestana");
    expect(abrirNovedadesSola(true)).toBe(true);
    expect(abrirNovedadesSola(false)).toBe(false);
  });

  it("después de verla en una sección, la otra no la reabre aunque el layout diga pendiente", async () => {
    const { abrirNovedadesSola, registrarNovedadesVistas } = await import("./vistas-en-pestana");
    registrarNovedadesVistas();
    expect(abrirNovedadesSola(true)).toBe(false);
  });
});

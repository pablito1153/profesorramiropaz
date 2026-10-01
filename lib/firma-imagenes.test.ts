import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// unstable_cache de mentira con la misma regla que el real: guarda por
// argumentos sólo lo que resolvió bien (un error no queda guardado).
const guardado = new Map<string, unknown>();
vi.mock("next/cache", () => ({
  unstable_cache:
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>, partes: string[]) =>
    async (...args: A): Promise<R> => {
      const clave = JSON.stringify([partes, args]);
      if (guardado.has(clave)) return guardado.get(clave) as R;
      const valor = await fn(...args);
      guardado.set(clave, valor);
      return valor;
    },
}));

const createSignedUrl = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: { storage: { from: () => ({ createSignedUrl }) } },
}));

const { crearFirmadorCacheado, VALIDEZ_FIRMA_SEGUNDOS } = await import("./firma-imagenes");

describe("crearFirmadorCacheado", () => {
  beforeEach(() => {
    guardado.clear();
    createSignedUrl.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-01T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("firma una vez con validez larga y después reusa el mismo link", async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://x/a.webp?token=1" }, error: null });
    const firmar = crearFirmadorCacheado("bucket");
    const respaldo = vi.fn();

    expect(await firmar("a.webp", respaldo)).toBe("https://x/a.webp?token=1");
    expect(await firmar("a.webp", respaldo)).toBe("https://x/a.webp?token=1");
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).toHaveBeenCalledWith("a.webp", VALIDEZ_FIRMA_SEGUNDOS);
    expect(respaldo).not.toHaveBeenCalled();
  });

  it("si firmar falla usa el respaldo y no guarda el error", async () => {
    createSignedUrl.mockResolvedValueOnce({ data: null, error: { message: "caído" } });
    createSignedUrl.mockResolvedValueOnce({ data: { signedUrl: "https://x/a.webp?token=2" }, error: null });
    const firmar = crearFirmadorCacheado("bucket");
    const respaldo = vi.fn(async () => "https://x/a.webp?respaldo");

    expect(await firmar("a.webp", respaldo)).toBe("https://x/a.webp?respaldo");
    expect(await firmar("a.webp", respaldo)).toBe("https://x/a.webp?token=2");
  });

  it("un link guardado que está por vencer no se usa: va el respaldo", async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://x/a.webp?token=1" }, error: null });
    const firmar = crearFirmadorCacheado("bucket");
    await firmar("a.webp", vi.fn());

    vi.setSystemTime(Date.now() + VALIDEZ_FIRMA_SEGUNDOS * 1000 - 30 * 60 * 1000); // le quedan 30 min
    const respaldo = vi.fn(async () => "https://x/a.webp?fresco");
    expect(await firmar("a.webp", respaldo)).toBe("https://x/a.webp?fresco");
  });

  it("cada imagen tiene su propio link", async () => {
    createSignedUrl.mockImplementation(async (path: string) => ({ data: { signedUrl: `https://x/${path}?t` }, error: null }));
    const firmar = crearFirmadorCacheado("bucket");
    expect(await firmar("a.webp", vi.fn())).toBe("https://x/a.webp?t");
    expect(await firmar("b.webp", vi.fn())).toBe("https://x/b.webp?t");
  });
});

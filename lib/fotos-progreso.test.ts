import { describe, expect, it } from "vitest";
import { agruparTomas, esPose, esWebp, fechaTomaCorta, formatoFoto, fechaTomaLegible, validarFechaToma, type FotoProgreso } from "./fotos-progreso";

const foto = (id: string, fecha: string, pose: FotoProgreso["pose"]): FotoProgreso => ({ id, fecha, pose, url: `u-${id}` });

describe("agruparTomas", () => {
  it("junta las poses de una misma fecha y ordena de la más reciente a la más vieja", () => {
    const tomas = agruparTomas([
      foto("1", "2026-08-01", "frente"),
      foto("2", "2026-09-01", "perfil"),
      foto("3", "2026-08-01", "espalda"),
    ]);
    expect(tomas.map((t) => t.fecha)).toEqual(["2026-09-01", "2026-08-01"]);
    expect(Object.keys(tomas[1].fotos).sort()).toEqual(["espalda", "frente"]);
    expect(tomas[0].fotos.perfil?.id).toBe("2");
  });

  it("sin fotos devuelve una lista vacía", () => {
    expect(agruparTomas([])).toEqual([]);
  });
});

describe("validarFechaToma", () => {
  it("acepta hoy y fechas pasadas", () => {
    expect(validarFechaToma("2026-09-23", "2026-09-23")).toBeNull();
    expect(validarFechaToma("2025-01-31", "2026-09-23")).toBeNull();
  });

  it("rechaza fechas futuras, inexistentes o mal formadas", () => {
    expect(validarFechaToma("2026-09-24", "2026-09-23")).not.toBeNull();
    expect(validarFechaToma("2026-02-30", "2026-09-23")).not.toBeNull();
    expect(validarFechaToma("23/09/2026", "2026-09-23")).not.toBeNull();
    expect(validarFechaToma("", "2026-09-23")).not.toBeNull();
  });
});

describe("esWebp", () => {
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  it("reconoce la firma RIFF....WEBP", () => {
    expect(esWebp(webp)).toBe(true);
  });
  it("rechaza otros formatos y archivos cortos", () => {
    expect(esWebp(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
    expect(esWebp(webp.slice(0, 8))).toBe(false);
  });
});

describe("formatoFoto", () => {
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  it("reconoce WebP y JPEG por su firma", () => {
    expect(formatoFoto(webp)).toBe("webp");
    expect(formatoFoto(jpeg)).toBe("jpeg");
  });
  it("rechaza PNG, archivos cortos y vacíos", () => {
    expect(formatoFoto(png)).toBeNull();
    expect(formatoFoto(jpeg.slice(0, 2))).toBeNull();
    expect(formatoFoto(new Uint8Array())).toBeNull();
  });
});

describe("esPose y fechaTomaLegible", () => {
  it("valida las tres poses", () => {
    expect(esPose("frente")).toBe(true);
    expect(esPose("costado")).toBe(false);
  });
  it("muestra la fecha larga sin correrse de día", () => {
    expect(fechaTomaLegible("2026-09-01")).toBe("1 de septiembre de 2026");
  });
  it("tiene una versión corta para los selectores del comparador", () => {
    expect(fechaTomaCorta("2026-09-01")).toBe("01/09/2026");
  });
});

import { describe, expect, it } from "vitest";
import { esPdfValido } from "./archivo";

describe("esPdfValido", () => {
  it("acepta un PDF con extensión y firma correctas", async () => {
    const archivo = new File(["%PDF-1.7\ncontenido"], "resultado.pdf", { type: "application/pdf" });
    await expect(esPdfValido(archivo)).resolves.toBe(true);
  });

  it("rechaza un archivo renombrado como PDF", async () => {
    const archivo = new File(["esto no es un pdf"], "resultado.pdf", { type: "application/pdf" });
    await expect(esPdfValido(archivo)).resolves.toBe(false);
  });

  it("rechaza un PDF que supera el tamaño permitido", async () => {
    const archivo = new File(["%PDF-1.7"], "resultado.pdf", { type: "application/pdf" });
    await expect(esPdfValido(archivo, 5)).resolves.toBe(false);
  });
});

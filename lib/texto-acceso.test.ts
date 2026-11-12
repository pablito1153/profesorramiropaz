import { describe, expect, it } from "vitest";
import { linkWhatsApp, textoAccesoWhatsApp } from "./texto-acceso";

describe("textoAccesoWhatsApp", () => {
  const acceso = { nombre: "Juana Pérez", email: "juana@mail.com", password: "Ab3defgh9k" };

  it("saluda por el primer nombre e incluye link, email y clave", () => {
    const texto = textoAccesoWhatsApp(acceso);
    expect(texto.startsWith("¡Hola, Juana!")).toBe(true);
    expect(texto).toContain("https://ramiropaz.com.ar/login");
    expect(texto).toContain("*Email:* juana@mail.com");
    expect(texto).toContain("*Clave temporal:* Ab3defgh9k");
  });

  it("sin nombre saluda igual", () => {
    expect(textoAccesoWhatsApp({ ...acceso, nombre: "  " }).startsWith("¡Hola! ")).toBe(true);
  });
});

describe("linkWhatsApp", () => {
  it("codifica el texto completo, saltos de línea incluidos", () => {
    const link = linkWhatsApp("Hola\n*Clave:* a&b");
    expect(link).toBe("https://wa.me/?text=Hola%0A*Clave%3A*%20a%26b");
    expect(decodeURIComponent(link.split("text=")[1])).toBe("Hola\n*Clave:* a&b");
  });
});

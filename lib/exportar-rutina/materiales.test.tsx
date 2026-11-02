// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { armarDocumento, limpiarMateriales, MAX_LARGO_MATERIAL, MAX_MATERIALES } from "./modelo";
import { diaCompleto, diaCorto, PERIODO_VIGENTE } from "./fixtures";
import { validarPedido } from "./pedido";
import { MAX_TEXTO_MATERIALES, opcionesPorDefecto, type OpcionesExport } from "./tipos";
import { generarPdf } from "./pdf/generar";

const MUESTRAS = process.env.MUESTRAS_DIR;

async function paginasDeTexto(pdf: Buffer): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false, verbosity: 0 }).promise;
  const paginas: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const contenido = await (await doc.getPage(i)).getTextContent();
    paginas.push(contenido.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  return paginas;
}

async function generar(nombre: string, materiales: string | null, opciones: OpcionesExport, dias = [diaCorto(1, 1), diaCompleto(1, 2)]) {
  const modelo = armarDocumento({ alumno: "Marta Gómez", periodo: PERIODO_VIGENTE, dias, alcance: "semana", opciones, materiales });
  const pdf = await generarPdf(modelo);
  if (MUESTRAS) {
    fs.mkdirSync(MUESTRAS, { recursive: true });
    fs.writeFileSync(path.join(MUESTRAS, `${nombre}.pdf`), pdf);
  }
  return { modelo, pdf, paginas: await paginasDeTexto(pdf) };
}

const pro = (n: number, extra: Partial<OpcionesExport> = {}) => ({ ...opcionesPorDefecto("profesional", n), ...extra });
const facil = (n: number, extra: Partial<OpcionesExport> = {}) => ({ ...opcionesPorDefecto("lectura-facil", n), ...extra });
const SIN_ESPACIOS = (s: string) => s.replace(/\s+/g, "");

describe("limpiarMateriales", () => {
  it("un material por renglón, sin viñetas escritas a mano ni renglones vacíos", () => {
    expect(limpiarMateriales("Colchoneta\n- Mancuernas de 2 a 5 kg\n\n• Banda elástica\n1) Silla\r\n  2. Toalla  ")).toEqual([
      "Colchoneta",
      "Mancuernas de 2 a 5 kg",
      "Banda elástica",
      "Silla",
      "Toalla",
    ]);
  });
  it("saca repetidos (sin distinguir mayúsculas) y espacios de más", () => {
    expect(limpiarMateriales("Soga\nsoga\n  Banda    elástica ")).toEqual(["Soga", "Banda elástica"]);
  });
  it("vacío, null o sólo espacios no da nada", () => {
    expect(limpiarMateriales("")).toEqual([]);
    expect(limpiarMateriales(null)).toEqual([]);
    expect(limpiarMateriales("   \n \n")).toEqual([]);
  });
  it("tiene tope de cantidad y de largo por renglón", () => {
    const muchos = Array.from({ length: MAX_MATERIALES + 15 }, (_, i) => `Material ${i + 1}`).join("\n");
    expect(limpiarMateriales(muchos)).toHaveLength(MAX_MATERIALES);
    expect(limpiarMateriales("x".repeat(500))[0]).toHaveLength(MAX_LARGO_MATERIAL);
  });
});

describe("pedido con materiales", () => {
  const base = {
    alumnoId: "11111111-1111-4111-8111-111111111111",
    periodoArchivadoId: null,
    diaIds: ["22222222-2222-4222-8222-222222222222"],
    alcance: "dia",
    opciones: opcionesPorDefecto("lectura-facil", 1),
  };
  it("es opcional: sin el campo queda vacío", () => {
    const r = validarPedido(base);
    expect(r.ok && r.pedido.materiales).toBe("");
  });
  it("lo conserva tal cual lo escribió el admin", () => {
    const r = validarPedido({ ...base, materiales: "Colchoneta\nBanda" });
    expect(r.ok && r.pedido.materiales).toBe("Colchoneta\nBanda");
  });
  it("rechaza lo que no es texto o es demasiado largo", () => {
    expect(validarPedido({ ...base, materiales: 5 }).ok).toBe(false);
    expect(validarPedido({ ...base, materiales: ["a"] }).ok).toBe(false);
    expect(validarPedido({ ...base, materiales: "a".repeat(MAX_TEXTO_MATERIALES + 1) }).ok).toBe(false);
  });
});

describe("materiales en el PDF", () => {
  const LISTA = "Colchoneta\nMancuernas de 2 a 5 kg\nBanda elástica\nSilla sin apoyabrazos";

  it("aparecen en ambos estilos, con portada (en la página de antes de empezar)", async () => {
    for (const [nombre, opciones] of [["materiales-facil", facil(2)], ["materiales-profesional", pro(2)]] as const) {
      const r = await generar(nombre, LISTA, opciones);
      const texto = SIN_ESPACIOS(r.paginas.join(""));
      for (const item of ["MATERIALESQUENECESITÁS", "PARAENTRENAR", "Colchoneta", "Mancuernasde2a5kg", "Bandaelástica", "Sillasinapoyabrazos"]) {
        expect(texto, `${nombre}: ${item}`).toContain(item);
      }
      // Antes del primer día: la página con los materiales es anterior a la del primer ejercicio.
      const pMat = r.paginas.findIndex((p) => SIN_ESPACIOS(p).includes("MATERIALESQUENECESITÁS"));
      const pDia = r.paginas.findIndex((p) => p.includes("Rotación de columna"));
      expect(pMat).toBeGreaterThanOrEqual(0);
      expect(pMat).toBeLessThanOrEqual(pDia);
    }
  }, 90_000);

  it("sin portada van arriba del primer día; sin portada ni guía igual aparecen", async () => {
    const r = await generar("materiales-sin-portada", LISTA, pro(1, { portada: false, anotar: false }), [diaCorto(1, 1)]);
    const texto = SIN_ESPACIOS(r.paginas[0]);
    expect(texto).toContain("MATERIALESQUENECESITÁS");
    expect(texto.indexOf("MATERIALESQUENECESITÁS")).toBeLessThan(texto.indexOf("Rotacióndecolumna"));
  }, 60_000);

  it("sin materiales no se dibuja la sección ni queda un hueco", async () => {
    for (const valor of [null, "", "  \n  "]) {
      const r = await generar("sin-materiales", valor, facil(2));
      expect(SIN_ESPACIOS(r.paginas.join(""))).not.toContain("MATERIALESQUENECESITÁS");
      expect(r.modelo.materiales).toEqual([]);
    }
  }, 90_000);

  it("con portada y sin guía de lectura (nada que explicar) la página de materiales existe igual", async () => {
    const dia = { ...diaCorto(1, 1), bloques: [] };
    const r = await generar("materiales-sin-guia", "Colchoneta", pro(2, { anotar: false }), [dia, { ...dia, numeroDia: 2, id: "x2" }]);
    expect(r.modelo.leyenda).toEqual([]);
    expect(SIN_ESPACIOS(r.paginas.join(""))).toContain("Colchoneta");
  }, 60_000);

  it("el máximo de renglones largos no rompe ni se corta (dos columnas y una columna)", async () => {
    const largos = Array.from({ length: MAX_MATERIALES }, (_, i) => `Material número ${i + 1}: ${"descripción larga ".repeat(6)}`).join("\n");
    for (const [nombre, opciones] of [["materiales-max-facil", facil(2)], ["materiales-max-pro", pro(2)]] as const) {
      const r = await generar(nombre, largos, opciones);
      const texto = SIN_ESPACIOS(r.paginas.join(""));
      expect(texto).toContain("Materialnúmero1:");
      expect(texto).toContain(`Materialnúmero${MAX_MATERIALES}:`);
    }
  }, 120_000);

  it("las letras salen completas y sin caracteres rotos", async () => {
    const r = await generar("materiales-texto", "Mancuernas (2 kg)\nBanda de resistencia — liviana", pro(2));
    const texto = SIN_ESPACIOS(r.paginas.join(""));
    expect(texto).toContain("Mancuernas(2kg)");
    expect(texto).toContain("Bandaderesistencia—liviana");
    expect(texto).not.toMatch(/�/);
  }, 60_000);
});

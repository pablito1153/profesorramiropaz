// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { armarDocumento, type DiaEntrada } from "../modelo";
import {
  bloque,
  dia,
  diaCompleto,
  diaCorto,
  diaSinEjercicios,
  ejercicio,
  NOTA_LARGA,
  periodoLargo,
  PERIODO_VIGENTE,
} from "../fixtures";
import { opcionesPorDefecto, type Alcance, type OpcionesExport } from "../tipos";
import { generarPdf } from "./generar";

/**
 * Genera PDFs de verdad con datos sintéticos (nunca la base). Con
 * `MUESTRAS_DIR=ruta` además deja los archivos para mirarlos a ojo.
 */
const MUESTRAS = process.env.MUESTRAS_DIR;

function paginas(pdf: Buffer): number {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
}

/** Texto real del PDF (lo que se ve y se copia), para detectar glifos rotos. */
async function textoDelPdf(pdf: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false, verbosity: 0 }).promise;
  const partes: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const contenido = await (await doc.getPage(i)).getTextContent();
    partes.push(contenido.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  return partes.join("\n");
}

/** Texto de cada página por separado, para saber en qué hoja cayó cada cosa. */
async function textoPorPagina(pdf: Buffer): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false, verbosity: 0 }).promise;
  const paginas: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const contenido = await (await doc.getPage(i)).getTextContent();
    paginas.push(contenido.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  return paginas;
}

async function fotoSintetica(color: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700" fill="${color}"/><circle cx="450" cy="250" r="110" fill="#ffffff" opacity=".85"/><rect x="330" y="380" width="240" height="260" rx="40" fill="#ffffff" opacity=".85"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer();
}

async function hacer(
  nombre: string,
  dias: DiaEntrada[],
  opciones: OpcionesExport,
  alcance: Alcance = "personalizado",
  fotos = new Map<string, Buffer>(),
) {
  const modelo = armarDocumento({ alumno: "Marta Gómez", periodo: PERIODO_VIGENTE, dias, alcance, opciones });
  const pdf = await generarPdf(modelo, fotos);
  if (MUESTRAS) {
    fs.mkdirSync(MUESTRAS, { recursive: true });
    fs.writeFileSync(path.join(MUESTRAS, `${nombre}.pdf`), pdf);
  }
  return { pdf, paginas: paginas(pdf) };
}

const pro = (n: number, extra: Partial<OpcionesExport> = {}) => ({ ...opcionesPorDefecto("profesional", n), ...extra });
const facil = (n: number, extra: Partial<OpcionesExport> = {}) => ({ ...opcionesPorDefecto("lectura-facil", n), ...extra });

describe("generación del PDF", () => {
  it("es un PDF válido: documento corto, un día, sin portada", async () => {
    const { pdf, paginas: n } = await hacer("corto-profesional", [diaCorto()], pro(1), "dia");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.subarray(-6).toString()).toContain("%%EOF");
    expect(n).toBe(1);
  }, 60_000);

  it("los textos salen completos: ninguna letra se pierde ni se corrompe (MINUTO, BISERIE, TRISERIE…)", async () => {
    const { pdf } = await hacer("texto-completo", [diaCompleto()], pro(1, { qr: true, anotar: true }), "dia");
    const texto = (await textoDelPdf(pdf)).replace(/\s+/g, "");
    for (const palabra of ["MINUTO", "BISERIE", "TRISERIE", "AMRAP", "EMOM", "ANTES DE EMPEZAR", "Sentadilla búlgara", "REGISTRO DEL DÍA", "Escaneá para ver el video", "CÓMO LEER ESTA GUÍA"]) {
      expect(texto, palabra).toContain(palabra.replace(/\s+/g, ""));
    }
    expect(texto).not.toMatch(/'[A-Z]|�/);
  }, 60_000);

  it("Lectura fácil: una página por día como mínimo, más portada y guía", async () => {
    const { paginas: n } = await hacer("corto-facil", [diaCorto(1, 1), diaCorto(1, 2)], facil(2));
    expect(n).toBeGreaterThanOrEqual(2 + 2); // portada + guía + 2 días
  }, 60_000);

  it("día con todo: biserie, triserie, AMRAP, EMOM, tiempo, fallo, notas largas (ambos estilos)", async () => {
    const p = await hacer("completo-profesional", [diaCompleto()], pro(1, { qr: true, anotar: true }), "dia");
    const f = await hacer("completo-facil", [diaCompleto()], facil(1, { qr: true }), "dia");
    expect(p.paginas).toBeGreaterThanOrEqual(2);
    expect(f.paginas).toBeGreaterThan(p.paginas);
  }, 60_000);

  it("período largo: 12 semanas × 4 días", async () => {
    const dias = periodoLargo(12, 4);
    const p = await hacer("largo-profesional", dias, pro(dias.length), "periodo");
    const f = await hacer("largo-facil", dias, facil(dias.length), "periodo");
    expect(p.paginas).toBeGreaterThan(20);
    expect(f.paginas).toBeGreaterThan(p.paginas);
    expect(p.pdf.length).toBeLessThan(5 * 1024 * 1024);
  }, 180_000);

  it("fotos: se dibujan, y una que falta no deja hueco ni rompe", async () => {
    const url = "https://ejemplo.test/sentadilla.jpg";
    const conFoto = dia({
      numeroSemana: 1,
      numeroDia: 1,
      nombre: "Con fotos",
      bloques: [
        bloque({
          nombre: "Fuerza",
          ejercicios: [
            ejercicio({ nombre: "Sentadilla", fotoUrl: url, videoValor: "JZsmBBg_ETQ" }),
            ejercicio({ nombre: "Sin foto descargada", fotoUrl: "https://ejemplo.test/rota.jpg" }),
            ejercicio({ nombre: "Sin foto", series: 4, repeticiones: "8" }),
          ],
        }),
        bloque({ nombre: "Bloque 2", modalidad: "amrap", duracionSegundos: 480, ejercicios: [ejercicio({ nombre: "Burpees", repeticiones: "8", fotoUrl: url })] }),
      ],
    });
    const fotos = new Map([[url, await fotoSintetica("#5b6b8c")]]);
    const sin = await hacer("fotos-profesional-sin", [conFoto], pro(1, { qr: true }), "dia");
    const p = await hacer("fotos-profesional", [conFoto], pro(1, { qr: true }), "dia", fotos);
    const f = await hacer("fotos-facil", [conFoto], facil(1, { qr: true }), "dia", fotos);
    expect(p.pdf.length).toBeGreaterThan(sin.pdf.length);
    expect(f.paginas).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it("textos extensos: nombre larguísimo y nota que no entra en una página", async () => {
    const enorme = Array.from({ length: 14 }, () => NOTA_LARGA).join("\n\n");
    const d = dia({
      numeroSemana: 1,
      numeroDia: 1,
      bloques: [
        bloque({
          nombre: "Bloque 1",
          ejercicios: [
            ejercicio({ nombre: "Press de pecho con mancuernas en banco inclinado a treinta grados con pausa isométrica de dos segundos abajo", observaciones: enorme }),
            ejercicio({ nombre: "Otro", observaciones: "corta" }),
          ],
        }),
      ],
    });
    const p = await hacer("extenso-profesional", [d], pro(1, { anotar: true }), "dia");
    const f = await hacer("extenso-facil", [d], facil(1), "dia");
    expect(p.paginas).toBeGreaterThan(2);
    expect(f.paginas).toBeGreaterThan(p.paginas);
  }, 60_000);

  it("un día con QR que arranca cerca del final de la hoja pasa a la siguiente en vez de aplastarse", async () => {
    const ej = (i: number) => ejercicio({ nombre: `Ejercicio ${i}`, series: 3, repeticiones: "10", videoValor: "JZsmBBg_ETQ", observaciones: i % 2 === 0 ? "Bajá controlado y sin apuro, cuidando la espalda." : null });
    const dias = (n: number) => [
      dia({ numeroSemana: 1, numeroDia: 1, bloques: [bloque({ nombre: "A", ejercicios: Array.from({ length: n }, (_, i) => ej(i)) })] }),
      dia({ numeroSemana: 1, numeroDia: 2, bloques: [bloque({ nombre: "B", ejercicios: [ej(1), ej(2)] }), bloque({ nombre: "C", ejercicios: [ej(3)] })] }),
    ];
    // El largo del primer día corre el arranque del segundo por toda la hoja.
    for (let n = 4; n <= 8; n++) expect((await hacer(`corte-${n}`, dias(n), pro(2, { qr: true }), "periodo")).pdf.length).toBeGreaterThan(0);
    expect((await hacer("corte-facil", [diaCompleto()], facil(1, { qr: true, portada: false }), "dia")).pdf.length).toBeGreaterThan(0);
  }, 60_000);

  it("el peor caso a la vez no rompe: Lectura fácil con foto, QR, 9 series y nota larga", async () => {
    const url = "https://ejemplo.test/x.jpg";
    const media = NOTA_LARGA.slice(0, 700);
    const d = dia({
      numeroSemana: 1,
      numeroDia: 1,
      bloques: [
        bloque({ nombre: "Bloque 1", ejercicios: [ejercicio({ nombre: "Ejercicio con foto, QR, nota y muchas series para anotar", series: 9, repeticiones: "10", observaciones: media, fotoUrl: url, videoValor: "JZsmBBg_ETQ" })] }),
        bloque({
          nombre: "Bloque 2",
          ejercicios: [
            ejercicio({ nombre: "A", observaciones: media, fotoUrl: url, videoValor: "cdm1cz8G0Ys", series: 9 }),
            ejercicio({ nombre: "B", observaciones: media, fotoUrl: url, videoValor: "cdm1cz8G0Ys", series: 9, agrupadoConAnterior: true }),
          ],
        }),
      ],
    });
    const fotos = new Map([[url, await fotoSintetica("#7a5b8c")]]);
    for (const [nombre, opciones] of [["peor-facil", facil(1, { qr: true })], ["peor-profesional", pro(1, { qr: true, anotar: true })]] as const) {
      const r = await hacer(nombre, [d], opciones, "dia", fotos);
      expect(r.paginas).toBeGreaterThanOrEqual(2);
    }
  }, 90_000);

  it("una tarjeta normal nunca se parte entre dos hojas, caiga donde caiga", async () => {
    const url = "https://ejemplo.test/x.jpg";
    const fotos = new Map([[url, await fotoSintetica("#5b6b8c")]]);
    const casos: [string, (n: number) => OpcionesExport][] = [
      ["facil", (n) => facil(n, { qr: true })],
      ["profesional", (n) => pro(n, { qr: true, anotar: true })],
    ];
    for (const [estilo, opciones] of casos) {
      // Se corre el punto donde cae la tarjeta probando de 0 a 7 ejercicios de relleno antes.
      for (let relleno = 0; relleno <= 7; relleno++) {
        const previos = Array.from({ length: relleno }, (_, i) => ejercicio({ nombre: `Relleno ${i + 1}`, series: 4, observaciones: "Nota corta." }));
        const objetivo = ejercicio({ nombre: "OBJETIVO", series: 6, repeticiones: "10", observaciones: "Nota de unas pocas líneas para el ejercicio, con indicaciones del profe sobre la técnica y el ritmo de cada repetición.", fotoUrl: url, videoValor: "JZsmBBg_ETQ" });
        const d = dia({ numeroSemana: 1, numeroDia: 1, bloques: [bloque({ nombre: "Bloque 1", ejercicios: [...previos, objetivo] })] });
        const { pdf } = await hacer(`tarjeta-${estilo}-${relleno}`, [d], opciones(1), "dia", fotos);
        const paginas = await textoPorPagina(pdf);
        const donde = paginas.findIndex((p) => p.includes("OBJETIVO"));
        const ultimaSerie = paginas.findIndex((p, i) => i >= donde && p.includes("6ª"));
        expect(donde, `${estilo} relleno=${relleno}`).toBeGreaterThanOrEqual(0);
        if (estilo === "facil") expect(ultimaSerie, `${estilo} relleno=${relleno}: la tarjeta quedó partida`).toBe(donde);
        // Profesional pone "S6": se comprueba que esté en la misma hoja.
        else expect(paginas[donde].includes("S6"), `${estilo} relleno=${relleno}: la tarjeta quedó partida`).toBe(true);
      }
    }
  }, 240_000);

  it("saltos de página: un grupo largo y muchas series para anotar", async () => {
    const muchos = Array.from({ length: 9 }, (_, i) => ejercicio({ nombre: `Ejercicio del circuito ${i + 1}`, series: 5, repeticiones: "12", agrupadoConAnterior: i > 0, observaciones: i % 2 ? "Controlá la bajada." : null }));
    const relleno = Array.from({ length: 6 }, (_, i) => ejercicio({ nombre: `Previo ${i + 1}`, series: 8, repeticiones: "10" }));
    const d = dia({ numeroSemana: 1, numeroDia: 1, bloques: [bloque({ nombre: "Bloque 1", ejercicios: relleno }), bloque({ nombre: "Bloque 2", ejercicios: muchos })] });
    const p = await hacer("grupo-largo-profesional", [d], pro(1, { anotar: true }), "dia");
    const f = await hacer("grupo-largo-facil", [d], facil(1), "dia");
    expect(p.paginas).toBeGreaterThanOrEqual(3);
    expect(f.paginas).toBeGreaterThan(p.paginas);
  }, 60_000);

  it("casos sin datos: día vacío, bloques vacíos, sin período, sin nada para anotar", async () => {
    const vacio = await hacer("vacio-profesional", [diaSinEjercicios()], pro(1, { portada: true }), "dia");
    const mezcla = await hacer("vacio-mezcla", [diaSinEjercicios(1, 1), diaCorto(1, 2)], facil(2), "personalizado");
    expect(vacio.paginas).toBeGreaterThanOrEqual(1);
    expect(mezcla.paginas).toBeGreaterThanOrEqual(3);

    const modelo = armarDocumento({ alumno: "Ana", periodo: { numero: null, inicio: null, fin: null, mensaje: null }, dias: [], alcance: "periodo", opciones: pro(0, { portada: false }) });
    const nada = await generarPdf(modelo);
    expect(paginas(nada)).toBe(1);
  }, 60_000);

  it("muestras de entrega (sólo se guardan con MUESTRAS_DIR)", async () => {
    const dias = [diaCorto(1, 1), diaCompleto(1, 2), diaCorto(1, 3)];
    await hacer("EJEMPLO-Lectura-facil", dias, facil(3), "semana");
    await hacer("EJEMPLO-Profesional", dias, pro(3, { anotar: true }), "semana");
  }, 60_000);

  it("Profesional deja que los días cortos compartan página", async () => {
    const dias = [diaCorto(1, 1), diaCorto(1, 3), diaCorto(2, 1)];
    const p = await hacer("compartida-profesional", dias, pro(3, { portada: false }), "personalizado");
    const f = await hacer("compartida-facil", dias, facil(3, { portada: false }), "personalizado");
    expect(p.paginas).toBeLessThan(f.paginas);
  }, 60_000);
});

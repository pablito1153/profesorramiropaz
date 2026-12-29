import { describe, expect, it } from "vitest";
import {
  armarDia,
  armarDocumento,
  armarLeyenda,
  etiquetaSeleccion,
  nombreArchivoPdf,
  ordenarDias,
  prescripcionCorta,
  prescripcionEnPalabras,
  urlVideo,
} from "./modelo";
import { bloque, dia, diaCompleto, diaCorto, diaSinEjercicios, ejercicio, NOTA_LARGA, PERIODO_VIGENTE } from "./fixtures";
import { opcionesPorDefecto } from "./tipos";

const facil = opcionesPorDefecto("lectura-facil", 3);
const pro = opcionesPorDefecto("profesional", 3);

describe("prescripción", () => {
  const base = { series: 4, repeticiones: "10", porLado: false, tipoMedida: "repeticiones" as const, unidadTiempo: "segundos" as const, alFallo: false };

  it("uniforme: series × repeticiones", () => {
    expect(prescripcionCorta(base)).toBe("4 × 10");
    expect(prescripcionEnPalabras(base)).toBe("4 series de 10 repeticiones");
  });
  it("una sola serie o repetición va en singular", () => {
    expect(prescripcionEnPalabras({ ...base, series: 1, repeticiones: "1" })).toBe("1 serie de 1 repetición");
  });
  it("variable: un valor por serie", () => {
    const e = { ...base, repeticiones: "8-8-6-4" };
    expect(prescripcionCorta(e)).toBe("8 · 8 · 6 · 4");
    expect(prescripcionEnPalabras(e)).toBe("4 series: 8, 8, 6, 4 repeticiones");
  });
  it("por lado", () => {
    expect(prescripcionCorta({ ...base, porLado: true })).toBe("4 × 10 c/lado");
    expect(prescripcionEnPalabras({ ...base, porLado: true })).toContain("de cada lado");
  });
  it("al fallo no muestra el número", () => {
    const e = { ...base, series: 3, repeticiones: "0", alFallo: true };
    expect(prescripcionCorta(e)).toBe("3 × fallo");
    expect(prescripcionEnPalabras(e)).toBe("3 series al fallo");
  });
  it("por tiempo en segundos, minutos y minutos:segundos, nunca el número crudo", () => {
    const t = { ...base, tipoMedida: "tiempo" as const };
    expect(prescripcionCorta({ ...t, series: 3, repeticiones: "30" })).toBe("3 × 30 s");
    expect(prescripcionCorta({ ...t, series: 3, repeticiones: "150" })).toBe("3 × 2:30");
    expect(prescripcionCorta({ ...t, series: 3, repeticiones: "1", unidadTiempo: "minutos" })).toBe("3 × 1 min");
    expect(prescripcionEnPalabras({ ...t, series: 3, repeticiones: "30" })).toBe("3 series de 30 segundos");
    expect(prescripcionEnPalabras({ ...t, series: 2, repeticiones: "90" })).toBe("2 series de 1 min 30 s");
  });
});

describe("urlVideo", () => {
  it("arma el link con el id de YouTube", () => expect(urlVideo("JZsmBBg_ETQ")).toBe("https://youtu.be/JZsmBBg_ETQ"));
  it("respeta una URL completa", () => expect(urlVideo("https://youtu.be/abc123XYZ")).toBe("https://youtu.be/abc123XYZ"));
  it("sin video o valor inválido devuelve null", () => {
    expect(urlVideo(null)).toBeNull();
    expect(urlVideo("")).toBeNull();
    expect(urlVideo("no es un id!")).toBeNull();
  });
});

describe("armarDia", () => {
  it("numera por día: suelto 1, 2; grupo 3A, 3B; el siguiente paso 4", () => {
    const d = armarDia(diaCompleto(), pro);
    const normales = d.bloques.filter((b) => b.tipo === "normal");
    const etiquetas = normales.flatMap((b) => (b.tipo === "normal" ? b.pasos.flatMap((p) => p.ejercicios.map((e) => e.etiqueta)) : []));
    // Activación: 1, 2 · Bloque 1: 3A 3B | 4 | 5A 5B 5C?  (ver abajo)
    expect(etiquetas.slice(0, 2)).toEqual(["1", "2"]);
    expect(etiquetas.slice(2, 4)).toEqual(["3A", "3B"]);
    expect(etiquetas[4]).toBe("4A"); // sentadilla búlgara + peso muerto + elevación: triserie
    expect(etiquetas.slice(4, 7)).toEqual(["4A", "4B", "4C"]);
  });

  it("biserie y triserie se nombran y cuentan vueltas", () => {
    const d = armarDia(diaCompleto(), pro);
    const bloque1 = d.bloques.find((b) => b.tipo === "normal" && b.nombre === "Bloque 1");
    if (!bloque1 || bloque1.tipo !== "normal") throw new Error("falta Bloque 1");
    expect(bloque1.pasos.map((p) => p.grupo?.nombre)).toEqual(["Biserie", "Triserie"]);
    expect(bloque1.pasos[0].grupo?.vueltas).toBe(4);
  });

  it("AMRAP: un paso, circuito con letras, frase en minutos", () => {
    const d = armarDia(diaCompleto(), pro);
    const amrap = d.bloques.find((b) => b.tipo === "amrap");
    if (!amrap || amrap.tipo !== "amrap") throw new Error("falta AMRAP");
    expect(amrap.minutos).toBe(10);
    expect(amrap.frase).toContain("10 minutos");
    expect(amrap.ejercicios.map((e) => e.etiqueta)).toEqual([`${amrap.numero}A`, `${amrap.numero}B`, `${amrap.numero}C`]);
    expect(amrap.ejercicios[2].prescripcion).toBe("20 c/lado");
    expect(amrap.ejercicios.every((e) => e.seriesParaAnotar === 0 && e.descanso === null)).toBe(true);
  });

  it("EMOM: los grupos comparten minuto y el total sale de minutos × vueltas", () => {
    const d = armarDia(diaCompleto(), pro);
    const emom = d.bloques.find((b) => b.tipo === "emom");
    if (!emom || emom.tipo !== "emom") throw new Error("falta EMOM");
    expect(emom.minutosPorVuelta).toBe(2);
    expect(emom.vueltas).toBe(4);
    expect(emom.minutosTotales).toBe(8);
    expect(emom.minutos.map((m) => m.ejercicios.length)).toEqual([1, 2]);
    expect(emom.minutos[1].ejercicios[1].prescripcion).toBe("30 s c/lado");
  });

  it("AMRAP/EMOM cuentan como un solo paso en la numeración del día", () => {
    const d = armarDia(diaCompleto(), pro);
    const numeros = d.bloques.map((b) => (b.tipo === "normal" ? b.pasos.map((p) => p.numero) : [b.numero])).flat();
    expect(numeros).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("omite los bloques vacíos", () => {
    const d = armarDia(diaCompleto(), pro);
    expect(d.bloques.filter((b) => b.tipo === "normal" && b.nombre === "Recovery o elongación")).toHaveLength(1);
  });

  it("descanso: sólo si es distinto de 1:30 en Profesional; siempre en Lectura fácil", () => {
    const e = (d: ReturnType<typeof armarDia>) => (d.bloques[1].tipo === "normal" ? d.bloques[1].pasos.map((p) => p.ejercicios[0].descanso) : []);
    expect(e(armarDia(diaCorto(), pro))).toEqual(["2:00", null]);
    expect(e(armarDia(diaCorto(), facil))).toEqual(["2:00", "1:30"]);
  });

  it("fotos y QR sólo aparecen si la opción está activa", () => {
    const con = dia({
      numeroSemana: 1,
      numeroDia: 1,
      bloques: [bloque({ nombre: "Fuerza", ejercicios: [ejercicio({ nombre: "X", fotoUrl: "https://x/y.jpg", videoValor: "JZsmBBg_ETQ" })] })],
    });
    const primero = (d: ReturnType<typeof armarDia>) => (d.bloques[0].tipo === "normal" ? d.bloques[0].pasos[0].ejercicios[0] : null);
    expect(primero(armarDia(con, { ...pro, fotos: true, qr: false }))).toMatchObject({ fotoUrl: "https://x/y.jpg", videoUrl: null });
    expect(primero(armarDia(con, { ...pro, fotos: false, qr: true }))).toMatchObject({ fotoUrl: null, videoUrl: "https://youtu.be/JZsmBBg_ETQ" });
  });

  it("título: nombre si existe, si no 'Día N'; eyebrow con semana y día", () => {
    expect(armarDia(diaCorto(2, 3), pro)).toMatchObject({ titulo: "Movilidad y fuerza base", eyebrow: "SEMANA 2 · DÍA 3" });
    expect(armarDia(diaCompleto(1, 2), pro).titulo).toBe("Día 2");
  });

  it("día sin ejercicios queda marcado como vacío", () => {
    expect(armarDia(diaSinEjercicios(), pro)).toMatchObject({ vacio: true, bloques: [], resumen: "" });
  });

  it("conserva la nota larga literal, con sus saltos de línea", () => {
    const d = armarDia(diaCompleto(), pro);
    const notas = d.bloques.flatMap((b) => (b.tipo === "normal" ? b.pasos.flatMap((p) => p.ejercicios.map((e) => e.nota)) : []));
    expect(notas).toContain(NOTA_LARGA);
  });
});

describe("leyenda", () => {
  it("sólo explica lo que aparece", () => {
    const l = armarLeyenda([diaCorto()], { ...pro, anotar: false, qr: false }).map((i) => i.clave);
    expect(l).toEqual(["series", "lado"]);
  });
  it("suma biserie, AMRAP, EMOM, tiempo, fallo, anotar y QR cuando corresponde", () => {
    const l = armarLeyenda([diaCompleto()], { ...pro, anotar: true, qr: true }).map((i) => i.clave);
    expect(l).toEqual(expect.arrayContaining(["series", "variable", "lado", "fallo", "tiempo", "grupo", "amrap", "emom", "anotar", "qr"]));
  });
  it("sin días con contenido no hay nada que explicar", () => {
    expect(armarLeyenda([diaSinEjercicios()], { ...pro, anotar: false })).toEqual([]);
  });
});

describe("selección y nombre de archivo", () => {
  const vigente = PERIODO_VIGENTE;
  it("etiquetas por alcance", () => {
    expect(etiquetaSeleccion({ alcance: "dia", dias: [{ numeroSemana: 1, numeroDia: 3 }] }, vigente)).toBe("Semana 1 Día 3");
    expect(etiquetaSeleccion({ alcance: "semana", dias: [{ numeroSemana: 2, numeroDia: 1 }, { numeroSemana: 2, numeroDia: 2 }] }, vigente)).toBe("Semana 2");
    expect(etiquetaSeleccion({ alcance: "periodo", dias: [] }, vigente)).toBe("Período completo");
    expect(etiquetaSeleccion({ alcance: "personalizado", dias: [] }, vigente)).toBe("Selección");
  });
  it("un período archivado se aclara", () => {
    expect(etiquetaSeleccion({ alcance: "semana", dias: [{ numeroSemana: 1, numeroDia: 1 }] }, { ...vigente, numero: 2 })).toBe("Período 2 Semana 1");
  });
  it("el nombre de archivo no lleva caracteres inválidos", () => {
    expect(nombreArchivoPdf('Ana/Pérez: "la" crack?', "Semana 2")).toBe("Rutina - Ana Pérez la crack - Semana 2.pdf");
    expect(nombreArchivoPdf("", "Selección")).toBe("Rutina - Alumno - Selección.pdf");
  });
  it("ordena por semana y día sin importar el orden de entrada", () => {
    const o = ordenarDias([diaCorto(2, 1), diaCorto(1, 4), diaCorto(1, 2)]).map((d) => `${d.numeroSemana}.${d.numeroDia}`);
    expect(o).toEqual(["1.2", "1.4", "2.1"]);
  });
});

describe("armarDocumento", () => {
  it("portada con rango de semanas, fechas y mensaje del período", () => {
    const doc = armarDocumento({ alumno: "Ana", periodo: PERIODO_VIGENTE, dias: [diaCorto(2, 1), diaCorto(1, 1), diaSinEjercicios(1, 2)], alcance: "periodo", opciones: pro });
    expect(doc.portada).toMatchObject({ alumno: "Ana", incluye: "Semanas 1 a 2 · 2 días de entrenamiento", fechas: "02/11/2026 al 29/11/2026" });
    expect(doc.portada?.mensaje).toContain("movilidad de cadera");
    expect(doc.dias.map((d) => d.numeroSemana)).toEqual([1, 1, 2]);
    expect(doc.nombreArchivo).toBe("Rutina - Ana - Período completo.pdf");
  });
  it("sin portada si la opción está apagada", () => {
    const doc = armarDocumento({ alumno: "Ana", periodo: PERIODO_VIGENTE, dias: [diaCorto()], alcance: "dia", opciones: { ...pro, portada: false } });
    expect(doc.portada).toBeNull();
  });
  it("período sin fechas ni mensaje omite esas líneas", () => {
    const doc = armarDocumento({ alumno: "Ana", periodo: { numero: null, inicio: null, fin: null, mensaje: null }, dias: [diaCorto()], alcance: "semana", opciones: pro });
    expect(doc.portada).toMatchObject({ fechas: null, mensaje: null });
  });
});

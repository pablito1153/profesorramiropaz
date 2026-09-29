import { describe, expect, it } from "vitest";
import { partirFichaSuplemento, resumenFicha, slugDesdeTitulo, slugLibre } from "./ficha-suplemento";

const CAFEINA = [
  "Es una sustancia estimulante que actúa sobre el sistema nervioso. Se encuentra naturalmente en el café.",
  "Función: puede ayudar a disminuir la sensación de cansancio.",
  "¿Cuándo tomar? 45-60 min antes de entrenar.",
  "¿Cuánto tomar? 3–6 mg por kg de peso corporal.",
  "TIP: Si entrenás de noche, prestá atención.",
  "A tener en cuenta: Puede provocar insomnio.",
].join("\n");

describe("partirFichaSuplemento", () => {
  it("separa la intro y una sección por encabezado, con el título literal y su tipo", () => {
    const ficha = partirFichaSuplemento(CAFEINA);
    expect(ficha.intro).toBe(
      "Es una sustancia estimulante que actúa sobre el sistema nervioso. Se encuentra naturalmente en el café.",
    );
    expect(ficha.secciones).toEqual([
      { titulo: "Función", tipo: "funcion", texto: "puede ayudar a disminuir la sensación de cansancio." },
      { titulo: "¿Cuándo tomar?", tipo: "cuando", texto: "45-60 min antes de entrenar." },
      { titulo: "¿Cuánto tomar?", tipo: "cuanto", texto: "3–6 mg por kg de peso corporal." },
      { titulo: "TIP", tipo: "tip", texto: "Si entrenás de noche, prestá atención." },
      { titulo: "A tener en cuenta", tipo: "atencion", texto: "Puede provocar insomnio." },
    ]);
  });

  it("reconoce las variantes de pregunta y respeta el orden del texto", () => {
    const ficha = partirFichaSuplemento(
      "Intro.\n¿Cuándo puede ser útil? en esfuerzos intensos.\n¿Cuándo tomar? 2 horas antes.\n¿Cuánto consumir? 1 gel.",
    );
    expect(ficha.secciones.map((s) => [s.titulo, s.tipo])).toEqual([
      ["¿Cuándo puede ser útil?", "cuando"],
      ["¿Cuándo tomar?", "cuando"],
      ["¿Cuánto consumir?", "cuanto"],
    ]);
  });

  it("una ficha sin Función no inventa esa sección", () => {
    const ficha = partirFichaSuplemento("Intro.\n¿Cuándo pueden ser útiles? en entrenamientos largos.");
    expect(ficha.secciones).toHaveLength(1);
    expect(ficha.secciones[0].tipo).toBe("cuando");
  });

  it("un renglón sin encabezado se suma a la sección anterior como párrafo aparte", () => {
    const ficha = partirFichaSuplemento(
      "Intro.\nFunción: retrasa la fatiga.\nSu beneficio es más evidente entre 1 y 4 min.\n¿Cuándo tomar? todos los días.",
    );
    expect(ficha.secciones[0].texto).toBe("retrasa la fatiga.\nSu beneficio es más evidente entre 1 y 4 min.");
    expect(ficha.secciones[1].titulo).toBe("¿Cuándo tomar?");
  });

  it("un encabezado desconocido se muestra igual, como 'otra'", () => {
    const ficha = partirFichaSuplemento("Intro.\nPresentaciones: polvo o cápsulas.");
    expect(ficha.secciones).toEqual([{ titulo: "Presentaciones", tipo: "otra", texto: "polvo o cápsulas." }]);
  });

  it("sin encabezados, todo es intro y no se pierde nada", () => {
    const ficha = partirFichaSuplemento("Primer renglón.\nSegundo renglón.");
    expect(ficha).toEqual({ intro: "Primer renglón.\nSegundo renglón.", secciones: [] });
  });

  it("las viñetas de una sección quedan en su texto", () => {
    const ficha = partirFichaSuplemento("Intro.\nFunción: ayuda a:\n- recuperar\n- rendir");
    expect(ficha.secciones[0].texto).toBe("ayuda a:\n- recuperar\n- rendir");
  });
});

describe("resumenFicha", () => {
  it("es la primera oración de la intro", () => {
    expect(resumenFicha("Es un aminoácido. Se consume a diario.")).toBe("Es un aminoácido.");
  });

  it("sin punto seguido de espacio, es la intro entera", () => {
    expect(resumenFicha("Es un aminoácido")).toBe("Es un aminoácido");
  });

  it("sólo usa el primer renglón", () => {
    expect(resumenFicha("Primer renglón sin punto\nSegundo.")).toBe("Primer renglón sin punto");
  });

  it("recorta a 140 caracteres con puntos suspensivos", () => {
    const largo = "a".repeat(200);
    const resumen = resumenFicha(largo);
    expect(resumen).toHaveLength(140);
    expect(resumen.endsWith("…")).toBe(true);
  });
});

describe("slugDesdeTitulo", () => {
  it("minúsculas, sin tildes y con guiones", () => {
    expect(slugDesdeTitulo("Bicarbonato de sodio")).toBe("bicarbonato-de-sodio");
    expect(slugDesdeTitulo("Omega 3")).toBe("omega-3");
    expect(slugDesdeTitulo("Cafeína")).toBe("cafeina");
    expect(slugDesdeTitulo("  Beta-Alanina ")).toBe("beta-alanina");
  });

  it("un título sin letras ni números cae en 'suplemento'", () => {
    expect(slugDesdeTitulo("¿¿??")).toBe("suplemento");
  });
});

describe("slugLibre", () => {
  it("si no está usado, queda igual; si lo está, suma -2, -3…", () => {
    expect(slugLibre("creatina", new Set())).toBe("creatina");
    expect(slugLibre("creatina", new Set(["creatina"]))).toBe("creatina-2");
    expect(slugLibre("creatina", new Set(["creatina", "creatina-2"]))).toBe("creatina-3");
  });
});

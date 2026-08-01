import { describe, expect, it } from "vitest";
import { anioActual, componerFechaNacimiento, diasDelMes, partirFechaNacimiento } from "./fecha";

/**
 * Tres campos sueltos dejan tipear fechas que no existen — es el precio de
 * sacar el calendario nativo. Estos tests fijan que el helper las rechace, y
 * lo usan igual el formulario (para avisar) y el server action (para decidir).
 */
describe("componerFechaNacimiento", () => {
  it("arma la fecha en el formato que guarda la base", () => {
    expect(componerFechaNacimiento("14", "11", "2002")).toBe("2002-11-14");
  });

  it("completa con cero el día y el mes de un dígito", () => {
    expect(componerFechaNacimiento("3", "7", "1995")).toBe("1995-07-03");
  });

  it("rechaza el 31 de un mes de 30", () => {
    expect(componerFechaNacimiento("31", "4", "2000")).toBeNull();
    expect(componerFechaNacimiento("30", "4", "2000")).toBe("2000-04-30");
  });

  it("rechaza el 29 de febrero de un año no bisiesto y lo acepta en uno bisiesto", () => {
    expect(componerFechaNacimiento("29", "2", "2001")).toBeNull();
    expect(componerFechaNacimiento("29", "2", "2000")).toBe("2000-02-29");
    expect(componerFechaNacimiento("29", "2", "2024")).toBe("2024-02-29");
  });

  it("rechaza meses fuera de rango", () => {
    expect(componerFechaNacimiento("10", "0", "2000")).toBeNull();
    expect(componerFechaNacimiento("10", "13", "2000")).toBeNull();
  });

  it("rechaza el día cero", () => {
    expect(componerFechaNacimiento("0", "5", "2000")).toBeNull();
  });

  it("rechaza años imposibles, incluido el futuro", () => {
    expect(componerFechaNacimiento("10", "5", "1899")).toBeNull();
    expect(componerFechaNacimiento("10", "5", String(anioActual() + 1))).toBeNull();
    expect(componerFechaNacimiento("10", "5", String(anioActual()))).not.toBeNull();
  });

  it("rechaza campos vacíos o con texto", () => {
    expect(componerFechaNacimiento("", "5", "2000")).toBeNull();
    expect(componerFechaNacimiento("10", "", "2000")).toBeNull();
    expect(componerFechaNacimiento("10", "5", "")).toBeNull();
    expect(componerFechaNacimiento("hola", "5", "2000")).toBeNull();
  });
});

describe("partirFechaNacimiento", () => {
  it("parte lo guardado sin ceros a la izquierda, para precargar los campos", () => {
    expect(partirFechaNacimiento("1995-07-03")).toEqual({ dia: "3", mes: "7", anio: "1995" });
  });

  it("con un perfil todavía sin cargar devuelve los tres campos vacíos", () => {
    expect(partirFechaNacimiento(null)).toEqual({ dia: "", mes: "", anio: "" });
    expect(partirFechaNacimiento(undefined)).toEqual({ dia: "", mes: "", anio: "" });
    expect(partirFechaNacimiento("")).toEqual({ dia: "", mes: "", anio: "" });
  });

  it("ida y vuelta deja la misma fecha", () => {
    const { dia, mes, anio } = partirFechaNacimiento("2002-11-14");
    expect(componerFechaNacimiento(dia, mes, anio)).toBe("2002-11-14");
  });
});

describe("diasDelMes", () => {
  it("conoce los meses de 30, de 31 y febrero", () => {
    expect(diasDelMes(1, 2023)).toBe(31);
    expect(diasDelMes(4, 2023)).toBe(30);
    expect(diasDelMes(2, 2023)).toBe(28);
    expect(diasDelMes(2, 2024)).toBe(29);
    expect(diasDelMes(12, 2023)).toBe(31);
  });
});

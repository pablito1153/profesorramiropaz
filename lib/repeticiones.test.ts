import { describe, expect, it } from "vitest";
import {
  aSegundos,
  combinarTiempo,
  conProgresionSemanal,
  escalera,
  etiquetaColumnaCarga,
  pasoDeEscalera,
  formatearObjetivo,
  formatearRepeticiones,
  formatearTiempo,
  formatearValorRegistrado,
  parsearProgresionSemanal,
  parsearUnidadTiempo,
  partirTiempo,
  sufijoMedida,
} from "./repeticiones";

describe("aSegundos", () => {
  it("deja el valor como está cuando ya son segundos", () => {
    expect(aSegundos(150, "segundos")).toBe(150);
  });

  it("trata como segundos si no se aclara la unidad", () => {
    expect(aSegundos(150)).toBe(150);
  });

  it("convierte las filas viejas que se guardaron en minutos", () => {
    expect(aSegundos(30, "minutos")).toBe(1800);
  });
});

describe("combinarTiempo", () => {
  it("suma los dos campos", () => {
    expect(combinarTiempo(2, 30)).toBe(150);
  });

  it("no normaliza la entrada: 1 minuto y 90 segundos son 2:30", () => {
    expect(combinarTiempo(1, 90)).toBe(150);
    expect(combinarTiempo(1, 90)).toBe(combinarTiempo(2, 30));
  });

  it("acepta cero en cualquiera de los dos campos", () => {
    expect(combinarTiempo(0, 45)).toBe(45);
    expect(combinarTiempo(3, 0)).toBe(180);
  });

  it("nunca devuelve negativos", () => {
    expect(combinarTiempo(-5, 0)).toBe(0);
  });
});

describe("partirTiempo", () => {
  it("reparte el total en los dos campos", () => {
    expect(partirTiempo(150)).toEqual({ minutos: 2, segundos: 30 });
  });

  it("deja los minutos en cero abajo del minuto", () => {
    expect(partirTiempo(45)).toEqual({ minutos: 0, segundos: 45 });
  });

  it("es la vuelta de combinarTiempo aunque la entrada viniera sin normalizar", () => {
    expect(partirTiempo(combinarTiempo(1, 90))).toEqual({ minutos: 2, segundos: 30 });
  });
});

describe("formatearTiempo", () => {
  it("usa segundos sueltos abajo del minuto", () => {
    expect(formatearTiempo(45)).toBe("45s");
  });

  it("usa mm:ss de un minuto en adelante", () => {
    expect(formatearTiempo(150)).toBe("2:30");
  });

  it("rellena los segundos con cero para que no se lea 2:5", () => {
    expect(formatearTiempo(125)).toBe("2:05");
    expect(formatearTiempo(180)).toBe("3:00");
  });
});

describe("sufijoMedida", () => {
  it("no pone nada si es por repeticiones", () => {
    expect(sufijoMedida({ tipoMedida: "repeticiones" })).toBe("");
  });

  it("tampoco sufija la unidad por tiempo: ya va dentro de la duración", () => {
    expect(sufijoMedida({ tipoMedida: "tiempo" })).toBe("");
  });

  it("marca el por lado", () => {
    expect(sufijoMedida({ tipoMedida: "tiempo", porLado: true })).toBe("x2");
    expect(sufijoMedida({ tipoMedida: "repeticiones", porLado: true })).toBe("x2");
  });
});

describe("formatearRepeticiones", () => {
  it("mantiene el formato de siempre para repeticiones uniformes", () => {
    expect(formatearRepeticiones(4, "10")).toBe("4x10");
  });

  it("muestra el detalle por serie cuando es variable", () => {
    expect(formatearRepeticiones(4, "8-8-6-4")).toBe("8-8-6-4");
  });

  it("muestra el tiempo como duración y no como número crudo", () => {
    expect(formatearRepeticiones(4, "150", { tipoMedida: "tiempo" })).toBe("4x2:30");
    expect(formatearRepeticiones(4, "45", { tipoMedida: "tiempo" })).toBe("4x45s");
  });

  it("formatea cada serie cuando el tiempo es variable", () => {
    expect(formatearRepeticiones(3, "150-120-45", { tipoMedida: "tiempo" })).toBe("2:30-2:00-45s");
  });

  it("sigue leyendo bien las filas viejas guardadas en minutos", () => {
    expect(formatearRepeticiones(1, "30", { tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("1x30:00");
  });

  it("suma el por lado a la duración", () => {
    expect(formatearRepeticiones(3, "60", { tipoMedida: "tiempo", porLado: true })).toBe("3x1:00x2");
  });

  it("al fallo tapa el número por serie", () => {
    expect(formatearRepeticiones(4, "8-8-6-4", { alFallo: true })).toBe("4x fallo");
  });
});

describe("formatearObjetivo", () => {
  it("escribe al fallo en palabras", () => {
    expect(formatearObjetivo(4, "10", { alFallo: true })).toBe("4 series al fallo");
  });

  it("usa singular con una sola serie", () => {
    expect(formatearObjetivo(1, "10", { alFallo: true })).toBe("1 serie al fallo");
  });

  it("cae en el formato corto cuando no es al fallo", () => {
    expect(formatearObjetivo(4, "45", { tipoMedida: "tiempo" })).toBe("4x45s");
  });
});

describe("formatearValorRegistrado", () => {
  it("deja el número pelado en repeticiones", () => {
    expect(formatearValorRegistrado(12, { tipoMedida: "repeticiones" })).toBe("12");
  });

  it("formatea como duración lo registrado por tiempo", () => {
    expect(formatearValorRegistrado(150, { tipoMedida: "tiempo" })).toBe("2:30");
  });

  it("respeta la unidad con la que se guardó una sesión vieja", () => {
    expect(formatearValorRegistrado(2, { tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("2:00");
  });
});

describe("etiquetaColumnaCarga", () => {
  it("dice Reps por defecto", () => {
    expect(etiquetaColumnaCarga({ tipoMedida: "repeticiones" })).toBe("Reps");
  });

  it("dice Tiempo cuando el ejercicio es por tiempo, sin distinguir unidad", () => {
    expect(etiquetaColumnaCarga({ tipoMedida: "tiempo" })).toBe("Tiempo");
    expect(etiquetaColumnaCarga({ tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("Tiempo");
  });
});

describe("parsearUnidadTiempo", () => {
  it("acepta las dos unidades válidas", () => {
    expect(parsearUnidadTiempo("segundos")).toBe("segundos");
    expect(parsearUnidadTiempo("minutos")).toBe("minutos");
  });

  it("rechaza cualquier otra cosa", () => {
    expect(parsearUnidadTiempo("horas")).toBeNull();
    expect(parsearUnidadTiempo(undefined)).toBeNull();
  });
});

describe("escalera", () => {
  it("suma el paso serie a serie desde la primera", () => {
    expect(escalera(8, 1, 4)).toEqual([8, 9, 10, 11]);
    expect(escalera(6, 2, 3)).toEqual([6, 8, 10]);
  });

  it("con paso negativo baja", () => {
    expect(escalera(12, -2, 3)).toEqual([12, 10, 8]);
  });

  it("con paso 0 repite la primera", () => {
    expect(escalera(10, 0, 4)).toEqual([10, 10, 10, 10]);
  });

  it("nunca baja de 1: una serie de 0 repeticiones no es válida", () => {
    expect(escalera(3, -2, 4)).toEqual([3, 1, 1, 1]);
  });

  it("devuelve al menos una serie", () => {
    expect(escalera(10, 1, 0)).toEqual([10]);
  });
});

describe("pasoDeEscalera", () => {
  it("reconoce la diferencia constante entre series", () => {
    expect(pasoDeEscalera([8, 9, 10, 11])).toBe(1);
    expect(pasoDeEscalera([12, 10, 8])).toBe(-2);
  });

  it("todas iguales (o una sola serie) es paso 0", () => {
    expect(pasoDeEscalera([10, 10, 10])).toBe(0);
    expect(pasoDeEscalera([10])).toBe(0);
  });

  it("null si las series no siguen una escalera", () => {
    expect(pasoDeEscalera([8, 8, 6, 4])).toBeNull();
  });
});

describe("conProgresionSemanal", () => {
  it("suma el paso una vez por cada semana de distancia", () => {
    expect(conProgresionSemanal("10", 1, 1)).toBe("11");
    expect(conProgresionSemanal("10", 1, 3)).toBe("13");
    expect(conProgresionSemanal("10", -2, 2)).toBe("6");
  });

  it("mueve todas las series de una escalera por igual", () => {
    expect(conProgresionSemanal("8-9-10", 1, 2)).toBe("10-11-12");
  });

  it("nunca baja de 1 y conserva una entrada por serie", () => {
    expect(conProgresionSemanal("3-2-1", -1, 1)).toBe("2-1-1");
    expect(conProgresionSemanal("5", -2, 4)).toBe("1");
  });

  it("sin paso o sin distancia no cambia nada", () => {
    expect(conProgresionSemanal("8-8-6", 0, 3)).toBe("8-8-6");
    expect(conProgresionSemanal("8-8-6", 2, 0)).toBe("8-8-6");
    expect(conProgresionSemanal("8-8-6", 2, -1)).toBe("8-8-6");
  });
});

describe("parsearProgresionSemanal", () => {
  it("acepta enteros entre -2 y 2", () => {
    expect(parsearProgresionSemanal(1)).toBe(1);
    expect(parsearProgresionSemanal(-2)).toBe(-2);
    expect(parsearProgresionSemanal(0)).toBe(0);
  });

  it("ausente es undefined: el RPC conserva lo guardado", () => {
    expect(parsearProgresionSemanal(undefined)).toBeUndefined();
  });

  it("cualquier otra cosa es inválida", () => {
    expect(parsearProgresionSemanal(3)).toBe("invalido");
    expect(parsearProgresionSemanal(1.5)).toBe("invalido");
    expect(parsearProgresionSemanal("1")).toBe("invalido");
    expect(parsearProgresionSemanal(null)).toBe("invalido");
  });
});

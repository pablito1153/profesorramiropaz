import { describe, expect, it } from "vitest";
import {
  CRONOMETRO_INICIAL,
  formatearReloj,
  objetivoDeLaSerieEnSegundos,
  pausar,
  reanudar,
  restanteEnSegundos,
  segundosParaCargar,
  transcurridoEnSegundos,
} from "./cronometro";

/**
 * El cronómetro que usa el alumno para tomarse una serie por tiempo. Toda la
 * cuenta vive acá adentro, en funciones puras sobre timestamps, para que el
 * componente sólo tenga que redibujarse: el tiempo real es la diferencia
 * contra `Date.now()` y nunca la suma de los ticks que llegaron a correr.
 */
describe("formatearReloj", () => {
  it("muestra siempre minutos y dos dígitos de segundos", () => {
    // A diferencia de `formatearTiempo`, que abajo del minuto dice "45s": en un
    // reloj corriendo los dígitos no pueden cambiar de forma al cruzar el minuto.
    expect(formatearReloj(45)).toBe("0:45");
    expect(formatearReloj(90)).toBe("1:30");
    expect(formatearReloj(5)).toBe("0:05");
  });

  it("no muestra tiempos negativos", () => {
    expect(formatearReloj(-3)).toBe("0:00");
  });
});

describe("transcurridoEnSegundos", () => {
  it("cuenta desde que arrancó mientras corre", () => {
    expect(transcurridoEnSegundos({ acumuladoMs: 0, arranqueMs: 1_000 }, 4_000)).toBe(3);
  });

  it("redondea para abajo: recién a los 1000ms se cumplió el segundo", () => {
    expect(transcurridoEnSegundos({ acumuladoMs: 0, arranqueMs: 0 }, 999)).toBe(0);
    expect(transcurridoEnSegundos({ acumuladoMs: 0, arranqueMs: 0 }, 1_000)).toBe(1);
  });

  it("congela la cuenta mientras está pausado, sin importar cuánto pase", () => {
    const pausado = { acumuladoMs: 12_000, arranqueMs: null };
    expect(transcurridoEnSegundos(pausado, 999_999)).toBe(12);
  });
});

describe("restanteEnSegundos", () => {
  it("arranca mostrando el objetivo entero", () => {
    expect(restanteEnSegundos(CRONOMETRO_INICIAL, 45, 5_000)).toBe(45);
  });

  it("redondea para arriba, así el 0 aparece recién cuando el tiempo se cumplió", () => {
    // A los 44.5s todavía queda algo: mostrar 0 ahí sería mentirle medio segundo.
    expect(restanteEnSegundos({ acumuladoMs: 0, arranqueMs: 0 }, 45, 44_500)).toBe(1);
    expect(restanteEnSegundos({ acumuladoMs: 0, arranqueMs: 0 }, 45, 45_000)).toBe(0);
  });

  it("no baja de cero aunque el reloj siga corriendo", () => {
    expect(restanteEnSegundos({ acumuladoMs: 0, arranqueMs: 0 }, 45, 60_000)).toBe(0);
  });
});

describe("pausar y reanudar", () => {
  it("guarda lo corrido al pausar", () => {
    expect(pausar({ acumuladoMs: 0, arranqueMs: 1_000 }, 6_000)).toEqual({
      acumuladoMs: 5_000,
      arranqueMs: null,
    });
  });

  it("al reanudar sigue desde donde quedó y no desde cero", () => {
    const reanudado = reanudar({ acumuladoMs: 5_000, arranqueMs: null }, 100_000);
    expect(transcurridoEnSegundos(reanudado, 103_000)).toBe(8);
  });

  it("pausar dos veces seguidas no infla el acumulado", () => {
    const unaVez = pausar({ acumuladoMs: 0, arranqueMs: 1_000 }, 6_000);
    expect(pausar(unaVez, 999_999)).toEqual(unaVez);
  });
});

describe("segundosParaCargar", () => {
  it("carga el objetivo cuando se completó, y no el sobrante del último tick", () => {
    // El tick puede caer en 45.2s: lo que hizo son los 45 planificados.
    expect(segundosParaCargar(45, 46)).toBe(45);
  });

  it("carga lo que realmente hizo si frenó antes", () => {
    expect(segundosParaCargar(45, 32)).toBe(32);
  });

  it("sin objetivo (al fallo) carga lo transcurrido", () => {
    expect(segundosParaCargar(null, 73)).toBe(73);
  });
});

describe("objetivoDeLaSerieEnSegundos", () => {
  const base = { unidadTiempo: "segundos" as const, alFallo: false };

  it("toma el valor de esa serie cuando el plan es variable", () => {
    expect(objetivoDeLaSerieEnSegundos({ ...base, repeticiones: "45-30-20" }, 2)).toBe(30);
  });

  it("convierte los planes viejos guardados en minutos", () => {
    expect(objetivoDeLaSerieEnSegundos({ ...base, unidadTiempo: "minutos", repeticiones: "2" }, 1)).toBe(120);
  });

  it("no da objetivo si el ejercicio es al fallo", () => {
    expect(objetivoDeLaSerieEnSegundos({ ...base, alFallo: true, repeticiones: "45" }, 1)).toBeNull();
  });

  it("tampoco da objetivo si el plan es cero", () => {
    expect(objetivoDeLaSerieEnSegundos({ ...base, repeticiones: "0" }, 1)).toBeNull();
  });
});

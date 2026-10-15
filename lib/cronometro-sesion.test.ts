import { describe, expect, it } from "vitest";
import {
  type CronometroSesion,
  DURACION_SESION_MAX,
  duracionDesdeHoraInicio,
  duracionDesdeHorasMinutos,
  formatearDuracion,
  parsearDuracionSesion,
  pausarCronometro,
  reanudarCronometro,
  segundosDelCronometro,
  segundosTranscurridos,
} from "./cronometro-sesion";

describe("segundosTranscurridos", () => {
  it("cuenta los segundos enteros desde el inicio", () => {
    expect(segundosTranscurridos(1_000, 1_000 + 65_900)).toBe(65);
  });

  it("nunca da negativo si el reloj del dispositivo retrocede", () => {
    expect(segundosTranscurridos(5_000, 1_000)).toBe(0);
  });
});

describe("formatearDuracion", () => {
  it("menos de una hora va como m:ss", () => {
    expect(formatearDuracion(0)).toBe("0:00");
    expect(formatearDuracion(65)).toBe("1:05");
    expect(formatearDuracion(3599)).toBe("59:59");
  });

  it("desde la hora va como h:mm:ss", () => {
    expect(formatearDuracion(3600)).toBe("1:00:00");
    expect(formatearDuracion(3725)).toBe("1:02:05");
  });
});

describe("parsearDuracionSesion", () => {
  it("acepta un entero en rango", () => {
    expect(parsearDuracionSesion("3725")).toBe(3725);
    expect(parsearDuracionSesion("0")).toBe(0);
    expect(parsearDuracionSesion(String(DURACION_SESION_MAX))).toBe(DURACION_SESION_MAX);
  });

  it("sin dato o dato inválido es null, no un error", () => {
    expect(parsearDuracionSesion(null)).toBeNull();
    expect(parsearDuracionSesion("")).toBeNull();
    expect(parsearDuracionSesion("abc")).toBeNull();
    expect(parsearDuracionSesion("12.5")).toBeNull();
    expect(parsearDuracionSesion("-3")).toBeNull();
    expect(parsearDuracionSesion(String(DURACION_SESION_MAX + 1))).toBeNull();
  });
});

describe("pausa y reanudar", () => {
  const corriendo: CronometroSesion = { inicioMs: 10_000, pausadoMs: null };

  it("corriendo, cuenta desde el inicio hasta ahora", () => {
    expect(segundosDelCronometro(corriendo, 10_000 + 125_900)).toBe(125);
  });

  it("pausado, queda congelado en lo que llevaba y no avanza con el reloj", () => {
    const pausado = pausarCronometro(corriendo, 10_000 + 90_000);
    expect(pausado.pausadoMs).toBe(90_000);
    expect(segundosDelCronometro(pausado, 10_000 + 90_000)).toBe(90);
    expect(segundosDelCronometro(pausado, 10_000 + 3_600_000)).toBe(90);
  });

  it("al reanudar sigue desde donde estaba, sin contar el rato en pausa", () => {
    const pausado = pausarCronometro(corriendo, 10_000 + 90_000);
    const horaDeReanudar = 10_000 + 90_000 + 600_000; // 10 min en pausa
    const reanudado = reanudarCronometro(pausado, horaDeReanudar);
    expect(reanudado.pausadoMs).toBeNull();
    expect(segundosDelCronometro(reanudado, horaDeReanudar)).toBe(90);
    expect(segundosDelCronometro(reanudado, horaDeReanudar + 30_000)).toBe(120);
  });

  it("pausar y reanudar varias veces acumula sólo el tiempo corrido", () => {
    let c = corriendo;
    c = pausarCronometro(c, 10_000 + 60_000); // corrió 1:00
    c = reanudarCronometro(c, 500_000); // pausa larga
    c = pausarCronometro(c, 500_000 + 45_000); // corrió 0:45 más
    c = reanudarCronometro(c, 900_000);
    expect(segundosDelCronometro(c, 900_000 + 15_000)).toBe(120); // 1:00 + 0:45 + 0:15
  });

  it("pausar o reanudar dos veces seguidas no cambia nada", () => {
    const pausado = pausarCronometro(corriendo, 10_000 + 90_000);
    expect(pausarCronometro(pausado, 10_000 + 500_000)).toEqual(pausado);
    expect(reanudarCronometro(corriendo, 10_000 + 500_000)).toEqual(corriendo);
  });

  it("si el reloj del dispositivo retrocede, nunca da negativo", () => {
    expect(pausarCronometro(corriendo, 1_000).pausadoMs).toBe(0);
    expect(segundosDelCronometro(corriendo, 1_000)).toBe(0);
  });
});

describe("duracionDesdeHorasMinutos", () => {
  it("suma horas y minutos; un casillero vacío es 0", () => {
    expect(duracionDesdeHorasMinutos("1", "5")).toBe(3900);
    expect(duracionDesdeHorasMinutos("", "45")).toBe(2700);
    expect(duracionDesdeHorasMinutos(" 2 ", "")).toBe(7200);
  });

  it("nada, cero, texto raro o más de 24 h no es una duración", () => {
    expect(duracionDesdeHorasMinutos("", "")).toBeNull();
    expect(duracionDesdeHorasMinutos("0", "0")).toBeNull();
    expect(duracionDesdeHorasMinutos("1,5", "")).toBeNull();
    expect(duracionDesdeHorasMinutos("25", "")).toBeNull();
  });
});

describe("duracionDesdeHoraInicio", () => {
  const a = (h: number, m: number) => new Date(2026, 9, 15, h, m, 30).getTime();

  it("cuenta desde esa hora de hoy hasta ahora", () => {
    expect(duracionDesdeHoraInicio("18:30", a(19, 35))).toBe(3930);
  });

  it("si la hora todavía no llegó, empezó ayer (pasó la medianoche)", () => {
    expect(duracionDesdeHoraInicio("23:40", a(0, 50))).toBe(4230);
  });

  it("hora inválida o recién ahora no es una duración", () => {
    expect(duracionDesdeHoraInicio("", a(10, 0))).toBeNull();
    expect(duracionDesdeHoraInicio("25:00", a(10, 0))).toBeNull();
    expect(duracionDesdeHoraInicio("10:00", a(10, 0))).toBeNull();
  });
});

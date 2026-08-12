import { describe, expect, it } from "vitest";
import { diasDesde } from "./fecha";

/**
 * La columna "última actividad" del panel de alumnos compara días de
 * calendario argentinos, no instantes. Estos tests fijan justamente los bordes
 * donde esa distinción importa: el cambio de día y el cruce de medianoche
 * contra el huso GMT-3 (los timestamps de `sesiones.created_at` vienen en UTC).
 */
describe("diasDesde", () => {
  const hoy = new Date(2026, 7, 12); // 12 de agosto de 2026

  it("da 0 para algo cargado el mismo día", () => {
    expect(diasDesde("2026-08-12T14:00:00-03:00", hoy)).toBe(0);
  });

  it("da 1 para ayer", () => {
    expect(diasDesde("2026-08-11T09:30:00-03:00", hoy)).toBe(1);
  });

  it("cuenta días de calendario y no las horas que pasaron", () => {
    // Ocho horas de diferencia, pero cruzan la medianoche: son días distintos.
    expect(diasDesde("2026-08-11T23:00:00-03:00", hoy)).toBe(1);
    expect(diasDesde("2026-08-12T07:00:00-03:00", hoy)).toBe(0);
  });

  it("interpreta el timestamp en Argentina y no en UTC", () => {
    // 2026-08-12T01:00:00Z son las 22:00 del 11 en Argentina: ayer, no hoy.
    expect(diasDesde("2026-08-12T01:00:00Z", hoy)).toBe(1);
  });

  it("mide bien a través del cambio de mes", () => {
    expect(diasDesde("2026-07-31T12:00:00-03:00", hoy)).toBe(12);
  });

  it("cuenta un abandono largo", () => {
    expect(diasDesde("2026-07-05T12:00:00-03:00", hoy)).toBe(38);
  });
});

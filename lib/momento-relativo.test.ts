import { describe, expect, it } from "vitest";
import { momentoRelativo } from "./fecha";

/**
 * La hora de cada notificación de la campana del admin. Los timestamps vienen
 * de `created_at` (UTC) y se leen en hora de Argentina, como el resto de la app.
 */
describe("momentoRelativo", () => {
  // Lunes 5 de octubre de 2026, 15:00 en Argentina.
  const ahora = new Date("2026-10-05T15:00:00-03:00");

  it("menos de un minuto es 'recién', también si el reloj del servidor va adelantado", () => {
    expect(momentoRelativo("2026-10-05T14:59:30-03:00", ahora)).toBe("recién");
    expect(momentoRelativo("2026-10-05T15:00:10-03:00", ahora)).toBe("recién");
  });

  it("dentro de la hora cuenta minutos", () => {
    expect(momentoRelativo("2026-10-05T14:55:00-03:00", ahora)).toBe("hace 5 min");
    expect(momentoRelativo("2026-10-05T14:00:30-03:00", ahora)).toBe("hace 59 min");
  });

  it("más temprano el mismo día cuenta horas", () => {
    expect(momentoRelativo("2026-10-05T12:00:00-03:00", ahora)).toBe("hace 3 h");
  });

  it("ayer va con la hora", () => {
    expect(momentoRelativo("2026-10-04T18:40:00-03:00", ahora)).toBe("ayer 18:40");
  });

  it("mira el día de calendario y no las horas que pasaron", () => {
    const pasadaMedianoche = new Date("2026-10-05T00:30:00-03:00");
    expect(momentoRelativo("2026-10-04T23:00:00-03:00", pasadaMedianoche)).toBe("ayer 23:00");
    expect(momentoRelativo("2026-10-05T00:10:00-03:00", pasadaMedianoche)).toBe("hace 20 min");
  });

  it("interpreta el timestamp en Argentina y no en UTC", () => {
    // 01:00 UTC del 5 son las 22:00 del 4 en Argentina.
    expect(momentoRelativo("2026-10-05T01:00:00Z", ahora)).toBe("ayer 22:00");
  });

  it("en la última semana usa el día abreviado", () => {
    expect(momentoRelativo("2026-10-02T09:05:00-03:00", ahora)).toBe("vie 09:05");
    expect(momentoRelativo("2026-09-29T10:00:00-03:00", ahora)).toBe("mar 10:00");
  });

  it("más viejo, la fecha; con el año si es de otro", () => {
    expect(momentoRelativo("2026-09-28T10:00:00-03:00", ahora)).toBe("28/09");
    expect(momentoRelativo("2025-12-15T10:00:00-03:00", ahora)).toBe("15/12/25");
  });
});

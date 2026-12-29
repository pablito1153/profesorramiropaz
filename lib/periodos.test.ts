import { beforeEach, describe, expect, it, vi } from "vitest";

type Fila = Record<string, unknown>;

/** Base falsa en memoria: lo que usan las renovaciones de lib/periodos.ts y lib/rutina-admin.ts. */
const base = vi.hoisted(() => ({
  tablas: {} as Record<string, Record<string, unknown>[]>,
  /** "tabla:operación" o "rpc" → falla. */
  fallar: new Set<string>(),
  secuencia: 0,
}));

vi.mock("./supabase/admin", () => {
  const LISTA = ["entrenamiento_dias", "entrenamiento_semanas", "periodos_archivados", "finanzas_mensualidades", "rutina_bloques", "alumnos"];
  function from(nombre: string) {
    if (!LISTA.includes(nombre)) throw new Error(`tabla sin simular: ${nombre}`);
    const filtros: ((f: Fila) => boolean)[] = [];
    const orden: { campo: string; asc: boolean }[] = [];
    let operacion = "select";
    let filas: Fila[] = [];
    let cambios: Fila = {};
    let claveUnica: string[] = [];
    let conteo = false;
    let una = false;
    let limite = Infinity;
    const correr = () => {
      const tabla = (base.tablas[nombre] ??= []);
      if (base.fallar.has(`${nombre}:${operacion}`)) return { data: null, count: null, error: { message: "falla simulada" } };
      const coinciden = tabla.filter((f) => filtros.every((fn) => fn(f)));
      let data: Fila[] = coinciden;
      if (operacion === "insert") {
        data = filas.map((f) => ({ id: `${nombre}-${++base.secuencia}`, ...f }));
        tabla.push(...data);
      } else if (operacion === "upsert") {
        const nuevas = filas.filter((f) => !tabla.some((t) => claveUnica.every((c) => t[c] === f[c])));
        tabla.push(...nuevas);
      } else if (operacion === "update") {
        coinciden.forEach((f) => Object.assign(f, cambios));
      } else if (operacion === "delete") {
        base.tablas[nombre] = tabla.filter((f) => !coinciden.includes(f));
      } else {
        data = [...coinciden].sort((a, b) => {
          for (const { campo, asc } of orden) {
            const [x, y] = [a[campo] as string | number, b[campo] as string | number];
            if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1);
          }
          return 0;
        });
      }
      data = data.slice(0, limite);
      return { data: conteo ? null : una ? (data[0] ?? null) : data, count: data.length, error: null };
    };
    const q: Record<string, unknown> = {
      select: (_c?: string, o?: { head?: boolean }) => ((conteo = Boolean(o?.head)), q),
      insert: (f: Fila | Fila[]) => ((operacion = "insert"), (filas = [f].flat()), q),
      upsert: (f: Fila[], o: { onConflict: string }) => ((operacion = "upsert"), (filas = f), (claveUnica = o.onConflict.split(",")), q),
      update: (c: Fila) => ((operacion = "update"), (cambios = c), q),
      delete: () => ((operacion = "delete"), q),
      eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
      gt: (c: string, v: number) => (filtros.push((f) => Number(f[c]) > v), q),
      in: (c: string, v: unknown[]) => (filtros.push((f) => v.includes(f[c])), q),
      is: (c: string, v: null) => (filtros.push((f) => (f[c] ?? null) === v), q),
      not: (c: string) => (filtros.push((f) => (f[c] ?? null) !== null), q),
      order: (c: string, o?: { ascending?: boolean; referencedTable?: string }) => {
        if (!o?.referencedTable) orden.push({ campo: c, asc: o?.ascending !== false });
        return q;
      },
      limit: (n: number) => ((limite = n), q),
      maybeSingle: () => ((una = true), q),
      single: () => ((una = true), q),
      then: (ok: (r: unknown) => unknown, mal: (e: unknown) => unknown) => Promise.resolve().then(correr).then(ok, mal),
    };
    return q;
  }
  async function rpc(_nombre: string, p: { p_alumno_id: string; p_dia_id: string; p_bloques: { nombre: string; ejercicios: Fila[] }[] }) {
    if (base.fallar.has("rpc")) return { data: null, error: { message: "falla simulada" } };
    p.p_bloques.forEach((b, i) =>
      (base.tablas.rutina_bloques ??= []).push({
        id: `b-${++base.secuencia}`, alumno_id: p.p_alumno_id, dia_id: p.p_dia_id, nombre: b.nombre, orden: i + 1, ejercicios: b.ejercicios,
      }),
    );
    return { data: [], error: null };
  }
  return { supabaseAdmin: { from, rpc } };
});

import { crearNuevoPeriodo, listarDatosDeRenovacion, sumarSemanas } from "./periodos";

const A = "alumno-1";

function ejercicio(nombre: string, extra: Fila = {}) {
  return {
    id: nombre, series: 3, repeticiones: "10", orden: 1, observaciones: "lento", por_lado: false, tipo_medida: "repeticiones", unidad_tiempo: "segundos",
    sin_peso: true, al_fallo: false, agrupado_con_anterior: false, seguido_con_anterior: false, descanso_segundos: 60, progresion_semanal: 1, bajadas: null,
    ejercicio_id: nombre, ejercicios: { nombre }, ...extra,
  };
}

beforeEach(() => {
  base.fallar.clear();
  base.secuencia = 0;
  base.tablas = {
    alumnos: [{
      id: A, nombre: "Ana", owner_admin_id: "rami", es_prueba: false,
      periodo_inicio: "2026-12-07", periodo_fin: "2027-01-03", cantidad_semanas: 4, mensaje_periodo: "hola",
    }],
    entrenamiento_semanas: [1, 2, 3, 4].map((n) => ({ alumno_id: A, numero_semana: n })),
    entrenamiento_dias: [
      { id: "viejo", alumno_id: A, numero_semana: 1, numero_dia: 1, nombre: "De otro período", periodo_archivado_id: "p-0" },
      { id: "d11", alumno_id: A, numero_semana: 1, numero_dia: 1, nombre: "Piernas", periodo_archivado_id: null, sesiones: { id: "s1" }, rutina_bloques: [{ id: "b1" }] },
      { id: "d12", alumno_id: A, numero_semana: 1, numero_dia: 2, nombre: null, periodo_archivado_id: null, sesiones: null, rutina_bloques: [] },
      { id: "d41", alumno_id: A, numero_semana: 4, numero_dia: 1, nombre: "Core", periodo_archivado_id: null, sesiones: null, rutina_bloques: [{ id: "b2" }] },
    ],
    rutina_bloques: [
      { id: "b0", alumno_id: A, dia_id: "viejo", nombre: "Viejo", orden: 1, modalidad: "normal", rutina_ejercicios: [ejercicio("Vieja")] },
      { id: "b1", alumno_id: A, dia_id: "d11", nombre: "Fuerza", orden: 1, modalidad: "normal", rutina_ejercicios: [ejercicio("Sentadilla")] },
      { id: "b2", alumno_id: A, dia_id: "d41", nombre: "Core", orden: 1, modalidad: "normal", rutina_ejercicios: [ejercicio("Bolitas"), ejercicio("Crunch", { orden: 2, agrupado_con_anterior: true, seguido_con_anterior: true })] },
    ],
    periodos_archivados: [{ id: "p-0", alumno_id: A, numero: 1 }],
    finanzas_mensualidades: [
      { id: "c0", alumno_id: A, admin_id: "rami", periodo_inicio: "2026-11-09", monto: 30000, modalidad: "presencial", estado_pago: "pagado", fecha_pago: "2026-11-09", vigente: false },
      { id: "c1", alumno_id: A, admin_id: "rami", periodo_inicio: "2026-12-07", monto: 35000, modalidad: "presencial", estado_pago: "pendiente", fecha_pago: null, vigente: true },
    ],
  };
});

const PENDIENTE = { actorAdminId: "otro", monto: 35000, estadoPago: "pendiente" as const };
const diasNuevos = () => base.tablas.entrenamiento_dias.filter((d) => !d.periodo_archivado_id);

describe("crearNuevoPeriodo", () => {
  it("vacío: archiva lo anterior y no copia nada, como siempre", async () => {
    expect(await crearNuevoPeriodo(A, "2027-01-04", 4, PENDIENTE)).toEqual({ ok: true });
    expect(base.tablas.alumnos[0]).toMatchObject({ periodo_inicio: "2027-01-04", periodo_fin: "2027-01-31", mensaje_periodo: null });
    expect(diasNuevos()).toEqual([]);
    expect(base.tablas.entrenamiento_dias.filter((d) => d.periodo_archivado_id === "periodos_archivados-1")).toHaveLength(3);
    expect(base.tablas.entrenamiento_semanas.map((s) => s.numero_semana)).toEqual([1, 2, 3, 4]);
  });

  it("repetir: mismos días y ejercicios, sin lo de períodos viejos ni lo registrado", async () => {
    expect(await crearNuevoPeriodo(A, "2027-01-04", 4, PENDIENTE, { repetirRutina: true, finEsperado: "2027-01-03" })).toEqual({ ok: true });
    expect(diasNuevos().map((d) => [d.numero_semana, d.numero_dia, d.nombre])).toEqual([[1, 1, "Piernas"], [1, 2, null], [4, 1, "Core"]]);
    expect(diasNuevos().every((d) => !("sesiones" in d))).toBe(true);
    const deDia = (semana: number, dia: number) => {
      const id = diasNuevos().find((d) => d.numero_semana === semana && d.numero_dia === dia)?.id;
      return base.tablas.rutina_bloques.filter((b) => b.dia_id === id).flatMap((b) => b.ejercicios as Fila[]);
    };
    expect(deDia(1, 1)).toMatchObject([{ id: null, ejercicioId: "Sentadilla", observaciones: "lento", repeticiones: "10", progresionSemanal: 1 }]);
    expect(deDia(1, 2)).toEqual([]);
    expect(deDia(4, 1)).toMatchObject([{ ejercicioId: "Bolitas" }, { ejercicioId: "Crunch", agrupadoConAnterior: true, seguidoConAnterior: true }]);
    // La rutina original sigue en el historial.
    expect(base.tablas.rutina_bloques.filter((b) => b.dia_id === "d11")).toHaveLength(1);
  });

  it("repetir en un período más corto copia sólo las semanas que entran", async () => {
    await crearNuevoPeriodo(A, "2027-01-04", 2, PENDIENTE, { repetirRutina: true });
    expect(diasNuevos().map((d) => d.numero_semana)).toEqual([1, 1]);
  });

  it("la cuota queda a nombre del responsable, con su modalidad, y la plata cuenta en el mes elegido", async () => {
    await crearNuevoPeriodo(A, "2026-12-29", 4, { actorAdminId: "otro", monto: 35000, estadoPago: "pagado", fechaPago: "2027-01-01" });
    const vigentes = base.tablas.finanzas_mensualidades.filter((c) => c.vigente);
    expect(vigentes).toHaveLength(1);
    expect(vigentes[0]).toMatchObject({ admin_id: "rami", modalidad: "presencial", estado_pago: "pagado", fecha_pago: "2027-01-01", periodo_inicio: "2026-12-29" });
  });

  it("si el período ya cambió, no toca nada", async () => {
    const antes = structuredClone(base.tablas);
    const r = await crearNuevoPeriodo(A, "2027-01-04", 4, PENDIENTE, { repetirRutina: true, finEsperado: "2026-12-06" });
    expect(r).toHaveProperty("error");
    expect(base.tablas).toEqual(antes);
  });

  it("si no se puede leer la rutina a repetir, no archiva", async () => {
    base.fallar.add("rutina_bloques:select");
    const antes = structuredClone(base.tablas);
    expect(await crearNuevoPeriodo(A, "2027-01-04", 4, PENDIENTE, { repetirRutina: true })).toHaveProperty("error");
    expect(base.tablas).toEqual(antes);
  });

  it("si falla la copia de los ejercicios, el período queda creado y avisa", async () => {
    base.fallar.add("rpc");
    const r = await crearNuevoPeriodo(A, "2027-01-04", 4, PENDIENTE, { repetirRutina: true });
    expect(r).toMatchObject({ ok: true, aviso: expect.stringContaining("2 días quedaron sin su rutina") });
    expect(base.tablas.finanzas_mensualidades.filter((c) => c.vigente)).toHaveLength(1);
  });
});

describe("sumarSemanas", () => {
  it("corre el vencimiento, agrega la semana y no toca ni la rutina ni las cuotas", async () => {
    const { finanzas_mensualidades: cuotas, entrenamiento_dias: dias } = structuredClone(base.tablas);
    expect(await sumarSemanas(A, 1, "2027-01-03")).toEqual({ ok: true, periodoFin: "2027-01-10" });
    expect(base.tablas.alumnos[0]).toMatchObject({ periodo_inicio: "2026-12-07", periodo_fin: "2027-01-10", cantidad_semanas: 5, mensaje_periodo: "hola" });
    expect(base.tablas.entrenamiento_semanas.map((s) => s.numero_semana)).toEqual([1, 2, 3, 4, 5]);
    expect(base.tablas.finanzas_mensualidades).toEqual(cuotas);
    expect(base.tablas.entrenamiento_dias).toEqual(dias);
  });

  it("tocar dos veces no suma dos semanas", async () => {
    await sumarSemanas(A, 1, "2027-01-03");
    expect(await sumarSemanas(A, 1, "2027-01-03")).toHaveProperty("error");
    expect(base.tablas.alumnos[0]).toMatchObject({ periodo_fin: "2027-01-10", cantidad_semanas: 5 });
  });

  it("rechaza al que no tiene período y las cantidades sin sentido", async () => {
    expect(await sumarSemanas(A, 0, "2027-01-03")).toHaveProperty("error");
    base.tablas.alumnos[0].periodo_fin = null;
    expect(await sumarSemanas(A, 1, "2027-01-03")).toHaveProperty("error");
  });
});

it("los datos para revisar: última cuota y días sin hacer del período actual", async () => {
  expect(await listarDatosDeRenovacion([A, "sin-nada"])).toEqual({
    // El día de otro período no cuenta, y el que no tiene ejercicios tampoco.
    [A]: { monto: 35000, diasPendientes: 1, tieneRutina: true },
    "sin-nada": { monto: null, diasPendientes: 0, tieneRutina: false },
  });
  base.fallar.add("finanzas_mensualidades:select");
  expect(await listarDatosDeRenovacion([A])).toBeNull();
});

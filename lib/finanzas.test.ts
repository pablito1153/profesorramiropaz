import { describe, expect, it } from "vitest";
import {
  borrarMensualidad,
  calcularAjusteMensualidad,
  calcularHistorialFinanciero,
  calcularResumen,
  cambiarEstadoPago,
  claveMesFinanzas,
  contarAlumnosRegularesDelMes,
  listarEstadoDePagos,
  listarIngresosExtraDelMes,
  listarMensualidadesDelMes,
  moverMensualidad,
  obtenerHistorialFinanciero,
  obtenerResumenFinanciero,
  registrarIngresoExtra,
  ultimosMesesClaves,
  upsertMensualidad,
} from "./finanzas";
import type { ClienteFinanzas } from "./finanzas";

/**
 * Fake mínimo de un cliente Supabase, en memoria, para testear las funciones
 * de `lib/finanzas.ts` sin pegarle a una base real. Solo implementa lo que
 * este módulo usa: `.from(tabla).select/eq/upsert/update/delete`. No es un
 * mock de toda la librería — es a propósito chico y tirable.
 */
function crearClienteFalso(datosIniciales: {
  finanzas_mensualidades?: Record<string, unknown>[];
  finanzas_ingresos_extra?: Record<string, unknown>[];
  alumnos?: Record<string, unknown>[];
}): { cliente: ClienteFinanzas; tablas: Record<string, Record<string, unknown>[]> } {
  const tablas: Record<string, Record<string, unknown>[]> = {
    finanzas_mensualidades: [...(datosIniciales.finanzas_mensualidades ?? [])],
    finanzas_ingresos_extra: [...(datosIniciales.finanzas_ingresos_extra ?? [])],
    alumnos: [...(datosIniciales.alumnos ?? [])],
  };

  function coincide(fila: Record<string, unknown>, filtros: [string, unknown][]) {
    return filtros.every(([campo, valor]) => fila[campo] === valor);
  }

  const cliente = {
    from(nombre: string) {
      const filtros: [string, unknown][] = [];
      const builder = {
        eq(campo: string, valor: unknown) {
          filtros.push([campo, valor]);
          return builder;
        },
        select() {
          // Igual que update/delete: select().eq(...) tiene que seguir
          // encadenando después de llamado (el código real hace
          // `.select("*").eq("admin_id", adminId)`), así que el filtrado se
          // hace de forma perezosa (recién al resolver la promesa) y el
          // `eq` que cuelga de esta promesa devuelve la misma promesa para
          // permitir más `.eq(...)` encadenados.
          const promesa = Promise.resolve().then(() => ({
            data: tablas[nombre].filter((f) => coincide(f, filtros)),
            error: null,
          }));
          return Object.assign(promesa, {
            eq(campo: string, valor: unknown) {
              filtros.push([campo, valor]);
              return promesa;
            },
          });
        },
        upsert(fila: Record<string, unknown>, opciones: { onConflict: string }) {
          const claves = opciones.onConflict.split(",");
          const idx = tablas[nombre].findIndex((f) => claves.every((c) => f[c] === fila[c]));
          if (idx >= 0) tablas[nombre][idx] = { ...tablas[nombre][idx], ...fila };
          else tablas[nombre].push({ id: `fake-${tablas[nombre].length}`, ...fila });
          return Promise.resolve({ error: null });
        },
        update(cambios: Record<string, unknown>) {
          const promesa = Promise.resolve().then(() => {
            tablas[nombre] = tablas[nombre].map((f) => (coincide(f, filtros) ? { ...f, ...cambios } : f));
            return { error: null };
          });
          return Object.assign(promesa, { eq: builder.eq });
        },
        delete() {
          const promesa = Promise.resolve().then(() => {
            tablas[nombre] = tablas[nombre].filter((f) => !coincide(f, filtros));
            return { error: null };
          });
          return Object.assign(promesa, { eq: builder.eq });
        },
        insert(fila: Record<string, unknown>) {
          tablas[nombre].push({ id: `fake-${tablas[nombre].length}`, ...fila });
          return Promise.resolve({ error: null });
        },
      };
      return builder;
    },
  } as unknown as ClienteFinanzas;

  return { cliente, tablas };
}

describe("claveMesFinanzas", () => {
  it("extrae el mes calendario de una fecha", () => {
    expect(claveMesFinanzas("2026-09-01")).toBe("2026-09");
    expect(claveMesFinanzas("2026-09-30")).toBe("2026-09");
  });
});

describe("calcularResumen", () => {
  it("suma solo las mensualidades pagadas, no las pendientes", () => {
    const resumen = calcularResumen(
      [
        { monto: 30000, estadoPago: "pagado" },
        { monto: 25000, estadoPago: "pagado" },
        { monto: 30000, estadoPago: "pendiente" },
      ],
      [],
      3,
    );
    expect(resumen.mensualidades).toBe(55000);
  });

  it("cuenta pagados y pendientes sobre el total de alumnos regulares, no solo sobre las filas existentes", () => {
    // 3 alumnos regulares, pero solo hay 1 fila de mensualidad (pagada): los
    // otros 2 todavía no tienen fila y deben contar como pendientes.
    const resumen = calcularResumen([{ monto: 30000, estadoPago: "pagado" }], [], 3);
    expect(resumen.pagados).toBe(1);
    expect(resumen.pendientes).toBe(2);
    expect(resumen.alumnosRegulares).toBe(3);
  });

  it("una mensualidad con monto null no rompe la suma", () => {
    const resumen = calcularResumen([{ monto: null, estadoPago: "pagado" }], [], 1);
    expect(resumen.mensualidades).toBe(0);
    expect(resumen.pagados).toBe(1);
  });

  it("suma antropometrías y otros por separado, y cuenta antropometrías realizadas", () => {
    const resumen = calcularResumen(
      [],
      [
        { concepto: "antropometria", monto: 80000, cantidad: 4 },
        { concepto: "antropometria", monto: 40000, cantidad: 2 },
        { concepto: "otro", monto: 20000, cantidad: null },
      ],
      0,
    );
    expect(resumen.antropometrias).toBe(120000);
    expect(resumen.antropometriasRealizadas).toBe(6);
    expect(resumen.otros).toBe(20000);
  });

  it("pendientes nunca es negativo, aunque haya más filas pagadas que alumnos regulares", () => {
    // Un mismo alumno con dos periodos en el mismo mes puede generar 2 filas
    // "pagado" en finanzas_mensualidades, mientras solo cuenta una vez como
    // alumno regular: pagados.length (2) > alumnosRegularesCount (1).
    const resumen = calcularResumen(
      [
        { monto: 30000, estadoPago: "pagado" },
        { monto: 15000, estadoPago: "pagado" },
      ],
      [],
      1,
    );
    expect(resumen.pagados).toBe(2);
    expect(resumen.pendientes).toBe(0);
  });

  it("el total de ingresos suma los tres conceptos", () => {
    const resumen = calcularResumen(
      [{ monto: 30000, estadoPago: "pagado" }],
      [
        { concepto: "antropometria", monto: 80000, cantidad: 4 },
        { concepto: "otro", monto: 20000, cantidad: null },
      ],
      1,
    );
    expect(resumen.ingresosTotales).toBe(130000);
  });
});

describe("calcularAjusteMensualidad", () => {
  it("no hace nada si el inicio del período no cambió", () => {
    expect(calcularAjusteMensualidad("2026-09-01", "2026-09-01")).toEqual({ accion: "sin-cambio" });
  });

  it("mueve la mensualidad si el inicio cambió", () => {
    expect(calcularAjusteMensualidad("2026-09-01", "2026-09-05")).toEqual({
      accion: "mover",
      nuevoPeriodoInicio: "2026-09-05",
    });
  });

  it("borra la mensualidad si el período se limpia por completo", () => {
    expect(calcularAjusteMensualidad("2026-09-01", null)).toEqual({ accion: "borrar" });
  });

  it("no hace nada si nunca hubo período (ambos null)", () => {
    expect(calcularAjusteMensualidad(null, null)).toEqual({ accion: "sin-cambio" });
  });
});

describe("upsertMensualidad", () => {
  it("crea la fila si no existía", async () => {
    const { cliente, tablas } = crearClienteFalso({});
    const res = await upsertMensualidad(
      { adminId: "admin-1", alumnoId: "alumno-1", periodoInicio: "2026-09-01", monto: 30000, estadoPago: "pagado" },
      cliente,
    );
    expect(res).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades).toHaveLength(1);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ admin_id: "admin-1", monto: 30000, estado_pago: "pagado" });
  });

  it("actualiza la fila existente en vez de duplicarla", async () => {
    const { cliente, tablas } = crearClienteFalso({
      finanzas_mensualidades: [
        {
          id: "m-1",
          admin_id: "admin-1",
          alumno_id: "alumno-1",
          periodo_inicio: "2026-09-01",
          monto: null,
          estado_pago: "pendiente",
        },
      ],
    });
    await upsertMensualidad(
      { adminId: "admin-1", alumnoId: "alumno-1", periodoInicio: "2026-09-01", monto: 30000, estadoPago: "pagado" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades).toHaveLength(1);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ monto: 30000, estado_pago: "pagado" });
  });
});

describe("moverMensualidad y borrarMensualidad", () => {
  function filaBase() {
    return {
      id: "m-1",
      admin_id: "admin-1",
      alumno_id: "alumno-1",
      periodo_inicio: "2026-09-01",
      monto: 30000,
      estado_pago: "pagado",
    };
  }

  it("mueve la fila al nuevo periodo_inicio sin crear una segunda", async () => {
    const { cliente, tablas } = crearClienteFalso({ finanzas_mensualidades: [filaBase()] });
    await moverMensualidad(
      { adminId: "admin-1", alumnoId: "alumno-1", periodoInicioAnterior: "2026-09-01", periodoInicioNuevo: "2026-09-05" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades).toHaveLength(1);
    expect(tablas.finanzas_mensualidades[0].periodo_inicio).toBe("2026-09-05");
    expect(tablas.finanzas_mensualidades[0].monto).toBe(30000); // no se pierde al mover
  });

  it("borra la fila cuando el período se limpia", async () => {
    const { cliente, tablas } = crearClienteFalso({ finanzas_mensualidades: [filaBase()] });
    await borrarMensualidad({ adminId: "admin-1", alumnoId: "alumno-1", periodoInicio: "2026-09-01" }, cliente);
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });

  it("no toca la fila de otro admin aunque coincida alumno y período", async () => {
    const { cliente, tablas } = crearClienteFalso({
      finanzas_mensualidades: [filaBase(), { ...filaBase(), id: "m-2", admin_id: "admin-2" }],
    });
    await borrarMensualidad({ adminId: "admin-1", alumnoId: "alumno-1", periodoInicio: "2026-09-01" }, cliente);
    expect(tablas.finanzas_mensualidades.find((f) => f.id === "m-2")).toBeDefined();
  });
});

describe("listarMensualidadesDelMes: aislamiento por admin", () => {
  it("nunca devuelve filas de otro admin_id", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
        { id: "m-2", admin_id: "admin-2", alumno_id: "a2", periodo_inicio: "2026-09-02", monto: 99999, estado_pago: "pagado" },
      ],
    });
    const filas = await listarMensualidadesDelMes("admin-1", 2026, 9, cliente);
    expect(filas).toHaveLength(1);
    expect(filas[0].adminId).toBe("admin-1");
  });

  it("filtra por mes calendario de periodo_inicio", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
        { id: "m-2", admin_id: "admin-1", alumno_id: "a2", periodo_inicio: "2026-08-15", monto: 25000, estado_pago: "pagado" },
      ],
    });
    const filas = await listarMensualidadesDelMes("admin-1", 2026, 9, cliente);
    expect(filas.map((f) => f.alumnoId)).toEqual(["a1"]);
  });
});

describe("registrarIngresoExtra y listarIngresosExtraDelMes", () => {
  it("registra un ingreso de antropometrías", async () => {
    const { cliente, tablas } = crearClienteFalso({});
    await registrarIngresoExtra(
      { adminId: "admin-1", concepto: "antropometria", descripcion: null, cantidad: 4, monto: 80000, fecha: "2026-09-09" },
      cliente,
    );
    expect(tablas.finanzas_ingresos_extra).toHaveLength(1);
    expect(tablas.finanzas_ingresos_extra[0]).toMatchObject({ concepto: "antropometria", cantidad: 4, monto: 80000 });
  });

  it("dos registros el mismo día se suman, no se pisan", async () => {
    const { cliente, tablas } = crearClienteFalso({});
    await registrarIngresoExtra(
      { adminId: "admin-1", concepto: "antropometria", descripcion: null, cantidad: 4, monto: 80000, fecha: "2026-09-09" },
      cliente,
    );
    await registrarIngresoExtra(
      { adminId: "admin-1", concepto: "antropometria", descripcion: null, cantidad: 2, monto: 40000, fecha: "2026-09-09" },
      cliente,
    );
    expect(tablas.finanzas_ingresos_extra).toHaveLength(2);
  });

  it("listarIngresosExtraDelMes nunca devuelve filas de otro admin ni de otro mes", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_ingresos_extra: [
        { id: "i-1", admin_id: "admin-1", concepto: "otro", descripcion: "Venta", cantidad: null, monto: 20000, fecha: "2026-09-05" },
        { id: "i-2", admin_id: "admin-2", concepto: "otro", descripcion: "Venta", cantidad: null, monto: 99999, fecha: "2026-09-05" },
        { id: "i-3", admin_id: "admin-1", concepto: "otro", descripcion: "Vieja", cantidad: null, monto: 111, fecha: "2026-08-05" },
      ],
    });
    const filas = await listarIngresosExtraDelMes("admin-1", 2026, 9, cliente);
    expect(filas.map((f) => f.id)).toEqual(["i-1"]);
  });
});

describe("contarAlumnosRegularesDelMes", () => {
  function alumno(extra: Record<string, unknown>) {
    return { id: "a", nombre: "x", activo: true, es_prueba: false, periodo_inicio: "2026-09-01", ...extra };
  }

  it("cuenta activos, sin prueba, con periodo_inicio en el mes", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [
        alumno({ id: "a1" }),
        alumno({ id: "a2", activo: false }), // dado de baja, no cuenta
        alumno({ id: "a3", es_prueba: true }), // cuenta de prueba, no cuenta
        alumno({ id: "a4", periodo_inicio: null }), // sin período, no cuenta
        alumno({ id: "a5", periodo_inicio: "2026-08-15" }), // otro mes, no cuenta
      ],
    });
    expect(await contarAlumnosRegularesDelMes(2026, 9, cliente)).toBe(1);
  });
});

describe("obtenerResumenFinanciero", () => {
  it("combina mensualidades, ingresos extra y alumnos regulares del mes pedido", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [
        { id: "a1", nombre: "Juan", activo: true, es_prueba: false, periodo_inicio: "2026-09-01" },
        { id: "a2", nombre: "Pedro", activo: true, es_prueba: false, periodo_inicio: "2026-09-03" },
      ],
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
      ],
      finanzas_ingresos_extra: [
        { id: "i-1", admin_id: "admin-1", concepto: "antropometria", descripcion: null, cantidad: 4, monto: 80000, fecha: "2026-09-09" },
      ],
    });
    const resumen = await obtenerResumenFinanciero("admin-1", 2026, 9, cliente);
    expect(resumen).toEqual({
      anio: 2026,
      mes: 9,
      ingresosTotales: 110000,
      mensualidades: 30000,
      antropometrias: 80000,
      otros: 0,
      alumnosRegulares: 2,
      pagados: 1,
      pendientes: 1,
      antropometriasRealizadas: 4,
    });
  });
});

describe("listarEstadoDePagos", () => {
  it("lista a todos los alumnos regulares del mes, con o sin fila de mensualidad", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [
        { id: "a1", nombre: "Juan Pérez", activo: true, es_prueba: false, periodo_inicio: "2026-09-01" },
        { id: "a2", nombre: "Pedro López", activo: true, es_prueba: false, periodo_inicio: "2026-09-03" },
      ],
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
      ],
    });
    const filas = await listarEstadoDePagos("admin-1", 2026, 9, cliente);
    expect(filas).toEqual([
      { alumnoId: "a1", nombre: "Juan Pérez", periodoInicio: "2026-09-01", monto: 30000, estadoPago: "pagado" },
      { alumnoId: "a2", nombre: "Pedro López", periodoInicio: "2026-09-03", monto: null, estadoPago: "pendiente" },
    ]);
  });

  it("no muestra la mensualidad de otro admin para el mismo alumno", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [{ id: "a1", nombre: "Juan Pérez", activo: true, es_prueba: false, periodo_inicio: "2026-09-01" }],
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-2", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 99999, estado_pago: "pagado" },
      ],
    });
    const filas = await listarEstadoDePagos("admin-1", 2026, 9, cliente);
    expect(filas[0]).toMatchObject({ monto: null, estadoPago: "pendiente" });
  });

  it("muestra la mensualidad del período VIGENTE del alumno, no otra fila del mismo mes", async () => {
    // El alumno archivó un período (inicio 2026-09-01, ya pagado) y arrancó
    // uno nuevo dentro del mismo mes calendario (inicio 2026-09-20, todavía
    // pendiente). alumnos.periodo_inicio ya apunta al nuevo: la fila que se
    // muestre (y sobre la que escribe el botón de alternar) tiene que ser la
    // del período vigente, no la archivada, aunque ambas caigan en septiembre.
    const { cliente } = crearClienteFalso({
      alumnos: [{ id: "a1", nombre: "Juan Pérez", activo: true, es_prueba: false, periodo_inicio: "2026-09-20" }],
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
        { id: "m-2", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-20", monto: 25000, estado_pago: "pendiente" },
      ],
    });
    const filas = await listarEstadoDePagos("admin-1", 2026, 9, cliente);
    expect(filas).toEqual([
      { alumnoId: "a1", nombre: "Juan Pérez", periodoInicio: "2026-09-20", monto: 25000, estadoPago: "pendiente" },
    ]);
  });
});

describe("cambiarEstadoPago", () => {
  it("crea la fila (monto null) si el alumno todavía no tenía mensualidad", async () => {
    const { cliente, tablas } = crearClienteFalso({});
    const res = await cambiarEstadoPago(
      { adminId: "admin-1", alumnoId: "a1", periodoInicio: "2026-09-01", estadoPago: "pagado" },
      cliente,
    );
    expect(res).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ monto: null, estado_pago: "pagado" });
  });

  it("solo cambia el estado si ya había fila, sin tocar el monto", async () => {
    const { cliente, tablas } = crearClienteFalso({
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pendiente" },
      ],
    });
    await cambiarEstadoPago({ adminId: "admin-1", alumnoId: "a1", periodoInicio: "2026-09-01", estadoPago: "pagado" }, cliente);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ monto: 30000, estado_pago: "pagado" });
  });
});

describe("ultimosMesesClaves", () => {
  it("devuelve N claves terminando en el mes de hoy, de más vieja a más nueva", () => {
    const hoy = new Date(2026, 8, 15); // 15 de septiembre de 2026
    expect(ultimosMesesClaves(hoy, 6)).toEqual([
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
    ]);
  });

  it("cruza el año hacia atrás sin romperse", () => {
    const hoy = new Date(2026, 1, 10); // 10 de febrero de 2026
    expect(ultimosMesesClaves(hoy, 6)).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});

describe("calcularHistorialFinanciero", () => {
  const claves = ["2026-07", "2026-08", "2026-09"];

  it("agrupa mensualidades e ingresos por mes, con etiqueta corta en español", () => {
    const historial = calcularHistorialFinanciero(
      [
        { periodoInicio: "2026-08-01", monto: 30000, estadoPago: "pagado" },
        { periodoInicio: "2026-09-01", monto: 25000, estadoPago: "pagado" },
      ],
      [
        { fecha: "2026-09-09", concepto: "antropometria", monto: 80000, cantidad: 4 },
        { fecha: "2026-09-10", concepto: "otro", monto: 20000, cantidad: null },
      ],
      claves,
    );
    expect(historial).toEqual([
      { mes: "Jul", ingresosTotales: 0, mensualidades: 0, antropometrias: 0, otros: 0, antropometriasRealizadas: 0 },
      { mes: "Ago", ingresosTotales: 30000, mensualidades: 30000, antropometrias: 0, otros: 0, antropometriasRealizadas: 0 },
      {
        mes: "Sep",
        ingresosTotales: 125000,
        mensualidades: 25000,
        antropometrias: 80000,
        otros: 20000,
        antropometriasRealizadas: 4,
      },
    ]);
  });

  it("un mes sin ningún dato da todo en cero, no se cae", () => {
    const historial = calcularHistorialFinanciero([], [], ["2026-01"]);
    expect(historial).toEqual([
      { mes: "Ene", ingresosTotales: 0, mensualidades: 0, antropometrias: 0, otros: 0, antropometriasRealizadas: 0 },
    ]);
  });

  it("no cuenta mensualidades pendientes como ingreso del mes", () => {
    const historial = calcularHistorialFinanciero(
      [{ periodoInicio: "2026-09-01", monto: 30000, estadoPago: "pendiente" }],
      [],
      ["2026-09"],
    );
    expect(historial[0].mensualidades).toBe(0);
  });
});

describe("obtenerHistorialFinanciero", () => {
  it("nunca devuelve datos de otro admin_id", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        { id: "m-1", admin_id: "admin-1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 30000, estado_pago: "pagado" },
        { id: "m-2", admin_id: "admin-2", alumno_id: "a2", periodo_inicio: "2026-09-01", monto: 99999, estado_pago: "pagado" },
      ],
    });
    const historial = await obtenerHistorialFinanciero("admin-1", 6, cliente);
    const mesActual = historial.at(-1);
    expect(mesActual?.mensualidades).toBe(30000);
  });

  it("devuelve la cantidad de meses pedida", async () => {
    const { cliente } = crearClienteFalso({});
    const historial = await obtenerHistorialFinanciero("admin-1", 6, cliente);
    expect(historial).toHaveLength(6);
  });
});

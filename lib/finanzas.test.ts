import { describe, expect, it } from "vitest";
import {
  actualizarGasto,
  actualizarIngresoExtra,
  actualizarModalidadCuota,
  actualizarMontoCuota,
  calcularAjusteCuota,
  calcularHistorialFinanciero,
  calcularResumen,
  cambiarEstadoCuota,
  cerrarCuotaVigente,
  crearCuotaDePeriodo,
  crearCuotaDelPeriodoActual,
  eliminarCuota,
  eliminarGasto,
  eliminarIngresoExtra,
  esMontoAtipico,
  listarEstadoDePagos,
  listarGastosEntre,
  listarIngresosExtraEntre,
  montoDeReferencia,
  obtenerHistorialFinanciero,
  obtenerResumenFinanciero,
  ordenarCuotas,
  parsearMontoCuota,
  porcentajeGastado,
  rangoMes,
  registrarGasto,
  sincronizarCuotaConPeriodo,
  ultimoMontoAlumno,
  ultimosMesesClaves,
  validarGasto,
  validarIngresoExtra,
} from "./finanzas";
import type { ClienteFinanzas } from "./finanzas";

type Fila = Record<string, unknown>;
type Filtro = (fila: Fila) => boolean;

/**
 * Fake en memoria de un cliente Supabase, con lo que usa `lib/finanzas.ts`:
 * select/insert/update/delete + eq/gt/gte/lt/in/is/not/order/limit/maybeSingle.
 * Simula la regla de la base que el código traduce a un mensaje ("pagada
 * necesita monto"). La clave única vieja (admin, alumno, período) ya no
 * existe desde la fase 2. NO simula los triggers: lo que
 * hacen los triggers se probó contra Postgres al escribir la migración.
 */
function crearClienteFalso(
  datos: { finanzas_mensualidades?: Fila[]; finanzas_ingresos_extra?: Fila[]; finanzas_gastos?: Fila[]; alumnos?: Fila[] },
  opciones: { fallar?: string[] } = {},
): { cliente: ClienteFinanzas; tablas: Record<string, Fila[]> } {
  const tablas: Record<string, Fila[]> = {
    finanzas_mensualidades: (datos.finanzas_mensualidades ?? []).map((f) => ({ vigente: true, fecha_pago: null, ...f })),
    finanzas_ingresos_extra: [...(datos.finanzas_ingresos_extra ?? [])],
    finanzas_gastos: [...(datos.finanzas_gastos ?? [])],
    alumnos: [...(datos.alumnos ?? [])],
  };
  let secuencia = 0;

  function violaReglas(nombre: string, fila: Fila) {
    if (nombre !== "finanzas_mensualidades") return null;
    if (fila.estado_pago === "pagado" && !(((fila.monto as number | null) ?? 0) > 0)) return { code: "23514", message: "check" };
    return null;
  }

  const cliente = {
    from(nombre: string) {
      const filtros: Filtro[] = [];
      let operacion: "select" | "insert" | "update" | "delete" = "select";
      let payload: Fila = {};
      let devolverFilas = false;
      let soloConteo = false;
      let unaSola = false;
      const orden: { campo: string; asc: boolean }[] = [];
      let limite: number | null = null;

      function ejecutar() {
        if (opciones.fallar?.includes(nombre)) return { data: null, count: null, error: { message: "falla simulada" } };
        const coinciden = () => tablas[nombre].filter((f) => filtros.every((fn) => fn(f)));

        if (operacion === "insert") {
          const error = violaReglas(nombre, payload);
          if (error) return { data: null, error };
          tablas[nombre].push({ id: `fake-${++secuencia}`, ...payload });
          return { data: null, error: null };
        }
        if (operacion === "update") {
          const objetivo = coinciden();
          for (const f of objetivo) {
            const error = violaReglas(nombre, { ...f, ...payload });
            if (error) return { data: null, error };
          }
          tablas[nombre] = tablas[nombre].map((f) => (objetivo.includes(f) ? { ...f, ...payload } : f));
          return { data: devolverFilas ? objetivo.map((f) => ({ id: f.id })) : null, error: null };
        }
        if (operacion === "delete") {
          const objetivo = coinciden();
          tablas[nombre] = tablas[nombre].filter((f) => !objetivo.includes(f));
          return { data: devolverFilas ? objetivo.map((f) => ({ id: f.id })) : null, error: null };
        }

        let filas = coinciden();
        for (const { campo, asc } of [...orden].reverse()) {
          filas = filas.slice().sort((a, b) => String(a[campo]).localeCompare(String(b[campo])) * (asc ? 1 : -1));
        }
        if (limite !== null) filas = filas.slice(0, limite);
        if (soloConteo) return { data: null, count: filas.length, error: null };
        if (unaSola) return { data: filas[0] ?? null, error: null };
        return { data: filas, error: null };
      }

      const builder = {
        select(_columnas?: string, opcionesSelect?: { count?: string; head?: boolean }) {
          if (operacion === "select") soloConteo = Boolean(opcionesSelect?.head);
          else devolverFilas = true;
          return builder;
        },
        insert(fila: Fila) {
          operacion = "insert";
          payload = fila;
          return builder;
        },
        update(cambios: Fila) {
          operacion = "update";
          payload = cambios;
          return builder;
        },
        delete() {
          operacion = "delete";
          return builder;
        },
        eq(campo: string, valor: unknown) {
          filtros.push((f) => f[campo] === valor);
          return builder;
        },
        gt(campo: string, valor: number) {
          filtros.push((f) => typeof f[campo] === "number" && (f[campo] as number) > valor);
          return builder;
        },
        gte(campo: string, valor: string) {
          filtros.push((f) => f[campo] != null && String(f[campo]) >= valor);
          return builder;
        },
        lt(campo: string, valor: string) {
          filtros.push((f) => f[campo] != null && String(f[campo]) < valor);
          return builder;
        },
        in(campo: string, valores: unknown[]) {
          filtros.push((f) => valores.includes(f[campo]));
          return builder;
        },
        is(campo: string, valor: null) {
          filtros.push((f) => (f[campo] ?? null) === valor);
          return builder;
        },
        not(campo: string) {
          filtros.push((f) => f[campo] != null);
          return builder;
        },
        order(campo: string, opcionesOrden?: { ascending?: boolean }) {
          orden.push({ campo, asc: opcionesOrden?.ascending ?? true });
          return builder;
        },
        limit(n: number) {
          limite = n;
          return builder;
        },
        maybeSingle() {
          unaSola = true;
          return builder;
        },
        then(resolver: (valor: unknown) => unknown, rechazar?: (error: unknown) => unknown) {
          return Promise.resolve().then(ejecutar).then(resolver, rechazar);
        },
      };
      return builder;
    },
  } as unknown as ClienteFinanzas;

  return { cliente, tablas };
}

const RAMI = "admin-rami";
const PABLO = "admin-pablo";

function alumno(id: string, extra: Fila = {}): Fila {
  return { id, nombre: `Alumno ${id}`, activo: true, es_prueba: false, solo_antropometria: false, periodo_inicio: null, owner_admin_id: RAMI, ...extra };
}

function cuota(extra: Fila): Fila {
  return {
    admin_id: RAMI,
    alumno_nombre: `Alumno ${String(extra.alumno_id ?? "x")}`,
    monto: 60000,
    estado_pago: "pendiente",
    fecha_pago: null,
    vigente: true,
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Reglas puras
// ---------------------------------------------------------------------------

describe("rangoMes", () => {
  it("da [primero del mes, primero del siguiente)", () => {
    expect(rangoMes(2026, 9)).toEqual({ desde: "2026-09-01", hasta: "2026-10-01" });
  });
  it("cruza el año en diciembre", () => {
    expect(rangoMes(2026, 12)).toEqual({ desde: "2026-12-01", hasta: "2027-01-01" });
  });
});

describe("esMontoAtipico", () => {
  it("avisa si es 10 veces la cuota anterior", () => {
    expect(esMontoAtipico(600000, 60000)).toBe(true);
  });
  it("avisa si es la mitad o menos", () => {
    expect(esMontoAtipico(30000, 60000)).toBe(true);
  });
  it("no avisa con un aumento normal", () => {
    expect(esMontoAtipico(70000, 60000)).toBe(false);
  });
  it("sin cuota anterior no hay contra qué comparar", () => {
    expect(esMontoAtipico(600000, null)).toBe(false);
  });
});

describe("montoDeReferencia", () => {
  const cuotas = [
    { periodoInicio: "2026-07-01", monto: 50000 },
    { periodoInicio: "2026-08-01", monto: 60000 },
    { periodoInicio: "2026-09-01", monto: null },
  ];
  it("la última cuota con monto", () => {
    expect(montoDeReferencia(cuotas)).toBe(60000);
  });
  it("la última anterior a una fecha", () => {
    expect(montoDeReferencia(cuotas, "2026-08-01")).toBe(50000);
  });
});

describe("calcularAjusteCuota", () => {
  it("sin cambio si la fecha no cambió", () => {
    expect(calcularAjusteCuota("2026-09-01", "2026-09-01")).toEqual({ accion: "sin-cambio" });
  });
  it("crea si antes no había período", () => {
    expect(calcularAjusteCuota(null, "2026-09-01")).toEqual({ accion: "crear", periodoInicio: "2026-09-01" });
  });
  it("mueve si cambió la fecha", () => {
    expect(calcularAjusteCuota("2026-09-01", "2026-09-05")).toEqual({ accion: "mover", periodoInicio: "2026-09-05" });
  });
  it("cierra si se borró el período", () => {
    expect(calcularAjusteCuota("2026-09-01", null)).toEqual({ accion: "cerrar" });
  });
});

describe("ordenarCuotas", () => {
  it("pendientes primero, después por nombre", () => {
    const ordenadas = ordenarCuotas([
      { alumnoNombre: "Zoe", estadoPago: "pendiente" as const },
      { alumnoNombre: "Ana", estadoPago: "pagado" as const },
      { alumnoNombre: "Beto", estadoPago: "pendiente" as const },
    ]);
    expect(ordenadas.map((c) => c.alumnoNombre)).toEqual(["Beto", "Zoe", "Ana"]);
  });
});

describe("validarIngresoExtra", () => {
  const base = { concepto: "antropometria", descripcion: "", cantidad: "3", monto: "45000", fecha: "2026-09-10" };
  it("acepta antropometrías con cantidad", () => {
    expect(validarIngresoExtra(base)).toEqual({
      ok: true,
      data: { concepto: "antropometria", descripcion: null, cantidad: 3, monto: 45000, fecha: "2026-09-10" },
    });
  });
  it("rechaza monto 0", () => {
    expect(validarIngresoExtra({ ...base, monto: "0" }).ok).toBe(false);
  });
  it("rechaza 'otro' sin descripción", () => {
    expect(validarIngresoExtra({ ...base, concepto: "otro" }).ok).toBe(false);
  });
  it("rechaza una fecha mal formada", () => {
    expect(validarIngresoExtra({ ...base, fecha: "10/09/2026" }).ok).toBe(false);
  });
});

describe("parsearMontoCuota", () => {
  it("vacío = sin monto", () => {
    expect(parsearMontoCuota("")).toEqual({ ok: true, data: null });
  });
  it("rechaza decimales y negativos", () => {
    expect(parsearMontoCuota("10.5").ok).toBe(false);
    expect(parsearMontoCuota("-1").ok).toBe(false);
  });
});

describe("calcularResumen", () => {
  it("cobrado sale de lo cobrado en el mes, no de las cuotas del mes", () => {
    const r = calcularResumen({
      cuotasDelMes: [
        { monto: 60000, estadoPago: "pendiente" },
        { monto: null, estadoPago: "pendiente" },
        { monto: 60000, estadoPago: "pagado" },
      ],
      cobrosDelMes: [
        { monto: 60000, fechaPago: "2026-09-03" },
        { monto: 55000, fechaPago: "2026-09-05" },
      ],
      ingresosDelMes: [
        { concepto: "antropometria", monto: 30000, cantidad: 2 },
        { concepto: "otro", monto: 10000, cantidad: null },
      ],
      gastosDelMes: [],
      pendientesAnteriores: [{ monto: 60000, estadoPago: "pendiente" }],
      alumnosActivos: 28,
    });
    expect(r.cobradoCuotas).toBe(115000);
    expect(r.cobradoTotal).toBe(155000);
    expect(r.antropometriasRealizadas).toBe(2);
    expect(r.cuotasDelMes).toBe(3);
    expect(r.cuotasPagadas).toBe(1);
    expect(r.cuotasPendientes).toBe(2);
    expect(r.montoPendienteDelMes).toBe(60000);
    expect(r.cuotasSinMonto).toBe(1);
    expect(r.pendientesAnteriores).toBe(1);
    expect(r.montoPendientesAnteriores).toBe(60000);
    expect(r.alumnosActivos).toBe(28);
  });
});

describe("calcularHistorialFinanciero", () => {
  it("una cuota de un período de agosto pagada en septiembre cuenta en septiembre", () => {
    const puntos = calcularHistorialFinanciero(
      [{ monto: 60000, fechaPago: "2026-09-03" }],
      [{ concepto: "antropometria", monto: 20000, cantidad: 1, fecha: "2026-08-15" }],
      [],
      ["2026-08", "2026-09"],
    );
    expect(puntos).toEqual([
      { mes: "Ago", cobradoTotal: 20000, cobradoCuotas: 0, cobradoAntropometrias: 20000, cobradoOtros: 0, antropometriasRealizadas: 1, gastadoTotal: 0 },
      { mes: "Sep", cobradoTotal: 60000, cobradoCuotas: 60000, cobradoAntropometrias: 0, cobradoOtros: 0, antropometriasRealizadas: 0, gastadoTotal: 0 },
    ]);
  });

  it("los gastos se agrupan por el mes de su fecha", () => {
    const puntos = calcularHistorialFinanciero(
      [],
      [],
      [
        { categoria: "alquiler", monto: 150000, fecha: "2026-08-31" },
        { categoria: "otros", monto: 8000, fecha: "2026-09-01" },
        { categoria: "software", monto: 12000, fecha: "2026-09-20" },
      ],
      ["2026-08", "2026-09"],
    );
    expect(puntos.map((p) => [p.mes, p.gastadoTotal])).toEqual([
      ["Ago", 150000],
      ["Sep", 20000],
    ]);
  });
});

describe("ultimosMesesClaves", () => {
  it("cruza el año hacia atrás", () => {
    expect(ultimosMesesClaves(new Date(2026, 1, 15), 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });
});

// ---------------------------------------------------------------------------
// Cuotas: ownership y ciclo de vida
// ---------------------------------------------------------------------------

describe("crearCuotaDePeriodo", () => {
  it("la cuota es del dueño del alumno aunque la cree otro admin, con copia del nombre", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1")] });
    const res = await crearCuotaDePeriodo(
      { actorAdminId: PABLO, alumnoId: "a1", periodoInicio: "2026-09-01", monto: 60000, estadoPago: "pendiente" },
      cliente,
    );
    expect(res).toEqual({ ok: true, creada: true });
    expect(tablas.finanzas_mensualidades).toHaveLength(1);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ admin_id: RAMI, alumno_nombre: "Alumno a1", vigente: true });
  });

  it("si el alumno no tiene dueño, el admin que actúa pasa a serlo", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1", { owner_admin_id: null })] });
    await crearCuotaDePeriodo(
      { actorAdminId: PABLO, alumnoId: "a1", periodoInicio: "2026-09-01", monto: null, estadoPago: "pendiente" },
      cliente,
    );
    expect(tablas.alumnos[0].owner_admin_id).toBe(PABLO);
    expect(tablas.finanzas_mensualidades[0].admin_id).toBe(PABLO);
  });

  it("las cuentas de prueba no generan cuota", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1", { es_prueba: true })] });
    const res = await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-09-01", monto: 60000, estadoPago: "pendiente" },
      cliente,
    );
    expect(res).toEqual({ ok: true, creada: false });
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });

  it("no deja crearla pagada sin monto", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1")] });
    const res = await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-09-01", monto: null, estadoPago: "pagado" },
      cliente,
    );
    expect(res).toHaveProperty("error");
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });

  it("pagada al crearla: guarda la fecha de pago", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1")] });
    await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-09-01", monto: 60000, estadoPago: "pagado", fechaPago: "2026-09-02" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades[0].fecha_pago).toBe("2026-09-02");
  });

  it("misma fecha que una cuota archivada: crea la nueva y deja la archivada como estaba", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-09-01", estado_pago: "pagado", monto: 60000, fecha_pago: "2026-09-01", vigente: false })],
    });
    const res = await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-09-01", monto: 70000, estadoPago: "pendiente" },
      cliente,
    );
    expect(res).toEqual({ ok: true, creada: true });
    expect(tablas.finanzas_mensualidades).toHaveLength(2);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ id: "c1", estado_pago: "pagado", monto: 60000, vigente: false });
    expect(tablas.finanzas_mensualidades[1]).toMatchObject({ estado_pago: "pendiente", monto: 70000, vigente: true });
  });
});

describe("renovar el período no pierde la deuda", () => {
  it("la cuota anterior queda pendiente y aparece en 'pendientes de meses anteriores'", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1", { periodo_inicio: "2026-09-17" })],
      finanzas_mensualidades: [cuota({ id: "c-ago", alumno_id: "a1", periodo_inicio: "2026-08-20" })],
    });

    // Lo que hace crearNuevoPeriodo: cerrar la vigente y crear la nueva.
    await cerrarCuotaVigente("a1", cliente);
    await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-09-17", monto: 60000, estadoPago: "pendiente" },
      cliente,
    );

    expect(tablas.finanzas_mensualidades.find((c) => c.id === "c-ago")).toMatchObject({ vigente: false, estado_pago: "pendiente" });

    const estado = await listarEstadoDePagos(RAMI, 2026, 9, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.cuotasDelMes.map((c) => c.periodoInicio)).toEqual(["2026-09-17"]);
    expect(estado.data.pendientesAnteriores.map((c) => c.id)).toEqual(["c-ago"]);
  });

  it("la deuda anterior se puede cobrar después, y cuenta como cobrado del mes en que se pagó", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [alumno("a1", { periodo_inicio: "2026-09-17" })],
      finanzas_mensualidades: [cuota({ id: "c-ago", alumno_id: "a1", periodo_inicio: "2026-08-20", vigente: false })],
    });

    expect(await cambiarEstadoCuota({ adminId: RAMI, cuotaId: "c-ago", estadoPago: "pagado", fechaPago: "2026-09-03" }, cliente)).toEqual({ ok: true });

    const agosto = await obtenerResumenFinanciero(RAMI, 2026, 8, cliente);
    const septiembre = await obtenerResumenFinanciero(RAMI, 2026, 9, cliente);
    if (!agosto.ok || !septiembre.ok) throw new Error("falló el resumen");
    expect(agosto.data.cobradoCuotas).toBe(0);
    expect(agosto.data.cuotasPagadas).toBe(1);
    expect(septiembre.data.cobradoCuotas).toBe(60000);
    expect(septiembre.data.pendientesAnteriores).toBe(0);
  });
});

describe("sincronizarCuotaConPeriodo", () => {
  it("mover: mueve la cuota vigente aunque la edite otro admin, sin tocar las archivadas", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [
        cuota({ id: "vieja", alumno_id: "a1", periodo_inicio: "2026-08-01", vigente: false }),
        cuota({ id: "actual", alumno_id: "a1", periodo_inicio: "2026-09-01" }),
      ],
    });
    await sincronizarCuotaConPeriodo(
      { actorAdminId: PABLO, alumnoId: "a1", periodoInicioAnterior: "2026-09-01", periodoInicioNuevo: "2026-09-05" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades.find((c) => c.id === "actual")).toMatchObject({ periodo_inicio: "2026-09-05", admin_id: RAMI });
    expect(tablas.finanzas_mensualidades.find((c) => c.id === "vieja")?.periodo_inicio).toBe("2026-08-01");
  });

  it("cerrar: borra la cuota vigente si estaba pendiente", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [cuota({ id: "actual", alumno_id: "a1", periodo_inicio: "2026-09-01" })],
    });
    await sincronizarCuotaConPeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicioAnterior: "2026-09-01", periodoInicioNuevo: null },
      cliente,
    );
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });

  it("cerrar: si ya estaba pagada la conserva como historial", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [
        cuota({ id: "actual", alumno_id: "a1", periodo_inicio: "2026-09-01", estado_pago: "pagado", fecha_pago: "2026-09-02" }),
      ],
    });
    await sincronizarCuotaConPeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicioAnterior: "2026-09-01", periodoInicioNuevo: null },
      cliente,
    );
    expect(tablas.finanzas_mensualidades).toEqual([expect.objectContaining({ id: "actual", estado_pago: "pagado", vigente: false })]);
  });

  it("crear: el alumno no tenía período → cuota pendiente con la última cuota como monto", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [cuota({ id: "vieja", alumno_id: "a1", periodo_inicio: "2026-06-01", monto: 55000, vigente: false })],
    });
    await sincronizarCuotaConPeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicioAnterior: null, periodoInicioNuevo: "2026-09-01" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades.find((c) => c.periodo_inicio === "2026-09-01")).toMatchObject({
      monto: 55000,
      estado_pago: "pendiente",
      vigente: true,
    });
  });
});

describe("ultimoMontoAlumno", () => {
  it("devuelve la última cuota con monto", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ alumno_id: "a1", periodo_inicio: "2026-07-01", monto: 50000 }),
        cuota({ alumno_id: "a1", periodo_inicio: "2026-08-01", monto: 60000 }),
        cuota({ alumno_id: "a1", periodo_inicio: "2026-09-01", monto: null }),
      ],
    });
    expect(await ultimoMontoAlumno("a1", cliente)).toEqual({ ok: true, data: 60000 });
  });
});

describe("cambiarEstadoCuota y actualizarMontoCuota", () => {
  const inicial = () =>
    crearClienteFalso({ finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-09-01" })] });

  it("pagar guarda fecha_pago; volver a pendiente la borra", async () => {
    const { cliente, tablas } = inicial();
    await cambiarEstadoCuota({ adminId: RAMI, cuotaId: "c1", estadoPago: "pagado", fechaPago: "2026-09-03" }, cliente);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ estado_pago: "pagado", fecha_pago: "2026-09-03", monto: 60000 });
    await cambiarEstadoCuota({ adminId: RAMI, cuotaId: "c1", estadoPago: "pendiente" }, cliente);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ estado_pago: "pendiente", fecha_pago: null, monto: 60000 });
  });

  it("otro admin no puede cobrar la cuota", async () => {
    const { cliente, tablas } = inicial();
    const res = await cambiarEstadoCuota({ adminId: PABLO, cuotaId: "c1", estadoPago: "pagado" }, cliente);
    expect(res).toEqual({ error: "No se encontró la cuota." });
    expect(tablas.finanzas_mensualidades[0].estado_pago).toBe("pendiente");
  });

  it("no se puede cobrar sin monto: mensaje claro", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: null })],
    });
    const res = await cambiarEstadoCuota({ adminId: RAMI, cuotaId: "c1", estadoPago: "pagado" }, cliente);
    expect(res).toHaveProperty("error");
    expect((res as { error: string }).error).toMatch(/monto/);
  });

  it("cambiar el monto no toca el estado", async () => {
    const { cliente, tablas } = inicial();
    await actualizarMontoCuota({ adminId: RAMI, cuotaId: "c1", monto: 65000 }, cliente);
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ monto: 65000, estado_pago: "pendiente" });
  });
});

describe("listarEstadoDePagos", () => {
  it("nunca muestra cuotas de otro admin", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ id: "rami", alumno_id: "a1", periodo_inicio: "2026-09-01" }),
        cuota({ id: "pablo", admin_id: PABLO, alumno_id: "a2", periodo_inicio: "2026-09-01" }),
        cuota({ id: "pablo-vieja", admin_id: PABLO, alumno_id: "a2", periodo_inicio: "2026-07-01", vigente: false }),
      ],
    });
    const estado = await listarEstadoDePagos(RAMI, 2026, 9, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.cuotasDelMes.map((c) => c.id)).toEqual(["rami"]);
    expect(estado.data.pendientesAnteriores).toEqual([]);
  });

  it("lista los períodos actuales sin cuota, con la última cuota como sugerencia", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [
        alumno("con", { periodo_inicio: "2026-09-01" }),
        alumno("sin", { periodo_inicio: "2026-09-10" }),
        alumno("prueba", { periodo_inicio: "2026-09-10", es_prueba: true }),
        alumno("de-pablo", { periodo_inicio: "2026-09-10", owner_admin_id: PABLO }),
      ],
      finanzas_mensualidades: [
        cuota({ alumno_id: "con", periodo_inicio: "2026-09-01" }),
        cuota({ alumno_id: "sin", periodo_inicio: "2026-08-10", monto: 58000, vigente: false, estado_pago: "pagado", fecha_pago: "2026-08-10" }),
      ],
    });
    const estado = await listarEstadoDePagos(RAMI, 2026, 9, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.periodosSinCuota).toEqual([
      { alumnoId: "sin", alumnoNombre: "Alumno sin", periodoInicio: "2026-09-10", montoSugerido: 58000 },
    ]);
  });

  it("marca como referencia la cuota anterior del alumno (para avisar montos atípicos)", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ id: "ago", alumno_id: "a1", periodo_inicio: "2026-08-01", monto: 60000, vigente: false, estado_pago: "pagado", fecha_pago: "2026-08-01" }),
        cuota({ id: "sep", alumno_id: "a1", periodo_inicio: "2026-09-01", monto: 600000 }),
      ],
    });
    const estado = await listarEstadoDePagos(RAMI, 2026, 9, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.cuotasDelMes[0]).toMatchObject({ id: "sep", montoReferencia: 60000 });
  });

  it("si falla una consulta devuelve error, no listas vacías", async () => {
    const { cliente } = crearClienteFalso({}, { fallar: ["finanzas_mensualidades"] });
    const estado = await listarEstadoDePagos(RAMI, 2026, 9, cliente);
    expect(estado.ok).toBe(false);
  });

  it("muestra aparte las cuotas de otros períodos que se cobraron este mes, por fecha de pago", async () => {
    const pagada = { estado_pago: "pagado", monto: 60000, vigente: false };
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ id: "ago-cobrada-oct-5", alumno_id: "a1", periodo_inicio: "2026-08-11", ...pagada, fecha_pago: "2026-10-05" }),
        cuota({ id: "sep-cobrada-oct-1", alumno_id: "a2", periodo_inicio: "2026-09-20", ...pagada, fecha_pago: "2026-10-01" }),
        cuota({ id: "oct-cobrada-oct", alumno_id: "a3", periodo_inicio: "2026-10-01", ...pagada, fecha_pago: "2026-10-02" }),
        cuota({ id: "sep-cobrada-sep", alumno_id: "a4", periodo_inicio: "2026-09-01", ...pagada, fecha_pago: "2026-09-03" }),
        cuota({ id: "sep-pendiente", alumno_id: "a5", periodo_inicio: "2026-09-02" }),
        cuota({ id: "de-pablo", admin_id: PABLO, alumno_id: "a6", periodo_inicio: "2026-09-01", ...pagada, fecha_pago: "2026-10-01" }),
      ],
    });
    const estado = await listarEstadoDePagos(RAMI, 2026, 10, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.cobradasDeOtrosPeriodos.map((c) => c.id)).toEqual(["sep-cobrada-oct-1", "ago-cobrada-oct-5"]);
    expect(estado.data.cuotasDelMes.map((c) => c.id)).toEqual(["oct-cobrada-oct"]);
  });
});

describe("eliminarCuota", () => {
  it("borra la cuota del admin", async () => {
    const { cliente, tablas } = crearClienteFalso({
      finanzas_mensualidades: [cuota({ id: "c1", alumno_id: null, periodo_inicio: "2026-10-01" })],
    });
    expect(await eliminarCuota({ adminId: RAMI, cuotaId: "c1" }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });

  it("no borra cuotas de otro admin", async () => {
    const { cliente, tablas } = crearClienteFalso({
      finanzas_mensualidades: [cuota({ id: "c1", admin_id: PABLO, alumno_id: "a1", periodo_inicio: "2026-10-01" })],
    });
    expect(await eliminarCuota({ adminId: RAMI, cuotaId: "c1" }, cliente)).toEqual({ error: "No se encontró la cuota." });
    expect(tablas.finanzas_mensualidades).toHaveLength(1);
  });

  it("si era la del período actual, ese período vuelve a quedar sin cuota", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [alumno("a1", { periodo_inicio: "2026-10-01" })],
      finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-10-01" })],
    });
    await eliminarCuota({ adminId: RAMI, cuotaId: "c1" }, cliente);
    const estado = await listarEstadoDePagos(RAMI, 2026, 10, cliente);
    if (!estado.ok) throw new Error(estado.error);
    expect(estado.data.periodosSinCuota.map((p) => p.alumnoId)).toEqual(["a1"]);
  });
});

describe("crearCuotaDelPeriodoActual", () => {
  it("crea la cuota del período actual del alumno", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1", { periodo_inicio: "2026-09-10" })] });
    expect(await crearCuotaDelPeriodoActual({ adminId: RAMI, alumnoId: "a1", monto: 60000 }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades[0]).toMatchObject({ periodo_inicio: "2026-09-10", monto: 60000, admin_id: RAMI });
  });

  it("solo el dueño del alumno puede crearla desde Finanzas", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1", { periodo_inicio: "2026-09-10" })] });
    expect(await crearCuotaDelPeriodoActual({ adminId: PABLO, alumnoId: "a1", monto: 60000 }, cliente)).toHaveProperty("error");
    expect(tablas.finanzas_mensualidades).toHaveLength(0);
  });
});

describe("historial al borrar un alumno", () => {
  it("con alumno_id en null (ON DELETE SET NULL) los totales no cambian y se ve el nombre guardado", async () => {
    const datos = {
      alumnos: [alumno("a1", { periodo_inicio: "2026-09-01" })],
      finanzas_mensualidades: [
        cuota({ id: "c1", alumno_id: "a1", alumno_nombre: "Juan", periodo_inicio: "2026-09-01", estado_pago: "pagado", fecha_pago: "2026-09-02" }),
      ],
    };
    const antes = crearClienteFalso(datos);
    const resumenAntes = await obtenerResumenFinanciero(RAMI, 2026, 9, antes.cliente);

    const despues = crearClienteFalso({
      alumnos: [],
      finanzas_mensualidades: [{ ...datos.finanzas_mensualidades[0], alumno_id: null, vigente: false }],
    });
    const resumenDespues = await obtenerResumenFinanciero(RAMI, 2026, 9, despues.cliente);
    const estado = await listarEstadoDePagos(RAMI, 2026, 9, despues.cliente);

    if (!resumenAntes.ok || !resumenDespues.ok || !estado.ok) throw new Error("falló una consulta");
    expect(resumenDespues.data.cobradoTotal).toBe(resumenAntes.data.cobradoTotal);
    expect(resumenDespues.data.cuotasPagadas).toBe(resumenAntes.data.cuotasPagadas);
    expect(estado.data.cuotasDelMes[0]).toMatchObject({ alumnoId: null, alumnoNombre: "Juan" });
  });
});

describe("obtenerResumenFinanciero", () => {
  it("si falla una consulta devuelve error, nunca $0", async () => {
    const { cliente } = crearClienteFalso({}, { fallar: ["finanzas_ingresos_extra"] });
    const resumen = await obtenerResumenFinanciero(RAMI, 2026, 9, cliente);
    expect(resumen.ok).toBe(false);
  });

  it("cuenta alumnos activos del admin, sin cuentas de prueba ni pacientes de antropometría", async () => {
    const { cliente } = crearClienteFalso({
      alumnos: [
        alumno("a1"),
        alumno("a2", { activo: false }),
        alumno("a3", { es_prueba: true }),
        alumno("a4", { owner_admin_id: PABLO }),
        alumno("a5", { solo_antropometria: true }),
      ],
    });
    const resumen = await obtenerResumenFinanciero(RAMI, 2026, 9, cliente);
    if (!resumen.ok) throw new Error(resumen.error);
    expect(resumen.data.alumnosActivos).toBe(1);
  });
});

describe("obtenerHistorialFinanciero", () => {
  it("usa fecha_pago y nunca incluye datos de otro admin", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ alumno_id: "a1", periodo_inicio: "2026-08-20", estado_pago: "pagado", fecha_pago: "2026-09-03" }),
        cuota({ admin_id: PABLO, alumno_id: "a2", periodo_inicio: "2026-09-01", estado_pago: "pagado", fecha_pago: "2026-09-01", monto: 999 }),
      ],
    });
    const historial = await obtenerHistorialFinanciero(RAMI, 2, cliente, new Date(2026, 8, 23));
    if (!historial.ok) throw new Error(historial.error);
    expect(historial.data.map((p) => [p.mes, p.cobradoCuotas])).toEqual([
      ["Ago", 0],
      ["Sep", 60000],
    ]);
  });
});

describe("ingresos extra", () => {
  const inicial = () =>
    crearClienteFalso({
      finanzas_ingresos_extra: [
        { id: "i1", admin_id: RAMI, concepto: "antropometria", descripcion: null, cantidad: 2, monto: 30000, fecha: "2026-09-10", created_at: "1" },
        { id: "i2", admin_id: PABLO, concepto: "otro", descripcion: "x", cantidad: null, monto: 5000, fecha: "2026-09-10", created_at: "2" },
      ],
    });

  it("lista solo los del admin y del mes", async () => {
    const { cliente } = inicial();
    const lista = await listarIngresosExtraEntre(RAMI, "2026-09-01", "2026-10-01", cliente);
    if (!lista.ok) throw new Error(lista.error);
    expect(lista.data.map((i) => i.id)).toEqual(["i1"]);
  });

  it("se puede editar uno propio", async () => {
    const { cliente, tablas } = inicial();
    const res = await actualizarIngresoExtra(
      { adminId: RAMI, id: "i1", concepto: "antropometria", descripcion: null, cantidad: 3, monto: 45000, fecha: "2026-09-11" },
      cliente,
    );
    expect(res).toEqual({ ok: true });
    expect(tablas.finanzas_ingresos_extra[0]).toMatchObject({ cantidad: 3, monto: 45000, fecha: "2026-09-11" });
  });

  it("no se puede editar ni borrar uno de otro admin", async () => {
    const { cliente, tablas } = inicial();
    expect(
      await actualizarIngresoExtra(
        { adminId: RAMI, id: "i2", concepto: "otro", descripcion: "y", cantidad: null, monto: 1, fecha: "2026-09-10" },
        cliente,
      ),
    ).toHaveProperty("error");
    expect(await eliminarIngresoExtra({ adminId: RAMI, id: "i2" }, cliente)).toHaveProperty("error");
    expect(tablas.finanzas_ingresos_extra).toHaveLength(2);
  });

  it("se puede borrar uno propio", async () => {
    const { cliente, tablas } = inicial();
    expect(await eliminarIngresoExtra({ adminId: RAMI, id: "i1" }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_ingresos_extra.map((i) => i.id)).toEqual(["i2"]);
  });
});

describe("validarGasto", () => {
  const base = { categoria: "alquiler", nota: "", monto: "150000", fecha: "2026-09-10" };

  it("acepta una categoría de la lista, sin nota", () => {
    expect(validarGasto(base)).toEqual({
      ok: true,
      data: { categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-09-10" },
    });
  });

  it("guarda la nota recortada", () => {
    const res = validarGasto({ ...base, nota: "  Barras nuevas  " });
    expect(res.ok && res.data.nota).toBe("Barras nuevas");
  });

  it("rechaza una categoría que no está en la lista", () => {
    expect(validarGasto({ ...base, categoria: "viajes" }).ok).toBe(false);
    expect(validarGasto({ ...base, categoria: "" }).ok).toBe(false);
  });

  it("acepta una categoría propia sólo si es del admin", () => {
    const propias = [{ id: "c1", nombre: "Ocio", archivada: false }];
    expect(validarGasto({ ...base, categoria: "c1" }, propias)).toMatchObject({ ok: true, data: { categoria: "c1" } });
    expect(validarGasto({ ...base, categoria: "c2" }, propias).ok).toBe(false);
    // 'propia' es cómo se guarda en la base, no una opción.
    expect(validarGasto({ ...base, categoria: "propia" }, propias).ok).toBe(false);
  });

  it("rechaza monto 0, negativo, decimal o vacío", () => {
    for (const monto of ["0", "-5", "10.5", ""]) expect(validarGasto({ ...base, monto }).ok).toBe(false);
  });

  it("'Otros' exige una nota que diga en qué se gastó", () => {
    expect(validarGasto({ ...base, categoria: "otros", nota: "   " }).ok).toBe(false);
    expect(validarGasto({ ...base, categoria: "otros", nota: "Lapiceras" }).ok).toBe(true);
  });

  it("rechaza una nota de más de 120 caracteres y una fecha mal formada", () => {
    expect(validarGasto({ ...base, nota: "x".repeat(121) }).ok).toBe(false);
    expect(validarGasto({ ...base, nota: "x".repeat(120) }).ok).toBe(true);
    expect(validarGasto({ ...base, fecha: "10/09/2026" }).ok).toBe(false);
  });
});

describe("calcularResumen con gastos", () => {
  const vacio = { cuotasDelMes: [], ingresosDelMes: [], pendientesAnteriores: [], alumnosActivos: 0 };

  it("ganancia neta = cobrado - gastado, y reparte lo gastado por categoría de mayor a menor", () => {
    const r = calcularResumen({
      ...vacio,
      cobrosDelMes: [{ monto: 400000, fechaPago: "2026-09-03" }],
      gastosDelMes: [
        { categoria: "alquiler", monto: 150000 },
        { categoria: "software", monto: 20000 },
        { categoria: "software", monto: 15000 },
        { categoria: "equipamiento", monto: 90000 },
      ],
    });
    expect(r.gastadoTotal).toBe(275000);
    expect(r.gananciaNeta).toBe(125000);
    expect(r.gastosPorCategoria).toEqual([
      { categoria: "alquiler", monto: 150000 },
      { categoria: "equipamiento", monto: 90000 },
      { categoria: "software", monto: 35000 },
    ]);
  });

  it("el mayor gasto es el gasto individual más grande, con su categoría", () => {
    const r = calcularResumen({
      ...vacio,
      cobrosDelMes: [],
      gastosDelMes: [
        { categoria: "software", monto: 40000 },
        { categoria: "software", monto: 40000 },
        { categoria: "equipamiento", monto: 90000 },
      ],
    });
    expect(r.mayorGasto).toEqual({ categoria: "equipamiento", monto: 90000 });
  });

  it("sin gastos: todo en 0, sin mayor gasto y la ganancia es lo cobrado", () => {
    const r = calcularResumen({ ...vacio, cobrosDelMes: [{ monto: 60000, fechaPago: "2026-09-03" }], gastosDelMes: [] });
    expect(r).toMatchObject({ gastadoTotal: 0, gananciaNeta: 60000, gastosPorCategoria: [], mayorGasto: null });
  });

  it("si se gasta más de lo cobrado, la ganancia neta es negativa", () => {
    const r = calcularResumen({
      ...vacio,
      cobrosDelMes: [{ monto: 100000, fechaPago: "2026-09-03" }],
      gastosDelMes: [{ categoria: "alquiler", monto: 150000 }],
    });
    expect(r.gananciaNeta).toBe(-50000);
  });
});

describe("gastos", () => {
  const inicial = () =>
    crearClienteFalso({
      finanzas_gastos: [
        { id: "g1", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-09-05", created_at: "1" },
        { id: "g2", admin_id: RAMI, categoria: "software", nota: "Hosting", monto: 12000, fecha: "2026-09-20", created_at: "2" },
        { id: "g3", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-08-05", created_at: "3" },
        { id: "g4", admin_id: PABLO, categoria: "otros", nota: "x", monto: 5000, fecha: "2026-09-10", created_at: "4" },
      ],
    });

  it("lista sólo los del admin y del mes, del más nuevo al más viejo", async () => {
    const { cliente } = inicial();
    const lista = await listarGastosEntre(RAMI, "2026-09-01", "2026-10-01", cliente);
    if (!lista.ok) throw new Error(lista.error);
    expect(lista.data.map((g) => g.id)).toEqual(["g2", "g1"]);
  });

  it("registra un gasto con el admin de la sesión", async () => {
    const { cliente, tablas } = inicial();
    const res = await registrarGasto(
      { adminId: RAMI, categoria: "publicidad", nota: null, monto: 30000, fecha: "2026-09-21" },
      cliente,
    );
    expect(res).toEqual({ ok: true });
    expect(tablas.finanzas_gastos.at(-1)).toMatchObject({ admin_id: RAMI, categoria: "publicidad", nota: null, monto: 30000, fecha: "2026-09-21" });
  });

  it("se puede editar uno propio", async () => {
    const { cliente, tablas } = inicial();
    const res = await actualizarGasto(
      { adminId: RAMI, id: "g2", categoria: "software", nota: "Hosting anual", monto: 15000, fecha: "2026-09-21" },
      cliente,
    );
    expect(res).toEqual({ ok: true });
    expect(tablas.finanzas_gastos[1]).toMatchObject({ nota: "Hosting anual", monto: 15000, fecha: "2026-09-21" });
  });

  it("una categoría propia se guarda con su id y vuelve igual; al pasar a una fija, el id se limpia", async () => {
    const { cliente, tablas } = inicial();
    const datos = { adminId: RAMI, id: "g2", nota: null, monto: 12000, fecha: "2026-09-20" };
    await actualizarGasto({ ...datos, categoria: "c1" }, cliente);
    expect(tablas.finanzas_gastos[1]).toMatchObject({ categoria: "propia", categoria_id: "c1" });
    const lista = await listarGastosEntre(RAMI, "2026-09-01", "2026-10-01", cliente);
    expect(lista.ok && lista.data[0].categoria).toBe("c1");
    await actualizarGasto({ ...datos, categoria: "impuestos" }, cliente);
    expect(tablas.finanzas_gastos[1]).toMatchObject({ categoria: "impuestos", categoria_id: null });
  });

  it("no se puede editar ni borrar uno de otro admin", async () => {
    const { cliente, tablas } = inicial();
    expect(
      await actualizarGasto({ adminId: RAMI, id: "g4", categoria: "otros", nota: "y", monto: 1, fecha: "2026-09-10" }, cliente),
    ).toHaveProperty("error");
    expect(await eliminarGasto({ adminId: RAMI, id: "g4" }, cliente)).toHaveProperty("error");
    expect(tablas.finanzas_gastos).toHaveLength(4);
  });

  it("se puede borrar uno propio", async () => {
    const { cliente, tablas } = inicial();
    expect(await eliminarGasto({ adminId: RAMI, id: "g1" }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_gastos.map((g) => g.id)).toEqual(["g2", "g3", "g4"]);
  });

  it("el resumen del mes descuenta los gastos del mes y de ningún otro admin", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_mensualidades: [
        cuota({ alumno_id: "a1", periodo_inicio: "2026-09-01", estado_pago: "pagado", fecha_pago: "2026-09-03", monto: 300000 }),
      ],
      finanzas_gastos: [
        { id: "g1", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-09-05", created_at: "1" },
        { id: "g3", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-08-05", created_at: "3" },
        { id: "g4", admin_id: PABLO, categoria: "otros", nota: "x", monto: 999999, fecha: "2026-09-10", created_at: "4" },
      ],
    });
    const resumen = await obtenerResumenFinanciero(RAMI, 2026, 9, cliente);
    if (!resumen.ok) throw new Error(resumen.error);
    expect(resumen.data).toMatchObject({ cobradoTotal: 300000, gastadoTotal: 150000, gananciaNeta: 150000 });
  });

  it("si falla la consulta de gastos, el resumen da error: nunca una ganancia a medias", async () => {
    const { cliente } = crearClienteFalso({}, { fallar: ["finanzas_gastos"] });
    expect((await obtenerResumenFinanciero(RAMI, 2026, 9, cliente)).ok).toBe(false);
    expect((await obtenerHistorialFinanciero(RAMI, 2, cliente, new Date(2026, 8, 23))).ok).toBe(false);
  });

  it("el historial incluye lo gastado por mes", async () => {
    const { cliente } = crearClienteFalso({
      finanzas_gastos: [
        { id: "g1", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 150000, fecha: "2026-09-05", created_at: "1" },
        { id: "g3", admin_id: RAMI, categoria: "alquiler", nota: null, monto: 100000, fecha: "2026-08-05", created_at: "3" },
        { id: "g4", admin_id: PABLO, categoria: "otros", nota: "x", monto: 999999, fecha: "2026-09-10", created_at: "4" },
      ],
    });
    const historial = await obtenerHistorialFinanciero(RAMI, 2, cliente, new Date(2026, 8, 23));
    if (!historial.ok) throw new Error(historial.error);
    expect(historial.data.map((p) => [p.mes, p.gastadoTotal])).toEqual([
      ["Ago", 100000],
      ["Sep", 150000],
    ]);
  });
});

describe("porcentajeGastado", () => {
  it("la parte de lo cobrado que se fue en gastos, redondeada", () => {
    expect(porcentajeGastado(505000, 325500)).toBe(64);
    expect(porcentajeGastado(100000, 0)).toBe(0);
  });

  it("puede pasar de 100 cuando se gastó más de lo cobrado", () => {
    expect(porcentajeGastado(100000, 150000)).toBe(150);
  });

  it("sin cobrado no hay porcentaje", () => {
    expect(porcentajeGastado(0, 50000)).toBeNull();
    expect(porcentajeGastado(0, 0)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Modalidad de las cuotas (presencial / online)
// ---------------------------------------------------------------------------

describe("calcularResumen: modalidad", () => {
  const base = {
    cuotasDelMes: [],
    ingresosDelMes: [],
    gastosDelMes: [],
    pendientesAnteriores: [],
    alumnosActivos: 0,
  };

  it("separa lo cobrado en cuotas por presencial, online y sin marcar", () => {
    const r = calcularResumen({
      ...base,
      cobrosDelMes: [
        { monto: 60000, fechaPago: "2026-11-03", modalidad: "presencial" },
        { monto: 40000, fechaPago: "2026-11-04", modalidad: "presencial" },
        { monto: 30000, fechaPago: "2026-11-05", modalidad: "online" },
        { monto: 20000, fechaPago: "2026-11-06", modalidad: null },
        { monto: 10000, fechaPago: "2026-11-07" },
      ],
    });
    expect(r.cobradoPresencial).toBe(100000);
    expect(r.cobradoOnline).toBe(30000);
    expect(r.cobradoSinModalidad).toBe(30000);
    expect(r.cobradoCuotas).toBe(160000);
    expect(r.cobradoPresencial + r.cobradoOnline + r.cobradoSinModalidad).toBe(r.cobradoCuotas);
  });

  it("el total del mes sigue incluyendo antropometrías y otros", () => {
    const r = calcularResumen({
      ...base,
      cobrosDelMes: [{ monto: 50000, fechaPago: "2026-11-03", modalidad: "online" }],
      ingresosDelMes: [
        { concepto: "antropometria", monto: 30000, cantidad: 2 },
        { concepto: "otro", monto: 5000, cantidad: null },
      ],
    });
    expect(r.cobradoTotal).toBe(85000);
    expect(r.cobradoOnline).toBe(50000);
  });
});

describe("modalidad de la cuota", () => {
  it("la cuota nueva hereda la modalidad de la última cuota marcada del alumno", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [
        cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-08-01", modalidad: "presencial", vigente: false }),
        cuota({ id: "c2", alumno_id: "a1", periodo_inicio: "2026-09-01", modalidad: "online", vigente: false }),
        cuota({ id: "c3", alumno_id: "a1", periodo_inicio: "2026-10-01", modalidad: null, vigente: false }),
      ],
    });
    await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-11-01", monto: 60000, estadoPago: "pendiente" },
      cliente,
    );
    const nueva = tablas.finanzas_mensualidades.find((c) => c.periodo_inicio === "2026-11-01");
    expect(nueva?.modalidad).toBe("online");
  });

  it("un alumno sin cuotas marcadas arranca sin modalidad", async () => {
    const { cliente, tablas } = crearClienteFalso({ alumnos: [alumno("a1")] });
    await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-11-01", monto: null, estadoPago: "pendiente" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades[0].modalidad).toBeNull();
  });

  it("una modalidad explícita gana sobre la heredada", async () => {
    const { cliente, tablas } = crearClienteFalso({
      alumnos: [alumno("a1")],
      finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-09-01", modalidad: "online", vigente: false })],
    });
    await crearCuotaDePeriodo(
      { actorAdminId: RAMI, alumnoId: "a1", periodoInicio: "2026-10-01", monto: null, estadoPago: "pendiente", modalidad: "presencial" },
      cliente,
    );
    expect(tablas.finanzas_mensualidades.find((c) => c.periodo_inicio === "2026-10-01")?.modalidad).toBe("presencial");
  });

  it("actualizarModalidadCuota marca y desmarca la cuota del admin", async () => {
    const { cliente, tablas } = crearClienteFalso({ finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-11-01" })] });
    expect(await actualizarModalidadCuota({ adminId: RAMI, cuotaId: "c1", modalidad: "online" }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades[0].modalidad).toBe("online");
    expect(await actualizarModalidadCuota({ adminId: RAMI, cuotaId: "c1", modalidad: null }, cliente)).toEqual({ ok: true });
    expect(tablas.finanzas_mensualidades[0].modalidad).toBeNull();
  });

  it("no toca la cuota de otro admin", async () => {
    const { cliente, tablas } = crearClienteFalso({ finanzas_mensualidades: [cuota({ id: "c1", alumno_id: "a1", periodo_inicio: "2026-11-01" })] });
    const res = await actualizarModalidadCuota({ adminId: PABLO, cuotaId: "c1", modalidad: "online" }, cliente);
    expect(res).toEqual({ error: "No se encontró la cuota." });
    expect(tablas.finanzas_mensualidades[0].modalidad).toBeUndefined();
  });
});

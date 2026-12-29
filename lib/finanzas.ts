import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "./supabase/admin";
import { fechaISO, hoyArgentina, MESES } from "./fecha";
import { esCategoriaFija, esCategoriaGasto, NOTA_GASTO_MAX, type CategoriaGasto, type CategoriaPropia } from "./finanzas-gastos";
import { armarInformes, type InformeMes } from "./finanzas-informe";
import { esModalidad, type Modalidad } from "./finanzas-modalidad";
import { pesosDeCompra, type CompraUsdDatos } from "./finanzas-dolares";

/*
 * Modelo (ver docs/superpowers/specs/2026-09-23-finanzas-cuotas-design.md):
 *
 * - Cada fila de `finanzas_mensualidades` es la CUOTA de un período de
 *   entrenamiento, con vida propia: sobrevive a que el período se archive, a
 *   que se borre el alumno (`alumno_id` queda null y `alumno_nombre` guarda el
 *   nombre) y a que otro admin toque el período.
 * - Un período genera una cuota, dure lo que dure (4, 12 o 20 semanas): nada
 *   acá asume que período = mes.
 * - `vigente` marca la cuota del período actual del alumno (a lo sumo una por
 *   alumno). Es la única que editar/borrar el período puede tocar.
 * - La cuota es del admin DUEÑO del alumno (`alumnos.owner_admin_id`), no del
 *   que ejecuta la acción. La base lo refuerza con un trigger.
 * - Lo cobrado se cuenta por `fecha_pago` (cuándo entró la plata), no por el
 *   inicio del período.
 */

export type EstadoPago = "pendiente" | "pagado";
export type ConceptoIngreso = "antropometria" | "otro";

/** Resultado de una lectura: distingue "vino vacío" de "no se pudo cargar". */
export type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };
/** Resultado de una escritura. */
export type ResultadoEscritura = { ok: true } | { error: string };

/**
 * El subconjunto mínimo de `SupabaseClient` que usa este módulo. Se declara
 * chico a propósito: permite inyectar un fake en memoria en los tests sin
 * implementar toda la interfaz real de supabase-js.
 */
export type ClienteFinanzas = Pick<SupabaseClient, "from">;

const ERROR_CARGA = "No se pudieron cargar los datos de Finanzas.";
const SIN_SUPABASE = "Falta configurar Supabase.";

// Código de Postgres que vale la pena traducir a un mensaje claro.
const VIOLACION_CHECK = "23514";

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

/** El mes calendario ("YYYY-MM") de una fecha "YYYY-MM-DD". */
export function claveMesFinanzas(fecha: string): string {
  return fecha.slice(0, 7);
}

/** La clave de mes calendario ("YYYY-MM") a partir de año y mes sueltos. */
export function claveMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/** Límites [desde, hasta) de un mes calendario, como fechas "YYYY-MM-DD". */
export function rangoMes(anio: number, mes: number): { desde: string; hasta: string } {
  const siguiente = mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 };
  return { desde: `${claveMes(anio, mes)}-01`, hasta: `${claveMes(siguiente.anio, siguiente.mes)}-01` };
}

/** Las N claves de mes ("YYYY-MM") terminando en el mes de `hoy`, de la más vieja a la más nueva. Mismo criterio que `ultimosMeses` de `lib/estadisticas.ts`. */
export function ultimosMesesClaves(hoy: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - (n - 1 - i), 1);
    return claveMes(d.getFullYear(), d.getMonth() + 1);
  });
}

export function esFechaISO(texto: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(new Date(`${texto}T00:00:00`).getTime());
}

// ---------------------------------------------------------------------------
// Reglas puras
// ---------------------------------------------------------------------------

export { esMontoAtipico, porcentajeGastado } from "./finanzas-montos";
export { CATEGORIAS_GASTO, esCategoriaGasto, etiquetaCategoriaGasto, type CategoriaGasto } from "./finanzas-gastos";

/**
 * Última cuota con monto de un alumno, anterior a `antesDe` (o la última de
 * todas si no se pasa). Sirve como sugerencia para la cuota nueva y como
 * referencia para detectar montos atípicos.
 */
export function montoDeReferencia(
  cuotasDelAlumno: { periodoInicio: string; monto: number | null }[],
  antesDe?: string,
): number | null {
  const candidatas = cuotasDelAlumno
    .filter((c) => c.monto !== null && c.monto > 0 && (antesDe === undefined || c.periodoInicio < antesDe))
    .sort((a, b) => b.periodoInicio.localeCompare(a.periodoInicio));
  return candidatas[0]?.monto ?? null;
}

export type AjusteCuota =
  | { accion: "sin-cambio" }
  | { accion: "crear"; periodoInicio: string }
  | { accion: "mover"; periodoInicio: string }
  | { accion: "cerrar" };

/**
 * Qué hacerle a la cuota vigente cuando se edita (no se archiva) el período
 * actual del alumno. Nunca toca una cuota que ya no es vigente.
 */
export function calcularAjusteCuota(anterior: string | null, nuevo: string | null): AjusteCuota {
  if (anterior === nuevo) return { accion: "sin-cambio" };
  if (!nuevo) return { accion: "cerrar" };
  if (!anterior) return { accion: "crear", periodoInicio: nuevo };
  return { accion: "mover", periodoInicio: nuevo };
}

/** Pendientes primero; dentro de cada grupo, por nombre. */
export function ordenarCuotas<T extends { estadoPago: EstadoPago; alumnoNombre: string }>(filas: T[]): T[] {
  return filas.slice().sort((a, b) => {
    if (a.estadoPago !== b.estadoPago) return a.estadoPago === "pendiente" ? -1 : 1;
    return a.alumnoNombre.localeCompare(b.alumnoNombre, "es");
  });
}

export type IngresoExtraDatos = {
  concepto: ConceptoIngreso;
  descripcion: string | null;
  cantidad: number | null;
  monto: number;
  fecha: string;
};

/** Valida los campos crudos de un ingreso extra (alta o edición). */
export function validarIngresoExtra(crudo: {
  concepto: string;
  descripcion: string;
  cantidad: string;
  monto: string;
  fecha: string;
}): Resultado<IngresoExtraDatos> {
  const concepto = crudo.concepto.trim();
  if (concepto !== "antropometria" && concepto !== "otro") return { ok: false, error: "Elegí un concepto válido." };

  const fecha = crudo.fecha.trim();
  if (!esFechaISO(fecha)) return { ok: false, error: "Elegí la fecha." };

  const monto = Number(crudo.monto.trim());
  if (!crudo.monto.trim() || !Number.isInteger(monto) || monto <= 0) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor a 0." };
  }

  if (concepto === "antropometria") {
    const cantidad = Number(crudo.cantidad.trim());
    if (!crudo.cantidad.trim() || !Number.isInteger(cantidad) || cantidad <= 0) {
      return { ok: false, error: "La cantidad de antropometrías tiene que ser un número entero mayor a 0." };
    }
    return { ok: true, data: { concepto, descripcion: null, cantidad, monto, fecha } };
  }

  const descripcion = crudo.descripcion.trim();
  if (!descripcion) return { ok: false, error: "Escribí una descripción para el ingreso." };
  return { ok: true, data: { concepto, descripcion, cantidad: null, monto, fecha } };
}

export type GastoDatos = {
  categoria: CategoriaGasto;
  nota: string | null;
  monto: number;
  fecha: string;
};

/** Valida los campos crudos de un gasto (alta o edición). `propias`: las categorías que creó el admin. */
export function validarGasto(
  crudo: { categoria: string; nota: string; monto: string; fecha: string },
  propias: CategoriaPropia[] = [],
): Resultado<GastoDatos> {
  const categoria = crudo.categoria.trim();
  if (!esCategoriaGasto(categoria, propias)) return { ok: false, error: "Elegí una categoría." };

  const fecha = crudo.fecha.trim();
  if (!esFechaISO(fecha)) return { ok: false, error: "Elegí la fecha." };

  const monto = Number(crudo.monto.trim());
  if (!crudo.monto.trim() || !Number.isInteger(monto) || monto <= 0) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor a 0." };
  }

  const nota = crudo.nota.trim();
  if (nota.length > NOTA_GASTO_MAX) return { ok: false, error: `La nota puede tener hasta ${NOTA_GASTO_MAX} caracteres.` };
  if (categoria === "otros" && !nota) {
    return { ok: false, error: "Escribí una nota: \"Otros\" no dice en qué se gastó." };
  }
  return { ok: true, data: { categoria, nota: nota || null, monto, fecha } };
}

/** Monto opcional de una cuota: vacío = sin cargar; si no, entero ≥ 0. */
export function parsearMontoCuota(texto: string): Resultado<number | null> {
  const limpio = texto.trim();
  if (!limpio) return { ok: true, data: null };
  const n = Number(limpio);
  if (!Number.isInteger(n) || n < 0) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor o igual a 0." };
  }
  return { ok: true, data: n };
}

// ---------------------------------------------------------------------------
// Resumen e historial (puros)
// ---------------------------------------------------------------------------

export type CobroCalculo = { monto: number | null; fechaPago: string; modalidad?: Modalidad | null };
export type CuotaCalculo = { monto: number | null; estadoPago: EstadoPago };
export type IngresoExtraCalculo = { concepto: ConceptoIngreso; monto: number; cantidad: number | null };
export type GastoCalculo = { categoria: CategoriaGasto; monto: number };

export type ResumenNumeros = {
  /** Plata que entró en el mes: cuotas cobradas (por fecha de pago) + ingresos extra. */
  cobradoTotal: number;
  cobradoCuotas: number;
  /** De lo cobrado en cuotas, lo de las marcadas presencial / online / sin marcar. */
  cobradoPresencial: number;
  cobradoOnline: number;
  cobradoSinModalidad: number;
  cobradoAntropometrias: number;
  cobradoOtros: number;
  antropometriasRealizadas: number;
  /** Cuotas de los períodos que arrancan en el mes, sin importar cuándo se pagaron. */
  cuotasDelMes: number;
  cuotasPagadas: number;
  cuotasPendientes: number;
  /** Suma de las cuotas pendientes del mes que tienen monto cargado. */
  montoPendienteDelMes: number;
  /** Cuotas pendientes del mes que todavía no tienen monto. */
  cuotasSinMonto: number;
  /** Cuotas pendientes de períodos que arrancaron antes de este mes. */
  pendientesAnteriores: number;
  montoPendientesAnteriores: number;
  /** Alumnos activos del admin hoy (no depende del mes mirado). */
  alumnosActivos: number;
  /** Lo gastado en el mes, por la fecha de cada gasto. */
  gastadoTotal: number;
  /** Cobrado menos gastado. Puede ser negativa. */
  gananciaNeta: number;
  /** Lo gastado por categoría, de más a menos; sólo las que tuvieron gasto. */
  gastosPorCategoria: { categoria: CategoriaGasto; monto: number }[];
  /** El gasto individual más grande del mes, o null si no hubo. */
  mayorGasto: { categoria: CategoriaGasto; monto: number } | null;
};

const sumarMontos = (filas: { monto: number | null }[]) => filas.reduce((acc, f) => acc + (f.monto ?? 0), 0);

export function calcularResumen(params: {
  cuotasDelMes: CuotaCalculo[];
  cobrosDelMes: CobroCalculo[];
  ingresosDelMes: IngresoExtraCalculo[];
  gastosDelMes: GastoCalculo[];
  pendientesAnteriores: CuotaCalculo[];
  alumnosActivos: number;
}): ResumenNumeros {
  const pagadas = params.cuotasDelMes.filter((c) => c.estadoPago === "pagado");
  const pendientes = params.cuotasDelMes.filter((c) => c.estadoPago === "pendiente");
  const antropometrias = params.ingresosDelMes.filter((i) => i.concepto === "antropometria");
  const otros = params.ingresosDelMes.filter((i) => i.concepto === "otro");

  const cobradoCuotas = sumarMontos(params.cobrosDelMes);
  const cobradoPresencial = sumarMontos(params.cobrosDelMes.filter((c) => c.modalidad === "presencial"));
  const cobradoOnline = sumarMontos(params.cobrosDelMes.filter((c) => c.modalidad === "online"));
  const cobradoAntropometrias = sumarMontos(antropometrias);
  const cobradoOtros = sumarMontos(otros);
  const cobradoTotal = cobradoCuotas + cobradoAntropometrias + cobradoOtros;
  const gastadoTotal = sumarMontos(params.gastosDelMes);

  const porCategoria = new Map<CategoriaGasto, number>();
  for (const gasto of params.gastosDelMes) porCategoria.set(gasto.categoria, (porCategoria.get(gasto.categoria) ?? 0) + gasto.monto);
  const mayor = params.gastosDelMes.reduce<GastoCalculo | null>((max, g) => (max === null || g.monto > max.monto ? g : max), null);

  return {
    cobradoTotal,
    cobradoCuotas,
    cobradoPresencial,
    cobradoOnline,
    cobradoSinModalidad: cobradoCuotas - cobradoPresencial - cobradoOnline,
    cobradoAntropometrias,
    cobradoOtros,
    antropometriasRealizadas: antropometrias.reduce((acc, i) => acc + (i.cantidad ?? 0), 0),
    cuotasDelMes: params.cuotasDelMes.length,
    cuotasPagadas: pagadas.length,
    cuotasPendientes: pendientes.length,
    montoPendienteDelMes: sumarMontos(pendientes),
    cuotasSinMonto: pendientes.filter((c) => c.monto === null).length,
    pendientesAnteriores: params.pendientesAnteriores.length,
    montoPendientesAnteriores: sumarMontos(params.pendientesAnteriores),
    alumnosActivos: params.alumnosActivos,
    gastadoTotal,
    gananciaNeta: cobradoTotal - gastadoTotal,
    gastosPorCategoria: [...porCategoria]
      .map(([categoria, monto]) => ({ categoria, monto }))
      .sort((a, b) => b.monto - a.monto),
    mayorGasto: mayor ? { categoria: mayor.categoria, monto: mayor.monto } : null,
  };
}

export type PuntoFinanciero = {
  mes: string;
  cobradoTotal: number;
  cobradoCuotas: number;
  cobradoAntropometrias: number;
  cobradoOtros: number;
  antropometriasRealizadas: number;
  gastadoTotal: number;
};

/** Lo que entró y salió en cada mes calendario (cuotas por `fechaPago`, ingresos y gastos por `fecha`). Lo de cuotas por período queda en 0. */
export function calcularMovimientosPorMes(
  cobros: CobroCalculo[],
  ingresos: (IngresoExtraCalculo & { fecha: string })[],
  gastos: (GastoCalculo & { fecha: string })[],
  claves: string[],
): { clave: string; numeros: ResumenNumeros }[] {
  return claves.map((clave) => ({
    clave,
    numeros: calcularResumen({
      cuotasDelMes: [],
      cobrosDelMes: cobros.filter((c) => claveMesFinanzas(c.fechaPago) === clave),
      ingresosDelMes: ingresos.filter((i) => claveMesFinanzas(i.fecha) === clave),
      gastosDelMes: gastos.filter((g) => claveMesFinanzas(g.fecha) === clave),
      pendientesAnteriores: [],
      alumnosActivos: 0,
    }),
  }));
}

/** Lo cobrado y lo gastado por mes, para los gráficos. */
export function calcularHistorialFinanciero(
  cobros: CobroCalculo[],
  ingresos: (IngresoExtraCalculo & { fecha: string })[],
  gastos: (GastoCalculo & { fecha: string })[],
  claves: string[],
): PuntoFinanciero[] {
  return calcularMovimientosPorMes(cobros, ingresos, gastos, claves).map(({ clave, numeros }) => {
    const [, mes] = clave.split("-").map(Number);
    return {
      mes: MESES[mes - 1].slice(0, 3),
      cobradoTotal: numeros.cobradoTotal,
      cobradoCuotas: numeros.cobradoCuotas,
      cobradoAntropometrias: numeros.cobradoAntropometrias,
      cobradoOtros: numeros.cobradoOtros,
      antropometriasRealizadas: numeros.antropometriasRealizadas,
      gastadoTotal: numeros.gastadoTotal,
    };
  });
}

// ---------------------------------------------------------------------------
// Cuotas: lectura
// ---------------------------------------------------------------------------

export type Cuota = {
  id: string;
  alumnoId: string | null;
  /** Nombre actual del alumno si sigue existiendo; si se borró, el guardado al crear la cuota. */
  alumnoNombre: string;
  periodoInicio: string;
  monto: number | null;
  estadoPago: EstadoPago;
  fechaPago: string | null;
  vigente: boolean;
  /** Presencial u online; null si todavía no se marcó. */
  modalidad: Modalidad | null;
};

type CuotaRow = {
  id: string;
  alumno_id: string | null;
  alumno_nombre: string;
  periodo_inicio: string;
  monto: number | null;
  estado_pago: EstadoPago;
  fecha_pago: string | null;
  vigente: boolean;
  modalidad: Modalidad | null;
  alumnos?: { nombre: string } | null;
};

const SELECT_CUOTA =
  "id, alumno_id, alumno_nombre, periodo_inicio, monto, estado_pago, fecha_pago, vigente, modalidad, alumnos(nombre)";

function mapearCuota(row: CuotaRow): Cuota {
  return {
    id: row.id,
    alumnoId: row.alumno_id,
    alumnoNombre: row.alumnos?.nombre ?? row.alumno_nombre,
    periodoInicio: row.periodo_inicio,
    monto: row.monto,
    estadoPago: row.estado_pago,
    fechaPago: row.fecha_pago,
    vigente: row.vigente,
    modalidad: row.modalidad ?? null,
  };
}

function falla<T>(contexto: string, error: { message: string }): Resultado<T> {
  console.error(`[finanzas] ${contexto}:`, error.message);
  return { ok: false, error: ERROR_CARGA };
}

/** Cuotas de un admin cuyo período arranca en ese mes calendario. */
export async function listarCuotasDelMes(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<Cuota[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { desde, hasta } = rangoMes(anio, mes);
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select(SELECT_CUOTA)
    .eq("admin_id", adminId)
    .gte("periodo_inicio", desde)
    .lt("periodo_inicio", hasta);
  if (error) return falla("listarCuotasDelMes", error);
  return { ok: true, data: ((data ?? []) as unknown as CuotaRow[]).map(mapearCuota) };
}

/** Cuotas pendientes de un admin de períodos que arrancaron antes de `antesDe`. Son deuda: no desaparecen al renovar el período. */
export async function listarPendientesAnteriores(
  adminId: string,
  antesDe: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<Cuota[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select(SELECT_CUOTA)
    .eq("admin_id", adminId)
    .eq("estado_pago", "pendiente")
    .lt("periodo_inicio", antesDe);
  if (error) return falla("listarPendientesAnteriores", error);
  return { ok: true, data: ((data ?? []) as unknown as CuotaRow[]).map(mapearCuota) };
}

/** Cuotas cobradas por un admin con fecha de pago en [desde, hasta). */
export async function listarCobrosEntre(
  adminId: string,
  desde: string,
  hasta: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<CobroCalculo[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select("monto, fecha_pago, modalidad")
    .eq("admin_id", adminId)
    .eq("estado_pago", "pagado")
    .gte("fecha_pago", desde)
    .lt("fecha_pago", hasta);
  if (error) return falla("listarCobrosEntre", error);
  return {
    ok: true,
    data: ((data ?? []) as { monto: number | null; fecha_pago: string; modalidad: Modalidad | null }[]).map((r) => ({
      monto: r.monto,
      fechaPago: r.fecha_pago,
      modalidad: r.modalidad ?? null,
    })),
  };
}

/**
 * Cuotas cobradas en ese mes (por fecha de pago) cuyo período arrancó en otro
 * mes. Cuentan como ingreso del mes pero no aparecen entre sus cuotas, que se
 * listan por período: sin esto, una cuota de agosto marcada pagada en octubre
 * suma en octubre y sólo se puede corregir yendo a buscarla a agosto.
 */
export async function listarCobradasDeOtrosPeriodos(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<Cuota[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { desde, hasta } = rangoMes(anio, mes);
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select(SELECT_CUOTA)
    .eq("admin_id", adminId)
    .eq("estado_pago", "pagado")
    .gte("fecha_pago", desde)
    .lt("fecha_pago", hasta);
  if (error) return falla("listarCobradasDeOtrosPeriodos", error);
  return {
    ok: true,
    data: ((data ?? []) as unknown as CuotaRow[])
      .map(mapearCuota)
      .filter((c) => c.periodoInicio < desde || c.periodoInicio >= hasta),
  };
}

/** Montos cargados de las cuotas de esos alumnos (del admin), para sugerir y detectar atípicos. */
async function listarMontosPorAlumno(
  adminId: string,
  alumnoIds: string[],
  cliente: ClienteFinanzas,
): Promise<Resultado<Map<string, { periodoInicio: string; monto: number | null }[]>>> {
  const porAlumno = new Map<string, { periodoInicio: string; monto: number | null }[]>();
  if (alumnoIds.length === 0) return { ok: true, data: porAlumno };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select("alumno_id, periodo_inicio, monto")
    .eq("admin_id", adminId)
    .in("alumno_id", alumnoIds)
    .not("monto", "is", null);
  if (error) return falla("listarMontosPorAlumno", error);
  for (const row of (data ?? []) as { alumno_id: string; periodo_inicio: string; monto: number | null }[]) {
    const lista = porAlumno.get(row.alumno_id) ?? [];
    lista.push({ periodoInicio: row.periodo_inicio, monto: row.monto });
    porAlumno.set(row.alumno_id, lista);
  }
  return { ok: true, data: porAlumno };
}

/** Última cuota con monto de un alumno: la sugerencia para su cuota nueva. */
export async function ultimoMontoAlumno(
  alumnoId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<number | null>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select("periodo_inicio, monto")
    .eq("alumno_id", alumnoId)
    .gt("monto", 0)
    .order("periodo_inicio", { ascending: false })
    .limit(1);
  if (error) return falla("ultimoMontoAlumno", error);
  const fila = ((data ?? []) as { monto: number | null }[])[0];
  return { ok: true, data: fila?.monto ?? null };
}

/**
 * La modalidad de la última cuota marcada de un alumno: la sugerencia para su
 * cuota nueva, así no hay que volver a marcarla todos los meses. Si no se
 * puede leer, la cuota nueva se crea igual sin modalidad.
 */
async function ultimaModalidadAlumno(alumnoId: string, cliente: ClienteFinanzas): Promise<Modalidad | null> {
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .select("modalidad")
    .eq("alumno_id", alumnoId)
    .not("modalidad", "is", null)
    .order("periodo_inicio", { ascending: false })
    .limit(1);
  if (error) return null;
  const valor = ((data ?? []) as { modalidad: string | null }[])[0]?.modalidad;
  return valor && esModalidad(valor) ? valor : null;
}

/** Alumnos activos (sin cuentas de prueba ni pacientes de antropometría) de los que ese admin es dueño. */
export async function contarAlumnosActivos(
  adminId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<number>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { count, error } = await cliente
    .from("alumnos")
    .select("id", { count: "exact", head: true })
    .eq("owner_admin_id", adminId)
    .eq("activo", true)
    .eq("es_prueba", false)
    .eq("solo_antropometria", false);
  if (error) return falla("contarAlumnosActivos", error);
  return { ok: true, data: count ?? 0 };
}

export type PeriodoSinCuota = {
  alumnoId: string;
  alumnoNombre: string;
  periodoInicio: string;
  montoSugerido: number | null;
};

/**
 * Alumnos activos del admin cuyo período actual todavía no tiene cuota
 * (períodos asignados antes de que existiera Finanzas, o creados con una
 * versión vieja del panel). No se les crea cuota sola: el admin decide.
 */
export async function listarPeriodosSinCuota(
  adminId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<PeriodoSinCuota[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data: alumnos, error } = await cliente
    .from("alumnos")
    .select("id, nombre, periodo_inicio")
    .eq("owner_admin_id", adminId)
    .eq("activo", true)
    .eq("es_prueba", false)
    .not("periodo_inicio", "is", null);
  if (error) return falla("listarPeriodosSinCuota", error);

  const filas = (alumnos ?? []) as { id: string; nombre: string; periodo_inicio: string }[];
  if (filas.length === 0) return { ok: true, data: [] };
  const ids = filas.map((a) => a.id);

  const { data: cuotas, error: errorCuotas } = await cliente
    .from("finanzas_mensualidades")
    .select("alumno_id, periodo_inicio")
    .in("alumno_id", ids);
  if (errorCuotas) return falla("listarPeriodosSinCuota (cuotas)", errorCuotas);
  const conCuota = new Set(
    ((cuotas ?? []) as { alumno_id: string; periodo_inicio: string }[]).map((c) => `${c.alumno_id}:${c.periodo_inicio}`),
  );

  const montos = await listarMontosPorAlumno(adminId, ids, cliente);
  if (!montos.ok) return montos;

  return {
    ok: true,
    data: filas
      .filter((a) => !conCuota.has(`${a.id}:${a.periodo_inicio}`))
      .map((a) => ({
        alumnoId: a.id,
        alumnoNombre: a.nombre,
        periodoInicio: a.periodo_inicio,
        montoSugerido: montoDeReferencia(montos.data.get(a.id) ?? []),
      }))
      .sort((a, b) => a.alumnoNombre.localeCompare(b.alumnoNombre, "es")),
  };
}

export type FilaCuota = Cuota & {
  /** Cuota anterior del alumno con monto, para avisar si el monto de esta es atípico. */
  montoReferencia: number | null;
};

export type EstadoDePagos = {
  cuotasDelMes: FilaCuota[];
  pendientesAnteriores: FilaCuota[];
  /** Cobradas en el mes pero de períodos de otro mes (ver `listarCobradasDeOtrosPeriodos`). */
  cobradasDeOtrosPeriodos: FilaCuota[];
  periodosSinCuota: PeriodoSinCuota[];
};

/** Todo lo que muestra "Estado de pagos" para un mes, sin depender del período actual de cada alumno. */
export async function listarEstadoDePagos(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<EstadoDePagos>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { desde } = rangoMes(anio, mes);

  const [delMes, anteriores, cobradasOtros, sinCuota] = await Promise.all([
    listarCuotasDelMes(adminId, anio, mes, cliente),
    listarPendientesAnteriores(adminId, desde, cliente),
    listarCobradasDeOtrosPeriodos(adminId, anio, mes, cliente),
    listarPeriodosSinCuota(adminId, cliente),
  ]);
  if (!delMes.ok) return delMes;
  if (!anteriores.ok) return anteriores;
  if (!cobradasOtros.ok) return cobradasOtros;
  if (!sinCuota.ok) return sinCuota;

  const alumnoIds = [
    ...new Set(
      [...delMes.data, ...anteriores.data, ...cobradasOtros.data]
        .map((c) => c.alumnoId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const montos = await listarMontosPorAlumno(adminId, alumnoIds, cliente);
  if (!montos.ok) return montos;

  const conReferencia = (c: Cuota): FilaCuota => ({
    ...c,
    montoReferencia: c.alumnoId ? montoDeReferencia(montos.data.get(c.alumnoId) ?? [], c.periodoInicio) : null,
  });

  return {
    ok: true,
    data: {
      cuotasDelMes: ordenarCuotas(delMes.data.map(conReferencia)),
      pendientesAnteriores: anteriores.data
        .map(conReferencia)
        .sort((a, b) => a.periodoInicio.localeCompare(b.periodoInicio) || a.alumnoNombre.localeCompare(b.alumnoNombre, "es")),
      cobradasDeOtrosPeriodos: cobradasOtros.data
        .map(conReferencia)
        .sort(
          (a, b) =>
            (a.fechaPago ?? "").localeCompare(b.fechaPago ?? "") ||
            a.periodoInicio.localeCompare(b.periodoInicio) ||
            a.alumnoNombre.localeCompare(b.alumnoNombre, "es"),
        ),
      periodosSinCuota: sinCuota.data,
    },
  };
}

// ---------------------------------------------------------------------------
// Cuotas: escritura
// ---------------------------------------------------------------------------

/**
 * Crea la cuota vigente de un período nuevo. La cuota queda a nombre del
 * DUEÑO del alumno aunque la acción la ejecute otro admin; si el alumno no
 * tiene dueño todavía (alta hecha con una versión vieja del panel), el admin
 * que actúa pasa a serlo. Las cuentas de prueba no generan cuotas.
 *
 * La cuota vigente anterior (si quedó alguna) la cierra la base al insertar
 * esta (trigger `finanzas_mensualidades_b_cerrar_vigente_anterior`).
 */
export async function crearCuotaDePeriodo(
  params: {
    actorAdminId: string;
    alumnoId: string;
    periodoInicio: string;
    monto: number | null;
    estadoPago: EstadoPago;
    fechaPago?: string | null;
    /** Si no se pasa, hereda la de la última cuota marcada del alumno (si tiene). */
    modalidad?: Modalidad | null;
  },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true; creada: boolean } | { error: string }> {
  if (!cliente) return { error: SIN_SUPABASE };
  if (params.estadoPago === "pagado" && !(params.monto !== null && params.monto > 0)) {
    return { error: "Para marcar la cuota como pagada cargá un monto mayor a $0." };
  }

  const { data: alumno, error: errorAlumno } = await cliente
    .from("alumnos")
    .select("owner_admin_id, nombre, es_prueba")
    .eq("id", params.alumnoId)
    .maybeSingle();
  if (errorAlumno) return { error: "No se pudo leer el alumno para registrar la cuota." };
  if (!alumno) return { error: "No se encontró el alumno." };
  const { owner_admin_id, nombre, es_prueba } = alumno as { owner_admin_id: string | null; nombre: string; es_prueba: boolean };
  if (es_prueba) return { ok: true, creada: false };

  let duenoId = owner_admin_id;
  if (!duenoId) {
    const { error } = await cliente
      .from("alumnos")
      .update({ owner_admin_id: params.actorAdminId })
      .eq("id", params.alumnoId)
      .is("owner_admin_id", null);
    if (error) return { error: "No se pudo asignar el responsable del alumno." };
    duenoId = params.actorAdminId;
  }

  const modalidad = params.modalidad !== undefined ? params.modalidad : await ultimaModalidadAlumno(params.alumnoId, cliente);

  const { error } = await cliente.from("finanzas_mensualidades").insert({
    admin_id: duenoId,
    alumno_id: params.alumnoId,
    alumno_nombre: nombre,
    periodo_inicio: params.periodoInicio,
    monto: params.monto,
    modalidad,
    estado_pago: params.estadoPago,
    fecha_pago: params.estadoPago === "pagado" ? (params.fechaPago ?? fechaISO(hoyArgentina())) : null,
    vigente: true,
  });
  if (error) return { error: "No se pudo registrar la cuota." };
  return { ok: true, creada: true };
}

/**
 * El período actual se archivó: su cuota deja de ser la vigente y queda como
 * historial (con su estado, pendiente o pagada). No se borra nunca.
 */
export async function cerrarCuotaVigente(
  alumnoId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente
    .from("finanzas_mensualidades")
    .update({ vigente: false })
    .eq("alumno_id", alumnoId)
    .eq("vigente", true);
  if (error) return { error: "No se pudo cerrar la cuota del período anterior." };
  return { ok: true };
}

/**
 * Sincroniza la cuota vigente cuando se EDITA el período actual (sin
 * archivarlo). No filtra por el admin que actúa: la cuota es del dueño del
 * alumno y cualquier admin puede corregir el período.
 *
 * - crear: el alumno no tenía período → cuota pendiente con la última cuota como monto sugerido.
 * - mover: cambió la fecha de inicio → la cuota vigente se mueve con ella.
 * - cerrar: se borró el período → si la cuota estaba pendiente se borra (no
 *   hay período que cobrar); si estaba pagada queda como historial.
 */
export async function sincronizarCuotaConPeriodo(
  params: { actorAdminId: string; alumnoId: string; periodoInicioAnterior: string | null; periodoInicioNuevo: string | null },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const ajuste = calcularAjusteCuota(params.periodoInicioAnterior, params.periodoInicioNuevo);

  if (ajuste.accion === "sin-cambio") return { ok: true };

  if (ajuste.accion === "crear") {
    const sugerido = await ultimoMontoAlumno(params.alumnoId, cliente);
    const resultado = await crearCuotaDePeriodo(
      {
        actorAdminId: params.actorAdminId,
        alumnoId: params.alumnoId,
        periodoInicio: ajuste.periodoInicio,
        monto: sugerido.ok ? sugerido.data : null,
        estadoPago: "pendiente",
      },
      cliente,
    );
    return "error" in resultado ? resultado : { ok: true };
  }

  if (ajuste.accion === "mover") {
    const { error } = await cliente
      .from("finanzas_mensualidades")
      .update({ periodo_inicio: ajuste.periodoInicio })
      .eq("alumno_id", params.alumnoId)
      .eq("vigente", true);
    if (error) return { error: "No se pudo mover la cuota a la nueva fecha del período." };
    return { ok: true };
  }

  const { error: errorBorrar } = await cliente
    .from("finanzas_mensualidades")
    .delete()
    .eq("alumno_id", params.alumnoId)
    .eq("vigente", true)
    .eq("estado_pago", "pendiente");
  if (errorBorrar) return { error: "No se pudo borrar la cuota del período." };
  return cerrarCuotaVigente(params.alumnoId, cliente);
}

/** Traduce los errores de escritura de una cuota a un mensaje claro. */
function errorDeCuota(error: { code?: string }, porDefecto: string): { error: string } {
  if (error.code === VIOLACION_CHECK) {
    return { error: "Una cuota pagada necesita un monto mayor a $0. Cargá el monto primero." };
  }
  return { error: porDefecto };
}

/**
 * Cobra o des-cobra una cuota. Pagada → `fecha_pago` (hoy si no se indica
 * otra); pendiente → sin fecha de pago, así deja de contar como ingreso.
 * Escribe solo las columnas que cambian: nunca pisa el monto.
 */
export async function cambiarEstadoCuota(
  params: { adminId: string; cuotaId: string; estadoPago: EstadoPago; fechaPago?: string | null },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const fechaPago = params.estadoPago === "pagado" ? (params.fechaPago ?? fechaISO(hoyArgentina())) : null;
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .update({ estado_pago: params.estadoPago, fecha_pago: fechaPago })
    .eq("id", params.cuotaId)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return errorDeCuota(error, "No se pudo cambiar el estado de la cuota.");
  if (!data || data.length === 0) return { error: "No se encontró la cuota." };
  return { ok: true };
}

/** Cambia el monto de una cuota sin tocar su estado. */
export async function actualizarMontoCuota(
  params: { adminId: string; cuotaId: string; monto: number | null },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .update({ monto: params.monto })
    .eq("id", params.cuotaId)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return errorDeCuota(error, "No se pudo guardar el monto.");
  if (!data || data.length === 0) return { error: "No se encontró la cuota." };
  return { ok: true };
}

/** Marca una cuota como presencial u online (o la deja sin marcar con `null`). */
export async function actualizarModalidadCuota(
  params: { adminId: string; cuotaId: string; modalidad: Modalidad | null },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .update({ modalidad: params.modalidad })
    .eq("id", params.cuotaId)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo guardar la modalidad." };
  if (!data || data.length === 0) return { error: "No se encontró la cuota." };
  return { ok: true };
}

/** Corrige la fecha en que se cobró una cuota ya pagada. */
export async function actualizarFechaPagoCuota(
  params: { adminId: string; cuotaId: string; fechaPago: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .update({ fecha_pago: params.fechaPago })
    .eq("id", params.cuotaId)
    .eq("admin_id", params.adminId)
    .eq("estado_pago", "pagado")
    .select("id");
  if (error) return { error: "No se pudo guardar la fecha de pago." };
  if (!data || data.length === 0) return { error: "No se encontró la cuota pagada." };
  return { ok: true };
}

/**
 * Borra una cuota del admin (cargada por error, de un alumno que ya no está,
 * duplicada). Si era la del período actual del alumno, ese período vuelve a
 * aparecer en "Períodos actuales sin cuota" y se puede crear de nuevo.
 */
export async function eliminarCuota(
  params: { adminId: string; cuotaId: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_mensualidades")
    .delete()
    .eq("id", params.cuotaId)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo eliminar la cuota." };
  if (!data || data.length === 0) return { error: "No se encontró la cuota." };
  return { ok: true };
}

/**
 * Crea la cuota del período actual de un alumno que no la tenía (sección
 * "Períodos sin cuota"). Solo el dueño del alumno puede hacerlo desde acá.
 */
export async function crearCuotaDelPeriodoActual(
  params: { adminId: string; alumnoId: string; monto: number | null },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("alumnos")
    .select("periodo_inicio, owner_admin_id")
    .eq("id", params.alumnoId)
    .maybeSingle();
  if (error) return { error: "No se pudo leer el alumno." };
  const alumno = data as { periodo_inicio: string | null; owner_admin_id: string | null } | null;
  if (!alumno || alumno.owner_admin_id !== params.adminId) return { error: "No se encontró el alumno." };
  if (!alumno.periodo_inicio) return { error: "El alumno no tiene un período cargado." };

  const resultado = await crearCuotaDePeriodo(
    {
      actorAdminId: params.adminId,
      alumnoId: params.alumnoId,
      periodoInicio: alumno.periodo_inicio,
      monto: params.monto,
      estadoPago: "pendiente",
    },
    cliente,
  );
  return "error" in resultado ? resultado : { ok: true };
}

// ---------------------------------------------------------------------------
// Ingresos extra
// ---------------------------------------------------------------------------

export type IngresoExtra = IngresoExtraDatos & { id: string };

type IngresoExtraRow = {
  id: string;
  concepto: ConceptoIngreso;
  descripcion: string | null;
  cantidad: number | null;
  monto: number;
  fecha: string;
};

function mapearIngresoExtra(row: IngresoExtraRow): IngresoExtra {
  return {
    id: row.id,
    concepto: row.concepto,
    descripcion: row.descripcion,
    cantidad: row.cantidad,
    monto: row.monto,
    fecha: row.fecha,
  };
}

/** Registra un ingreso de antropometrías (agregado del día) u otro ingreso. Cada envío es una fila nueva. */
export async function registrarIngresoExtra(
  params: IngresoExtraDatos & { adminId: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente.from("finanzas_ingresos_extra").insert({
    admin_id: params.adminId,
    concepto: params.concepto,
    descripcion: params.descripcion,
    cantidad: params.cantidad,
    monto: params.monto,
    fecha: params.fecha,
  });
  if (error) return { error: "No se pudo registrar el ingreso." };
  return { ok: true };
}

export async function actualizarIngresoExtra(
  params: IngresoExtraDatos & { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_ingresos_extra")
    .update({
      concepto: params.concepto,
      descripcion: params.descripcion,
      cantidad: params.cantidad,
      monto: params.monto,
      fecha: params.fecha,
    })
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo guardar el ingreso." };
  if (!data || data.length === 0) return { error: "No se encontró el ingreso." };
  return { ok: true };
}

export async function eliminarIngresoExtra(
  params: { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_ingresos_extra")
    .delete()
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo eliminar el ingreso." };
  if (!data || data.length === 0) return { error: "No se encontró el ingreso." };
  return { ok: true };
}

/** Ingresos extra de un admin con fecha en [desde, hasta), del más nuevo al más viejo. */
export async function listarIngresosExtraEntre(
  adminId: string,
  desde: string,
  hasta: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<IngresoExtra[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_ingresos_extra")
    .select("id, concepto, descripcion, cantidad, monto, fecha")
    .eq("admin_id", adminId)
    .gte("fecha", desde)
    .lt("fecha", hasta)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return falla("listarIngresosExtraEntre", error);
  return { ok: true, data: ((data ?? []) as IngresoExtraRow[]).map(mapearIngresoExtra) };
}

// ---------------------------------------------------------------------------
// Gastos
// ---------------------------------------------------------------------------

export type Gasto = GastoDatos & { id: string };

type GastoRow = {
  id: string;
  categoria: string;
  categoria_id: string | null;
  nota: string | null;
  monto: number;
  fecha: string;
};

function mapearGasto(row: GastoRow): Gasto {
  return { id: row.id, categoria: row.categoria_id ?? row.categoria, nota: row.nota, monto: row.monto, fecha: row.fecha };
}

/** Cómo se guarda: las fijas por su código; las propias como 'propia' más su id. */
function columnasCategoria(categoria: CategoriaGasto): { categoria: string; categoria_id: string | null } {
  return esCategoriaFija(categoria) ? { categoria, categoria_id: null } : { categoria: "propia", categoria_id: categoria };
}

/** Registra un gasto. Cada envío es una fila nueva. */
export async function registrarGasto(
  params: GastoDatos & { adminId: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente.from("finanzas_gastos").insert({
    admin_id: params.adminId,
    ...columnasCategoria(params.categoria),
    nota: params.nota,
    monto: params.monto,
    fecha: params.fecha,
  });
  if (error) return { error: "No se pudo registrar el gasto." };
  return { ok: true };
}

export async function actualizarGasto(
  params: GastoDatos & { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_gastos")
    .update({ ...columnasCategoria(params.categoria), nota: params.nota, monto: params.monto, fecha: params.fecha })
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo guardar el gasto." };
  if (!data || data.length === 0) return { error: "No se encontró el gasto." };
  return { ok: true };
}

export async function eliminarGasto(
  params: { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_gastos")
    .delete()
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo eliminar el gasto." };
  if (!data || data.length === 0) return { error: "No se encontró el gasto." };
  return { ok: true };
}

/** Gastos de un admin con fecha en [desde, hasta), del más nuevo al más viejo. */
export async function listarGastosEntre(
  adminId: string,
  desde: string,
  hasta: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<Gasto[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_gastos")
    .select("id, categoria, categoria_id, nota, monto, fecha")
    .eq("admin_id", adminId)
    .gte("fecha", desde)
    .lt("fecha", hasta)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return falla("listarGastosEntre", error);
  return { ok: true, data: ((data ?? []) as GastoRow[]).map(mapearGasto) };
}

// ---------------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------------

export type ResumenFinanciero = ResumenNumeros & { anio: number; mes: number };

/** El resumen financiero de un admin para un mes. Si falla cualquier consulta, error: nunca números a medias. */
export async function obtenerResumenFinanciero(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<ResumenFinanciero>> {
  const { desde, hasta } = rangoMes(anio, mes);
  const [cuotas, cobros, ingresos, gastos, anteriores, activos] = await Promise.all([
    listarCuotasDelMes(adminId, anio, mes, cliente),
    listarCobrosEntre(adminId, desde, hasta, cliente),
    listarIngresosExtraEntre(adminId, desde, hasta, cliente),
    listarGastosEntre(adminId, desde, hasta, cliente),
    listarPendientesAnteriores(adminId, desde, cliente),
    contarAlumnosActivos(adminId, cliente),
  ]);
  if (!cuotas.ok) return cuotas;
  if (!cobros.ok) return cobros;
  if (!ingresos.ok) return ingresos;
  if (!gastos.ok) return gastos;
  if (!anteriores.ok) return anteriores;
  if (!activos.ok) return activos;

  const numeros = calcularResumen({
    cuotasDelMes: cuotas.data,
    cobrosDelMes: cobros.data,
    ingresosDelMes: ingresos.data,
    gastosDelMes: gastos.data,
    pendientesAnteriores: anteriores.data,
    alumnosActivos: activos.data,
  });
  return { ok: true, data: { ...numeros, anio, mes } };
}

type Movimientos = { cobros: CobroCalculo[]; ingresos: IngresoExtra[]; gastos: Gasto[] };

/** Todo lo que entró y salió entre el primer y el último mes de `claves` ("YYYY-MM"). */
async function obtenerMovimientos(
  adminId: string,
  claves: string[],
  cliente: ClienteFinanzas | null,
): Promise<Resultado<Movimientos>> {
  const [anioDesde, mesDesde] = claves[0].split("-").map(Number);
  const [anioHasta, mesHasta] = claves[claves.length - 1].split("-").map(Number);
  const desde = rangoMes(anioDesde, mesDesde).desde;
  const hasta = rangoMes(anioHasta, mesHasta).hasta;

  const [cobros, ingresos, gastos] = await Promise.all([
    listarCobrosEntre(adminId, desde, hasta, cliente),
    listarIngresosExtraEntre(adminId, desde, hasta, cliente),
    listarGastosEntre(adminId, desde, hasta, cliente),
  ]);
  if (!cobros.ok) return cobros;
  if (!ingresos.ok) return ingresos;
  if (!gastos.ok) return gastos;
  return { ok: true, data: { cobros: cobros.data, ingresos: ingresos.data, gastos: gastos.data } };
}

/** Lo cobrado y lo gastado por un admin en los últimos `meses` meses (incluido el actual), para los gráficos. */
export async function obtenerHistorialFinanciero(
  adminId: string,
  meses: number = 6,
  cliente: ClienteFinanzas | null = supabaseAdmin,
  hoy: Date = hoyArgentina(),
): Promise<Resultado<PuntoFinanciero[]>> {
  const claves = ultimosMesesClaves(hoy, meses);
  const mov = await obtenerMovimientos(adminId, claves, cliente);
  if (!mov.ok) return mov;
  return { ok: true, data: calcularHistorialFinanciero(mov.data.cobros, mov.data.ingresos, mov.data.gastos, claves) };
}

/** El informe de cada uno de los últimos `meses` meses, del más nuevo al más viejo. */
export async function obtenerInformes(
  adminId: string,
  propias: CategoriaPropia[],
  meses: number = 12,
  cliente: ClienteFinanzas | null = supabaseAdmin,
  hoy: Date = hoyArgentina(),
): Promise<Resultado<InformeMes[]>> {
  const claves = ultimosMesesClaves(hoy, meses);
  const mov = await obtenerMovimientos(adminId, claves, cliente);
  if (!mov.ok) return mov;
  const porMes = calcularMovimientosPorMes(mov.data.cobros, mov.data.ingresos, mov.data.gastos, claves);
  return { ok: true, data: armarInformes(porMes, claves[claves.length - 1], propias) };
}

// ---------------------------------------------------------------------------
// Ahorro: lo que sobró cada mes, escrito a mano por el admin
// ---------------------------------------------------------------------------

/*
 * No se calcula: el profe tiene plata que la app no ve (gastos personales,
 * cosas que no carga), así que el número real lo escribe él. La cuenta de la
 * app (cobrado − gastado) se muestra al lado sólo como referencia.
 */

export const NOTA_AHORRO_MAX = 120;

export type AhorroDatos = { monto: number; nota: string | null };
/** `mes` es la clave "YYYY-MM". */
export type Ahorro = AhorroDatos & { mes: string };

/** Valida lo que escribió el admin. Acepta negativos (un mes en que faltó plata) y separadores de miles. */
export function validarAhorro(crudo: { monto: string; nota: string }): Resultado<AhorroDatos> {
  const limpio = crudo.monto.trim().replace(/[$\s.]/g, "");
  const monto = Number(limpio);
  if (!limpio || !Number.isInteger(monto)) {
    return { ok: false, error: "Escribí cuánto sobró como un número entero (puede ser negativo)." };
  }
  if (Math.abs(monto) > 2_000_000_000) return { ok: false, error: "El monto es demasiado grande." };
  const nota = crudo.nota.trim();
  if (nota.length > NOTA_AHORRO_MAX) return { ok: false, error: `La nota puede tener hasta ${NOTA_AHORRO_MAX} caracteres.` };
  return { ok: true, data: { monto, nota: nota || null } };
}

export type ResumenAhorros = { total: number; meses: number; promedio: number | null; mejor: Ahorro | null };

/** Lo que se lee arriba del seguimiento: total anotado, cuántos meses y el promedio. */
export function resumirAhorros(ahorros: Ahorro[]): ResumenAhorros {
  const total = ahorros.reduce((acc, a) => acc + a.monto, 0);
  const mejor = ahorros.reduce<Ahorro | null>((m, a) => (m === null || a.monto > m.monto ? a : m), null);
  return {
    total,
    meses: ahorros.length,
    promedio: ahorros.length ? Math.round(total / ahorros.length) : null,
    mejor,
  };
}

type AhorroRow = { mes: string; monto: number; nota: string | null };

/** Todos los meses anotados por un admin, del más nuevo al más viejo. */
export async function listarAhorros(
  adminId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<Ahorro[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_ahorros")
    .select("mes, monto, nota")
    .eq("admin_id", adminId)
    .order("mes", { ascending: false });
  if (error) return falla("listarAhorros", error);
  return {
    ok: true,
    data: ((data ?? []) as AhorroRow[]).map((r) => ({ mes: claveMesFinanzas(r.mes), monto: r.monto, nota: r.nota })),
  };
}

/** Anota (o corrige) lo que sobró en un mes. Una fila por admin y mes. */
export async function guardarAhorro(
  params: AhorroDatos & { adminId: string; anio: number; mes: number },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente.from("finanzas_ahorros").upsert(
    {
      admin_id: params.adminId,
      mes: rangoMes(params.anio, params.mes).desde,
      monto: params.monto,
      nota: params.nota,
      updated_at: new Date().toISOString(),
    },
    // La unique `finanzas_ahorros_admin_mes_key (admin_id, mes)`.
    { onConflict: "admin_id,mes" },
  );
  if (error) return { error: "No se pudo guardar lo que sobró." };
  return { ok: true };
}

/** Borra lo anotado en un mes. */
export async function eliminarAhorro(
  params: { adminId: string; anio: number; mes: number },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente
    .from("finanzas_ahorros")
    .delete()
    .eq("admin_id", params.adminId)
    .eq("mes", rangoMes(params.anio, params.mes).desde);
  if (error) return { error: "No se pudo borrar lo anotado." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Dólares: compras con la cotización a la que se hicieron
// ---------------------------------------------------------------------------

/*
 * Las cuentas (pesos invertidos, promedio, ganancia) están en
 * `lib/finanzas-dolares.ts`: acá sólo se lee y se escribe. Al contrario que
 * gastos e ingresos, las compras no se miran por mes: son un acumulado, así que
 * se listan todas. El mes sólo importa para saber cuánto se invirtió en él.
 */

export type CompraUsdGuardada = CompraUsdDatos & { id: string };

type CompraUsdRow = { id: string; fecha: string; usd: number | string; cotizacion: number | string; nota: string | null };

function mapearCompraUsd(row: CompraUsdRow): CompraUsdGuardada {
  // `numeric` puede llegar como texto según el cliente: se normaliza acá.
  return { id: row.id, fecha: row.fecha, usd: Number(row.usd), cotizacion: Number(row.cotizacion), nota: row.nota };
}

/** Todas las compras de dólares de un admin, de la más nueva a la más vieja. */
export async function listarComprasUsd(
  adminId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<CompraUsdGuardada[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_inversiones_usd")
    .select("id, fecha, usd, cotizacion, nota")
    .eq("admin_id", adminId)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return falla("listarComprasUsd", error);
  return { ok: true, data: ((data ?? []) as CompraUsdRow[]).map(mapearCompraUsd) };
}

export async function registrarCompraUsd(
  params: CompraUsdDatos & { adminId: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { error } = await cliente.from("finanzas_inversiones_usd").insert({
    admin_id: params.adminId,
    fecha: params.fecha,
    usd: params.usd,
    cotizacion: params.cotizacion,
    nota: params.nota,
  });
  if (error) return { error: "No se pudo registrar la compra de dólares." };
  return { ok: true };
}

export async function actualizarCompraUsd(
  params: CompraUsdDatos & { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_inversiones_usd")
    .update({ fecha: params.fecha, usd: params.usd, cotizacion: params.cotizacion, nota: params.nota })
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo guardar la compra." };
  if (!data || data.length === 0) return { error: "No se encontró la compra." };
  return { ok: true };
}

export async function eliminarCompraUsd(
  params: { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from("finanzas_inversiones_usd")
    .delete()
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error) return { error: "No se pudo eliminar la compra." };
  if (!data || data.length === 0) return { error: "No se encontró la compra." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Complemento del mes: lo que el Resumen muestra además de cobrado y gastado
// ---------------------------------------------------------------------------

export type ComplementoMes = {
  /** Lo que el profe anotó en la pestaña Ahorro para ese mes; null si no anotó. */
  ahorroAnotado: number | null;
  /** Dólares comprados en el mes y lo que costaron en pesos. */
  invertidoUsd: number;
  invertidoPesos: number;
};

/**
 * Ahorro anotado e inversión en dólares de un mes. Va aparte de
 * `obtenerResumenFinanciero` a propósito: si falla (por ejemplo, una tabla
 * todavía sin migrar), el Resumen sigue mostrando cobrado y gastado.
 */
export async function obtenerComplementoMes(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<ComplementoMes>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { desde, hasta } = rangoMes(anio, mes);
  const [ahorro, compras] = await Promise.all([
    cliente.from("finanzas_ahorros").select("monto").eq("admin_id", adminId).eq("mes", desde).maybeSingle(),
    cliente
      .from("finanzas_inversiones_usd")
      .select("id, fecha, usd, cotizacion, nota")
      .eq("admin_id", adminId)
      .gte("fecha", desde)
      .lt("fecha", hasta),
  ]);
  if (ahorro.error) return falla("obtenerComplementoMes (ahorro)", ahorro.error);
  if (compras.error) return falla("obtenerComplementoMes (dólares)", compras.error);

  const delMes = ((compras.data ?? []) as CompraUsdRow[]).map(mapearCompraUsd);
  return {
    ok: true,
    data: {
      ahorroAnotado: (ahorro.data as { monto: number } | null)?.monto ?? null,
      invertidoUsd: Math.round(delMes.reduce((acc, c) => acc + c.usd, 0) * 100) / 100,
      invertidoPesos: delMes.reduce((acc, c) => acc + pesosDeCompra(c), 0),
    },
  };
}

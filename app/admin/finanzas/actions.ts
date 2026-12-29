"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { validarCompraUsd } from "@/lib/finanzas-dolares";
import {
  crearCategoriaPropia,
  listarCategoriasPropias,
  renombrarCategoriaPropia,
  sacarCategoriaPropia,
} from "@/lib/finanzas-categorias";
import { esCategoriaFija, type CategoriaPropia } from "@/lib/finanzas-gastos";
import { esModalidad, type Modalidad } from "@/lib/finanzas-modalidad";
import {
  actualizarCompraUsd,
  actualizarFechaPagoCuota,
  actualizarGasto,
  actualizarModalidadCuota,
  eliminarCompraUsd,
  registrarCompraUsd,
  actualizarIngresoExtra,
  actualizarMontoCuota,
  cambiarEstadoCuota,
  crearCuotaDelPeriodoActual,
  eliminarCuota,
  eliminarGasto,
  eliminarIngresoExtra,
  eliminarAhorro,
  esFechaISO,
  guardarAhorro,
  registrarGasto,
  registrarIngresoExtra,
  validarAhorro,
  validarGasto,
  validarIngresoExtra,
  type EstadoPago,
} from "@/lib/finanzas";

export type AccionFinanzasState = { ok: true } | { ok: false; error: string } | undefined;

// Todas las acciones toman el admin de la sesión, nunca del cliente, y cada
// escritura en lib/finanzas.ts filtra por ese admin_id: un admin no puede
// tocar cuotas ni ingresos de otro.

function revalidarFinanzas() {
  revalidatePath("/admin/finanzas", "layout");
}

export async function cambiarEstadoCuotaAction(
  cuotaId: string,
  estadoPago: EstadoPago,
  fechaPago?: string,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (estadoPago !== "pagado" && estadoPago !== "pendiente") return { ok: false, error: "Estado inválido." };
  if (fechaPago !== undefined && !esFechaISO(fechaPago)) return { ok: false, error: "Elegí una fecha de pago válida." };

  const resultado = await cambiarEstadoCuota({ adminId: admin.id, cuotaId, estadoPago, fechaPago });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarMontoCuotaAction(cuotaId: string, monto: number | null): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (monto !== null && !(Number.isInteger(monto) && monto >= 0)) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor o igual a 0." };
  }

  const resultado = await actualizarMontoCuota({ adminId: admin.id, cuotaId, monto });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarModalidadCuotaAction(
  cuotaId: string,
  modalidad: Modalidad | "",
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (modalidad !== "" && !esModalidad(modalidad)) return { ok: false, error: "Modalidad inválida." };

  const resultado = await actualizarModalidadCuota({ adminId: admin.id, cuotaId, modalidad: modalidad === "" ? null : modalidad });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarFechaPagoCuotaAction(cuotaId: string, fechaPago: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (!esFechaISO(fechaPago)) return { ok: false, error: "Elegí una fecha de pago válida." };

  const resultado = await actualizarFechaPagoCuota({ adminId: admin.id, cuotaId, fechaPago });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function crearCuotaDelPeriodoActualAction(
  alumnoId: string,
  monto: number | null,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (monto !== null && !(Number.isInteger(monto) && monto >= 0)) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor o igual a 0." };
  }

  const resultado = await crearCuotaDelPeriodoActual({ adminId: admin.id, alumnoId, monto });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function eliminarCuotaAction(cuotaId: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarCuota({ adminId: admin.id, cuotaId });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

function camposIngreso(formData: FormData) {
  return {
    concepto: String(formData.get("concepto") ?? ""),
    descripcion: String(formData.get("descripcion") ?? ""),
    cantidad: String(formData.get("cantidad") ?? ""),
    monto: String(formData.get("monto") ?? ""),
    fecha: String(formData.get("fecha") ?? ""),
  };
}

export async function registrarIngresoExtraAction(
  _state: AccionFinanzasState,
  formData: FormData,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = validarIngresoExtra(camposIngreso(formData));
  if (!datos.ok) return datos;

  const resultado = await registrarIngresoExtra({ adminId: admin.id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarIngresoExtraAction(id: string, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = validarIngresoExtra(camposIngreso(formData));
  if (!datos.ok) return datos;

  const resultado = await actualizarIngresoExtra({ adminId: admin.id, id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function eliminarIngresoExtraAction(id: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarIngresoExtra({ adminId: admin.id, id });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

function camposGasto(formData: FormData) {
  return {
    categoria: String(formData.get("categoria") ?? ""),
    nota: String(formData.get("nota") ?? ""),
    monto: String(formData.get("monto") ?? ""),
    fecha: String(formData.get("fecha") ?? ""),
  };
}

/** Valida el gasto. Sólo si no es una categoría fija hay que mirar las del admin. */
async function validarGastoDe(adminId: string, formData: FormData): Promise<ReturnType<typeof validarGasto>> {
  const campos = camposGasto(formData);
  if (esCategoriaFija(campos.categoria)) return validarGasto(campos);
  const propias = await listarCategoriasPropias(adminId);
  return propias.ok ? validarGasto(campos, propias.data) : propias;
}

export async function crearCategoriaAction(
  nombre: string,
): Promise<{ ok: true; categoria: CategoriaPropia } | { ok: false; error: string }> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await crearCategoriaPropia({ adminId: admin.id, nombre: String(nombre) });
  if (!resultado.ok) return resultado;
  revalidarFinanzas();
  return { ok: true, categoria: resultado.data };
}

export async function renombrarCategoriaAction(id: string, nombre: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await renombrarCategoriaPropia({ adminId: admin.id, id, nombre: String(nombre) });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function sacarCategoriaAction(id: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await sacarCategoriaPropia({ adminId: admin.id, id });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function registrarGastoAction(_state: AccionFinanzasState, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = await validarGastoDe(admin.id, formData);
  if (!datos.ok) return datos;

  const resultado = await registrarGasto({ adminId: admin.id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarGastoAction(id: string, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = await validarGastoDe(admin.id, formData);
  if (!datos.ok) return datos;

  const resultado = await actualizarGasto({ adminId: admin.id, id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function eliminarGastoAction(id: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarGasto({ adminId: admin.id, id });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

function mesValido(anio: number, mes: number): boolean {
  return Number.isInteger(anio) && anio >= 2000 && anio <= 2100 && Number.isInteger(mes) && mes >= 1 && mes <= 12;
}

export async function guardarAhorroAction(anio: number, mes: number, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (!mesValido(anio, mes)) return { ok: false, error: "Mes inválido." };
  const datos = validarAhorro({ monto: String(formData.get("monto") ?? ""), nota: String(formData.get("nota") ?? "") });
  if (!datos.ok) return { ok: false, error: datos.error };
  const resultado = await guardarAhorro({ adminId: admin.id, anio, mes, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function eliminarAhorroAction(anio: number, mes: number): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  if (!mesValido(anio, mes)) return { ok: false, error: "Mes inválido." };
  const resultado = await eliminarAhorro({ adminId: admin.id, anio, mes });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

function camposCompraUsd(formData: FormData) {
  return {
    usd: String(formData.get("usd") ?? ""),
    cotizacion: String(formData.get("cotizacion") ?? ""),
    fecha: String(formData.get("fecha") ?? ""),
    nota: String(formData.get("nota") ?? ""),
  };
}

export async function registrarCompraUsdAction(_state: AccionFinanzasState, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = validarCompraUsd(camposCompraUsd(formData));
  if (!datos.ok) return datos;

  const resultado = await registrarCompraUsd({ adminId: admin.id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function actualizarCompraUsdAction(id: string, formData: FormData): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const datos = validarCompraUsd(camposCompraUsd(formData));
  if (!datos.ok) return datos;

  const resultado = await actualizarCompraUsd({ adminId: admin.id, id, ...datos.data });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

export async function eliminarCompraUsdAction(id: string): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarCompraUsd({ adminId: admin.id, id });
  if ("error" in resultado) return { ok: false, error: resultado.error };
  revalidarFinanzas();
  return { ok: true };
}

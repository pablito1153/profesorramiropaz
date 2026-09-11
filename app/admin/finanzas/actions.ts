"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { cambiarEstadoPago, registrarIngresoExtra, upsertMensualidad, type EstadoPago } from "@/lib/finanzas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type AccionFinanzasState = { ok: true } | { ok: false; error: string } | undefined;

export async function cambiarEstadoPagoAction(
  alumnoId: string,
  periodoInicio: string,
  estadoPago: EstadoPago,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const resultado = await cambiarEstadoPago({ adminId: admin.id, alumnoId, periodoInicio, estadoPago });
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/finanzas");
  revalidatePath("/admin/finanzas/pagos");
  return { ok: true };
}

/** Cambia (o crea) el monto de la mensualidad vigente de un alumno, sin pisar el estado de pago si ya existía. */
export async function actualizarMontoMensualidadAction(
  alumnoId: string,
  periodoInicio: string,
  monto: number | null,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  if (monto !== null && !(Number.isInteger(monto) && monto >= 0)) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor o igual a 0." };
  }

  let estadoPagoExistente: EstadoPago = "pendiente";
  if (supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from("finanzas_mensualidades")
      .select("estado_pago")
      .eq("admin_id", admin.id)
      .eq("alumno_id", alumnoId)
      .eq("periodo_inicio", periodoInicio);
    estadoPagoExistente = ((data ?? []) as { estado_pago: EstadoPago }[])[0]?.estado_pago ?? "pendiente";
  }

  const resultado = await upsertMensualidad({ adminId: admin.id, alumnoId, periodoInicio, monto, estadoPago: estadoPagoExistente });
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/finanzas");
  revalidatePath("/admin/finanzas/pagos");
  return { ok: true };
}

export async function registrarIngresoExtraAction(
  _state: AccionFinanzasState,
  formData: FormData,
): Promise<AccionFinanzasState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const concepto = String(formData.get("concepto") ?? "").trim();
  const fecha = String(formData.get("fecha") ?? "").trim();
  const montoCrudo = String(formData.get("monto") ?? "").trim();

  if (concepto !== "antropometria" && concepto !== "otro") {
    return { ok: false, error: "Elegí un concepto válido." };
  }
  if (!fecha) return { ok: false, error: "Elegí la fecha." };

  const monto = Number(montoCrudo);
  if (!Number.isInteger(monto) || monto <= 0) {
    return { ok: false, error: "El monto tiene que ser un número entero mayor a 0." };
  }

  let cantidad: number | null = null;
  let descripcion: string | null = null;

  if (concepto === "antropometria") {
    const cantidadCruda = String(formData.get("cantidad") ?? "").trim();
    const n = Number(cantidadCruda);
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, error: "La cantidad de antropometrías tiene que ser un número entero mayor a 0." };
    }
    cantidad = n;
  } else {
    descripcion = String(formData.get("descripcion") ?? "").trim();
    if (!descripcion) return { ok: false, error: "Escribí una descripción para el ingreso." };
  }

  const resultado = await registrarIngresoExtra({ adminId: admin.id, concepto, descripcion, cantidad, monto, fecha });
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/finanzas");
  return { ok: true };
}

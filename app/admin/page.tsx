import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarAlumnos } from "@/lib/rutina-admin";
import { getProximosReservados } from "@/lib/turnos";
import { obtenerResumenFinanciero } from "@/lib/finanzas";
import { contarSugerenciasPendientes } from "@/lib/nutricion-sugerencias";
import { contarMensajesNuevos } from "@/lib/mensajes-alumnos-datos";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { esTurnoFuturo, fechaISO, hoyArgentina } from "@/lib/fecha";
import { InicioPanel } from "./InicioPanel";

/** Cuántos días hacia adelante se miran los turnos reservados. */
const DIAS_TURNOS = 7;

/**
 * Inicio del panel: lo que hay para hacer hoy, en vez de un menú de
 * secciones (el menú ya está en la navegación). Cada tarjeta lleva directo a
 * la pantalla donde se resuelve, ya filtrada cuando se puede.
 */
export default async function AdminInicio() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + DIAS_TURNOS);
  const limiteISO = fechaISO(limite);

  // Cada consulta falla por su cuenta: si una se cae, esa tarjeta avisa y las demás se ven igual.
  const [alumnos, turnos, finanzas, sugerencias, mensajes] = await Promise.all([
    listarAlumnos().catch(() => null),
    getProximosReservados(supabaseAdmin).catch(() => null),
    obtenerResumenFinanciero(admin.id, hoy.getFullYear(), hoy.getMonth() + 1).catch(() => null),
    contarSugerenciasPendientes().catch(() => null),
    contarMensajesNuevos().catch(() => null),
  ]);

  // Mismo criterio que los filtros de Alumnos: cuentas dadas de alta y sin las de prueba ni los pacientes de antropometría.
  const reales = (alumnos ?? []).filter((a) => a.activo && !a.esPrueba && !a.soloAntropometria);
  const porVencimiento = (a: { periodoFin: string | null }, b: { periodoFin: string | null }) =>
    (a.periodoFin ?? "").localeCompare(b.periodoFin ?? "");
  const vencenPronto = reales.filter((a) => a.estadoPeriodo === "proximo").sort(porVencimiento);
  const vencidos = reales.filter((a) => a.estadoPeriodo === "vencido").sort(porVencimiento).reverse();
  const sinPeriodo = reales.filter((a) => a.estadoPeriodo === "sin-periodo");

  const proximosTurnos = (turnos ?? []).filter(
    (t) => esTurnoFuturo(t.fecha, t.hora) && t.fecha <= limiteISO,
  );

  const resumen = finanzas?.ok ? finanzas.data : null;

  return (
    <InicioPanel
      nombre={admin.nombre}
      hoyISO={hoyISO}
      diasTurnos={DIAS_TURNOS}
      alumnos={alumnos && { vencenPronto, vencidos, sinPeriodo: sinPeriodo.length }}
      turnos={turnos && proximosTurnos}
      resumen={resumen}
      sugerencias={sugerencias}
      mensajes={mensajes}
    />
  );
}

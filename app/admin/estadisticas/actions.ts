"use server";

import { getAdminActual } from "@/lib/admin-auth";
import { obtenerEstadisticas } from "@/lib/estadisticas";

export async function obtenerEstadisticasAction() {
  if (!(await getAdminActual())) return null;
  return obtenerEstadisticas();
}

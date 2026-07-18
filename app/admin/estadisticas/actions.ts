"use server";

import { obtenerEstadisticas } from "@/lib/estadisticas";

export async function obtenerEstadisticasAction() {
  return obtenerEstadisticas();
}

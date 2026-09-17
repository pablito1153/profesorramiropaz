"use server";

import { createClient } from "@/lib/supabase/server";
import { listarHistorialImc, type MedicionImc } from "@/lib/nutricion-imc";

// Rangos humanos razonables: bastante amplios para no rechazar un caso real,
// pero suficientes para descartar tipeos (ej. "0", "-70", "7000").
const PESO_MIN = 20;
const PESO_MAX = 400;
const ALTURA_MIN = 90;
const ALTURA_MAX = 250;

export type RegistrarMedicionState =
  | { ok: true; medicion: MedicionImc }
  | { ok: false; error: string };

/**
 * Crea una medición nueva de peso/altura para el alumno logueado — tanto la
 * primera carga como una "actualización" pasan por acá. Nunca pisa una
 * medición anterior: siempre es un insert, así se conserva todo el
 * historial (ver la migración de `nutricion_mediciones_imc`, sin policy de
 * UPDATE). `alumno_id` sale de la sesión, nunca de un parámetro del
 * cliente; la validación de rango se repite acá server-side aunque el
 * formulario ya valide, porque nunca hay que confiar solo en el cliente.
 */
export async function registrarMedicionImcAction(
  pesoKg: number,
  alturaCm: number,
): Promise<RegistrarMedicionState> {
  if (!Number.isFinite(pesoKg) || pesoKg < PESO_MIN || pesoKg > PESO_MAX) {
    return { ok: false, error: `Ingresá un peso válido, entre ${PESO_MIN} y ${PESO_MAX} kg.` };
  }
  if (!Number.isFinite(alturaCm) || alturaCm < ALTURA_MIN || alturaCm > ALTURA_MAX) {
    return { ok: false, error: `Ingresá una altura válida, entre ${ALTURA_MIN} y ${ALTURA_MAX} cm.` };
  }

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  const { data, error } = await supabase
    .from("nutricion_mediciones_imc")
    .insert({ alumno_id: user.id, peso_kg: pesoKg, altura_cm: alturaCm })
    .select("id, peso_kg, altura_cm, fecha, created_at")
    .single();

  if (error || !data) return { ok: false, error: "No se pudo guardar la medición." };

  return {
    ok: true,
    medicion: {
      id: data.id,
      pesoKg: Number(data.peso_kg),
      alturaCm: Number(data.altura_cm),
      fecha: data.fecha,
      creadoEn: data.created_at,
    },
  };
}

export type HistorialImcState =
  | { ok: true; mediciones: MedicionImc[] }
  | { ok: false; error: string };

/** Trae todo el historial del alumno logueado — se llama recién al abrir "Ver historial", no en la carga inicial de Nutrición. */
export async function listarHistorialImcAction(): Promise<HistorialImcState> {
  try {
    return { ok: true, mediciones: await listarHistorialImc() };
  } catch {
    return { ok: false, error: "No pudimos cargar el historial. Probá de nuevo." };
  }
}

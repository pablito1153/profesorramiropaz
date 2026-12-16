"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import {
  crearDia,
  crearDias,
  crearSemana,
  duplicarRutinaDia,
  eliminarDia,
  eliminarSemanaEntera,
  guardarRutinaDia,
  listarAlumnos,
  listarDiasAlumno,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  listarSemanasAlumno,
  guardarMensajePrevioDia,
  moverDia,
  obtenerEjercicioPorId,
  obtenerRutinaAlumno,
  pegarSemana,
  reabrirDia,
  renombrarDia,
  type EjercicioCatalogo,
} from "@/lib/rutina-admin";
import { agregarMediaYoutube, crearEjercicio, extraerYoutubeId } from "@/lib/ejercicios-admin";
import { listarCategorias } from "@/lib/categorias-admin";
import { bloquesParaPlantilla, parsearBorrador, parsearConfigModalidad, parsearEjerciciosPlantilla } from "@/lib/borrador";
import { CONFIG_NORMAL, validarModalidad } from "@/lib/bloques-cronometrados";
import { crearPlantillaDesdeEjercicios, listarPlantillas, obtenerPlantillaPorId, type Plantilla } from "@/lib/plantillas-admin";
import {
  crearPlantillaDiaDesdeBloques,
  listarPlantillasDia,
  obtenerPlantillaDiaPorId,
  type PlantillaDia,
} from "@/lib/plantillas-dia-admin";
import type { BloquePlanificado } from "@/lib/rutinas";
import { normalizarMensajePrevio } from "@/lib/mensaje-previo";
import { MAX_DIAS_POR_SEMANA } from "@/lib/orden-dias";

export async function listarAlumnosAction() {
  if (!(await getAdminActual())) return [];
  return listarAlumnos();
}

export async function listarEjerciciosAction() {
  if (!(await getAdminActual())) return [];
  return listarEjercicios();
}

export async function listarEjerciciosRecientesAction() {
  if (!(await getAdminActual())) return [];
  return listarEjerciciosRecientes();
}

export async function listarEjerciciosMasUtilizadosAction() {
  if (!(await getAdminActual())) return [];
  return listarEjerciciosMasUtilizados();
}

export async function listarEjerciciosEntrenadosAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  if (!alumnoId) return [];
  return listarEjerciciosEntrenadosAlumno(alumnoId);
}

export async function obtenerRutinaAction(alumnoId: string) {
  if (!(await getAdminActual())) return {};
  return obtenerRutinaAlumno(alumnoId);
}

export async function listarCategoriasAction() {
  if (!(await getAdminActual())) return [];
  return listarCategorias();
}

export type CrearEjercicioRapidoState =
  | { ok: true; ejercicio: EjercicioCatalogo }
  | { ok: false; error: string }
  | undefined;

/**
 * Alta de un ejercicio sin salir del constructor. Hace lo mismo que el alta de
 * la planilla de ejercicios pero DEVUELVE el ejercicio creado: el constructor
 * lo necesita para meterlo en el catálogo que ya tiene en memoria y soltarlo en
 * el día que se está editando, sin recargar la página ni volver a bajar el
 * catálogo entero. Por eso no se reusa `crearEjercicioAction`, que devuelve
 * sólo `{ ok }` y tiene sus propios consumidores.
 */
export async function crearEjercicioRapidoAction(
  _state: CrearEjercicioRapidoState,
  formData: FormData,
): Promise<CrearEjercicioRapidoState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const categoriaId = String(formData.get("categoriaId") ?? "").trim();
  const youtubeUrl = String(formData.get("youtubeUrl") ?? "").trim();

  if (!nombre) return { ok: false, error: "Escribí un nombre." };
  if (youtubeUrl && !extraerYoutubeId(youtubeUrl)) {
    return { ok: false, error: "Ese link de YouTube no es válido." };
  }

  const creado = await crearEjercicio(nombre, categoriaId || null);
  if ("error" in creado) return { ok: false, error: creado.error };

  if (youtubeUrl) {
    const media = await agregarMediaYoutube(creado.id, youtubeUrl);
    // El ejercicio ya existe: no se aborta por el video, se avisa y listo.
    if ("error" in media) {
      return { ok: false, error: `El ejercicio se creó, pero no se pudo agregar el video: ${media.error}` };
    }
  }

  const ejercicio = await obtenerEjercicioPorId(creado.id);
  if (!ejercicio) return { ok: false, error: "El ejercicio se creó pero no se pudo leer de vuelta." };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true, ejercicio };
}

export async function listarPlantillasAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillas();
}

export async function listarPlantillasDiaAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillasDia();
}

export type GuardarRutinaDiaState =
  /** `guardadoEn`: hora del servidor al terminar de guardar (ver alumnos/[id]/guardados-recientes.ts). */
  | { ok: true; bloques: BloquePlanificado[]; guardadoEn: number }
  | { ok: false; error: string }
  | undefined;

/**
 * Única mutación del constructor de rutinas: recibe el borrador completo del
 * día y lo guarda de una. Todas las ediciones (agregar, mover, agrupar,
 * borrar, cambiar series/repeticiones) viajan juntas en esta sola petición.
 */
export async function guardarRutinaDiaAction(
  _state: GuardarRutinaDiaState,
  formData: FormData,
): Promise<GuardarRutinaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const diaId = String(formData.get("diaId") ?? "");
  const crudo = String(formData.get("borrador") ?? "");

  if (!alumnoId || !diaId) {
    return { ok: false, error: "Faltan datos." };
  }

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "El borrador llegó incompleto o mal formado." };

  const resultado = await guardarRutinaDia(alumnoId, diaId, bloques);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  // Sin `revalidatePath`: invalidar la página del alumno hacía que la
  // respuesta de cada guardado trajera la página entera de nuevo (las ~20
  // consultas de `page.tsx` y el catálogo completo, ~900 KB). El constructor
  // ya recibe acá lo guardado y `AlumnoDetalle` lo recuerda para el día.
  return { ok: true, bloques: resultado.bloques, guardadoEn: Date.now() };
}

export type DuplicarRutinaDiaState = { ok: true } | { ok: false; error: string } | undefined;

/**
 * Copia la rutina ya guardada de un día a otras semanas del mismo alumno,
 * creando un día nuevo en cada una (ver duplicarRutinaDia en
 * lib/rutina-admin.ts). El día de origen siempre se lee de la base, nunca
 * del borrador sin guardar del cliente.
 */
export async function duplicarRutinaDiaAction(
  alumnoId: string,
  diaIdOrigen: string,
  numerosSemanaDestino: number[],
): Promise<DuplicarRutinaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !diaIdOrigen) return { ok: false, error: "Faltan datos." };
  if (numerosSemanaDestino.some((n) => !Number.isInteger(n) || n < 1)) {
    return { ok: false, error: "Semana inválida." };
  }

  const resultado = await duplicarRutinaDia(alumnoId, diaIdOrigen, numerosSemanaDestino);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);

  return { ok: true };
}

/** Sin `periodoArchivadoId`, los días del período vigente; con él, los de ese período cerrado. */
export async function listarDiasAlumnoAction(alumnoId: string, periodoArchivadoId: string | null = null) {
  if (!(await getAdminActual())) return [];
  return listarDiasAlumno(alumnoId, periodoArchivadoId);
}

export async function listarSemanasAlumnoAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  return listarSemanasAlumno(alumnoId);
}

export type CrearSemanaState = { ok: true; numeroSemana: number } | { ok: false; error: string } | undefined;

export async function crearSemanaAction(alumnoId: string): Promise<CrearSemanaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId) return { ok: false, error: "Falta el alumno." };

  const resultado = await crearSemana(alumnoId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, numeroSemana: resultado.numeroSemana };
}

export type PegarSemanaState = { ok: true; numeroSemana: number } | { ok: false; error: string } | undefined;

/** Pega una semana copiada (de este alumno o de otro) en una semana vacía, o en una nueva con `numeroSemanaDestino` null. */
export async function pegarSemanaAction(
  alumnoOrigenId: string,
  diaIdsOrigen: string[],
  alumnoDestinoId: string,
  numeroSemanaDestino: number | null,
): Promise<PegarSemanaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoOrigenId || !alumnoDestinoId) return { ok: false, error: "Faltan datos." };
  if (!Array.isArray(diaIdsOrigen) || diaIdsOrigen.some((d) => typeof d !== "string" || !d)) {
    return { ok: false, error: "La semana copiada no es válida." };
  }
  if (numeroSemanaDestino !== null && (!Number.isInteger(numeroSemanaDestino) || numeroSemanaDestino < 1)) {
    return { ok: false, error: "Semana inválida." };
  }

  const resultado = await pegarSemana({ alumnoOrigenId, diaIdsOrigen, alumnoDestinoId, numeroSemanaDestino });
  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoDestinoId}`);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true, numeroSemana: resultado.numeroSemana };
}

export async function eliminarSemanaAction(alumnoId: string, numeroSemana: number): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  if (!alumnoId || !Number.isInteger(numeroSemana) || numeroSemana < 1) {
    return { ok: false, error: "Datos inválidos." };
  }

  // Borra la semana con lo que tenga adentro y corre las siguientes (ver lib).
  const resultado = await eliminarSemanaEntera(alumnoId, numeroSemana);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export type CrearDiaState = { ok: true; id: string } | { ok: false; error: string } | undefined;

export async function crearDiaAction(
  alumnoId: string,
  numeroSemana: number,
  numeroDia: number | null,
): Promise<CrearDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !Number.isInteger(numeroSemana) || numeroSemana < 1) {
    return { ok: false, error: "Datos inválidos." };
  }

  const resultado = await crearDia(alumnoId, numeroSemana, numeroDia, null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, id: resultado.id };
}

export type CrearDiasState = { ok: true; ids: string[] } | { ok: false; error: string } | undefined;

/** "¿Cuántos días?": crea `cantidad` días seguidos al final de la semana, todos o ninguno. */
export async function crearDiasAction(
  alumnoId: string,
  numeroSemana: number,
  cantidad: number,
): Promise<CrearDiasState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !Number.isInteger(numeroSemana) || numeroSemana < 1) {
    return { ok: false, error: "Datos inválidos." };
  }
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_DIAS_POR_SEMANA) {
    return { ok: false, error: "Cantidad de días inválida." };
  }

  const resultado = await crearDias(alumnoId, numeroSemana, cantidad);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, ids: resultado.ids };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function renombrarDiaAction(alumnoId: string, diaId: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await renombrarDia(alumnoId, diaId, nombre.trim() || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

/** Mensaje previo del día ("Antes de empezar"): vacío lo borra, más de 1000 caracteres se rechaza. */
export async function guardarMensajePrevioDiaAction(
  alumnoId: string,
  diaId: string,
  texto: string,
): Promise<{ ok: true; valor: string | null } | { ok: false; error: string }> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !diaId) return { ok: false, error: "Faltan datos." };

  const normalizado = normalizarMensajePrevio(String(texto ?? ""));
  if (!normalizado.ok) return { ok: false, error: normalizado.error };

  const resultado = await guardarMensajePrevioDia(alumnoId, diaId, normalizado.valor);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, valor: normalizado.valor };
}

export async function reabrirDiaAction(alumnoId: string, diaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await reabrirDia(alumnoId, diaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

/**
 * Reubica un día arrastrado en el selector. `posicionDestino` es base 0
 * dentro de la semana destino, tal como lo calcula el arrastre en pantalla.
 */
export async function moverDiaAction(
  alumnoId: string,
  diaId: string,
  semanaDestino: number,
  posicionDestino: number,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !diaId) return { ok: false, error: "Datos inválidos." };
  if (!Number.isInteger(semanaDestino) || semanaDestino < 1) return { ok: false, error: "Datos inválidos." };
  if (!Number.isInteger(posicionDestino) || posicionDestino < 0) return { ok: false, error: "Datos inválidos." };

  const resultado = await moverDia(alumnoId, diaId, semanaDestino, posicionDestino);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export async function eliminarDiaAction(alumnoId: string, diaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarDia(alumnoId, diaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export type CrearPlantillaDesdeBloqueState =
  | { ok: true; plantilla: Plantilla }
  | { ok: false; error: string }
  | undefined;

/**
 * Guarda un bloque del constructor como plantilla nueva y reutilizable.
 * Cierra el otro sentido del flujo: "aplicarPlantilla" ya vuelca una
 * plantilla en el borrador, esto hace el camino inverso.
 */
export async function crearPlantillaDesdeBloqueAction(
  _state: CrearPlantillaDesdeBloqueState,
  formData: FormData,
): Promise<CrearPlantillaDesdeBloqueState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const crudo = String(formData.get("ejercicios") ?? "");

  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const ejercicios = parsearEjerciciosPlantilla(crudo);
  if (!ejercicios) return { ok: false, error: "El bloque llegó incompleto o mal formado." };

  // La modalidad viaja aparte (un cliente viejo no la manda: queda "normal").
  let config = CONFIG_NORMAL;
  const crudoModalidad = formData.get("modalidad");
  if (typeof crudoModalidad === "string" && crudoModalidad) {
    let datosModalidad: unknown;
    try {
      datosModalidad = JSON.parse(crudoModalidad);
    } catch {
      return { ok: false, error: "El bloque llegó incompleto o mal formado." };
    }
    const parseada =
      typeof datosModalidad === "object" && datosModalidad !== null
        ? parsearConfigModalidad(datosModalidad as Record<string, unknown>)
        : null;
    if (!parseada) return { ok: false, error: "El bloque llegó incompleto o mal formado." };
    config = parseada;
  }
  const errorModalidad = validarModalidad(config, ejercicios);
  if (errorModalidad) return { ok: false, error: errorModalidad };

  const resultado = await crearPlantillaDesdeEjercicios(nombre, ejercicios, config);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  const plantilla = await obtenerPlantillaPorId(resultado.id);
  if (!plantilla) return { ok: false, error: "La plantilla se creó pero no se pudo volver a leer." };

  revalidatePath("/admin/entrenamientos/plantillas");

  return { ok: true, plantilla };
}

export type CrearPlantillaDiaState =
  | { ok: true; plantilla: PlantillaDia }
  | { ok: false; error: string }
  | undefined;

/**
 * Guarda el día completo del constructor (todos sus bloques, con nombre,
 * ejercicios y sus observaciones) como plantilla de día reutilizable. Reusa
 * el mismo parser que el guardado normal del día (`parsearBorrador`): la
 * forma que viaja es idéntica, acá sólo se ignora `id` porque una plantilla
 * no referencia filas concretas de `rutina_ejercicios`.
 */
export async function crearPlantillaDiaDesdeDiaAction(
  _state: CrearPlantillaDiaState,
  formData: FormData,
): Promise<CrearPlantillaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const crudo = String(formData.get("borrador") ?? "");

  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "El día llegó incompleto o mal formado." };

  for (const bloque of bloques) {
    const errorModalidad = validarModalidad(bloque, bloque.ejercicios);
    if (errorModalidad) return { ok: false, error: errorModalidad };
  }

  const resultado = await crearPlantillaDiaDesdeBloques(nombre, bloquesParaPlantilla(bloques));
  if ("error" in resultado) return { ok: false, error: resultado.error };

  const plantilla = await obtenerPlantillaDiaPorId(resultado.id);
  if (!plantilla) return { ok: false, error: "La plantilla se creó pero no se pudo volver a leer." };

  revalidatePath("/admin/entrenamientos/plantillas");

  return { ok: true, plantilla };
}

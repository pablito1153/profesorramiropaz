/**
 * Actividad física que el alumno hace por fuera de las rutinas del profe.
 * Catálogo, validación del formulario y formato; sin nada de servidor, para
 * usarlo desde la hoja de registro, las acciones y el panel del profe.
 */

export type ActividadExtra = {
  id: string;
  fecha: string;
  tipo: string;
  nombre: string | null;
  duracionMinutos: number;
  intensidad: number;
  notas: string | null;
};

export type DatosActividad = Omit<ActividadExtra, "id">;

/** Sumar una actividad es agregar una línea acá (la base sólo pide un código válido). Los íconos viven en la hoja. */
export const TIPOS_ACTIVIDAD: { codigo: string; etiqueta: string }[] = [
  { codigo: "rugby", etiqueta: "Rugby" },
  { codigo: "padel", etiqueta: "Pádel" },
  { codigo: "futbol", etiqueta: "Fútbol" },
  { codigo: "running", etiqueta: "Running" },
  { codigo: "ciclismo", etiqueta: "Ciclismo" },
  { codigo: "natacion", etiqueta: "Natación" },
  { codigo: "caminata", etiqueta: "Caminata" },
  { codigo: "gimnasio", etiqueta: "Gimnasio / libre" },
  { codigo: "otro", etiqueta: "Otro" },
];

/** Percepción del alumno, no una medición. `rpe` es la carita de `CaraRpe` que la acompaña. */
export const INTENSIDADES = [
  { valor: 1, etiqueta: "Suave", rpe: 2 },
  { valor: 2, etiqueta: "Moderada", rpe: 5 },
  { valor: 3, etiqueta: "Alta", rpe: 7 },
  { valor: 4, etiqueta: "Muy alta", rpe: 9 },
] as const;

export const DURACIONES_RAPIDAS = [30, 45, 60, 90, 120];
export const DURACION_POR_DEFECTO = 60;
export const INTENSIDAD_POR_DEFECTO = 2;
export const MAX_NOMBRE_ACTIVIDAD = 60;
export const MAX_NOTAS_ACTIVIDAD = 280;
/** Hasta cuántos días atrás se puede cargar algo que el alumno se olvidó de registrar. */
export const MAX_DIAS_ATRAS_ACTIVIDAD = 365;

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

/** "YYYY-MM-DD" que exista de verdad (2026-02-30 no), leído como día calendario. */
function fechaValida(fecha: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  return d.getFullYear() === anio && d.getMonth() === mes - 1 && d.getDate() === dia ? d : null;
}

/** Valida lo que manda la hoja. `hoyISO` es el día de hoy en Argentina (lo pasa el servidor). */
export function leerActividadFormulario(
  formData: FormData,
  hoyISO: string,
): { ok: true; datos: DatosActividad } | { ok: false; error: string } {
  const tipo = texto(formData, "tipo");
  if (!TIPOS_ACTIVIDAD.some((t) => t.codigo === tipo)) return { ok: false, error: "Elegí una actividad." };

  let nombre: string | null = null;
  if (tipo === "otro") {
    const nombreCrudo = texto(formData, "nombre");
    if (!nombreCrudo) return { ok: false, error: "Contanos qué actividad hiciste." };
    if (nombreCrudo.length > MAX_NOMBRE_ACTIVIDAD) {
      return { ok: false, error: `El nombre puede tener hasta ${MAX_NOMBRE_ACTIVIDAD} letras.` };
    }
    nombre = nombreCrudo;
  }

  const fecha = texto(formData, "fecha");
  const dia = fechaValida(fecha);
  const hoy = fechaValida(hoyISO);
  if (!dia || !hoy) return { ok: false, error: "Elegí una fecha válida." };
  if (fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  const diasAtras = Math.round((hoy.getTime() - dia.getTime()) / 86_400_000);
  if (diasAtras > MAX_DIAS_ATRAS_ACTIVIDAD) return { ok: false, error: "Elegí una fecha del último año." };

  const duracionTexto = texto(formData, "duracion");
  const duracion = /^\d+$/.test(duracionTexto) ? Number(duracionTexto) : NaN;
  if (!Number.isInteger(duracion) || duracion < 1 || duracion > 1440) {
    return { ok: false, error: "Elegí cuánto duró (entre 1 minuto y 24 horas)." };
  }

  const intensidad = Number(texto(formData, "intensidad"));
  if (!INTENSIDADES.some((i) => i.valor === intensidad)) return { ok: false, error: "Elegí qué tan intensa fue." };

  const notas = texto(formData, "notas");
  if (notas.length > MAX_NOTAS_ACTIVIDAD) {
    return { ok: false, error: `La nota puede tener hasta ${MAX_NOTAS_ACTIVIDAD} caracteres.` };
  }

  return {
    ok: true,
    datos: { fecha, tipo, nombre, duracionMinutos: duracion, intensidad, notas: notas || null },
  };
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30 min". */
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** Nombre para mostrar: el de "Otro", el del catálogo, o el guardado si el código ya no está en el catálogo. */
export function nombreActividad(tipo: string, nombre: string | null): string {
  if (tipo === "otro") return nombre ?? "Otra actividad";
  return TIPOS_ACTIVIDAD.find((t) => t.codigo === tipo)?.etiqueta ?? nombre ?? "Actividad";
}

export function etiquetaIntensidad(valor: number): string {
  return INTENSIDADES.find((i) => i.valor === valor)?.etiqueta ?? "";
}

/** Cómo se nombra una rutina completada: el nombre del día si el profe le puso uno, si no semana y día. */
export function etiquetaSesion(dia: { numeroSemana: number; numeroDia: number; nombre: string | null } | null): string {
  if (!dia) return "Rutina";
  return dia.nombre?.trim() || `Semana ${dia.numeroSemana} · Día ${dia.numeroDia}`;
}

/**
 * Duración "Otra" de la hoja: horas (0–24) y minutos (0–59) enteros, vacío
 * cuenta como cero. Cualquier otra cosa (negativos, decimales, 60 minutos)
 * devuelve null para no guardar un número distinto al que el alumno escribió.
 */
export function minutosPersonalizados(horas: string, minutos: string): number | null {
  const entero = (valor: string, maximo: number) => {
    const limpio = valor.trim();
    if (limpio === "") return 0;
    if (!/^\d+$/.test(limpio)) return null;
    const n = Number(limpio);
    return n <= maximo ? n : null;
  };
  const h = entero(horas, 24);
  const m = entero(minutos, 59);
  return h === null || m === null ? null : h * 60 + m;
}

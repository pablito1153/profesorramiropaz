/**
 * Fotos de progreso (Historial): lógica pura, sin `server-only`, compartida
 * por la acción que sube, la pantalla del alumno y la ficha del admin.
 */

export type Pose = "frente" | "perfil" | "espalda";

/** En el orden en que se sacan y se muestran. Los valores son los mismos que acepta el CHECK de `progreso_fotos.pose`. */
export const POSES: { pose: Pose; etiqueta: string }[] = [
  { pose: "frente", etiqueta: "Frente" },
  { pose: "perfil", etiqueta: "Perfil" },
  { pose: "espalda", etiqueta: "Espalda" },
];

export type FotoProgreso = {
  id: string;
  /** "YYYY-MM-DD". */
  fecha: string;
  pose: Pose;
  /** URL firmada de 1 hora; null si no se pudo firmar. */
  url: string | null;
};

/** Las fotos de un alumno en un día. */
export type TomaProgreso = {
  fecha: string;
  fotos: Partial<Record<Pose, FotoProgreso>>;
};

export function esPose(valor: unknown): valor is Pose {
  return POSES.some((item) => item.pose === valor);
}

/** Agrupa por fecha, de la toma más reciente a la más vieja. */
export function agruparTomas(fotos: FotoProgreso[]): TomaProgreso[] {
  const porFecha = new Map<string, TomaProgreso>();
  for (const foto of fotos) {
    const toma = porFecha.get(foto.fecha) ?? { fecha: foto.fecha, fotos: {} };
    toma.fotos[foto.pose] = foto;
    porFecha.set(foto.fecha, toma);
  }
  return [...porFecha.values()].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/**
 * null si `fecha` sirve para una toma: "YYYY-MM-DD", un día que existe, y
 * no posterior a `hoy` (también "YYYY-MM-DD", el de Argentina). Se valida
 * en el servidor aunque el input de la UI ya no deje elegir el futuro.
 */
export function validarFechaToma(fecha: string, hoy: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return "La fecha no es válida.";
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const real = new Date(Date.UTC(anio, mes - 1, dia));
  if (real.getUTCFullYear() !== anio || real.getUTCMonth() !== mes - 1 || real.getUTCDate() !== dia) {
    return "La fecha no es válida.";
  }
  if (fecha > hoy) return "La fecha no puede ser posterior a hoy.";
  return null;
}

/** Firma binaria de WebP ("RIFF" + 4 bytes de tamaño + "WEBP"): el MIME que manda el navegador no es confiable. */
export function esWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const texto = (desde: number, hasta: number) => String.fromCharCode(...bytes.slice(desde, hasta));
  return texto(0, 4) === "RIFF" && texto(8, 12) === "WEBP";
}

/** Firma binaria de JPEG: empieza con FF D8 FF. */
export function esJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** Los formatos que aceptamos para una foto de progreso, según su firma binaria (o null si no es ninguno). */
export function formatoFoto(bytes: Uint8Array): "webp" | "jpeg" | null {
  if (esWebp(bytes)) return "webp";
  if (esJpeg(bytes)) return "jpeg";
  return null;
}

/** "1 de septiembre de 2026". Se parsea a mano para no correrse un día por el huso horario. */
export function fechaTomaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
}

/** "01/09/2026": para los selectores del comparador, donde la fecha larga no entra en media columna. */
export function fechaTomaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-");
  return `${dia}/${mes}/${anio}`;
}

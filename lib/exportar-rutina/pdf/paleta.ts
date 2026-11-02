import type { Estilo } from "../tipos";

/**
 * Identidad de Rami pensada para PAPEL: fondo blanco, tinta negra y el rojo de
 * marca sólo como detalle (DESIGN.md manda el rojo; la app es oscura, el papel no).
 */
export const CRIMSON = "#c91725";
export const TINTA = "#111111";
export const TINTA_SUAVE = "#3a3a3a";
export const GRIS = "#6b6b6b"; // sólo encabezado y pie, nunca contenido de lectura
export const FILETE = "#cfcfcf";

/** `colorDeBloque` sirve a la app oscura (Movilidad casi blanco, Recovery sin color): acá, tonos que se ven sobre blanco. */
const COLORES_BLOQUE_PAPEL: Record<string, string> = {
  movilidad: "#6b7280",
  "activación": "#2563eb",
  "bloque 1": "#7e22ce",
  "bloque 2": "#c2410c",
  "bloque 3": "#0369a1",
  "bloque 4": "#15803d",
  "bloque 5": "#a16207",
  "recovery o elongación": "#6b7280",
  fuerza: CRIMSON,
  potencia: "#c2410c",
  "aeróbico": "#be185d",
};

export function colorBloquePapel(nombre: string): string {
  return COLORES_BLOQUE_PAPEL[nombre.trim().toLowerCase()] ?? "#4b5563";
}

export type Tema = {
  estilo: Estilo;
  margen: number;
  /** Tamaños en puntos. */
  base: number;
  nombre: number;
  prescripcion: number;
  prescripcionLarga: number;
  nota: number;
  etiqueta: number;
  anchoEtiqueta: number;
  tituloDia: number;
  tituloBloque: number;
  eyebrow: number;
  chip: number;
  casillero: { ancho: number; alto: number; texto: number };
  padTarjeta: number;
  gapBloque: number;
  foto: { ancho: number | string; alto: number };
  qr: number;
  qrLeyenda: number;
  lineaNota: number;
};

const PROFESIONAL: Tema = {
  estilo: "profesional",
  margen: 46,
  base: 10,
  nombre: 13,
  prescripcion: 13,
  prescripcionLarga: 9.5,
  nota: 9.5,
  etiqueta: 24,
  anchoEtiqueta: 34,
  tituloDia: 34,
  tituloBloque: 19,
  eyebrow: 8.5,
  chip: 8,
  casillero: { ancho: 44, alto: 19, texto: 7.5 },
  padTarjeta: 9,
  gapBloque: 16,
  foto: { ancho: 88, alto: 88 },
  qr: 56,
  qrLeyenda: 7,
  lineaNota: 17,
};

const LECTURA_FACIL: Tema = {
  estilo: "lectura-facil",
  margen: 44,
  base: 14,
  nombre: 20,
  prescripcion: 22,
  prescripcionLarga: 14,
  nota: 13,
  etiqueta: 40,
  anchoEtiqueta: 56,
  tituloDia: 46,
  tituloBloque: 27,
  eyebrow: 12,
  chip: 12,
  casillero: { ancho: 74, alto: 30, texto: 12 },
  padTarjeta: 16,
  gapBloque: 24,
  foto: { ancho: "100%", alto: 175 },
  qr: 84,
  qrLeyenda: 12,
  lineaNota: 28,
};

export function temaDe(estilo: Estilo): Tema {
  return estilo === "lectura-facil" ? LECTURA_FACIL : PROFESIONAL;
}

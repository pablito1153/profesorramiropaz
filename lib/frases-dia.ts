import { numeroDeFecha, porTandas } from "./por-tandas";

/**
 * El título de un día al que el profe no le puso nombre. Se ven también en días
 * ya hechos y en los que faltan, así que ninguna dice "hoy"; van en letra enorme,
 * así que son cortas y sin palabras largas.
 */
export const FRASES_DIA = [
  "Vamos con todo",
  "Paso a paso",
  "A moverse",
  "Manos a la obra",
  "Dale que va",
  "Cada día cuenta",
  "Un paso más",
  "Acá se entrena",
  "Siempre adelante",
  "Sumá y seguí",
  "Con ganas",
  "A tu ritmo",
  "Paso firme",
  "Arriba el ánimo",
  "Vos podés",
  "Ponele onda",
  "A pura energía",
  "Buen entreno",
  "Pura constancia",
  "Que no decaiga",
] as const;

const SEMILLA = 7000;

/** Una frase al azar que cambia cada día y es distinta en cada entrenamiento (`orden`: ver `ordenDelDia`). */
export function fraseDelDia(fechaISO: string, orden = 0): string {
  return porTandas(FRASES_DIA, numeroDeFecha(fechaISO) + orden, SEMILLA);
}

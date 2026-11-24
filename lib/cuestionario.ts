/**
 * Reglas del cuestionario inicial del alumno, compartidas por el formulario
 * (que avisa paso por paso) y el server action (que es el que decide). Así
 * los dos no pueden discrepar sobre qué es una respuesta válida.
 */
import { componerFechaNacimiento } from "./fecha";
import { ALTURA_MAX, ALTURA_MIN, PESO_MAX, PESO_MIN } from "./imc";
import { leerDecimal } from "./numero";

export const LIMITACIONES = ["ninguna", "rigidez", "articular", "fatiga"] as const;
export const NIVELES = ["principiante", "intermedio", "avanzado", "retomando"] as const;
export const DIAS_ACTUAL = ["uno_dos", "tres_cuatro", "cinco_mas", "no_entrena"] as const;

export type LimitacionFisica = (typeof LIMITACIONES)[number];
export type NivelEntrenamiento = (typeof NIVELES)[number];
export type DiasEntrenamientoActual = (typeof DIAS_ACTUAL)[number];

/** Cada pregunta que puede tener un error (las opcionales no aparecen). */
export type CampoCuestionario =
  | "nacimiento"
  | "peso"
  | "altura"
  | "condicionMedica"
  | "condicionMedicaDetalle"
  | "lesion"
  | "lesionDetalle"
  | "limitaciones"
  | "nivelEntrenamiento"
  | "diasEntrenamientoActual"
  | "estadoFisico"
  | "calidadSueno"
  | "nivelEnergia"
  | "objetivos"
  | "diasDeseados"
  | "horasDeseadas";

export type ErroresCuestionario = Partial<Record<CampoCuestionario, string>>;

/** Los 4 pasos, en orden, con las preguntas que valida cada uno. */
export const PASOS: { eyebrow: string; titulo: string; bajada: string; campos: CampoCuestionario[] }[] = [
  {
    eyebrow: "Vos",
    titulo: "Sobre vos",
    bajada: "Lo básico para arrancar.",
    campos: ["nacimiento", "peso", "altura"],
  },
  {
    eyebrow: "Salud",
    titulo: "Tu salud",
    bajada: "Así el profe arma el plan teniéndolo en cuenta.",
    campos: ["condicionMedica", "condicionMedicaDetalle", "lesion", "lesionDetalle", "limitaciones"],
  },
  {
    eyebrow: "Entrenamiento",
    titulo: "Cómo entrenás",
    bajada: "Cómo venís hoy, sin vueltas.",
    campos: ["nivelEntrenamiento", "diasEntrenamientoActual", "estadoFisico", "calidadSueno", "nivelEnergia"],
  },
  {
    eyebrow: "Objetivos",
    titulo: "Qué buscás",
    bajada: "Lo que querés lograr y el tiempo que tenés.",
    campos: ["objetivos", "diasDeseados", "horasDeseadas"],
  },
];

/** Índice (0-3) del paso donde vive una pregunta. */
export function pasoDeCampo(campo: CampoCuestionario): number {
  const indice = PASOS.findIndex((p) => p.campos.includes(campo));
  return indice === -1 ? 0 : indice;
}

/**
 * Lo que el alumno cargó, tal como viene del formulario: los números todavía
 * como texto (se tipean), las escalas null mientras no se toquen.
 */
export type RespuestasCuestionario = {
  nacimientoDia: string;
  nacimientoMes: string;
  nacimientoAnio: string;
  peso: string;
  altura: string;
  condicionMedica: boolean | null;
  condicionMedicaDetalle: string;
  lesion: boolean | null;
  lesionDetalle: string;
  limitaciones: string[];
  limitacionFisicaOtro: string;
  nivelEntrenamiento: string;
  diasEntrenamientoActual: string;
  estadoFisico: number | null;
  calidadSueno: number | null;
  nivelEnergia: number | null;
  objetivos: string;
  diasDeseados: string;
  horasDeseadas: string;
  comentariosAdicionales: string;
};

/** Lo mismo, ya validado y listo para guardar. */
export type CuestionarioValido = {
  fechaNacimiento: string;
  peso: number;
  altura: number;
  condicionMedica: boolean;
  condicionMedicaDetalle: string | null;
  lesion: boolean;
  lesionDetalle: string | null;
  limitaciones: LimitacionFisica[];
  limitacionFisicaOtro: string | null;
  nivelEntrenamiento: NivelEntrenamiento;
  diasEntrenamientoActual: DiasEntrenamientoActual;
  estadoFisico: number;
  calidadSueno: number;
  nivelEnergia: number;
  objetivos: string;
  diasDeseados: number;
  horasDeseadas: number;
  comentariosAdicionales: string | null;
};

/**
 * La altura en centímetros. Un valor menor a 3 sólo puede ser metros
 * ("1,75"): nadie mide 3 cm, así que se convierte en vez de rechazarlo.
 */
export function alturaEnCm(altura: number): number {
  return altura > 0 && altura < 3 ? Math.round(altura * 100) : altura;
}

/**
 * Marca o desmarca una limitación. "Ninguna" va sola: elegirla saca las
 * demás, y elegir cualquier otra saca "Ninguna". El orden es siempre el de
 * `LIMITACIONES`, así la primera de la lista es estable.
 */
export function alternarLimitacion(actuales: string[], valor: LimitacionFisica): LimitacionFisica[] {
  const validas = actuales.filter((v): v is LimitacionFisica => (LIMITACIONES as readonly string[]).includes(v));
  if (validas.includes(valor)) return validas.filter((v) => v !== valor);
  if (valor === "ninguna") return ["ninguna"];
  const nuevas = new Set<LimitacionFisica>([...validas.filter((v) => v !== "ninguna"), valor]);
  return LIMITACIONES.filter((v) => nuevas.has(v));
}

function escalaValida(valor: number | null): valor is number {
  return valor !== null && Number.isInteger(valor) && valor >= 1 && valor <= 10;
}

function esDe<T extends string>(lista: readonly T[], valor: string): valor is T {
  return (lista as readonly string[]).includes(valor);
}

/**
 * Valida todas las respuestas. Los errores vienen en el orden de las
 * preguntas, así el primero es el que hay que mostrar primero.
 */
export function validarCuestionario(
  r: RespuestasCuestionario,
): { ok: true; datos: CuestionarioValido } | { ok: false; errores: ErroresCuestionario } {
  const errores: ErroresCuestionario = {};

  const fechaNacimiento = componerFechaNacimiento(r.nacimientoDia, r.nacimientoMes, r.nacimientoAnio);
  if (!r.nacimientoDia || !r.nacimientoMes || !r.nacimientoAnio) {
    errores.nacimiento = "Completá tu fecha de nacimiento.";
  } else if (!fechaNacimiento) {
    errores.nacimiento = "Esa fecha no existe. Revisá el día, el mes y el año.";
  }

  const peso = leerDecimal(r.peso);
  if (peso === null) errores.peso = "Falta tu peso.";
  else if (!Number.isFinite(peso) || peso < PESO_MIN || peso > PESO_MAX) {
    errores.peso = `Revisá el peso: tiene que estar entre ${PESO_MIN} y ${PESO_MAX} kg.`;
  }

  const alturaLeida = leerDecimal(r.altura);
  const altura = alturaLeida === null || !Number.isFinite(alturaLeida) ? alturaLeida : alturaEnCm(alturaLeida);
  if (altura === null) errores.altura = "Falta tu altura.";
  else if (!Number.isFinite(altura) || altura < ALTURA_MIN || altura > ALTURA_MAX) {
    errores.altura = `Revisá la altura: va en centímetros, entre ${ALTURA_MIN} y ${ALTURA_MAX}.`;
  }

  const condicionDetalle = r.condicionMedicaDetalle.trim();
  if (r.condicionMedica === null) errores.condicionMedica = "Elegí Sí o No.";
  else if (r.condicionMedica && !condicionDetalle) errores.condicionMedicaDetalle = "Contanos cuál es.";

  const lesionDetalle = r.lesionDetalle.trim();
  if (r.lesion === null) errores.lesion = "Elegí Sí o No.";
  else if (r.lesion && !lesionDetalle) errores.lesionDetalle = "Contanos cuál fue y hace cuánto.";

  const limitaciones = r.limitaciones.filter((v): v is LimitacionFisica => esDe(LIMITACIONES, v));
  if (limitaciones.length === 0 || limitaciones.length !== r.limitaciones.length) {
    errores.limitaciones = 'Elegí al menos una opción (o "Ninguna").';
  } else if (limitaciones.includes("ninguna") && limitaciones.length > 1) {
    errores.limitaciones = '"Ninguna" no va junto con otra opción.';
  }

  if (!esDe(NIVELES, r.nivelEntrenamiento)) errores.nivelEntrenamiento = "Elegí tu nivel.";
  if (!esDe(DIAS_ACTUAL, r.diasEntrenamientoActual)) {
    errores.diasEntrenamientoActual = "Elegí cuántos días entrenás hoy.";
  }
  if (!escalaValida(r.estadoFisico)) errores.estadoFisico = "Tocá un número del 1 al 10.";
  if (!escalaValida(r.calidadSueno)) errores.calidadSueno = "Tocá un número del 1 al 10.";
  if (!escalaValida(r.nivelEnergia)) errores.nivelEnergia = "Tocá un número del 1 al 10.";

  const objetivos = r.objetivos.trim();
  if (!objetivos) errores.objetivos = "Contanos qué buscás.";

  const diasDeseados = Number(r.diasDeseados);
  if (!r.diasDeseados || !Number.isInteger(diasDeseados) || diasDeseados < 1 || diasDeseados > 7) {
    errores.diasDeseados = "Elegí cuántos días por semana.";
  }

  const horasDeseadas = leerDecimal(r.horasDeseadas);
  if (horasDeseadas === null) errores.horasDeseadas = "Contanos cuántas horas por semana.";
  else if (!Number.isFinite(horasDeseadas) || horasDeseadas <= 0 || horasDeseadas > 20) {
    errores.horasDeseadas = "Tienen que ser más de 0 y hasta 20 horas por semana.";
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };

  return {
    ok: true,
    datos: {
      fechaNacimiento: fechaNacimiento!,
      peso: peso!,
      altura: altura!,
      condicionMedica: r.condicionMedica!,
      condicionMedicaDetalle: r.condicionMedica ? condicionDetalle : null,
      lesion: r.lesion!,
      lesionDetalle: r.lesion ? lesionDetalle : null,
      limitaciones: LIMITACIONES.filter((v) => limitaciones.includes(v)),
      limitacionFisicaOtro: r.limitacionFisicaOtro.trim() || null,
      nivelEntrenamiento: r.nivelEntrenamiento as NivelEntrenamiento,
      diasEntrenamientoActual: r.diasEntrenamientoActual as DiasEntrenamientoActual,
      estadoFisico: r.estadoFisico!,
      calidadSueno: r.calidadSueno!,
      nivelEnergia: r.nivelEnergia!,
      objetivos,
      diasDeseados,
      horasDeseadas: horasDeseadas!,
      comentariosAdicionales: r.comentariosAdicionales.trim() || null,
    },
  };
}

/** Los errores de un solo paso (lo que revisa "Siguiente"). */
export function erroresDelPaso(errores: ErroresCuestionario, paso: number): ErroresCuestionario {
  const campos = PASOS[paso]?.campos ?? [];
  return Object.fromEntries(Object.entries(errores).filter(([c]) => campos.includes(c as CampoCuestionario)));
}

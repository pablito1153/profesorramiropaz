import { agruparEnCorridas } from "./agrupamiento";
import { leerFicha, type Ficha } from "./fichas";
import {
  aSegundos,
  formatearTiempo,
  parsearRepeticiones,
  type TipoMedida,
  type UnidadTiempo,
} from "./repeticiones";

/**
 * Modalidades de bloque: cómo se ejecuta un bloque de la rutina. "normal" es
 * el bloque de siempre (series, repeticiones y cargas); AMRAP y EMOM son
 * bloques cronometrados que el alumno hace con un reloj en pantalla.
 *
 * La modalidad es un atributo del bloque (`rutina_bloques.modalidad`), no un
 * sistema aparte: los ejercicios siguen siendo `rutina_ejercicios` de la
 * biblioteca de siempre, y el resultado se guarda en la misma sesión del día
 * (`sesion_bloques`). Para sumar una modalidad nueva (For Time, Tabata,
 * intervalos) se agrega el valor acá y en el check de la base, más los
 * parámetros propios que le falten (ver el spec
 * `docs/superpowers/specs/2026-09-24-bloques-amrap-emom-design.md`).
 *
 * Módulo puro (sin React ni Supabase): lo usan el constructor del admin, la
 * pantalla del alumno y la acción que guarda la sesión, y es lo que tiene tests.
 */

export const MODALIDADES = ["normal", "amrap", "emom"] as const;
export type Modalidad = (typeof MODALIDADES)[number];
export type ModalidadCronometrada = Exclude<Modalidad, "normal">;

export const ETIQUETA_MODALIDAD: Record<Modalidad, string> = { normal: "Normal", amrap: "AMRAP", emom: "EMOM" };

export function esModalidad(valor: unknown): valor is Modalidad {
  return typeof valor === "string" && (MODALIDADES as readonly string[]).includes(valor);
}

export function esCronometrada(modalidad: Modalidad): modalidad is ModalidadCronometrada {
  return modalidad !== "normal";
}

/** EMOM: cada intervalo dura un minuto. Si algún día hace falta E2MOM, esto pasa a ser un parámetro del bloque. */
export const SEGUNDOS_POR_INTERVALO_EMOM = 60;

export const AMRAP_MINUTOS_MIN = 1;
export const AMRAP_MINUTOS_MAX = 90;
export const AMRAP_MINUTOS_POR_DEFECTO = 12;
export const EMOM_VUELTAS_MIN = 1;
export const EMOM_VUELTAS_MAX = 60;
export const EMOM_VUELTAS_POR_DEFECTO = 4;
/** Tope de cualquier bloque cronometrado: coincide con el check de la base. */
export const DURACION_MAXIMA_SEGUNDOS = 90 * 60;

/** La parte de un bloque que define su modalidad. `normal` lleva las dos en null. */
export type ConfigModalidad = {
  modalidad: Modalidad;
  /** AMRAP: duración total. */
  duracionSegundos: number | null;
  /** EMOM: cuántas veces se repite el ciclo. */
  vueltas: number | null;
};

export const CONFIG_NORMAL: ConfigModalidad = { modalidad: "normal", duracionSegundos: null, vueltas: null };

type ConGrupo = { agrupadoConAnterior: boolean };

/**
 * EMOM: minutos del ciclo. Cada ejercicio es un minuto, en orden; dos o más
 * ejercicios "agrupados" (el mismo flag que arma las biseries) comparten
 * minuto. Por eso el ciclo es la cantidad de corridas, no de ejercicios.
 */
export function minutosDelCiclo(ejercicios: ConGrupo[]): number {
  return agruparEnCorridas(ejercicios).length;
}

/** Duración total del bloque en segundos, o null si es un bloque normal. */
export function duracionTotalSegundos(config: ConfigModalidad, ejercicios: ConGrupo[]): number | null {
  if (config.modalidad === "amrap") return config.duracionSegundos;
  if (config.modalidad === "emom") {
    return minutosDelCiclo(ejercicios) * (config.vueltas ?? 0) * SEGUNDOS_POR_INTERVALO_EMOM;
  }
  return null;
}

/** Deja en null los parámetros que la modalidad no usa, así no viajan datos sueltos a la base. */
export function normalizarConfig(config: ConfigModalidad): ConfigModalidad {
  if (config.modalidad === "amrap") return { modalidad: "amrap", duracionSegundos: config.duracionSegundos, vueltas: null };
  if (config.modalidad === "emom") return { modalidad: "emom", duracionSegundos: null, vueltas: config.vueltas };
  return CONFIG_NORMAL;
}

/**
 * Mensaje para mostrar si la configuración no es válida, o null. Es la misma
 * regla que aplica `guardar_rutina_dia` en la base; acá se usa para avisarle
 * al profe antes de guardar.
 */
export function validarModalidad(config: ConfigModalidad, ejercicios: ConGrupo[]): string | null {
  if (config.modalidad === "normal") return null;

  if (ejercicios.length === 0) return `Un ${ETIQUETA_MODALIDAD[config.modalidad]} necesita al menos un ejercicio.`;

  if (config.modalidad === "amrap") {
    const segundos = config.duracionSegundos;
    if (
      segundos === null ||
      !Number.isInteger(segundos) ||
      segundos < AMRAP_MINUTOS_MIN * 60 ||
      segundos > AMRAP_MINUTOS_MAX * 60
    ) {
      return `La duración del AMRAP tiene que estar entre ${AMRAP_MINUTOS_MIN} y ${AMRAP_MINUTOS_MAX} minutos.`;
    }
    return null;
  }

  const vueltas = config.vueltas;
  if (vueltas === null || !Number.isInteger(vueltas) || vueltas < EMOM_VUELTAS_MIN || vueltas > EMOM_VUELTAS_MAX) {
    return `Las vueltas del EMOM tienen que estar entre ${EMOM_VUELTAS_MIN} y ${EMOM_VUELTAS_MAX}.`;
  }
  const total = duracionTotalSegundos(config, ejercicios) ?? 0;
  if (total > DURACION_MAXIMA_SEGUNDOS) {
    return `El EMOM no puede durar más de ${DURACION_MAXIMA_SEGUNDOS / 60} minutos (hoy son ${total / 60}).`;
  }
  return null;
}

type Prescribible = {
  repeticiones: string;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  porLado: boolean;
};

/**
 * Lo que se hace de un ejercicio en un bloque cronometrado, para leer rápido
 * al lado del nombre: "10", "30s", "12 c/lado". Es una sola serie, así que se
 * toma el primer valor aunque la fila venga de un bloque normal con valores
 * por serie ("8-8-6").
 */
export function prescripcion(ejercicio: Prescribible): string {
  const valor = parsearRepeticiones(ejercicio.repeticiones)[0] ?? 0;
  const base =
    ejercicio.tipoMedida === "tiempo" ? formatearTiempo(aSegundos(valor, ejercicio.unidadTiempo)) : String(valor);
  return ejercicio.porLado ? `${base} c/lado` : base;
}

// ---------------------------------------------------------------------------
// Reloj
// ---------------------------------------------------------------------------

/**
 * Estado del reloj de un bloque en ejecución, en instantes (`Date.now()`) y no
 * en un contador que se decrementa: el tiempo transcurrido se CALCULA cada vez
 * a partir de la hora de inicio. Así no se atrasa si el navegador frena los
 * timers (pestaña en segundo plano, pantalla bloqueada) ni si el componente se
 * vuelve a renderizar, y sobrevive a recargar la página guardándolo tal cual.
 *
 * `inicio` puede estar en el futuro: es el final de la cuenta regresiva de
 * arranque (3, 2, 1). Mientras tanto el transcurrido es negativo.
 */
export type Reloj = {
  inicio: number;
  /** Instante en que se pausó, o null si está corriendo. */
  pausadoDesde: number | null;
  /** Milisegundos pausados en pausas ya terminadas. */
  pausaAcumulada: number;
};

export const CUENTA_REGRESIVA_MS = 3000;

export function iniciarReloj(ahora: number): Reloj {
  return { inicio: ahora + CUENTA_REGRESIVA_MS, pausadoDesde: null, pausaAcumulada: 0 };
}

export function pausarReloj(reloj: Reloj, ahora: number): Reloj {
  return reloj.pausadoDesde === null ? { ...reloj, pausadoDesde: ahora } : reloj;
}

export function reanudarReloj(reloj: Reloj, ahora: number): Reloj {
  if (reloj.pausadoDesde === null) return reloj;
  return { ...reloj, pausadoDesde: null, pausaAcumulada: reloj.pausaAcumulada + (ahora - reloj.pausadoDesde) };
}

/** Milisegundos de bloque ya corridos (negativo durante la cuenta regresiva). Congelado mientras está pausado. */
export function transcurridoMs(reloj: Reloj, ahora: number): number {
  return (reloj.pausadoDesde ?? ahora) - reloj.inicio - reloj.pausaAcumulada;
}

export type Fase = "cuenta" | "corriendo" | "terminado";

type EstadoBase = {
  fase: Fase;
  /** 3, 2, 1 durante la cuenta regresiva; 0 después. */
  cuentaRegresiva: number;
  restanteTotalMs: number;
  /** 0 a 1, cuánto del bloque ya pasó. */
  progreso: number;
};

function base(transcurrido: number, totalMs: number): EstadoBase {
  if (transcurrido < 0) {
    return { fase: "cuenta", cuentaRegresiva: Math.ceil(-transcurrido / 1000), restanteTotalMs: totalMs, progreso: 0 };
  }
  if (transcurrido >= totalMs) {
    return { fase: "terminado", cuentaRegresiva: 0, restanteTotalMs: 0, progreso: 1 };
  }
  return {
    fase: "corriendo",
    cuentaRegresiva: 0,
    restanteTotalMs: totalMs - transcurrido,
    progreso: totalMs > 0 ? transcurrido / totalMs : 1,
  };
}

export type EstadoAmrap = EstadoBase;

export function estadoAmrap(transcurrido: number, duracionSegundos: number): EstadoAmrap {
  return base(transcurrido, duracionSegundos * 1000);
}

export type EstadoEmom = EstadoBase & {
  /** Intervalo en curso, 0-indexado sobre el total (minuto 4 de 12 → 3). */
  intervalo: number;
  totalIntervalos: number;
  restanteIntervaloMs: number;
  /** Qué minuto del ciclo toca ahora (0-indexado), para saber qué ejercicio mostrar. */
  indiceEnCiclo: number;
  /** Vuelta del ciclo en curso, 1-indexada. */
  vuelta: number;
  /** Minuto del ciclo que viene después, o null si este es el último intervalo del bloque. */
  indiceSiguiente: number | null;
};

export function estadoEmom(
  transcurrido: number,
  minutosCiclo: number,
  vueltas: number,
  segundosPorIntervalo = SEGUNDOS_POR_INTERVALO_EMOM,
): EstadoEmom {
  const intervaloMs = segundosPorIntervalo * 1000;
  const totalIntervalos = Math.max(0, minutosCiclo * vueltas);
  const estado = base(transcurrido, totalIntervalos * intervaloMs);
  const ciclo = Math.max(1, minutosCiclo);

  const intervalo =
    estado.fase === "cuenta" ? 0 : estado.fase === "terminado" ? Math.max(0, totalIntervalos - 1) : Math.floor(transcurrido / intervaloMs);
  const restanteIntervaloMs =
    estado.fase === "cuenta" ? intervaloMs : estado.fase === "terminado" ? 0 : intervaloMs - (transcurrido % intervaloMs);

  return {
    ...estado,
    intervalo,
    totalIntervalos,
    restanteIntervaloMs,
    indiceEnCiclo: intervalo % ciclo,
    vuelta: Math.floor(intervalo / ciclo) + 1,
    indiceSiguiente: intervalo + 1 < totalIntervalos ? (intervalo + 1) % ciclo : null,
  };
}

/** "12:00", "0:38", "1:05:00". Redondea para arriba: un reloj que baja muestra 0:01 hasta que de verdad llega a cero. */
export function formatearReloj(ms: number): string {
  const totalSegundos = Math.max(0, Math.ceil(ms / 1000));
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = totalSegundos % 60;
  const ss = String(segundos).padStart(2, "0");
  return horas > 0 ? `${horas}:${String(minutos).padStart(2, "0")}:${ss}` : `${minutos}:${ss}`;
}

// ---------------------------------------------------------------------------
// Resultados
// ---------------------------------------------------------------------------

/** Lo que el alumno registra al terminar un bloque cronometrado. */
export type ResultadoBloque = {
  /** AMRAP: rondas completas. */
  rondas: number | null;
  /** AMRAP: repeticiones sueltas de la ronda que quedó a medias. */
  repsExtra: number | null;
  /** EMOM: minutos en los que llegó a completar todo lo del minuto. */
  minutosCompletados: number | null;
  rpe: number | null;
  comentario: string | null;
  /** Ficha rápida; opcional para que los resultados de borradores viejos sigan valiendo. */
  ficha?: Ficha | null;
};

export const RONDAS_MAX = 999;
export const REPS_EXTRA_MAX = 9999;

function enteroEnRango(valor: number | null, min: number, max: number): valor is number {
  return valor !== null && Number.isInteger(valor) && valor >= min && valor <= max;
}

/**
 * Mensaje si el resultado no cierra, o null. Se usa del lado del alumno antes
 * de guardarlo y en el servidor antes de escribirlo (con `totalMinutos`
 * calculado del plan de la base, nunca del cliente).
 */
export function validarResultado(
  modalidad: ModalidadCronometrada,
  resultado: ResultadoBloque,
  totalMinutos: number,
): string | null {
  if (resultado.rpe !== null && !enteroEnRango(resultado.rpe, 1, 10)) return "El esfuerzo percibido va de 1 a 10.";

  if (modalidad === "amrap") {
    if (!enteroEnRango(resultado.rondas, 0, RONDAS_MAX)) return "Las rondas tienen que ser un número entero.";
    if (!enteroEnRango(resultado.repsExtra, 0, REPS_EXTRA_MAX)) return "Las repeticiones extra tienen que ser un número entero.";
    if (resultado.rondas === 0 && resultado.repsExtra === 0) return "Registrá al menos una repetición.";
    return null;
  }

  if (!enteroEnRango(resultado.minutosCompletados, 0, totalMinutos)) {
    return `Los minutos completados van de 0 a ${totalMinutos}.`;
  }
  return null;
}

/** "4 rondas + 8 reps", "1 ronda", "0 rondas + 12 reps". */
export function formatearResultadoAmrap(rondas: number, repsExtra: number): string {
  const r = `${rondas} ${rondas === 1 ? "ronda" : "rondas"}`;
  return repsExtra > 0 ? `${r} + ${repsExtra} ${repsExtra === 1 ? "rep" : "reps"}` : r;
}

/** "12 de 12 minutos", "Completo" si hizo todos. */
export function formatearResultadoEmom(minutosCompletados: number, totalMinutos: number): string {
  return minutosCompletados >= totalMinutos
    ? `Completo · ${totalMinutos} ${totalMinutos === 1 ? "minuto" : "minutos"}`
    : `${minutosCompletados} de ${totalMinutos} minutos`;
}

/** "AMRAP · 12 min", "EMOM · 12 min (3 × 4)". */
export function etiquetaBloque(config: ConfigModalidad, ejercicios: ConGrupo[]): string {
  if (config.modalidad === "normal") return "";
  const total = Math.round((duracionTotalSegundos(config, ejercicios) ?? 0) / 60);
  if (config.modalidad === "amrap") return `AMRAP · ${total} min`;
  return `EMOM · ${total} min (${minutosDelCiclo(ejercicios)} × ${config.vueltas ?? 0})`;
}

// ---------------------------------------------------------------------------
// Copia de lo ejecutado y firma para comparar
// ---------------------------------------------------------------------------

type EjercicioDelBloque = Prescribible & ConGrupo & { ejercicioId: string; nombre: string };

/** Cada ejercicio tal como se ejecutó: lo que se guarda en `sesion_bloques.configuracion`. */
export type EjercicioEjecutado = {
  ejercicioId: string;
  nombre: string;
  repeticiones: string;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  porLado: boolean;
  /** EMOM: en qué minuto del ciclo va (1-indexado). null en AMRAP. */
  minuto: number | null;
};

/**
 * La copia de los ejercicios que se guarda junto al resultado. Es lo que hace
 * que un resultado viejo se siga entendiendo aunque el profe después edite o
 * borre el bloque original (mismo criterio que `sesion_ejercicios`, que copia
 * por_lado/tipo_medida/etc. al guardar).
 */
export function ejerciciosEjecutados(
  modalidad: ModalidadCronometrada,
  ejercicios: EjercicioDelBloque[],
): EjercicioEjecutado[] {
  const corridas = agruparEnCorridas(ejercicios);
  return corridas.flatMap((corrida, indiceCorrida) =>
    corrida.map((e) => ({
      ejercicioId: e.ejercicioId,
      nombre: e.nombre,
      repeticiones: String(parsearRepeticiones(e.repeticiones)[0] ?? 0),
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      porLado: e.porLado,
      minuto: modalidad === "emom" ? indiceCorrida + 1 : null,
    })),
  );
}

/**
 * Identifica "el mismo bloque" entre ejecuciones distintas, para poder
 * comparar resultados en el tiempo (AMRAP 12' del 24/09 contra el del 08/10).
 * No sirve el id del bloque: duplicar un día a otra semana crea bloques
 * nuevos. Dos bloques con la misma modalidad, duración y los mismos ejercicios
 * con las mismas repeticiones en el mismo orden tienen la misma firma. Los
 * tiempos se comparan en segundos, así una fila vieja en minutos no cambia la
 * firma.
 */
export function firmaBloque(config: ConfigModalidad, ejercicios: EjercicioDelBloque[]): string {
  const parametro = config.modalidad === "amrap" ? config.duracionSegundos : config.vueltas;
  const partes = ejerciciosEjecutados(config.modalidad === "emom" ? "emom" : "amrap", ejercicios).map((e) => {
    const valor = parsearRepeticiones(e.repeticiones)[0] ?? 0;
    const medida = e.tipoMedida === "tiempo" ? `${aSegundos(valor, e.unidadTiempo)}s` : `${valor}r`;
    return `${e.ejercicioId}:${medida}:${e.porLado ? 1 : 0}:${e.minuto ?? 0}`;
  });
  return `${config.modalidad}:${parametro ?? 0}|${partes.join(",")}`;
}

// ---------------------------------------------------------------------------
// Resultado ya registrado (fila de sesion_bloques)
// ---------------------------------------------------------------------------

/** Un bloque cronometrado tal como quedó registrado en la sesión del día. */
export type BloqueRegistrado = {
  /** null si el bloque del plan se borró después: el resultado igual se entiende por la copia. */
  rutinaBloqueId: string | null;
  nombre: string;
  orden: number;
  modalidad: ModalidadCronometrada;
  duracionSegundos: number;
  vueltas: number | null;
  ejercicios: EjercicioEjecutado[];
  firma: string;
  rondas: number | null;
  repsExtra: number | null;
  minutosCompletados: number | null;
  rpe: number | null;
  comentario: string | null;
  ficha: Ficha | null;
};

/** Columnas de `sesion_bloques` que leen el alumno y el admin (embebidas en la consulta de sesiones). */
export const COLUMNAS_SESION_BLOQUES =
  "rutina_bloque_id, nombre, orden, modalidad, duracion_segundos, vueltas, configuracion, firma, rondas, reps_extra, minutos_completados, rpe, comentario, ficha";

export type FilaSesionBloque = {
  rutina_bloque_id: string | null;
  nombre: string;
  orden: number;
  modalidad: ModalidadCronometrada;
  duracion_segundos: number;
  vueltas: number | null;
  configuracion: unknown;
  firma: string;
  rondas: number | null;
  reps_extra: number | null;
  minutos_completados: number | null;
  rpe: number | null;
  comentario: string | null;
  ficha?: string | null;
};

/** La copia de ejercicios viene de un jsonb: se descarta lo que no tenga la forma esperada en vez de romper la vista. */
function ejerciciosDeConfiguracion(configuracion: unknown): EjercicioEjecutado[] {
  if (!Array.isArray(configuracion)) return [];
  return configuracion.flatMap((item): EjercicioEjecutado[] => {
    if (typeof item !== "object" || item === null) return [];
    const e = item as Record<string, unknown>;
    if (typeof e.ejercicioId !== "string" || typeof e.nombre !== "string" || typeof e.repeticiones !== "string") return [];
    return [
      {
        ejercicioId: e.ejercicioId,
        nombre: e.nombre,
        repeticiones: e.repeticiones,
        tipoMedida: e.tipoMedida === "tiempo" ? "tiempo" : "repeticiones",
        unidadTiempo: e.unidadTiempo === "minutos" ? "minutos" : "segundos",
        porLado: e.porLado === true,
        minuto: typeof e.minuto === "number" ? e.minuto : null,
      },
    ];
  });
}

export function mapearSesionBloque(fila: FilaSesionBloque): BloqueRegistrado {
  return {
    rutinaBloqueId: fila.rutina_bloque_id,
    nombre: fila.nombre,
    orden: fila.orden,
    modalidad: fila.modalidad,
    duracionSegundos: fila.duracion_segundos,
    vueltas: fila.vueltas,
    ejercicios: ejerciciosDeConfiguracion(fila.configuracion),
    firma: fila.firma,
    rondas: fila.rondas,
    repsExtra: fila.reps_extra,
    minutosCompletados: fila.minutos_completados,
    rpe: fila.rpe,
    comentario: fila.comentario,
    ficha: leerFicha(fila.ficha),
  };
}

/** El resultado en una línea, para las vistas de historial: "4 rondas + 8 reps" o "10 de 12 minutos". */
export function resumenResultado(bloque: BloqueRegistrado): string {
  if (bloque.modalidad === "amrap") return formatearResultadoAmrap(bloque.rondas ?? 0, bloque.repsExtra ?? 0);
  return formatearResultadoEmom(bloque.minutosCompletados ?? 0, Math.round(bloque.duracionSegundos / 60));
}

// ---------------------------------------------------------------------------
// Ejecución en curso y guardado
// ---------------------------------------------------------------------------

/**
 * Lo que va del bloque mientras el alumno lo está haciendo: el reloj y, en
 * AMRAP, las rondas que ya marcó. Vive en el borrador local de la sesión
 * (lib/borrador-sesion.ts), así una recarga de la página no lo pierde.
 */
export type EjecucionEnCurso = { reloj: Reloj; rondas: number };

/**
 * Nombres de los campos de un resultado en el formulario del día. Van con
 * prefijo `bloque` para no chocar con los de los ejercicios (`rpe-<id>`,
 * `comentario-<id>`) que ya lee guardarSesionAction.
 */
export const CAMPOS_RESULTADO = {
  marca: "bloque",
  rondas: "bloqueRondas",
  repsExtra: "bloqueRepsExtra",
  minutos: "bloqueMinutos",
  rpe: "bloqueRpe",
  comentario: "bloqueComentario",
  ficha: "bloqueFicha",
} as const;

function numeroONulo(valor: string | undefined): number | null {
  if (valor === undefined || valor.trim() === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Los resultados de bloques cronometrados que vienen en el formulario del día,
 * por id de bloque. Sólo se tienen en cuenta los bloques con su marca
 * (`bloque-<id>`): así un bloque que el alumno no llegó a hacer no manda nada.
 * No valida contra el plan: eso lo hace `filaResultado` con los datos de la base.
 */
export function leerResultadosBloques(entradas: Iterable<[string, FormDataEntryValue]>): Map<string, ResultadoBloque> {
  const crudo = new Map<string, Record<string, string>>();
  for (const [clave, valor] of entradas) {
    const match = clave.match(/^(bloque|bloqueRondas|bloqueRepsExtra|bloqueMinutos|bloqueRpe|bloqueComentario|bloqueFicha)-(.+)$/);
    if (!match) continue;
    const [, campo, bloqueId] = match;
    const campos = crudo.get(bloqueId) ?? {};
    campos[campo] = String(valor);
    crudo.set(bloqueId, campos);
  }

  const resultados = new Map<string, ResultadoBloque>();
  for (const [bloqueId, campos] of crudo) {
    if (campos[CAMPOS_RESULTADO.marca] !== "1") continue;
    resultados.set(bloqueId, {
      rondas: numeroONulo(campos[CAMPOS_RESULTADO.rondas]),
      repsExtra: numeroONulo(campos[CAMPOS_RESULTADO.repsExtra]),
      minutosCompletados: numeroONulo(campos[CAMPOS_RESULTADO.minutos]),
      rpe: numeroONulo(campos[CAMPOS_RESULTADO.rpe]),
      comentario: campos[CAMPOS_RESULTADO.comentario]?.trim().slice(0, 1000) || null,
      ficha: leerFicha(campos[CAMPOS_RESULTADO.ficha]),
    });
  }
  return resultados;
}

/** Un bloque del plan tal como lo lee el servidor de la base. */
export type BloqueDelPlan = ConfigModalidad & {
  id: string;
  nombre: string;
  orden: number;
  ejercicios: EjercicioDelBloque[];
};

/** La fila de `sesion_bloques` que se inserta, menos `sesion_id`. */
export type FilaResultadoNueva = {
  rutina_bloque_id: string;
  nombre: string;
  orden: number;
  modalidad: ModalidadCronometrada;
  duracion_segundos: number;
  vueltas: number | null;
  configuracion: EjercicioEjecutado[];
  firma: string;
  rondas: number | null;
  reps_extra: number | null;
  minutos_completados: number | null;
  rpe: number | null;
  comentario: string | null;
  ficha: Ficha | null;
};

/**
 * Valida un resultado contra su bloque del plan y arma la fila a guardar. El
 * bloque sale SIEMPRE de la base (nunca del cliente): de ahí salen la
 * duración, la copia de los ejercicios y la firma. Devuelve un mensaje si el
 * bloque no es cronometrado o el resultado no cierra.
 */
export function filaResultado(bloque: BloqueDelPlan, resultado: ResultadoBloque): FilaResultadoNueva | { error: string } {
  if (!esCronometrada(bloque.modalidad)) return { error: "Ese bloque no es un AMRAP ni un EMOM." };
  const config = normalizarConfig(bloque);
  const duracion = duracionTotalSegundos(config, bloque.ejercicios) ?? 0;
  if (validarModalidad(config, bloque.ejercicios) !== null || duracion <= 0) {
    return { error: "El bloque cambió o no está bien armado. Recargá la página." };
  }

  const error = validarResultado(bloque.modalidad, resultado, Math.round(duracion / 60));
  if (error) return { error };

  const esAmrap = bloque.modalidad === "amrap";
  return {
    rutina_bloque_id: bloque.id,
    nombre: bloque.nombre,
    orden: bloque.orden,
    modalidad: bloque.modalidad,
    duracion_segundos: duracion,
    vueltas: esAmrap ? null : config.vueltas,
    configuracion: ejerciciosEjecutados(bloque.modalidad, bloque.ejercicios),
    firma: firmaBloque(config, bloque.ejercicios),
    rondas: esAmrap ? resultado.rondas : null,
    reps_extra: esAmrap ? resultado.repsExtra : null,
    minutos_completados: esAmrap ? null : resultado.minutosCompletados,
    rpe: resultado.rpe,
    comentario: resultado.comentario,
    ficha: resultado.ficha ?? null,
  };
}

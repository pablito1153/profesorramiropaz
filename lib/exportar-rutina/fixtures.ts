import type { BloqueEntrada, DiaEntrada, EjercicioEntrada, PeriodoEntrada } from "./modelo";

/** Datos sintéticos para pruebas y PDFs de muestra. Nunca vienen de la base real. */

export function ejercicio(parcial: Partial<EjercicioEntrada> & { nombre: string }): EjercicioEntrada {
  return {
    series: 3,
    repeticiones: "10",
    observaciones: null,
    porLado: false,
    tipoMedida: "repeticiones",
    unidadTiempo: "segundos",
    sinPeso: false,
    alFallo: false,
    agrupadoConAnterior: false,
    descansoSegundos: null,
    fotoUrl: null,
    videoValor: null,
    ...parcial,
  };
}

export function bloque(parcial: Partial<BloqueEntrada> & { nombre: string; ejercicios: EjercicioEntrada[] }): BloqueEntrada {
  return { modalidad: "normal", duracionSegundos: null, vueltas: null, ...parcial };
}

export function dia(parcial: Partial<DiaEntrada> & { numeroSemana: number; numeroDia: number }): DiaEntrada {
  return {
    id: `dia-${parcial.numeroSemana}-${parcial.numeroDia}`,
    nombre: null,
    mensajePrevio: null,
    bloques: [],
    ...parcial,
  };
}

export const NOTA_LARGA = [
  "Antes de empezar, acordate de apoyar bien los pies en el piso y de mantener la espalda larga durante todo el movimiento. Si sentís que se te cansa la zona lumbar, frená, tomá aire y retomá con menos recorrido.",
  "Bajá contando hasta tres y subí sin apuro. La idea no es llegar rápido: es que cada repetición se sienta controlada. Si una serie te sale muy fácil, avisame y subimos la carga la semana que viene.",
  "Respirá siempre: soltá el aire cuando hacés el esfuerzo y tomalo cuando volvés a la posición inicial.",
].join("\n\n");

export const PERIODO_VIGENTE: PeriodoEntrada = {
  numero: null,
  inicio: "2026-11-02",
  fin: "2026-11-29",
  mensaje: "Este período nos enfocamos en ganar movilidad de cadera y hombros, y en recuperar la confianza para levantar peso con buena técnica.",
};

/** Un día corto y simple: una entrada en calor y un bloque de fuerza. */
export function diaCorto(semana = 1, numero = 1): DiaEntrada {
  return dia({
    numeroSemana: semana,
    numeroDia: numero,
    nombre: "Movilidad y fuerza base",
    mensajePrevio: "Tomate 5 minutos para caminar y soltar el cuerpo antes de arrancar.",
    bloques: [
      bloque({
        nombre: "Movilidad",
        ejercicios: [
          ejercicio({ nombre: "Rotación de columna en cuadrupedia", series: 2, repeticiones: "8", porLado: true, sinPeso: true }),
          ejercicio({ nombre: "Gato-camello", series: 2, repeticiones: "10", sinPeso: true }),
        ],
      }),
      bloque({
        nombre: "Fuerza",
        ejercicios: [
          ejercicio({ nombre: "Sentadilla al cajón", series: 4, repeticiones: "10", observaciones: "Tocá el cajón sin sentarte del todo.", descansoSegundos: 120 }),
          ejercicio({ nombre: "Remo con mancuerna", series: 3, repeticiones: "12", porLado: true }),
        ],
      }),
    ],
  });
}

/** Un día con todo: biserie, triserie, AMRAP, EMOM, tiempo, al fallo, variables, notas largas. */
export function diaCompleto(semana = 1, numero = 2): DiaEntrada {
  return dia({
    numeroSemana: semana,
    numeroDia: numero,
    nombre: null,
    mensajePrevio: NOTA_LARGA,
    bloques: [
      bloque({
        nombre: "Activación",
        ejercicios: [
          ejercicio({ nombre: "Puente de glúteo", series: 3, repeticiones: "12", sinPeso: true, videoValor: "JZsmBBg_ETQ" }),
          ejercicio({ nombre: "Plancha sobre rodillas", series: 3, repeticiones: "30", tipoMedida: "tiempo", sinPeso: true }),
        ],
      }),
      bloque({
        nombre: "Bloque 1",
        ejercicios: [
          ejercicio({ nombre: "Press de pecho con mancuernas en banco plano", series: 4, repeticiones: "12-10-8-6", observaciones: NOTA_LARGA, videoValor: "cdm1cz8G0Ys" }),
          ejercicio({ nombre: "Remo bajo en polea con agarre neutro", series: 4, repeticiones: "12", agrupadoConAnterior: true }),
          ejercicio({ nombre: "Sentadilla búlgara", series: 3, repeticiones: "8", porLado: true }),
          ejercicio({ nombre: "Peso muerto rumano", series: 3, repeticiones: "10", agrupadoConAnterior: true }),
          ejercicio({ nombre: "Elevación de talones", series: 3, repeticiones: "15", agrupadoConAnterior: true, sinPeso: true }),
        ],
      }),
      bloque({
        nombre: "Bloque 2",
        modalidad: "amrap",
        duracionSegundos: 600,
        ejercicios: [
          ejercicio({ nombre: "Sentadilla con salto", repeticiones: "10", sinPeso: true }),
          ejercicio({ nombre: "Flexiones de brazos", repeticiones: "8", sinPeso: true }),
          ejercicio({ nombre: "Mountain climbers", repeticiones: "20", porLado: true, sinPeso: true }),
        ],
      }),
      bloque({
        nombre: "Bloque 3",
        modalidad: "emom",
        vueltas: 4,
        ejercicios: [
          ejercicio({ nombre: "Kettlebell swing", repeticiones: "15" }),
          ejercicio({ nombre: "Remo invertido", repeticiones: "10", sinPeso: true }),
          ejercicio({ nombre: "Plancha lateral", repeticiones: "30", tipoMedida: "tiempo", porLado: true, sinPeso: true, agrupadoConAnterior: true }),
        ],
      }),
      bloque({
        nombre: "Fuerza",
        ejercicios: [
          ejercicio({ nombre: "Dominadas asistidas", series: 3, repeticiones: "0", alFallo: true }),
          ejercicio({ nombre: "Caminata del granjero", series: 3, repeticiones: "1", tipoMedida: "tiempo", unidadTiempo: "minutos", descansoSegundos: 60 }),
        ],
      }),
      bloque({ nombre: "Recovery o elongación", ejercicios: [] }),
      bloque({
        nombre: "Recovery o elongación",
        ejercicios: [ejercicio({ nombre: "Postura del niño", series: 2, repeticiones: "45", tipoMedida: "tiempo", sinPeso: true })],
      }),
    ],
  });
}

export function diaSinEjercicios(semana = 1, numero = 3): DiaEntrada {
  return dia({ numeroSemana: semana, numeroDia: numero, nombre: "Día libre", bloques: [bloque({ nombre: "Bloque 1", ejercicios: [] })] });
}

/** Un período largo: `semanas` semanas de `porSemana` días, alternando el contenido. */
export function periodoLargo(semanas = 12, porSemana = 4): DiaEntrada[] {
  const dias: DiaEntrada[] = [];
  for (let s = 1; s <= semanas; s++) {
    for (let d = 1; d <= porSemana; d++) {
      dias.push(d % 2 === 0 ? diaCompleto(s, d) : diaCorto(s, d));
    }
  }
  return dias;
}

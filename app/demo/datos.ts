/** Datos inventados de la versión de prueba (/demo). No hay ninguna persona ni receta real. */
import type { ActividadExtra } from "@/lib/actividades-extra";
import type { SesionReciente } from "@/lib/actividades-extra-server";
import { diasDeLaSemana, fechaISO, hoyArgentina } from "@/lib/fecha";
import type { CatalogosNutricion, RecetaNutricion } from "@/lib/nutricion";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import type { MarcaEjercicio } from "@/lib/progreso";
import { inicioDeSemana } from "@/lib/resumen-semanal";
import type {
  BloquePlanificado,
  EjercicioPlanificado,
  EntrenamientoDia,
  PlanAlumno,
  SesionRegistrada,
  UltimoRegistroEjercicio,
} from "@/lib/rutinas";

export const ALUMNO_DEMO = { nombre: "Martina Gómez", email: "martina@ejemplo.com", fotoUrl: null };
export const META_DEMO = 3;

export function hoyDemo(): string {
  return fechaISO(hoyArgentina());
}

/** La fecha `dias` después (o antes) de `fecha`. */
export function mover(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return fechaISO(new Date(anio, mes - 1, dia + dias));
}

// Los videos de la biblioteca de ejercicios, para que la lista se vea como la de verdad.
const VIDEOS: Record<string, string> = {
  cadera: "Fz66lHiIM6Q",
  sentadilla: "7cxG2c2j6es",
  hip: "zaSzxo6xleY",
  press: "9_tbUqJ45QU",
  remo: "InjVOzuZT-o",
  hombros: "R0f2Of6Sl2A",
  curl: "M6w1ujcaR-E",
  plancha: "EEipTaaxEnI",
  burpees: "EkK3oVBA__Q",
  escaladores: "xJz9XC1K3ss",
  sentadillapress: "GW6APPa9_nI",
  bulgara: "touswfzHOvY",
  jalon: "sAYU5EvtXSo",
  saltos: "ljNEo9X4OZA",
};

function ej(id: string, nombre: string, series: number, repeticiones: string, extra: Partial<EjercicioPlanificado> = {}): EjercicioPlanificado {
  const ejercicioId = id.replace(/^[^-]+-/, "");
  return {
    id,
    ejercicioId,
    nombre,
    series,
    repeticiones,
    orden: 0,
    observaciones: null,
    media: VIDEOS[ejercicioId] ? [{ id: `v-${id}`, tipo: "youtube", url: VIDEOS[ejercicioId] }] : [],
    porLado: false,
    tipoMedida: "repeticiones",
    unidadTiempo: "segundos",
    sinPeso: false,
    alFallo: false,
    agrupadoConAnterior: false,
    descansoSegundos: null,
    bajadas: null,
    ...extra,
  };
}

function bloque(id: string, nombre: string, orden: number, ejercicios: EjercicioPlanificado[], extra: Partial<BloquePlanificado> = {}): BloquePlanificado {
  return { id, nombre, orden, modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios, ...extra };
}

/** Los tres días de la rutina. Entre todos están las formas de ejercicio que arma el profe. */
function bloquesDe(dia: string, numero: number): BloquePlanificado[] {
  const movilidad = bloque(`${dia}-mov`, "Movilidad", 1, [
    ej(`${dia}-cadera`, "Movilidad de cadera 90/90", 2, "8", { sinPeso: true, porLado: true, observaciones: "Sin apuro. Buscá llegar un poco más lejos en cada repetición." }),
  ]);
  if (numero === 1) {
    return [
      movilidad,
      bloque(`${dia}-b1`, "Bloque 1", 2, [
        ej(`${dia}-sentadilla`, "Sentadilla en Smith", 4, "10-8-8-6", { descansoSegundos: 120, observaciones: "Bajá controlado, dos segundos, y subí con fuerza." }),
        ej(`${dia}-rumano`, "Peso muerto rumano", 3, "10", { observaciones: "La espalda larga y la barra pegada a las piernas." }),
      ]),
      bloque(`${dia}-b2`, "Bloque 2", 3, [ej(`${dia}-hip`, "Hip thrust con barra", 4, "12")]),
    ];
  }
  if (numero === 2) {
    return [
      movilidad,
      bloque(`${dia}-b1`, "Bloque 1", 2, [
        ej(`${dia}-press`, "Press de banca en Smith", 4, "10", { observaciones: "Juntá las escápulas y bajá la barra al pecho sin rebotar." }),
        ej(`${dia}-remo`, "Remo abierto con mancuerna", 3, "12", { porLado: true, observaciones: "Llevá el codo hacia la cadera." }),
        ej(`${dia}-hombros`, "Press militar con mancuernas", 3, "10", { agrupadoConAnterior: true }),
        ej(`${dia}-plancha`, "Plancha de antebrazos", 3, "40", { agrupadoConAnterior: true, tipoMedida: "tiempo", sinPeso: true, observaciones: "Apretá glúteos y no dejes caer la cadera." }),
      ]),
      bloque(`${dia}-b2`, "Bloque 2", 3, [
        ej(`${dia}-curl`, "Curl de bíceps sentado", 2, "10", { bajadas: "10-8-6", observaciones: "Bajá el peso y seguí, sin descansar entre bajadas." }),
        // Dos ejercicios seguidos, sin parar, en la misma serie.
        ej(`${dia}-bolitas`, "Bolitas", 3, "10", { sinPeso: true }),
        ej(`${dia}-crunch`, "Crunch", 3, "10", { agrupadoConAnterior: true, seguidoConAnterior: true, sinPeso: true, descansoSegundos: 60 }),
      ]),
      bloque(
        `${dia}-final`,
        "Cierre",
        4,
        [ej(`${dia}-burpees`, "Burpees", 1, "8", { sinPeso: true }), ej(`${dia}-sentadillapress`, "Sentadilla y press", 1, "12"), ej(`${dia}-escaladores`, "Escaladores", 1, "20", { sinPeso: true })],
        { modalidad: "amrap", duracionSegundos: 8 * 60 },
      ),
    ];
  }
  return [
    movilidad,
    bloque(`${dia}-b1`, "Bloque 1", 2, [ej(`${dia}-bulgara`, "Sentadilla búlgara", 3, "10", { porLado: true }), ej(`${dia}-jalon`, "Jalón al pecho", 4, "10", { agrupadoConAnterior: true })]),
    bloque(`${dia}-emom`, "Cierre", 3, [ej(`${dia}-sentadillapress`, "Sentadilla y press", 1, "8"), ej(`${dia}-saltos`, "Saltos al cajón", 1, "10", { sinPeso: true })], { modalidad: "emom", vueltas: 4 }),
  ];
}

const PESOS: Record<string, number> = { sentadilla: 60, rumano: 50, hip: 90, press: 32, remo: 16, hombros: 10, bulgara: 14, jalon: 40, curl: 10 };

function sesionDe(bloques: BloquePlanificado[], fecha: string): SesionRegistrada {
  return {
    fecha,
    comentario: "Me sentí muy bien, con energía.",
    duracionSegundos: 3420,
    bloques: [],
    records: ["sentadilla"],
    ejercicios: bloques
      .filter((b) => b.modalidad === "normal")
      .flatMap((b) => b.ejercicios)
      .map((e) => ({
        rutinaEjercicioId: e.id,
        ejercicioId: e.ejercicioId,
        nombre: e.nombre,
        rpe: 7,
        comentario: null,
        porLado: e.porLado,
        tipoMedida: e.tipoMedida,
        unidadTiempo: e.unidadTiempo,
        sinPeso: e.sinPeso,
        alFallo: e.alFallo,
        series: Array.from({ length: e.series }, (_, i) => ({ numeroSerie: i + 1, peso: PESOS[e.ejercicioId] ?? null, repeticiones: 10 })),
      })),
  };
}

/** Como en la vida real: casi ningún día tiene nombre puesto por el profe. Los que no, llevan una frase. */
const NOMBRES = ["Piernas y glúteos", null, null];

export function planDemo(hoy: string): PlanAlumno {
  const lunes = inicioDeSemana(hoy);
  return {
    requierePeriodoInicio: false,
    ultimosBloques: {},
    semanas: [1, 2, 3, 4].map((semana) => ({
      numeroSemana: semana,
      estado: semana < 2 ? "pasada" : semana === 2 ? "activa" : "futura",
      dias: NOMBRES.map((nombre, i): EntrenamientoDia => {
        const id = `d${semana}${i + 1}`;
        const bloques = bloquesDe(id, i + 1);
        const hecho = semana === 1 || (semana === 2 && i === 0);
        return {
          id,
          numeroDia: i + 1,
          nombre,
          bloques,
          sesion: hecho ? sesionDe(bloques, mover(lunes, semana === 1 ? i * 2 - 7 : 0)) : null,
        };
      }),
    })),
  };
}

/** El mismo plan con ese día terminado hoy. */
export function completarDiaDemo(plan: PlanAlumno, diaId: string, hoy: string): PlanAlumno {
  return {
    ...plan,
    semanas: plan.semanas.map((semana) => ({
      ...semana,
      dias: semana.dias.map((dia) => (dia.id === diaId ? { ...dia, sesion: { ...sesionDe(dia.bloques, hoy), records: ["press", "hip"] } } : dia)),
    })),
  };
}

export function ultimosDemo(hoy: string): Record<string, UltimoRegistroEjercicio> {
  return Object.fromEntries(
    Object.entries(PESOS).map(([id, peso]) => [
      id,
      {
        fecha: mover(hoy, -7),
        mejorPeso: peso,
        series: [1, 2, 3, 4].map((numeroSerie) => ({ numeroSerie, peso, repeticiones: 10 })),
      },
    ]),
  );
}

export function historialDemo(hoy: string): { sesiones: SesionReciente[]; actividades: ActividadExtra[] } {
  const lunes = inicioDeSemana(hoy);
  const sesiones: SesionReciente[] = [];
  const actividades: ActividadExtra[] = [];
  // Días entrenados por semana, de la actual hacia atrás; la actual todavía va por la mitad.
  [1, 3, 3, 4, 3, 2, 3, 3, 1, 3].forEach((dias, atras) => {
    const base = mover(lunes, -7 * atras);
    for (let i = 0; i < dias; i++) {
      const fecha = mover(base, [0, 2, 4, 5][i]);
      if (fecha > hoy) continue;
      const numero = (i % 3) + 1;
      sesiones.push({
        id: `s-${fecha}`,
        fecha,
        etiqueta: `Día ${numero}`,
        duracionSegundos: 3300 + i * 240,
        ejercicios: bloquesDe("x", numero).flatMap((b) => b.ejercicios).map((e) => ({ nombre: e.nombre, series: e.series })),
      });
    }
    const domingo = mover(base, 6);
    if (atras % 2 === 1) {
      actividades.push({ id: `a-${domingo}`, fecha: domingo, tipo: "running", nombre: null, duracionMinutos: 45, intensidad: 6, notas: null, actividadFijaId: null });
    }
  });
  const reciente = (a: { fecha: string }, b: { fecha: string }) => b.fecha.localeCompare(a.fecha);
  return { sesiones: sesiones.sort(reciente), actividades: actividades.sort(reciente) };
}

export function marcasDemo(hoy: string): MarcaEjercicio[] {
  return (
    [
      ["Hip thrust con barra", 90, 20],
      ["Sentadilla en Smith", 60, 12.5],
      ["Peso muerto rumano", 50, 10],
      ["Jalón al pecho", 40, 5],
      ["Press de banca en Smith", 32, 4],
      ["Remo abierto con mancuerna", 16, 2],
    ] as const
  ).map(([nombre, mejorPeso, mejora], i) => ({
    ejercicioId: `m${i}`,
    nombre,
    mejorPeso,
    mejora,
    fechaMejor: mover(hoy, -3 - i * 2),
    ultimaFecha: mover(hoy, -3 - i * 2),
    ultimoPeso: mejorPeso,
    veces: 8,
  }));
}

const cat = (slug: string, nombre: string, orden: number) => ({ id: slug, slug, nombre, orden });

export const CATALOGOS_DEMO: CatalogosNutricion = {
  objetivos: [
    { ...cat("descenso-de-peso", "Descenso de peso", 1), descripcion: "Comidas completas y livianas." },
    { ...cat("ganar-masa-muscular", "Ganar masa muscular", 2), descripcion: "Más energía y proteína." },
    { ...cat("mantenimiento", "Mantenimiento", 3), descripcion: "Equilibrio para todos los días." },
    { ...cat("suplementacion", "Suplementación", 4), descripcion: "Qué es cada suplemento." },
  ],
  categorias: [cat("desayuno", "Desayuno", 1), cat("almuerzo", "Almuerzo", 2), cat("merienda", "Merienda", 3), cat("cena", "Cena", 4), cat("colacion", "Colación", 5)],
  etiquetas: [cat("rapida", "Rápida", 1)],
};

/** Nombre, comidas, ingredientes y una foto de las que ya usa la app. */
const RECETAS: [string, string[], string, string][] = [
  ["Bowl de frutas", ["desayuno", "merienda", "colacion"], "Banana, frutillas, arándanos", "/bowl/quieto.webp"],
  ["Licuado de cacao", ["desayuno", "merienda", "colacion"], "Leche, banana, cacao", "/demo/licuado.webp"],
  ["Ensalada con pollo, palta y quinoa", ["almuerzo", "cena"], "Pollo, palta, quinoa", "/demo/ensalada.webp"],
  ["Carne con arroz y verduras", ["almuerzo", "cena"], "Carne, arroz, brócoli", "/demo/carne.webp"],
  ["Pasta con pollo y brócoli", ["almuerzo", "cena"], "Fideos, pollo, brócoli", "/demo/pasta.webp"],
];

export const RECETAS_DEMO: RecetaNutricion[] = RECETAS.map(([nombre, comidas, ingredientes, foto], i) => ({
  id: `receta-${i}`,
  slug: `ejemplo-${i}`,
  nombre,
  descripcion: "Receta de ejemplo para la versión de prueba.",
  imagenPath: null,
  imagenUrl: foto,
  videoUrl: null,
  estado: "publicada",
  creadoEn: "2026-12-01T12:00:00Z",
  actualizadoEn: "2026-12-01T12:00:00Z",
  // Todas van con cualquier objetivo menos Suplementación: así cualquier IMC muestra recetas.
  objetivos: CATALOGOS_DEMO.objetivos.slice(0, 3),
  categorias: CATALOGOS_DEMO.categorias.filter((c) => comidas.includes(c.slug)),
  etiquetas: CATALOGOS_DEMO.etiquetas,
  ingredientes: ingredientes.split(", ").map((ingrediente, orden) => ({ id: `${i}-${orden}`, nombre: ingrediente, orden, cantidad: 100, unidad: "g" })),
  pasos: [{ id: `paso-${i}`, descripcion: "Mezclá todo y serví.", orden: 1 }],
}));

/** La semana actual con comidas cargadas hasta hoy, agrupadas por mes como las pide la agenda. */
export function agendaDemo(hoy: string): { clave: string; comidas: ComidaAgenda[] }[] {
  const semana = diasDeLaSemana(hoy);
  const comidas = semana
    .filter((fecha) => fecha <= hoy)
    .flatMap((fecha, dia) =>
      CATALOGOS_DEMO.categorias.slice(0, fecha === hoy ? 2 : 4).map((categoria): ComidaAgenda => {
        const opciones = RECETAS_DEMO.filter((r) => r.categorias.some((c) => c.id === categoria.id));
        return {
          id: `${fecha}-${categoria.id}`,
          fecha,
          categoriaId: categoria.id,
          creadoEn: `${fecha}T12:00:00Z`,
          receta: opciones[dia % opciones.length],
          textoLibre: null,
        };
      }),
    );
  return [...new Set(semana.map((f) => f.slice(0, 7)))].map((clave) => ({
    clave,
    comidas: comidas.filter((c) => c.fecha.startsWith(clave)),
  }));
}

import { agruparEnCorridas, cantidadDeVueltas, esGrupoSeguido, nombreDeGrupo } from "../agrupamiento";
import { DESCANSO_POR_DEFECTO, descansoEfectivo } from "../descanso";
import { aSegundos, formatearTiempo, parsearRepeticiones, partirTiempo, type TipoMedida, type UnidadTiempo } from "../repeticiones";
import { minutosDelCiclo, type Modalidad } from "../bloques-cronometrados";
import { parsearBajadas } from "../drop-set";
import type { OpcionesExport } from "./tipos";

/**
 * Del plan guardado a un documento ya resuelto: numeración, textos, qué se
 * muestra y qué no. Módulo puro (sin React, sin Supabase, sin fetch): el
 * dibujo del PDF sólo recorre esto. El papel dice lo mismo que la app porque
 * usa los mismos helpers de formato.
 */

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

export type EjercicioEntrada = {
  nombre: string;
  series: number;
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  descansoSegundos: number | null;
  /** Drop set: repeticiones de cada bajada ("8-6-10"), o null. Ver lib/drop-set.ts. */
  bajadas?: string | null;
  /** URL de una imagen real del ejercicio (nunca una miniatura de YouTube), o null. */
  fotoUrl: string | null;
  /** Id o URL del video de YouTube, o null. */
  videoValor: string | null;
};

export type BloqueEntrada = {
  nombre: string;
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: EjercicioEntrada[];
};

export type DiaEntrada = {
  id: string;
  numeroSemana: number;
  numeroDia: number;
  nombre: string | null;
  mensajePrevio: string | null;
  bloques: BloqueEntrada[];
};

export type PeriodoEntrada = {
  /** null = vigente. */
  numero: number | null;
  inicio: string | null;
  fin: string | null;
  mensaje: string | null;
};

// ---------------------------------------------------------------------------
// Salida
// ---------------------------------------------------------------------------

export type CasilleroMedida = "reps" | "tiempo";

export type EjercicioDoc = {
  /** "3" (suelto) o "3B" (parte de un grupo / circuito de un AMRAP). Vacío en los minutos de un EMOM. */
  etiqueta: string;
  nombre: string;
  /** Corta, para el título de la tarjeta: "4 × 10", "3 × 30 s c/lado", "3 × fallo", "8 · 8 · 6 · 4". */
  prescripcion: string;
  /** En palabras, para Lectura fácil: "4 series de 10 repeticiones". */
  prescripcionLarga: string;
  nota: string | null;
  /** "1:30" sólo si corresponde mostrarlo. */
  descanso: string | null;
  fotoUrl: string | null;
  videoUrl: string | null;
  /** Filas para anotar (una por serie, o una por bajada en un drop set). 0 en circuitos cronometrados. */
  seriesParaAnotar: number;
  /** Drop set: bajadas por serie, para numerar los casilleros 1.1, 1.2…; 0 si no es. */
  bajadasParaAnotar: number;
  anotarPeso: boolean;
  anotarMedida: CasilleroMedida;
  porLado: boolean;
};

/** Una corrida del plan: un ejercicio suelto, o un grupo alternado (biserie, triserie, circuito). */
export type PasoDoc = {
  numero: number;
  /** null = ejercicio suelto. */
  grupo: { nombre: string; vueltas: number; seguido: boolean } | null;
  ejercicios: EjercicioDoc[];
};

export type MinutoEmom = { minuto: number; ejercicios: EjercicioDoc[] };

export type BloqueDoc =
  | { tipo: "normal"; nombre: string; pasos: PasoDoc[] }
  | {
      tipo: "amrap";
      nombre: string;
      numero: number;
      minutos: number;
      frase: string;
      ejercicios: EjercicioDoc[];
    }
  | {
      tipo: "emom";
      nombre: string;
      numero: number;
      vueltas: number;
      minutosPorVuelta: number;
      minutosTotales: number;
      frase: string;
      minutos: MinutoEmom[];
    };

export type DiaDoc = {
  id: string;
  numeroSemana: number;
  numeroDia: number;
  /** "SEMANA 2 · DÍA 3" */
  eyebrow: string;
  titulo: string;
  resumen: string;
  mensajePrevio: string | null;
  bloques: BloqueDoc[];
  vacio: boolean;
};

export type PortadaDoc = {
  alumno: string;
  titulo: string;
  periodo: string | null;
  incluye: string;
  fechas: string | null;
  mensaje: string | null;
};

export type ItemLeyenda = { clave: string; titulo: string; texto: string };

export type DocumentoModelo = {
  alumno: string;
  opciones: OpcionesExport;
  portada: PortadaDoc | null;
  leyenda: ItemLeyenda[];
  /** Materiales que Rami escribe antes de exportar, ya limpios (uno por renglón). Vacío = no se dibuja la sección. */
  materiales: string[];
  dias: DiaDoc[];
  nombreArchivo: string;
};

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

const MULTIPLICAR = "×";

/** "30 s", "2:30" → "30 s", "2 min 30 s" para leer en voz alta. */
function duracionCorta(segundos: number): string {
  const { minutos, segundos: s } = partirTiempo(segundos);
  if (minutos === 0) return `${s} s`;
  return s === 0 ? `${minutos} min` : `${minutos}:${String(s).padStart(2, "0")}`;
}

function duracionLarga(segundos: number): string {
  const { minutos, segundos: s } = partirTiempo(segundos);
  if (minutos === 0) return `${s} segundos`;
  if (s === 0) return `${minutos} minuto${minutos === 1 ? "" : "s"}`;
  return `${minutos} min ${s} s`;
}

type Medibles = Pick<
  EjercicioEntrada,
  "series" | "repeticiones" | "porLado" | "tipoMedida" | "unidadTiempo" | "alFallo" | "bajadas"
>;

function valoresCortos(e: Medibles): string[] {
  return parsearRepeticiones(e.repeticiones).map((v) =>
    e.tipoMedida === "tiempo" ? duracionCorta(aSegundos(v, e.unidadTiempo)) : String(v),
  );
}

/** Título de la tarjeta: lo primero que lee el alumno. */
export function prescripcionCorta(e: Medibles): string {
  const lado = e.porLado ? " c/lado" : "";
  const bajadas = parsearBajadas(e.bajadas);
  if (bajadas) {
    return `${e.series} ${MULTIPLICAR} drop set ${e.alFallo ? `al fallo (${bajadas.length} bajadas)` : bajadas.join(" · ")}${lado}`;
  }
  if (e.alFallo) return `${e.series} ${MULTIPLICAR} fallo${lado}`;
  const valores = valoresCortos(e);
  if (valores.length > 1) return `${valores.join(" · ")}${lado}`;
  return `${e.series} ${MULTIPLICAR} ${valores[0] ?? "0"}${lado}`;
}

/** La misma idea en palabras, sin símbolos: para Lectura fácil. */
export function prescripcionEnPalabras(e: Medibles): string {
  const lado = e.porLado ? ", de cada lado" : "";
  const series = `${e.series} serie${e.series === 1 ? "" : "s"}`;
  const bajadas = parsearBajadas(e.bajadas);
  if (bajadas) {
    const como = e.alFallo
      ? `${bajadas.length} bajadas de peso, cada una al fallo`
      : `${bajadas.slice(0, -1).join(", ")} y ${bajadas[bajadas.length - 1]} repeticiones, bajando el peso sin descansar`;
    return `${series} en drop set${lado}: ${como}`;
  }
  if (e.alFallo) return `${series} al fallo${lado}`;
  const valores = parsearRepeticiones(e.repeticiones);
  if (valores.length > 1) {
    const lista = valores.map((v) => (e.tipoMedida === "tiempo" ? duracionLarga(aSegundos(v, e.unidadTiempo)) : String(v)));
    const unidad = e.tipoMedida === "tiempo" ? "" : " repeticiones";
    return `${series}: ${lista.join(", ")}${unidad}${lado}`;
  }
  const v = valores[0] ?? 0;
  if (e.tipoMedida === "tiempo") return `${series} de ${duracionLarga(aSegundos(v, e.unidadTiempo))}${lado}`;
  return `${series} de ${v} ${v === 1 ? "repetición" : "repeticiones"}${lado}`;
}

/** Lo que se hace en un paso de un circuito (AMRAP/EMOM): una sola vuelta, sin series. "10", "30 s", "12 c/lado". */
export function prescripcionCircuito(e: Medibles): string {
  const valor = parsearRepeticiones(e.repeticiones)[0] ?? 0;
  const base = e.tipoMedida === "tiempo" ? duracionCorta(aSegundos(valor, e.unidadTiempo)) : String(valor);
  return e.porLado ? `${base} c/lado` : base;
}

/** Link al video: el valor guardado es el id de YouTube, o a veces una URL entera. */
export function urlVideo(valor: string | null | undefined): string | null {
  const v = valor?.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  if (!/^[\w-]{6,20}$/.test(v)) return null;
  return `https://youtu.be/${v}`;
}

/** El descanso se muestra si es distinto del de siempre (o siempre, en Lectura fácil). */
function textoDescanso(descansoSegundos: number | null, siempre: boolean): string | null {
  const segundos = descansoEfectivo(descansoSegundos);
  if (!siempre && segundos === DESCANSO_POR_DEFECTO) return null;
  return formatearTiempo(segundos).replace(/^(\d+)s$/, "$1 s");
}

function limpiarNota(nota: string | null): string | null {
  const t = nota?.replace(/\r\n/g, "\n").trim();
  return t ? t : null;
}

function armarEjercicio(
  e: EjercicioEntrada,
  etiqueta: string,
  opciones: OpcionesExport,
  circuito: boolean,
): EjercicioDoc {
  const facil = opciones.estilo === "lectura-facil";
  const cantidadBajadas = parsearBajadas(e.bajadas)?.length ?? 0;
  return {
    etiqueta,
    nombre: e.nombre,
    prescripcion: circuito ? prescripcionCircuito(e) : prescripcionCorta(e),
    prescripcionLarga: circuito ? prescripcionCircuito(e) : prescripcionEnPalabras(e),
    nota: limpiarNota(e.observaciones),
    descanso: circuito ? null : textoDescanso(e.descansoSegundos, facil),
    fotoUrl: opciones.fotos ? e.fotoUrl : null,
    videoUrl: opciones.qr ? urlVideo(e.videoValor) : null,
    seriesParaAnotar: circuito ? 0 : Math.max(0, e.series) * (cantidadBajadas || 1),
    bajadasParaAnotar: circuito ? 0 : cantidadBajadas,
    anotarPeso: !e.sinPeso,
    anotarMedida: e.tipoMedida === "tiempo" ? "tiempo" : "reps",
    porLado: e.porLado,
  };
}

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function letra(indice: number): string {
  return LETRAS[indice] ?? String(indice + 1);
}

// ---------------------------------------------------------------------------
// Día
// ---------------------------------------------------------------------------

function armarBloque(
  bloque: BloqueEntrada,
  numeroInicial: number,
  opciones: OpcionesExport,
): { bloque: BloqueDoc; siguiente: number } {
  if (bloque.modalidad === "amrap") {
    const segundos = bloque.duracionSegundos ?? 0;
    const minutos = Math.round(segundos / 60);
    return {
      siguiente: numeroInicial + 1,
      bloque: {
        tipo: "amrap",
        nombre: bloque.nombre,
        numero: numeroInicial,
        minutos,
        frase: `Hacé tantas vueltas como puedas de este circuito en ${minutos} minuto${minutos === 1 ? "" : "s"}.`,
        ejercicios: bloque.ejercicios.map((e, i) => armarEjercicio(e, `${numeroInicial}${letra(i)}`, opciones, true)),
      },
    };
  }

  if (bloque.modalidad === "emom") {
    const vueltas = bloque.vueltas ?? 0;
    const corridas = agruparEnCorridas(bloque.ejercicios);
    const porVuelta = minutosDelCiclo(bloque.ejercicios);
    return {
      siguiente: numeroInicial + 1,
      bloque: {
        tipo: "emom",
        nombre: bloque.nombre,
        numero: numeroInicial,
        vueltas,
        minutosPorVuelta: porVuelta,
        minutosTotales: porVuelta * vueltas,
        frase:
          "Al empezar cada minuto, hacé lo que dice ese minuto. Lo que te sobra del minuto es tu descanso.",
        minutos: corridas.map((corrida, i) => ({
          minuto: i + 1,
          ejercicios: corrida.map((e) => armarEjercicio(e, "", opciones, true)),
        })),
      },
    };
  }

  let numero = numeroInicial;
  const pasos: PasoDoc[] = agruparEnCorridas(bloque.ejercicios).map((corrida) => {
    const esGrupo = corrida.length > 1;
    const paso: PasoDoc = {
      numero,
      grupo: esGrupo
        ? {
            nombre: esGrupoSeguido(corrida) ? "Misma serie" : nombreDeGrupo(corrida.length),
            vueltas: cantidadDeVueltas(corrida),
            seguido: esGrupoSeguido(corrida),
          }
        : null,
      ejercicios: corrida.map((e, i) => armarEjercicio(e, esGrupo ? `${numero}${letra(i)}` : String(numero), opciones, false)),
    };
    numero += 1;
    return paso;
  });
  return { bloque: { tipo: "normal", nombre: bloque.nombre, pasos }, siguiente: numero };
}

function pluralizar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function armarDia(dia: DiaEntrada, opciones: OpcionesExport): DiaDoc {
  let numero = 1;
  const bloques: BloqueDoc[] = [];
  let ejerciciosTotales = 0;
  for (const b of dia.bloques) {
    if (b.ejercicios.length === 0) continue; // un bloque sin ejercicios no se dibuja
    const r = armarBloque(b, numero, opciones);
    numero = r.siguiente;
    bloques.push(r.bloque);
    ejerciciosTotales += b.ejercicios.length;
  }
  const vacio = bloques.length === 0;
  return {
    id: dia.id,
    numeroSemana: dia.numeroSemana,
    numeroDia: dia.numeroDia,
    eyebrow: `SEMANA ${dia.numeroSemana} · DÍA ${dia.numeroDia}`,
    titulo: dia.nombre?.trim() || `Día ${dia.numeroDia}`,
    resumen: vacio
      ? ""
      : `${pluralizar(bloques.length, "bloque", "bloques")} · ${pluralizar(ejerciciosTotales, "ejercicio", "ejercicios")}`,
    mensajePrevio: limpiarNota(dia.mensajePrevio),
    bloques,
    vacio,
  };
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------

/** Lo que aparece en el documento decide qué se explica en "Cómo leer esta guía". */
export function armarLeyenda(dias: DiaEntrada[], opciones: OpcionesExport): ItemLeyenda[] {
  const usa = { lado: false, fallo: false, tiempo: false, grupo: false, seguido: false, amrap: false, emom: false, variable: false, normal: false, dropSet: false };
  for (const d of dias) {
    for (const b of d.bloques) {
      if (b.ejercicios.length === 0) continue;
      if (b.modalidad === "amrap") usa.amrap = true;
      else if (b.modalidad === "emom") usa.emom = true;
      else {
        usa.normal = true;
        for (const corrida of agruparEnCorridas(b.ejercicios)) {
          if (corrida.length < 2) continue;
          if (esGrupoSeguido(corrida)) usa.seguido = true;
          else usa.grupo = true;
        }
      }
      for (const e of b.ejercicios) {
        if (e.porLado) usa.lado = true;
        if (e.alFallo) usa.fallo = true;
        if (e.tipoMedida === "tiempo") usa.tiempo = true;
        if (e.bajadas) usa.dropSet = true;
        else if (e.repeticiones.includes("-")) usa.variable = true;
      }
    }
  }
  const items: ItemLeyenda[] = [];
  if (usa.normal) {
    items.push({ clave: "series", titulo: "4 × 10", texto: "Son 4 series de 10 repeticiones. Una serie es una tanda de repeticiones seguidas; entre una y otra descansás." });
  }
  if (usa.variable) {
    items.push({ clave: "variable", titulo: "8 · 8 · 6", texto: "Cada número es una serie: en cada una hacés una cantidad distinta de repeticiones." });
  }
  if (usa.dropSet) {
    items.push({ clave: "drop-set", titulo: "Drop set", texto: "Cada serie se hace en bajadas seguidas: hacés las repeticiones del primer número, bajás el peso y seguís con el siguiente, sin descansar. Descansás recién al terminar la serie." });
  }
  if (usa.lado) items.push({ clave: "lado", titulo: "c/lado", texto: "Se hace de los dos lados: la cantidad indicada es para cada lado." });
  if (usa.fallo) items.push({ clave: "fallo", titulo: "Al fallo", texto: "Hacé las repeticiones que puedas con buena técnica, sin llegar a perder el control del movimiento." });
  if (usa.tiempo) items.push({ clave: "tiempo", titulo: "30 s · 2:30", texto: "Ejercicios por tiempo: segundos (s) o minutos y segundos." });
  if (usa.grupo) {
    items.push({ clave: "grupo", titulo: "Biserie · Triserie", texto: "Ejercicios unidos por una línea. Hacés uno, pasás al siguiente, y cuando terminás todos es una vuelta. Se numeran 3A, 3B…" });
  }
  if (usa.seguido) {
    items.push({ clave: "seguidos", titulo: "Misma serie", texto: "Ejercicios unidos por una línea que se hacen seguidos, sin parar. Cuando terminás todos es una serie, y ahí descansás." });
  }
  if (usa.amrap) items.push({ clave: "amrap", titulo: "AMRAP", texto: "Un circuito que repetís las veces que puedas durante el tiempo indicado. Al final anotás cuántas vueltas completaste." });
  if (usa.emom) items.push({ clave: "emom", titulo: "EMOM", texto: "Cada minuto empieza un ejercicio nuevo: hacés lo indicado y descansás lo que te sobre del minuto." });
  if (opciones.anotar) {
    items.push({ clave: "anotar", titulo: "Para anotar", texto: "Completá los casilleros en cada serie. Después podés sacarle una foto a la hoja y mandársela a tu profe." });
  }
  if (opciones.qr) items.push({ clave: "qr", titulo: "Video", texto: "Escaneá el código QR con la cámara del celular para ver cómo se hace el ejercicio." });
  return items;
}

function sinCaracteresInvalidos(texto: string): string {
  return texto
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .trim();
}

export type DescripcionSeleccion = {
  alcance: "dia" | "semana" | "periodo" | "personalizado";
  dias: { numeroSemana: number; numeroDia: number }[];
};

/** "Semana 2", "Semana 1 Día 3", "Período completo", "Selección" (con el período archivado si hay). */
export function etiquetaSeleccion(sel: DescripcionSeleccion, periodo: PeriodoEntrada): string {
  const semanas = [...new Set(sel.dias.map((d) => d.numeroSemana))].sort((a, b) => a - b);
  let base: string;
  if (sel.alcance === "dia" && sel.dias.length === 1) {
    base = `Semana ${sel.dias[0].numeroSemana} Día ${sel.dias[0].numeroDia}`;
  } else if (sel.alcance === "semana" && semanas.length === 1) {
    base = `Semana ${semanas[0]}`;
  } else if (sel.alcance === "periodo") {
    base = "Período completo";
  } else {
    base = "Selección";
  }
  return periodo.numero !== null && sel.alcance !== "periodo" ? `Período ${periodo.numero} ${base}` : base;
}

export function nombreArchivoPdf(alumno: string, etiqueta: string): string {
  const nombre = sinCaracteresInvalidos(alumno) || "Alumno";
  return `Rutina - ${nombre} - ${sinCaracteresInvalidos(etiqueta)}.pdf`;
}

function fechaDMA(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

function armarPortada(
  alumno: string,
  dias: DiaDoc[],
  periodo: PeriodoEntrada,
  etiqueta: string,
): PortadaDoc {
  const semanas = [...new Set(dias.map((d) => d.numeroSemana))].sort((a, b) => a - b);
  const rangoSemanas =
    semanas.length === 0
      ? ""
      : semanas.length === 1
        ? `Semana ${semanas[0]}`
        : `Semanas ${semanas[0]} a ${semanas[semanas.length - 1]}`;
  const diasConContenido = dias.filter((d) => !d.vacio).length;
  const partes = [rangoSemanas, pluralizar(diasConContenido, "día de entrenamiento", "días de entrenamiento")].filter(Boolean);
  return {
    alumno,
    titulo: "PLAN DE ENTRENAMIENTO",
    periodo: periodo.numero !== null ? `Período ${periodo.numero}` : etiqueta === "Período completo" ? "Período actual" : null,
    incluye: partes.join(" · "),
    fechas: periodo.inicio && periodo.fin ? `${fechaDMA(periodo.inicio)} al ${fechaDMA(periodo.fin)}` : null,
    mensaje: limpiarNota(periodo.mensaje),
  };
}

/** Orden del plan: semana y después día, sin importar en qué orden se tildó. */
export function ordenarDias<T extends { numeroSemana: number; numeroDia: number }>(dias: T[]): T[] {
  return [...dias].sort((a, b) => a.numeroSemana - b.numeroSemana || a.numeroDia - b.numeroDia);
}

export const MAX_MATERIALES = 40;
export const MAX_LARGO_MATERIAL = 120;

/**
 * El texto libre del panel, uno por renglón, a una lista limpia: sin viñetas
 * que el admin haya escrito a mano ("- ", "• "), sin renglones vacíos ni repetidos.
 */
export function limpiarMateriales(texto: string | null | undefined): string[] {
  if (!texto) return [];
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const crudo of texto.split(/\r\n|\r|\n/)) {
    const item = crudo
      .replace(/^\s*(?:[-*•·–—]|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_LARGO_MATERIAL);
    const clave = item.toLowerCase();
    if (!item || vistos.has(clave)) continue;
    vistos.add(clave);
    lista.push(item);
    if (lista.length >= MAX_MATERIALES) break;
  }
  return lista;
}

export function armarDocumento(args: {
  alumno: string;
  periodo: PeriodoEntrada;
  dias: DiaEntrada[];
  alcance: DescripcionSeleccion["alcance"];
  opciones: OpcionesExport;
  materiales?: string | null;
}): DocumentoModelo {
  const ordenados = ordenarDias(args.dias);
  const dias = ordenados.map((d) => armarDia(d, args.opciones));
  const etiqueta = etiquetaSeleccion({ alcance: args.alcance, dias: ordenados }, args.periodo);
  return {
    alumno: args.alumno,
    opciones: args.opciones,
    portada: args.opciones.portada ? armarPortada(args.alumno, dias, args.periodo, etiqueta) : null,
    leyenda: armarLeyenda(ordenados, args.opciones),
    materiales: limpiarMateriales(args.materiales),
    dias,
    nombreArchivo: nombreArchivoPdf(args.alumno, etiqueta),
  };
}

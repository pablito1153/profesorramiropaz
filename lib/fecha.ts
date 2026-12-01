const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/**
 * "Hoy" según el huso horario de Argentina (GMT-3), sin importar en qué huso
 * corre el servidor (Vercel corre en UTC). El Date que devuelve representa
 * el día calendario argentino como fecha local: el resto del código puede
 * seguir usando getFullYear/getMonth/getDate/setDate sobre él con total
 * normalidad, porque esas operaciones son consistentes entre sí sin
 * importar el huso real de la máquina.
 */
export function hoyArgentina(): Date {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const obtener = (tipo: "year" | "month" | "day") => Number(partes.find((p) => p.type === tipo)?.value);
  return new Date(obtener("year"), obtener("month") - 1, obtener("day"));
}

/** Formatea un Date "de calendario" (ver `hoyArgentina`) como "YYYY-MM-DD". */
export function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Igual que `fechaISO(hoyArgentina())` pero para un timestamp cualquiera (ej.
 * `sesiones.created_at`): convierte ese instante a su día calendario en
 * Argentina (GMT-3), no en el huso del servidor. Se usa para el heatmap y la
 * racha, que ahora se calculan sobre cuándo se completó realmente un día
 * (created_at) en vez de una fecha planificada.
 */
export function fechaISODesdeTimestamp(iso: string): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const obtener = (tipo: "year" | "month" | "day") => partes.find((p) => p.type === tipo)?.value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}

/**
 * Cuántos días calendario argentinos pasaron entre un timestamp y hoy. Se usa
 * para la columna "última actividad" del panel de alumnos.
 *
 * Compara días de calendario, no instantes: una sesión de anoche a las 23:00 y
 * una de esta mañana a las 07:00 dan 1 y 0 respectivamente, aunque las separen
 * ocho horas. Es lo que se espera al leer "ayer" y "hoy".
 *
 * `hoy` se puede inyectar para poder testearlo sin depender del día real.
 */
export function diasDesde(timestamp: string, hoy: Date = hoyArgentina()): number {
  const [anio, mes, dia] = fechaISODesdeTimestamp(timestamp).split("-").map(Number);
  const entonces = new Date(anio, mes - 1, dia);
  return Math.round((hoy.getTime() - entonces.getTime()) / 86_400_000);
}

/**
 * ISO de un instante real (no de un "Date de calendario"): las 00:00:00 del
 * día `fecha` en huso horario de Argentina (GMT-3, sin horario de verano, por
 * eso el offset fijo `-03:00`). A diferencia de `fecha.toISOString()` —que
 * interpretaría `fecha` como medianoche en el huso del servidor (UTC en
 * Vercel), corriendo el instante 3hs— esto da el límite de día correcto en
 * Argentina. Se usa para armar límites `gte`/`lt` sobre columnas
 * timestamptz (ej. `sesiones.created_at`).
 */
export function inicioDeDiaArgentinaISO(fecha: Date): string {
  return `${fechaISO(fecha)}T00:00:00-03:00`;
}

/** Fecha y hora actuales en Argentina, como partes "YYYY-MM-DD" y "HH:MM". */
export function ahoraArgentina(): { fecha: string; hora: string } {
  return fechaYHoraArgentina(new Date());
}

/** Fecha y hora de un instante cualquiera en Argentina, como partes "YYYY-MM-DD" y "HH:MM". */
function fechaYHoraArgentina(instante: Date): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    // h23 y no hour12:false: algunos runtimes devuelven "24" para la medianoche.
    hourCycle: "h23",
  }).formatToParts(instante);
  const obtener = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "00";
  return {
    fecha: `${obtener("year")}-${obtener("month")}-${obtener("day")}`,
    hora: `${obtener("hour")}:${obtener("minute")}`,
  };
}

/** "HH:MM" de un instante en Argentina (la hora de un mensaje). */
export function horaArgentina(iso: string): string {
  return fechaYHoraArgentina(new Date(iso)).hora;
}

const DIAS_ABREVIADOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/**
 * Cuándo pasó algo, para leer de un vistazo (la hora de cada notificación del
 * admin): "recién", "hace 5 min", "hace 3 h", "ayer 18:40", "vie 09:05" en la
 * última semana y "28/09" (o "15/12/25" si es de otro año) más atrás.
 *
 * Minutos y horas cuentan tiempo transcurrido; "ayer" y el día de la semana
 * cuentan días de calendario argentinos, como `diasDesde`. `ahora` se puede
 * inyectar para testearlo.
 */
export function momentoRelativo(iso: string, ahora: Date = new Date()): string {
  const instante = new Date(iso);
  const segundos = (ahora.getTime() - instante.getTime()) / 1000;
  if (segundos < 60) return "recién";
  if (segundos < 3600) return `hace ${Math.floor(segundos / 60)} min`;

  const entonces = fechaYHoraArgentina(instante);
  const hoy = fechaYHoraArgentina(ahora).fecha;
  const [anio, mes, dia] = entonces.fecha.split("-").map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split("-").map(Number);
  const dias = Math.round((Date.UTC(anioHoy, mesHoy - 1, diaHoy) - Date.UTC(anio, mes - 1, dia)) / 86_400_000);

  if (dias === 0) return `hace ${Math.floor(segundos / 3600)} h`;
  if (dias === 1) return `ayer ${entonces.hora}`;
  if (dias < 7) return `${DIAS_ABREVIADOS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()]} ${entonces.hora}`;
  const diaMes = `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
  return anio === anioHoy ? diaMes : `${diaMes}/${String(anio).slice(-2)}`;
}

/**
 * Si un turno ("YYYY-MM-DD" + "HH:MM") todavía no pasó, en hora de Argentina.
 *
 * Mira la hora y no sólo el día a propósito: un turno de hoy más temprano ya
 * pasó, y tratarlo como vigente impedía sacar uno nuevo el mismo día. La
 * comparación es lexicográfica, que funciona porque ambos formatos son de
 * ancho fijo y van de la unidad más grande a la más chica.
 */
export function esTurnoFuturo(fecha: string, hora: string): boolean {
  const ahora = ahoraArgentina();
  return `${fecha}T${hora.slice(0, 5)}` > `${ahora.fecha}T${ahora.hora}`;
}

/**
 * Número de semana activa (1-indexed) de un ciclo que arrancó en
 * `periodoInicio` ("YYYY-MM-DD", el Día 1 de la Semana 1), calculado a partir
 * de `hoy` (un Date "de calendario", ver `hoyArgentina`). La Semana N ocupa
 * los 7 días corridos desde `periodoInicio + 7×(N−1)` — no necesariamente
 * lunes a domingo real, arranca el día de la semana que se haya elegido como
 * inicio.
 */
export function numeroSemanaActiva(periodoInicio: string, hoy: Date): number {
  const [anio, mes, dia] = periodoInicio.split("-").map(Number);
  const inicio = new Date(anio, mes - 1, dia);
  const dias = Math.floor((hoy.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
  return Math.floor(dias / 7) + 1;
}

/**
 * Último día de acceso para un ciclo de `cantidadSemanas` semanas que
 * arranca en `periodoInicio` ("YYYY-MM-DD") — el último de los 7 días de la
 * Semana `cantidadSemanas`, mismo ancho de semana que usa `numeroSemanaActiva`
 * (así el período de acceso siempre cierra justo al final de la última
 * semana planificada, ni un día antes ni uno de más).
 */
export function fechaFinDesdeSemanas(periodoInicio: string, cantidadSemanas: number): string {
  const [anio, mes, dia] = periodoInicio.split("-").map(Number);
  const fin = new Date(anio, mes - 1, dia);
  fin.setDate(fin.getDate() + cantidadSemanas * 7 - 1);
  return fechaISO(fin);
}

/**
 * "DD/MM" para mostrar. Toma la fecha como día calendario suelto (sin huso):
 * `new Date("2026-07-30")` la interpretaría como UTC y en Argentina mostraría
 * el día anterior, así que se parsea a mano.
 */
export function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

/** "DD/MM/YYYY" para mostrar, mismo cuidado con el huso que `fechaCorta`. Usada por el historial de IMC. */
export function fechaCortaConAnio(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** El año en curso según el huso de Argentina. Lo usa el copyright del footer, para no tener que tocarlo cada 1 de enero. */
export function anioActual(): number {
  return hoyArgentina().getFullYear();
}

/**
 * Parsea un parámetro de mes ("YYYY-MM", de un `searchParams` de URL) a
 * {anio, mes}, cayendo al mes actual (Argentina) si falta, tiene formato
 * inválido, o el mes está fuera de rango 1-12. Usado por las páginas de
 * Finanzas que aceptan `?mes=` para no divergir en la validación.
 */
export function parsearMes(mesParam: string | undefined): { anio: number; mes: number } {
  const hoy = hoyArgentina();
  const actual = { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 };
  if (!mesParam || !/^\d{4}-\d{2}$/.test(mesParam)) return actual;
  const [anio, mes] = mesParam.split("-").map(Number);
  if (mes < 1 || mes > 12) return actual;
  return { anio, mes };
}

/** Hasta qué día del mes se sigue anotando el ahorro del mes que terminó. */
export const DIA_LIMITE_AHORRO_MES_ANTERIOR = 5;

/**
 * El mes que la pestaña Ahorro abre cuando no se pidió ninguno: durante los
 * primeros días de un mes lo que se anota es lo que sobró del anterior (el
 * actual recién empieza), así que abre en ese. Después, en el mes actual.
 */
export function mesInicialAhorro(hoy: Date = hoyArgentina()): { anio: number; mes: number } {
  const base = hoy.getDate() <= DIA_LIMITE_AHORRO_MES_ANTERIOR ? new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1) : hoy;
  return { anio: base.getFullYear(), mes: base.getMonth() + 1 };
}

export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

/** El año más viejo que se acepta como nacimiento. Nadie que entrene nació antes. */
const ANIO_MINIMO = 1900;

/** Días que tiene un mes (1-12) de un año, contemplando los bisiestos. */
export function diasDelMes(mes: number, anio: number): number {
  return new Date(anio, mes, 0).getDate();
}

/**
 * "Miércoles 16 de septiembre" para el encabezado del detalle de día de la
 * Agenda de Nutrición. Mismo cuidado que `fechaCorta`: se parsea a mano para
 * no correrse un día por interpretar `fecha` como UTC.
 */
export function diaLargo(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const texto = new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).replace(",", "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "YYYY-MM-DD" del primer y último día de `mes` (1-12) de `anio` — el rango que trae un mes calendario completo de la Agenda de Nutrición en una sola consulta. */
export function rangoMes(anio: number, mes: number): { desde: string; hasta: string } {
  const mm = String(mes).padStart(2, "0");
  const ultimoDia = diasDelMes(mes, anio);
  return { desde: `${anio}-${mm}-01`, hasta: `${anio}-${mm}-${String(ultimoDia).padStart(2, "0")}` };
}

/** "YYYY-MM" de un año y mes (1-12) — clave del cache de la Agenda de Nutrición, un mes calendario a la vez. */
export function claveMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/**
 * La fecha con la que arranca una carga nueva en las planillas de Finanzas:
 * hoy si se mira el mes en curso; si no, el 1° de ese mes, para que lo cargado
 * caiga en la planilla que se está mirando.
 */
export function fechaPorDefectoDelMes(anio: number, mes: number, hoy: Date = hoyArgentina()): string {
  const hoyISO = fechaISO(hoy);
  const clave = claveMes(anio, mes);
  return hoyISO.startsWith(clave) ? hoyISO : `${clave}-01`;
}

/**
 * Los 7 días (lunes a domingo, misma convención que `construirGrillaMes`) de
 * la semana que contiene `fecha`. Usado por la vista semanal de la Agenda de
 * Nutrición — a diferencia de la grilla mensual, acá no hay relleno: los 7
 * días siempre son "reales", aunque puedan pertenecer a dos meses distintos
 * (ej. la semana del 31 de agosto al 6 de septiembre).
 */
export function diasDeLaSemana(fecha: string): string[] {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const base = new Date(anio, mes - 1, dia);
  const offset = (base.getDay() + 6) % 7; // días desde el lunes de esa semana
  return Array.from({ length: 7 }, (_, i) => fechaISO(new Date(anio, mes - 1, dia - offset + i)));
}

export type CeldaCalendario = { fecha: string; delMesActual: boolean };

/**
 * Grilla semanal (lunes a domingo, convención local) para pintar un
 * calendario mensual: los días de `mes`/`anio` más el relleno de los meses
 * lindantes que hace falta para completar semanas de 7 — así la grilla
 * siempre es un múltiplo de 7 y nunca corta una semana a la mitad.
 * `delMesActual` distingue el relleno para poder atenuarlo en vez de
 * ocultarlo (usado por la Agenda de Nutrición).
 */
export function construirGrillaMes(anio: number, mes: number): CeldaCalendario[] {
  const primerDia = new Date(anio, mes - 1, 1);
  // getDay(): 0=domingo..6=sábado. Se corrige a 0=lunes..6=domingo para que la semana arranque un lunes.
  const offsetInicio = (primerDia.getDay() + 6) % 7;
  const totalDias = diasDelMes(mes, anio);

  const celdas: CeldaCalendario[] = [];
  for (let i = offsetInicio; i > 0; i--) {
    celdas.push({ fecha: fechaISO(new Date(anio, mes - 1, 1 - i)), delMesActual: false });
  }
  for (let dia = 1; dia <= totalDias; dia++) {
    celdas.push({ fecha: fechaISO(new Date(anio, mes - 1, dia)), delMesActual: true });
  }
  for (let dia = 1; celdas.length % 7 !== 0; dia++) {
    celdas.push({ fecha: fechaISO(new Date(anio, mes, dia)), delMesActual: false });
  }
  return celdas;
}

/**
 * Arma la fecha de nacimiento en el formato `yyyy-mm-dd` que guarda la base, o
 * devuelve null si las partes no forman una fecha real. Rechaza el 31 de
 * febrero y el 29 de febrero de un año no bisiesto, que es justamente lo que
 * tres campos sueltos permiten tipear y un `<input type="date">` no.
 *
 * La usan el formulario (para avisar mientras se escribe) y el server action
 * (que es el que decide), así que no pueden discrepar.
 */
export function componerFechaNacimiento(dia: string, mes: string, anio: string): string | null {
  const d = Number(dia);
  const m = Number(mes);
  const a = Number(anio);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(a)) return null;
  if (m < 1 || m > 12) return null;
  if (a < ANIO_MINIMO || a > anioActual()) return null;
  if (d < 1 || d > diasDelMes(m, a)) return null;

  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** El camino inverso, para precargar los tres campos con lo ya guardado. */
export function partirFechaNacimiento(fecha: string | null | undefined): {
  dia: string;
  mes: string;
  anio: string;
} {
  const partes = (fecha ?? "").split("-");
  if (partes.length !== 3) return { dia: "", mes: "", anio: "" };
  return { dia: String(Number(partes[2])), mes: String(Number(partes[1])), anio: partes[0] };
}

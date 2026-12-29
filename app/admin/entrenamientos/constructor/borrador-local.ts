import { serializarBorrador, type BloqueBorrador } from "./tipos";

/**
 * Copia local de lo que el admin está editando (el día de un alumno o una
 * plantilla), para que perder internet, recargar o cerrar el navegador no se
 * lleve el trabajo.
 *
 * Va en localStorage y no en IndexedDB a propósito: un día completo pesa unos
 * pocos KB (muy lejos de la cuota), la escritura es síncrona —un `pagehide` o
 * un desmontaje alcanzan a escribirla, una transacción de IndexedDB no— y es lo
 * que ya usa el borrador de sesión del alumno (`lib/borrador-sesion.ts`).
 *
 * Sólo guarda contenido del editor: ningún token, clave ni dato de sesión.
 */

export type BorradorLocal = {
  version: 1;
  /** Epoch ms de la última modificación guardada. */
  guardadoEn: number;
  /**
   * Cómo estaba lo guardado en la base cuando se empezó a editar (ver
   * `baseDe`). Si al volver la base ya es otra, alguien más la tocó: conflicto.
   */
  base: string;
  /** Sólo el editor de plantillas tiene nombre propio. */
  nombre?: string;
  bloques: BloqueBorrador[];
};

export type ResultadoGuardadoLocal = "ok" | "sin-espacio" | "no-disponible";

/** Lo mínimo de `Storage` que se usa: permite probar sin navegador. */
export type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIJO = "editor-borrador:v1:";
const VIGENCIA_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Un borrador por usuario Y por cosa que se edita: el `adminId` en la clave es
 * lo que evita que dos admins que comparten el navegador se vean (o pisen) los
 * borradores.
 */
export function claveBorradorLocal(params: { adminId: string; tipo: string; id: string }): string {
  return `${PREFIJO}${params.adminId}:${params.tipo}:${params.id}`;
}

/** Firma del contenido (y nombre, si hay) para compararlo sin mirar claves de React. */
export function baseDe(bloques: BloqueBorrador[], nombre?: string): string {
  // `seguidoConAnterior` sólo cuenta si está prendido: así un borrador guardado
  // antes de que existiera no aparece como si otro hubiera tocado el día.
  return JSON.stringify({ n: nombre ?? null, b: serializarBorrador(bloques) }, (clave, valor) =>
    clave === "seguidoConAnterior" && valor === false ? undefined : valor,
  );
}

function almacenPorDefecto(): Almacen | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function esBorradorValido(dato: unknown): dato is BorradorLocal {
  if (typeof dato !== "object" || dato === null) return false;
  const d = dato as Record<string, unknown>;
  if (d.version !== 1) return false;
  if (typeof d.guardadoEn !== "number" || typeof d.base !== "string") return false;
  if (d.nombre !== undefined && typeof d.nombre !== "string") return false;
  if (!Array.isArray(d.bloques)) return false;
  return d.bloques.every((b) => {
    if (typeof b !== "object" || b === null) return false;
    const bloque = b as Record<string, unknown>;
    return (
      typeof bloque.clave === "string" &&
      typeof bloque.nombre === "string" &&
      Array.isArray(bloque.ejercicios) &&
      bloque.ejercicios.every((e) => {
        if (typeof e !== "object" || e === null) return false;
        const ej = e as Record<string, unknown>;
        return typeof ej.clave === "string" && typeof ej.ejercicioId === "string";
      })
    );
  });
}

/** null si no hay borrador, si está corrupto o si el storage no anda (en ese caso el editor sigue igual que siempre). */
export function leerBorradorLocal(clave: string, almacen: Almacen | null = almacenPorDefecto()): BorradorLocal | null {
  if (!almacen) return null;
  try {
    const crudo = almacen.getItem(clave);
    if (!crudo) return null;
    const dato: unknown = JSON.parse(crudo);
    if (esBorradorValido(dato)) return dato;
    // Ilegible: no hay nada que ofrecer recuperar, y dejarlo sólo estorba.
    almacen.removeItem(clave);
    return null;
  } catch {
    return null;
  }
}

function escribir(almacen: Almacen, clave: string, borrador: BorradorLocal): ResultadoGuardadoLocal {
  try {
    almacen.setItem(clave, JSON.stringify(borrador));
    return "ok";
  } catch {
    return "sin-espacio";
  }
}

/**
 * Guarda (pisa) el borrador. Nunca tira: si el storage está lleno primero
 * limpia borradores de este tipo con más de 30 días y reintenta una vez; si
 * igual no entra, avisa para que la pantalla pueda decirlo en vez de fingir
 * que está todo a salvo.
 */
export function guardarBorradorLocal(
  clave: string,
  borrador: BorradorLocal,
  almacen: Almacen | null = almacenPorDefecto(),
): ResultadoGuardadoLocal {
  if (!almacen) return "no-disponible";
  const primero = escribir(almacen, clave, borrador);
  if (primero === "ok") return "ok";
  limpiarBorradoresViejos(almacen, borrador.guardadoEn, clave);
  return escribir(almacen, clave, borrador);
}

export function borrarBorradorLocal(clave: string, almacen: Almacen | null = almacenPorDefecto()): void {
  if (!almacen) return;
  try {
    almacen.removeItem(clave);
  } catch {
    // Si falla acá, el próximo guardado exitoso lo vuelve a intentar.
  }
}

/** Saca los borradores abandonados (más de 30 días sin tocar) para que no se acumulen. */
export function limpiarBorradoresViejos(almacen: Almacen, ahora: number, excepto?: string): void {
  try {
    const viejas: string[] = [];
    for (let i = 0; i < almacen.length; i++) {
      const clave = almacen.key(i);
      if (!clave || !clave.startsWith(PREFIJO) || clave === excepto) continue;
      try {
        const dato: unknown = JSON.parse(almacen.getItem(clave) ?? "null");
        if (!esBorradorValido(dato) || ahora - dato.guardadoEn > VIGENCIA_MS) viejas.push(clave);
      } catch {
        viejas.push(clave);
      }
    }
    for (const clave of viejas) almacen.removeItem(clave);
  } catch {
    // Limpieza de cortesía: si falla no pasa nada.
  }
}

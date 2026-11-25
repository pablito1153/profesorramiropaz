import { describe, expect, it } from "vitest";
import {
  baseDe,
  borrarBorradorLocal,
  claveBorradorLocal,
  guardarBorradorLocal,
  leerBorradorLocal,
  type Almacen,
  type BorradorLocal,
} from "./borrador-local";
import { bloquesDesdePlan, nuevaClave, reservarClaves, type BloqueBorrador } from "./tipos";
import { conProteccionDeRed } from "@/components/admin/proteccion-de-red";

function almacenFalso(limiteBytes = Infinity): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    get length() {
      return datos.size;
    },
    key: (i) => [...datos.keys()][i] ?? null,
    getItem: (k) => datos.get(k) ?? null,
    removeItem: (k) => void datos.delete(k),
    setItem: (k, v) => {
      const usado = [...datos.entries()].filter(([c]) => c !== k).reduce((n, [, x]) => n + x.length, 0);
      if (usado + v.length > limiteBytes) throw new DOMException("lleno", "QuotaExceededError");
      datos.set(k, v);
    },
  };
}

function ejercicio(clave: string, extra: Partial<BloqueBorrador["ejercicios"][number]> = {}) {
  return {
    id: null,
    clave,
    ejercicioId: "e1",
    nombre: "Sentadilla",
    series: 4,
    repeticiones: "8-8-6-4",
    observaciones: "tempo lento",
    porLado: false,
    tipoMedida: "repeticiones" as const,
    unidadTiempo: "segundos" as const,
    sinPeso: false,
    alFallo: false,
    agrupadoConAnterior: false,
    descansoSegundos: 90,
    progresionSemanal: 2,
    bajadas: null,
    ...extra,
  };
}

function bloqueComplejo(): BloqueBorrador[] {
  return [
    { id: "b1", clave: "b1", nombre: "A", modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios: [ejercicio("x1"), ejercicio("ej-local-7", { agrupadoConAnterior: true })] },
    { id: null, clave: "bloque-local-3", nombre: "B", modalidad: "amrap", duracionSegundos: 720, vueltas: null, ejercicios: [ejercicio("ej-local-9", { series: 1, repeticiones: "10" })] },
  ];
}

function borrador(bloques: BloqueBorrador[], extra: Partial<BorradorLocal> = {}): BorradorLocal {
  return { version: 1, guardadoEn: 1_000, base: "base", bloques, ...extra };
}

describe("borrador local", () => {
  it("recupera una planificación compleja tal cual se guardó", () => {
    const a = almacenFalso();
    const clave = claveBorradorLocal({ adminId: "u1", tipo: "dia", id: "d1" });
    expect(guardarBorradorLocal(clave, borrador(bloqueComplejo()), a)).toBe("ok");
    const leido = leerBorradorLocal(clave, a);
    expect(leido?.bloques).toEqual(bloqueComplejo());
    expect(baseDe(leido!.bloques)).toBe(baseDe(bloqueComplejo()));
  });

  it("no mezcla borradores de dos planificaciones ni de dos admins", () => {
    const a = almacenFalso();
    const k = (adminId: string, id: string) => claveBorradorLocal({ adminId, tipo: "dia", id });
    guardarBorradorLocal(k("u1", "d1"), borrador([], { base: "uno" }), a);
    guardarBorradorLocal(k("u1", "d2"), borrador([], { base: "dos" }), a);
    expect(leerBorradorLocal(k("u1", "d1"), a)?.base).toBe("uno");
    expect(leerBorradorLocal(k("u1", "d2"), a)?.base).toBe("dos");
    expect(leerBorradorLocal(k("u2", "d1"), a)).toBeNull();
  });

  it("borrar sólo saca el borrador pedido", () => {
    const a = almacenFalso();
    guardarBorradorLocal("editor-borrador:v1:u1:dia:d1", borrador([]), a);
    guardarBorradorLocal("editor-borrador:v1:u1:dia:d2", borrador([]), a);
    borrarBorradorLocal("editor-borrador:v1:u1:dia:d1", a);
    expect(leerBorradorLocal("editor-borrador:v1:u1:dia:d1", a)).toBeNull();
    expect(leerBorradorLocal("editor-borrador:v1:u1:dia:d2", a)).not.toBeNull();
  });

  it("un borrador corrupto se ignora y se limpia", () => {
    const a = almacenFalso();
    a.setItem("c", "{no es json");
    expect(leerBorradorLocal("c", a)).toBeNull();
    a.setItem("c2", JSON.stringify({ version: 1, guardadoEn: "x" }));
    expect(leerBorradorLocal("c2", a)).toBeNull();
    expect(a.getItem("c2")).toBeNull();
  });

  it("avisa cuando no hay espacio en vez de fingir que guardó", () => {
    const a = almacenFalso(10);
    expect(guardarBorradorLocal("editor-borrador:v1:u1:dia:d1", borrador(bloqueComplejo()), a)).toBe("sin-espacio");
  });

  it("con el storage lleno limpia borradores abandonados (+30 días) y reintenta", () => {
    const viejo = JSON.stringify(borrador([], { guardadoEn: 0 }));
    const nuevo = borrador([], { guardadoEn: 40 * 24 * 60 * 60 * 1000 });
    const a = almacenFalso(JSON.stringify(nuevo).length + 5);
    a.datos.set("editor-borrador:v1:u9:dia:viejo", viejo);
    expect(guardarBorradorLocal("editor-borrador:v1:u1:dia:d1", nuevo, a)).toBe("ok");
    expect(a.getItem("editor-borrador:v1:u9:dia:viejo")).toBeNull();
  });

  it("sin storage disponible no tira", () => {
    expect(guardarBorradorLocal("c", borrador([]), null)).toBe("no-disponible");
    expect(leerBorradorLocal("c", null)).toBeNull();
  });

  it("detecta que la base cambió (conflicto) comparando firmas", () => {
    const remotoAlEditar = bloquesDesdePlan([]);
    const otro = bloqueComplejo();
    expect(baseDe(remotoAlEditar)).not.toBe(baseDe(otro));
    expect(baseDe(otro, "Nombre")).not.toBe(baseDe(otro, "Otro"));
  });
});

describe("reservarClaves", () => {
  it("evita que una tarjeta nueva repita la clave de una recuperada", () => {
    reservarClaves(bloqueComplejo());
    const nueva = nuevaClave("ej");
    const n = Number(/-local-(\d+)$/.exec(nueva)![1]);
    expect(n).toBeGreaterThan(9);
  });
});

describe("conProteccionDeRed", () => {
  it("convierte un rechazo de red en un estado en vez de romper el editor", async () => {
    const guardar = conProteccionDeRed<{ ok: true } | { ok: false; error: string }>(async () => {
      throw new TypeError("fetch failed");
    });
    const r = await guardar({ ok: true }, new FormData());
    expect(r).toMatchObject({ ok: false, sinRed: true, incierto: true });
  });

  it("un error del servidor no se hace pasar por falta de red", async () => {
    const guardar = conProteccionDeRed<{ ok: true } | { ok: false; error: string }>(async () => {
      throw new Error("boom");
    });
    expect(await guardar({ ok: true }, new FormData())).toMatchObject({ ok: false, sinRed: false });
  });

  it("devuelve el resultado normal cuando todo anda", async () => {
    const guardar = conProteccionDeRed<{ ok: true }>(async () => ({ ok: true }));
    expect(await guardar({ ok: true }, new FormData())).toEqual({ ok: true });
  });
});

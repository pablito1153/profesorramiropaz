import { describe, expect, it } from "vitest";
import {
  aplicarCambios,
  armarItems,
  estaVisto,
  etiquetaFecha,
  etiquetaOrigen,
  extracto,
  horaDelMensaje,
  primerSinLeer,
  resumenUltimo,
  unirMensajes,
  unirPagina,
  unirSueltos,
  yaConfirmado,
} from "./conversacion-vista";
import { mapearConversacion, mapearMensaje, type MensajeConversacion } from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function m(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista())!), ...cambios };
}

describe("unirMensajes", () => {
  it("ordena por fecha y desempata por id, como la base", () => {
    const lista = unirMensajes([], [
      m({ id: "b", creadoEn: "2026-10-05T12:00:00Z" }),
      m({ id: "a", creadoEn: "2026-10-05T12:00:00Z" }),
      m({ id: "c", creadoEn: "2026-10-05T11:00:00Z" }),
    ]);
    expect(lista.map((x) => x.id)).toEqual(["c", "a", "b"]);
  });

  it("no duplica: el que llega del servidor pisa al optimista", () => {
    const optimista = m({ id: "x", estadoEnvio: "enviando", creadoEn: "2026-10-05T12:00:00.100Z" });
    const delServidor = m({ id: "x", creadoEn: "2026-10-05T12:00:00.250+00:00" });
    const lista = unirMensajes([optimista], [delServidor]);
    expect(lista).toHaveLength(1);
    expect(lista[0].estadoEnvio).toBeUndefined();
  });

  it("une una página anterior sin pisar lo que ya estaba", () => {
    const nuevos = [m({ id: "3", creadoEn: "2026-10-05T12:00:00Z" })];
    const anteriores = [m({ id: "1", creadoEn: "2026-10-04T12:00:00Z" }), m({ id: "2", creadoEn: "2026-10-04T13:00:00Z" })];
    expect(unirMensajes(nuevos, anteriores).map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});

describe("etiquetaFecha", () => {
  it("Hoy, Ayer, día de la semana y otro año", () => {
    expect(etiquetaFecha("2026-10-09", "2026-10-09")).toBe("Hoy");
    expect(etiquetaFecha("2026-10-08", "2026-10-09")).toBe("Ayer");
    expect(etiquetaFecha("2026-10-05", "2026-10-09")).toBe("lun 5 de oct.");
    expect(etiquetaFecha("2025-12-31", "2026-10-09")).toBe("mié 31 de dic. de 2025");
  });
});

describe("armarItems", () => {
  it("separador por día (en hora argentina) y marca de sin leer", () => {
    const items = armarItems(
      [
        // 01:00 UTC del 6 = 22:00 del 5 en Argentina.
        m({ id: "1", creadoEn: "2026-10-06T01:00:00Z" }),
        m({ id: "2", creadoEn: "2026-10-06T15:00:00Z" }),
        m({ id: "3", creadoEn: "2026-10-06T16:00:00Z" }),
      ],
      { hoy: "2026-10-06", primerSinLeerId: "3" },
    );
    expect(items.map((i) => (i.tipo === "mensaje" ? i.mensaje.id : i.tipo === "fecha" ? i.etiqueta : "sin-leer"))).toEqual([
      "Ayer",
      "1",
      "Hoy",
      "2",
      "sin-leer",
      "3",
    ]);
  });
});

describe("primerSinLeer", () => {
  it("el primero del otro lado después de la lectura, sin contar lo importado", () => {
    const lista = [
      m({ id: "1", autor: "profe", creadoEn: "2026-10-05T10:00:00Z" }),
      m({ id: "2", autor: "alumno", creadoEn: "2026-10-05T11:00:00Z", importado: true, origen: "comentario_general" }),
      m({ id: "3", autor: "alumno", creadoEn: "2026-10-05T12:00:00Z" }),
    ];
    expect(primerSinLeer(lista, "profe", "2026-10-05T10:30:00Z")).toBe("3");
    expect(primerSinLeer(lista, "alumno", "2026-10-05T09:00:00Z")).toBe("1");
    expect(primerSinLeer(lista, "alumno", "2026-10-05T10:00:00Z")).toBeNull();
  });
});

describe("etiquetaOrigen", () => {
  const dia = { numeroSemana: 2, numeroDia: 1, nombre: null };
  it("por origen", () => {
    expect(etiquetaOrigen(m({ origen: "comentario_ejercicio", nombreAncla: "Press de banca", dia }))).toBe("Press de banca · Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "comentario_general", dia }))).toBe("Entrenamiento del día · Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "comentario_bloque", nombreAncla: null, dia: null }))).toBe("Bloque");
    expect(etiquetaOrigen(m({ origen: "mensaje", nombreAncla: "Sentadilla" }))).toBe("Sobre Sentadilla");
    expect(etiquetaOrigen(m({ origen: "mensaje", dia }))).toBe("Sobre Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "mensaje" }))).toBeNull();
  });
});

describe("horaDelMensaje", () => {
  it("lo importado no muestra una hora que no es la de escritura", () => {
    expect(horaDelMensaje(m({ origen: "comentario_general", importado: true }))).toBe("Al finalizar el entrenamiento");
    expect(horaDelMensaje(m({ origen: "comentario_ejercicio", importado: true, creadoEn: "2026-10-05T21:42:00Z" }))).not.toMatch(/\d{2}:\d{2}/);
    expect(horaDelMensaje(m({ origen: "comentario_general", creadoEn: "2026-10-05T21:42:00Z" }))).toBe("Al finalizar · 18:42");
    expect(horaDelMensaje(m({ creadoEn: "2026-10-05T21:42:00Z" }))).toBe("18:42");
  });
});

describe("estaVisto", () => {
  const conversacion = mapearConversacion({
    id: "c1",
    alumno_id: "a1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: "2026-10-05T12:00:00Z",
  });
  it("propio y leído por el otro lado", () => {
    expect(estaVisto(m({ autor: "alumno", creadoEn: "2026-10-05T11:59:00Z" }), conversacion, "alumno")).toBe(true);
    expect(estaVisto(m({ autor: "alumno", creadoEn: "2026-10-05T12:01:00Z" }), conversacion, "alumno")).toBe(false);
    expect(estaVisto(m({ autor: "profe", creadoEn: "2026-10-05T11:00:00Z" }), conversacion, "alumno")).toBe(false);
    expect(estaVisto(m({ autor: "alumno", estadoEnvio: "enviando" }), conversacion, "alumno")).toBe(false);
  });
});

describe("extracto y resumenUltimo", () => {
  it("una línea y cortada", () => {
    expect(extracto("hola\n\n  che", 50)).toBe("hola che");
    expect(extracto("a".repeat(10), 5)).toBe("aaaa…");
  });
  it("archivado, video y comentario sin fuente", () => {
    expect(resumenUltimo(m({ archivado: true, texto: "viejo" }))).toBe("Comentario de un entrenamiento reabierto");
    expect(resumenUltimo(m({ texto: null, videoPath: "a/b.mp4" }))).toBe("Video");
    expect(resumenUltimo(m({ texto: null, origen: "comentario_general" }))).toBe("Comentario no disponible");
  });
});

describe("unirPagina (ponerse al día sin dejar huecos)", () => {
  const viejo = (id: string, hora: string) => m({ id, creadoEn: `2026-10-05T${hora}:00Z` });

  it("si la última página comparte mensajes con lo cargado, se unen", () => {
    const actual = [viejo("1", "10:00"), viejo("2", "11:00")];
    const r = unirPagina(actual, [viejo("2", "11:00"), viejo("3", "12:00")], 2);
    expect(r.lista.map((x) => x.id)).toEqual(["1", "2", "3"]);
    expect(r.recortada).toBe(false);
  });

  it("si vino llena y no comparte nada, reemplaza (quedan los pendientes) y avisa que hay anteriores", () => {
    const pendiente = m({ id: "p", estadoEnvio: "error", creadoEn: "2026-10-05T09:00:00Z" });
    const actual = [viejo("1", "10:00"), pendiente];
    const r = unirPagina(actual, [viejo("8", "18:00"), viejo("9", "19:00")], 2);
    expect(r.lista.map((x) => x.id)).toEqual(["p", "8", "9"]);
    expect(r.recortada).toBe(true);
  });

  it("una página corta (no hay más mensajes) siempre se une", () => {
    const r = unirPagina([viejo("1", "10:00")], [viejo("9", "19:00")], 2);
    expect(r.lista.map((x) => x.id)).toEqual(["1", "9"]);
    expect(r.recortada).toBe(false);
  });
});

describe("unirSueltos (lo que avisa Realtime)", () => {
  const cargados = [m({ id: "5", creadoEn: "2026-10-05T10:00:00Z" }), m({ id: "6", creadoEn: "2026-10-05T11:00:00Z" })];
  const anteriorAlRango = m({ id: "1", creadoEn: "2026-10-01T10:00:00Z" });
  const nuevo = m({ id: "7", creadoEn: "2026-10-05T12:00:00Z" });

  it("si quedan páginas anteriores, no mete un mensaje viejo en el medio (se carga al subir)", () => {
    expect(unirSueltos(cargados, [anteriorAlRango, nuevo], true).map((x) => x.id)).toEqual(["5", "6", "7"]);
  });

  it("con todo el historial cargado, lo viejo entra en su lugar", () => {
    expect(unirSueltos(cargados, [anteriorAlRango], false).map((x) => x.id)).toEqual(["1", "5", "6"]);
  });
});

describe("yaConfirmado", () => {
  it("el mensaje ya llegó del servidor (sin estado de envío)", () => {
    expect(yaConfirmado([m({ id: "x" })], "x")).toBe(true);
    expect(yaConfirmado([m({ id: "x", estadoEnvio: "enviando" })], "x")).toBe(false);
    expect(yaConfirmado([], "x")).toBe(false);
  });
});

describe("aplicarCambios", () => {
  it("pisa el mensaje editado y actualiza las citas que lo muestran", () => {
    const original = m({ id: "a", texto: "mañana no pudo ir", creadoEn: "2026-10-05T12:00:00Z" });
    const respuesta = m({
      id: "b",
      autor: "profe",
      creadoEn: "2026-10-05T12:01:00Z",
      respondeA: { id: "a", autor: "alumno", texto: "mañana no pudo ir" },
    });
    const otra = m({ id: "c", creadoEn: "2026-10-05T12:02:00Z", respondeA: { id: "z", autor: "profe", texto: "otra" } });
    const editado = { ...original, texto: "mañana no puedo ir", editadoEn: "2026-10-05T12:03:00Z" };
    const lista = aplicarCambios([original, respuesta, otra], [editado]);
    expect(lista.find((x) => x.id === "a")?.texto).toBe("mañana no puedo ir");
    expect(lista.find((x) => x.id === "b")?.respondeA?.texto).toBe("mañana no puedo ir");
    expect(lista.find((x) => x.id === "c")?.respondeA?.texto).toBe("otra");
  });
});

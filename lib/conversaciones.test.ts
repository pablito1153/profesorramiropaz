import { describe, expect, it } from "vitest";
import {
  coincideConAncla,
  esErrorDeRegla,
  esPerdidaDeAcceso,
  etiquetaSinLeer,
  cuantasConversacionesPedir,
  lineaDeLogSincronizacion,
  mapearBandeja,
  mapearConversacion,
  mapearEvento,
  mapearMensaje,
  mensajeDeError,
  mensajeTieneContenido,
  pesoSugeridoVigente,
  puedeEditar,
  tieneSinLeer,
  ultimoDelProfeAnclado,
  type FilaConversacion,
  type MensajeConversacion,
} from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista())!), ...cambios };
}

function filaConversacion(cambios: Partial<FilaConversacion> = {}): FilaConversacion {
  return {
    id: "c1",
    alumno_id: "a1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: null,
    ...cambios,
  };
}

describe("mapearMensaje", () => {
  it("mapea un mensaje directo sin contexto", () => {
    const m = mapearMensaje(filaVista())!;
    expect(m).toMatchObject({ id: "m1", autor: "alumno", origen: "mensaje", texto: "¿Va con barra?", dia: null, respondeA: null });
  });

  it("mapea un comentario de ejercicio con su día", () => {
    const m = mapearMensaje(
      filaVista({
        origen: "comentario_ejercicio",
        texto: "Me costaron las últimas",
        dia_id: "d1",
        numero_semana: 2,
        numero_dia: 1,
        nombre_ancla: "Press de banca",
        rutina_ejercicio_id: "re1",
      }),
    )!;
    expect(m.dia).toEqual({ numeroSemana: 2, numeroDia: 1, nombre: null });
    expect(m.nombreAncla).toBe("Press de banca");
    expect(m.rutinaEjercicioId).toBe("re1");
  });

  it("arma la cita y lee el peso aunque venga como texto", () => {
    const m = mapearMensaje(
      filaVista({ autor: "profe", peso_sugerido: "42.50", responde_a_id: "m0", responde_a_autor: "alumno", responde_a_texto: "Me dolió" }),
    )!;
    expect(m.pesoSugerido).toBe(42.5);
    expect(m.respondeA).toEqual({ id: "m0", autor: "alumno", texto: "Me dolió" });
  });

  it("descarta autores u orígenes desconocidos", () => {
    expect(mapearMensaje(filaVista({ autor: "otro" }))).toBeNull();
    expect(mapearMensaje(filaVista({ origen: "raro" }))).toBeNull();
  });
});

describe("mapearEvento", () => {
  it("toma lo justo de una fila de Realtime", () => {
    expect(
      mapearEvento({ id: "m1", alumno_id: "a1", autor: "profe", origen: "mensaje", dia_id: "d1", peso_sugerido: 40 }),
    ).toEqual({ id: "m1", alumnoId: "a1", autor: "profe", origen: "mensaje", diaId: "d1", conPeso: true });
  });

  it("una fila sin origen (cliente viejo) es un mensaje", () => {
    expect(mapearEvento({ id: "m1", alumno_id: "a1", autor: "alumno", dia_id: null })?.origen).toBe("mensaje");
  });

  it("descarta lo que no se puede leer", () => {
    expect(mapearEvento(null)).toBeNull();
    expect(mapearEvento({ id: "m1", autor: "alumno" })).toBeNull();
  });
});

describe("tieneSinLeer", () => {
  it("el alumno tiene algo sin leer si el profe escribió después de su lectura", () => {
    const c = mapearConversacion(filaConversacion({ ultimo_del_profe_at: "2026-10-05T12:00:00Z", leida_alumno_at: "2026-10-05T11:00:00Z" }));
    expect(tieneSinLeer(c, "alumno")).toBe(true);
    expect(tieneSinLeer(c, "profe")).toBe(false);
  });

  it("sin nada del otro lado no hay nada sin leer", () => {
    expect(tieneSinLeer(mapearConversacion(filaConversacion()), "alumno")).toBe(false);
  });
});

describe("etiquetaSinLeer", () => {
  it("muestra el número hasta 9 y después 9+", () => {
    expect(etiquetaSinLeer(1)).toBe("1");
    expect(etiquetaSinLeer(9)).toBe("9");
    expect(etiquetaSinLeer(10)).toBe("9+");
    expect(etiquetaSinLeer(57)).toBe("9+");
  });
});

describe("mapearBandeja", () => {
  it("mapea el renglón con su último mensaje", () => {
    const item = mapearBandeja({
      alumno_id: "a1",
      nombre: "Ana",
      ultimo_mensaje_at: "2026-10-05T12:00:00Z",
      sin_leer: 2,
      leida_alumno_at: null,
      ultimo: filaVista(),
    });
    expect(item).toMatchObject({ alumnoId: "a1", nombre: "Ana", sinLeer: 2 });
    expect(item.ultimo?.id).toBe("m1");
  });

  it("tolera un renglón sin último mensaje", () => {
    const item = mapearBandeja({
      alumno_id: "a1",
      nombre: "Ana",
      ultimo_mensaje_at: "2026-10-05T12:00:00Z",
      sin_leer: 0,
      leida_alumno_at: null,
      ultimo: null,
    });
    expect(item.ultimo).toBeNull();
  });
});

describe("mensajeTieneContenido", () => {
  it("texto, peso o video", () => {
    expect(mensajeTieneContenido({ texto: "  " })).toBe(false);
    expect(mensajeTieneContenido({ texto: "hola" })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", pesoSugerido: 40 })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", videoPath: "a/b.mp4" })).toBe(true);
  });
});

describe("pesoSugeridoVigente", () => {
  const sugerencia = { autor: "profe" as const, pesoSugerido: 42.5, ejercicioIdAncla: "e1", creadoEn: "2026-10-05T12:00:00Z" };

  it("vale mientras no haya una sesión posterior con el ejercicio", () => {
    expect(pesoSugeridoVigente([sugerencia], "e1", [])).toBe(42.5);
    expect(pesoSugeridoVigente([sugerencia], "e1", ["2026-10-06T12:00:00Z"])).toBeNull();
  });

  it("gana la más reciente y no mezcla ejercicios", () => {
    const nueva = { ...sugerencia, pesoSugerido: 45, creadoEn: "2026-10-06T12:00:00Z" };
    expect(pesoSugeridoVigente([sugerencia, nueva], "e1", [])).toBe(45);
    expect(pesoSugeridoVigente([sugerencia], "e2", [])).toBeNull();
  });
});

describe("anclas", () => {
  it("coincide por ejercicio o por bloque", () => {
    const m = mensaje({ rutinaEjercicioId: "re1" });
    expect(coincideConAncla(m, { rutinaEjercicioId: "re1" })).toBe(true);
    expect(coincideConAncla(m, { rutinaBloqueId: "rb1" })).toBe(false);
    expect(coincideConAncla(m, {})).toBe(false);
  });

  it("el último del profe anclado", () => {
    const viejo = mensaje({ id: "1", autor: "profe", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T10:00:00Z", texto: "viejo" });
    const nuevo = mensaje({ id: "2", autor: "profe", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T11:00:00Z", texto: "nuevo" });
    const delAlumno = mensaje({ id: "3", autor: "alumno", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T12:00:00Z" });
    expect(ultimoDelProfeAnclado([viejo, nuevo, delAlumno], { rutinaEjercicioId: "re1" })?.texto).toBe("nuevo");
  });
});

describe("mensajeDeError", () => {
  it("traduce los códigos de la base", () => {
    expect(mensajeDeError("ritmo_limitado")).toMatch(/segundos/);
    expect(mensajeDeError("alumno_inactivo")).toMatch(/pausada/);
    expect(mensajeDeError("respuesta_invalida")).toMatch(/ya no está/);
    expect(mensajeDeError("fuera_de_periodo")).toMatch(/período/);
    expect(mensajeDeError("cualquier cosa")).toMatch(/Probá de nuevo/);
  });
});

describe("esErrorDeRegla", () => {
  it("las reglas de la base no se reintentan; la red sí", () => {
    expect(esErrorDeRegla("ritmo_limitado")).toBe(true);
    expect(esErrorDeRegla("fuera_de_periodo")).toBe(true);
    expect(esErrorDeRegla("Failed to fetch")).toBe(false);
  });
});

describe("lineaDeLogSincronizacion", () => {
  it("lleva el mismo prefijo que los avisos de los triggers, para buscar todo junto en los logs", () => {
    expect(lineaDeLogSincronizacion("reconciliacion fallida", "timeout")).toBe(
      "conversacion_sync_error reconciliacion fallida: timeout",
    );
    expect(lineaDeLogSincronizacion("reconciliado", "creados 1, retirados 0")).toMatch(/^conversacion_sync_error /);
  });
});

describe("esPerdidaDeAcceso", () => {
  it("el profe ya no es el responsable (reasignaron al alumno) o la sesión no corresponde", () => {
    expect(esPerdidaDeAcceso("no_es_responsable")).toBe(true);
    expect(esPerdidaDeAcceso("no_autorizado")).toBe(true);
    expect(esPerdidaDeAcceso("ritmo_limitado")).toBe(false);
    expect(esPerdidaDeAcceso("Failed to fetch")).toBe(false);
  });
});

describe("cuantasConversacionesPedir", () => {
  it("al refrescar la bandeja se piden todas las que ya se ven (mínimo una página, máximo 100)", () => {
    expect(cuantasConversacionesPedir(0)).toBe(30);
    expect(cuantasConversacionesPedir(45)).toBe(45);
    expect(cuantasConversacionesPedir(250)).toBe(100);
  });
});

describe("puedeEditar", () => {
  const creado = "2026-10-13T12:00:00Z";
  const ahora = Date.parse(creado) + 14 * 60_000;

  it("deja editar un mensaje propio dentro de los 15 minutos", () => {
    expect(puedeEditar(mensaje({ autor: "alumno", creadoEn: creado }), "alumno", ahora)).toBe(true);
  });

  it("no deja pasados los 15 minutos", () => {
    expect(puedeEditar(mensaje({ autor: "alumno", creadoEn: creado }), "alumno", ahora + 2 * 60_000)).toBe(false);
  });

  it("no deja editar lo del otro lado, un comentario ni un envío pendiente", () => {
    expect(puedeEditar(mensaje({ autor: "profe", creadoEn: creado }), "alumno", ahora)).toBe(false);
    expect(puedeEditar(mensaje({ origen: "comentario_general", creadoEn: creado }), "alumno", ahora)).toBe(false);
    expect(puedeEditar(mensaje({ creadoEn: creado, estadoEnvio: "error" }), "alumno", ahora)).toBe(false);
  });
});

describe("mapearMensaje con edición", () => {
  it("trae la marca de editado, y null en filas sin la columna", () => {
    expect(mapearMensaje(filaVista({ editado_at: "2026-10-13T12:05:00Z" }))!.editadoEn).toBe("2026-10-13T12:05:00Z");
    expect(mapearMensaje(filaVista())!.editadoEn).toBeNull();
  });

  it("los rechazos de la edición son de regla, con su aviso", () => {
    expect(esErrorDeRegla("edicion_vencida")).toBe(true);
    expect(mensajeDeError("edicion_vencida")).toContain("15 minutos");
  });
});

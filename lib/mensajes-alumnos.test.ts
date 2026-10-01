import { describe, expect, it } from "vitest";
import {
  ESTADOS_MENSAJE,
  ESTADOS_POR_TIPO,
  LARGO_MAXIMO_MENSAJE,
  RUTA_PERFIL,
  SEGUNDOS_ENTRE_MENSAJES,
  atrapar,
  errorAlEscribir,
  esEstadoMensaje,
  esEstadoValido,
  esTipoMensaje,
  hrefReportar,
  mostrarLinkReportar,
  normalizarPantalla,
  recortarTexto,
  validarMensaje,
} from "./mensajes-alumnos";

describe("validarMensaje", () => {
  it("devuelve el tipo y el texto sin espacios de los costados", () => {
    expect(validarMensaje("sugerencia", "  Estaría bueno un modo claro  ")).toEqual({
      ok: true,
      tipo: "sugerencia",
      mensaje: "Estaría bueno un modo claro",
    });
  });

  it("conserva los saltos de línea del medio (es un texto largo, no una sola línea)", () => {
    const resultado = validarMensaje("bug", "Pasa esto:\n1) toco\n2) se cierra");
    expect(resultado).toEqual({ ok: true, tipo: "bug", mensaje: "Pasa esto:\n1) toco\n2) se cierra" });
  });

  it("unifica los saltos de línea de Windows en uno solo", () => {
    expect(validarMensaje("bug", "a\r\nb")).toEqual({ ok: true, tipo: "bug", mensaje: "a\nb" });
  });

  it("rechaza un texto vacío o de puros espacios y saltos de línea", () => {
    expect(validarMensaje("bug", "")).toEqual({ ok: false, error: "Escribí tu mensaje." });
    expect(validarMensaje("bug", "  \n \t ")).toEqual({ ok: false, error: "Escribí tu mensaje." });
  });

  it("rechaza lo que no es texto", () => {
    expect(validarMensaje("bug", undefined)).toEqual({ ok: false, error: "Escribí tu mensaje." });
    expect(validarMensaje("bug", 42)).toEqual({ ok: false, error: "Escribí tu mensaje." });
  });

  it("rechaza un tipo desconocido", () => {
    const resultado = validarMensaje("queja", "hola");
    expect(resultado.ok).toBe(false);
    expect(validarMensaje(undefined, "hola").ok).toBe(false);
  });

  it("acepta justo el largo máximo y rechaza uno más", () => {
    const justo = "a".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("bug", justo)).toEqual({ ok: true, tipo: "bug", mensaje: justo });
    expect(validarMensaje("bug", `${justo}a`)).toEqual({ ok: false, error: "Usá hasta 1000 caracteres." });
  });

  it("cuenta el largo después de limpiar los espacios de los costados", () => {
    const justo = "a".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("bug", `   ${justo}   `).ok).toBe(true);
  });

  it("cuenta cada emoji como un carácter (como la base), no como dos", () => {
    const mil = "😀".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("sugerencia", mil)).toEqual({ ok: true, tipo: "sugerencia", mensaje: mil });
    expect(validarMensaje("sugerencia", `${mil}😀`).ok).toBe(false);
  });
});

describe("errorAlEscribir", () => {
  it("no regaña mientras el campo está vacío", () => {
    expect(errorAlEscribir("bug", "")).toBeNull();
    expect(errorAlEscribir("bug", "  \n ")).toBeNull();
  });

  it("no avisa nada cuando el texto es válido", () => {
    expect(errorAlEscribir("sugerencia", "Estaría bueno un modo claro")).toBeNull();
  });

  it("avisa cuando el texto se pasa del máximo (el campo no lo corta en silencio)", () => {
    expect(errorAlEscribir("bug", "a".repeat(LARGO_MAXIMO_MENSAJE + 1))).toBe("Usá hasta 1000 caracteres.");
  });

  it("deja escribir los 1000 caracteres aunque sean emojis de dos unidades del navegador", () => {
    expect(errorAlEscribir("bug", "😀".repeat(LARGO_MAXIMO_MENSAJE))).toBeNull();
  });
});

describe("atrapar", () => {
  it("devuelve el resultado de la acción cuando no falla", async () => {
    const resultado = await atrapar(async () => ({ ok: true as const }), "no se pudo");
    expect(resultado).toEqual({ ok: true });
  });

  it("deja pasar un error que la propia acción ya devolvió", async () => {
    const resultado = await atrapar(async () => ({ ok: false as const, error: "ritmo" }), "no se pudo");
    expect(resultado).toEqual({ ok: false, error: "ritmo" });
  });

  it("convierte una excepción (sin conexión, deploy en curso) en un error, sin romper la pantalla", async () => {
    const resultado = await atrapar(async () => {
      throw new Error("Failed to fetch");
    }, "No se pudo enviar. Probá de nuevo.");
    expect(resultado).toEqual({ ok: false, error: "No se pudo enviar. Probá de nuevo." });
  });
});

describe("límite de ritmo", () => {
  it("es de un mensaje cada 15 segundos, el mismo número que el trigger de la base", () => {
    expect(SEGUNDOS_ENTRE_MENSAJES).toBe(15);
  });
});

describe("estados según el tipo", () => {
  it("una sugerencia se puede aprobar, pero no marcar como resuelta", () => {
    expect(esEstadoValido("sugerencia", "aprobado")).toBe(true);
    expect(esEstadoValido("sugerencia", "resuelto")).toBe(false);
  });

  it("un bug se puede resolver, pero no aprobar", () => {
    expect(esEstadoValido("bug", "resuelto")).toBe(true);
    expect(esEstadoValido("bug", "aprobado")).toBe(false);
  });

  it("nuevo, leído y descartado valen para los dos tipos", () => {
    for (const tipo of ["sugerencia", "bug"] as const) {
      for (const estado of ["nuevo", "leido", "descartado"] as const) {
        expect(esEstadoValido(tipo, estado)).toBe(true);
      }
    }
  });

  it("todo estado existe en al menos un tipo, y ningún tipo lista uno inexistente", () => {
    const usados = new Set([...ESTADOS_POR_TIPO.sugerencia, ...ESTADOS_POR_TIPO.bug]);
    expect([...usados].sort()).toEqual([...ESTADOS_MENSAJE].sort());
  });

  it("reconoce tipos y estados válidos y descarta el resto", () => {
    expect(esTipoMensaje("bug")).toBe(true);
    expect(esTipoMensaje("Bug")).toBe(false);
    expect(esEstadoMensaje("leido")).toBe(true);
    expect(esEstadoMensaje("leído")).toBe(false);
    expect(esEstadoMensaje(null)).toBe(false);
  });
});

describe("recortarTexto", () => {
  it("limpia los costados y corta al máximo", () => {
    expect(recortarTexto("  hola mundo  ", 4)).toBe("hola");
  });

  it("devuelve null si no hay texto", () => {
    expect(recortarTexto("   ", 10)).toBeNull();
    expect(recortarTexto(null, 10)).toBeNull();
    expect(recortarTexto(5, 10)).toBeNull();
  });

  it("no parte un emoji por la mitad al cortar", () => {
    expect(recortarTexto("😀😀😀", 2)).toBe("😀😀");
  });
});

describe("normalizarPantalla", () => {
  it("acepta una ruta de la app", () => {
    expect(normalizarPantalla("/nutricion/agenda")).toBe("/nutricion/agenda");
  });

  it("rechaza lo que no es una ruta propia (enlaces a otro sitio o esquemas raros)", () => {
    expect(normalizarPantalla("//sitio-malo.com/x")).toBeNull();
    expect(normalizarPantalla("/\\evil.com")).toBeNull();
    expect(normalizarPantalla("javascript:alert(1)")).toBeNull();
    expect(normalizarPantalla("https://sitio-malo.com")).toBeNull();
    expect(normalizarPantalla("nutricion")).toBeNull();
  });

  it("rechaza rutas con caracteres de control", () => {
    expect(normalizarPantalla("/a\nb")).toBeNull();
  });

  it("rechaza lo que no es texto o está vacío", () => {
    expect(normalizarPantalla(undefined)).toBeNull();
    expect(normalizarPantalla("")).toBeNull();
  });

  it("corta una ruta larguísima al máximo", () => {
    expect(normalizarPantalla(`/${"a".repeat(500)}`)?.length).toBe(200);
  });
});

describe("link del pie de página", () => {
  it("se oculta en el panel admin y en el login", () => {
    expect(mostrarLinkReportar("/admin")).toBe(false);
    expect(mostrarLinkReportar("/admin/finanzas")).toBe(false);
    expect(mostrarLinkReportar("/login")).toBe(false);
    expect(mostrarLinkReportar("/login/olvide-password")).toBe(false);
  });

  it("se muestra en el resto, incluidas rutas que solo empiezan parecido", () => {
    expect(mostrarLinkReportar("/")).toBe(true);
    expect(mostrarLinkReportar("/nutricion/agenda")).toBe(true);
    expect(mostrarLinkReportar("/administracion")).toBe(true);
    expect(mostrarLinkReportar("/loginx")).toBe(true);
  });

  it("lleva al Perfil con la pantalla de origen codificada", () => {
    expect(hrefReportar("/nutricion/agenda")).toBe(`${RUTA_PERFIL}?desde=%2Fnutricion%2Fagenda#ayuda`);
  });

  it("codifica caracteres especiales de la ruta", () => {
    expect(hrefReportar("/nutricion/recetas/ñoquis & más")).toBe(
      `${RUTA_PERFIL}?desde=${encodeURIComponent("/nutricion/recetas/ñoquis & más")}#ayuda`,
    );
  });

  it("estando ya en el Perfil, no se agrega pantalla de origen", () => {
    expect(hrefReportar(RUTA_PERFIL)).toBe(`${RUTA_PERFIL}#ayuda`);
  });
});

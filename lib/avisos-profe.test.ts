import { describe, expect, it } from "vitest";
import { anclasSinLeer, textoDelAviso } from "./avisos-profe";
import { mapearMensaje, type MensajeConversacion } from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista({ autor: "profe" }))!), ...cambios };
}

describe("textoDelAviso", () => {
  it("con y sin nombre", () => {
    expect(textoDelAviso("Rami")).toBe("Rami te respondió");
    expect(textoDelAviso(null)).toBe("Tu profe te respondió");
  });
});

describe("anclasSinLeer", () => {
  it("solo lo del profe anclado y posterior a la lectura", () => {
    const ids = anclasSinLeer(
      [
        mensaje({ id: "1", rutinaEjercicioId: "re1", creadoEn: "2026-10-06T12:00:00Z" }),
        mensaje({ id: "2", rutinaBloqueId: "rb1", creadoEn: "2026-10-06T09:00:00Z" }),
        mensaje({ id: "3", autor: "alumno", rutinaEjercicioId: "re2", creadoEn: "2026-10-06T12:00:00Z" }),
      ],
      "2026-10-06T10:00:00Z",
    );
    expect([...ids]).toEqual(["re1"]);
  });
});

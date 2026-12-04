import { describe, expect, it } from "vitest";
import { armarRecordatorio, diaDelRecordatorio, linkChatWhatsapp, primerNombre } from "./recordatorio-antropometria";

describe("primerNombre", () => {
  it("se queda con la primera palabra, sin espacios de más", () => {
    expect(primerNombre("  Martín  Pérez ")).toBe("Martín");
    expect(primerNombre("Martín")).toBe("Martín");
  });
});

describe("diaDelRecordatorio", () => {
  it("da el día de la semana con mayúscula y el número del mes", () => {
    expect(diaDelRecordatorio("2026-12-04")).toBe("Viernes 4");
    expect(diaDelRecordatorio("2026-12-06")).toBe("Domingo 6");
    expect(diaDelRecordatorio("2026-12-02")).toBe("Miércoles 2");
  });
});

describe("armarRecordatorio", () => {
  it("arma el texto de Rami con nombre, día y hora", () => {
    const esperado = [
      "📐 Recordatorio para tu antropometría Martín – Viernes 4 | 12:30 hs 📊",
      "",
      "Para que la evaluación salga lo más precisa posible 👇🏽",
      "",
      "• Hombres: venir con short corto.",
      "• Mujeres: calza corta y top deportivo.",
      "",
      "⚠️ No utilizar crema corporal, aceites ni lociones antes de asistir.",
      "",
      "🕒 Te pido, por favor, asistir puntualmente al horario asignado para respetar la organización de todos los turnos.",
      "",
      "📍 Dirección: Local Aura",
      "Mariano Moreno esquina San Luis, Barrio Armada Nacional, Jesús María.",
      "",
      "¡Muchas gracias! 🙌🏽",
    ].join("\n");
    expect(armarRecordatorio({ nombre: "Martín Pérez", fecha: "2026-12-04", hora: "12:30" })).toBe(esperado);
  });
});

describe("linkChatWhatsapp", () => {
  it("abre el chat con el 549 adelante", () => {
    expect(linkChatWhatsapp("3525412345")).toBe("https://api.whatsapp.com/send?phone=5493525412345");
  });
});

describe("linkChatWhatsapp con mensaje", () => {
  it("abre el chat con el texto ya escrito, sin pasar por wa.me (su redirección rompe los emojis)", () => {
    expect(linkChatWhatsapp("3525412345", "Hola Martín 📐\nViernes 4 | 15:00 hs")).toBe(
      "https://api.whatsapp.com/send?phone=5493525412345&text=Hola%20Mart%C3%ADn%20%F0%9F%93%90%0AViernes%204%20%7C%2015%3A00%20hs",
    );
  });
});

import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Font } from "@react-pdf/renderer";
import QRCode from "qrcode";

/**
 * Archivos que viajan con la función en Vercel (ver `outputFileTracingIncludes`
 * en next.config.ts): fuentes de la marca y logo. Se leen del disco, nunca de internet.
 */
const RAIZ = path.join(process.cwd(), "lib", "exportar-rutina");

let fuentesRegistradas = false;

export function registrarFuentes(): void {
  if (fuentesRegistradas) return;
  const f = (archivo: string) => path.join(RAIZ, "fuentes", archivo);
  Font.register({
    family: "Inter",
    fonts: [
      { src: f("Inter-Regular.ttf"), fontWeight: 400 },
      { src: f("Inter-Italic.ttf"), fontWeight: 400, fontStyle: "italic" },
      { src: f("Inter-Medium.ttf"), fontWeight: 500 },
      { src: f("Inter-SemiBold.ttf"), fontWeight: 600 },
      { src: f("Inter-Bold.ttf"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "Bebas Neue", src: f("BebasNeue-Regular.ttf") });
  // Sin cortar palabras en sílabas: en español queda raro y en Lectura fácil confunde.
  Font.registerHyphenationCallback((palabra) => [palabra]);
  fuentesRegistradas = true;
}

let logo: Buffer | null = null;
export function leerLogo(): Buffer {
  logo ??= fs.readFileSync(path.join(RAIZ, "assets", "logo-rp.png"));
  return logo;
}

/** Matriz del QR (true = módulo oscuro). Corrección media y se dibuja como vector. */
export function matrizQr(texto: string): boolean[][] {
  const qr = QRCode.create(texto, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const filas: boolean[][] = [];
  for (let y = 0; y < n; y++) {
    const fila: boolean[] = [];
    for (let x = 0; x < n; x++) fila.push(Boolean(qr.modules.get(x, y)));
    filas.push(fila);
  }
  return filas;
}

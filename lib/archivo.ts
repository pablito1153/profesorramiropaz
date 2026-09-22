const FIRMA_PDF = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-

/** Valida extensión, tamaño y firma binaria; el MIME enviado por el navegador no es confiable. */
export async function esPdfValido(archivo: File, maxBytes = 3 * 1024 * 1024): Promise<boolean> {
  if (!archivo.name.toLowerCase().endsWith(".pdf") || archivo.name.length > 180) return false;
  if (archivo.size < FIRMA_PDF.length || archivo.size > maxBytes) return false;

  const cabecera = new Uint8Array(await archivo.slice(0, FIRMA_PDF.length).arrayBuffer());
  return FIRMA_PDF.every((byte, indice) => cabecera[indice] === byte);
}

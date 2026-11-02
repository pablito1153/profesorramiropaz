import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import type { DocumentoModelo } from "../modelo";
import { DocumentoPdf } from "./Documento";
import { leerLogo, registrarFuentes } from "./recursos";

/** Fotos ya descargadas y convertidas (url → JPEG). Ver `imagenes.ts`. */
export type FotosListas = Map<string, Buffer>;

/** Dibuja el documento ya resuelto y devuelve los bytes del PDF. */
export async function generarPdf(modelo: DocumentoModelo, fotos: FotosListas = new Map()): Promise<Buffer> {
  registrarFuentes();
  return renderToBuffer(<DocumentoPdf modelo={modelo} fotos={fotos} logo={leerLogo()} />);
}

import type { PedidoExport } from "./tipos";

/** Del lado del navegador: pide el PDF al endpoint y rescata el nombre del archivo. */

export function nombreDesdeContentDisposition(cabecera: string | null, respaldo = "Rutina.pdf"): string {
  if (!cabecera) return respaldo;
  const codificado = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
  if (codificado) {
    try {
      return decodeURIComponent(codificado[1]);
    } catch {
      /* cae al siguiente */
    }
  }
  const simple = /filename="?([^";]+)"?/i.exec(cabecera);
  return simple ? simple[1] : respaldo;
}

export type PdfGenerado = { blob: Blob; nombre: string };

export async function pedirPdf(pedido: PedidoExport, senal?: AbortSignal): Promise<PdfGenerado> {
  let respuesta: Response;
  try {
    respuesta = await fetch("/api/admin/exportar-rutina", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pedido),
      signal: senal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new Error("No hay conexión. Revisá internet y probá de nuevo.");
  }
  if (!respuesta.ok) {
    let mensaje = "No pudimos generar el PDF. Probá de nuevo.";
    try {
      const cuerpo = (await respuesta.json()) as { error?: string };
      if (cuerpo.error) mensaje = cuerpo.error;
    } catch {
      /* el cuerpo no era JSON: queda el mensaje genérico */
    }
    throw new Error(mensaje);
  }
  return { blob: await respuesta.blob(), nombre: nombreDesdeContentDisposition(respuesta.headers.get("content-disposition")) };
}

/** Baja el archivo: un link temporal con `download` (funciona en celular y escritorio). */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

import { getAdminActual } from "@/lib/admin-auth";
import { cargarDatosExport } from "@/lib/exportar-rutina/datos";
import { prepararFotos } from "@/lib/exportar-rutina/imagenes";
import { armarDocumento } from "@/lib/exportar-rutina/modelo";
import { validarPedido } from "@/lib/exportar-rutina/pedido";
import { generarPdf } from "@/lib/exportar-rutina/pdf/generar";

// Node (no Edge): react-pdf y sharp necesitan APIs de Node. Un período largo con fotos puede tardar.
export const runtime = "nodejs";
export const maxDuration = 60;

function json(estado: number, error: string) {
  return Response.json({ error }, { status: estado, headers: { "Cache-Control": "no-store" } });
}

/**
 * Genera el PDF de una rutina. Sólo lee: no modifica nada de los
 * entrenamientos. Sólo para admins (las rutas /api no pasan por el proxy, así
 * que el control va acá).
 */
export async function POST(request: Request) {
  const admin = await getAdminActual();
  if (!admin) return json(401, "Necesitás iniciar sesión como administrador.");

  let crudo: unknown;
  try {
    crudo = await request.json();
  } catch {
    return json(400, "El pedido no es válido.");
  }
  const validado = validarPedido(crudo);
  if (!validado.ok) return json(400, validado.error);
  const { pedido } = validado;

  const cargado = await cargarDatosExport(pedido);
  if (!cargado.ok) return json(cargado.estado, cargado.error);
  const { alumno, periodo, dias } = cargado.datos;

  try {
    const modelo = armarDocumento({ alumno, periodo, dias, alcance: pedido.alcance, opciones: pedido.opciones, materiales: pedido.materiales });

    const urls: string[] = [];
    if (pedido.opciones.fotos) {
      for (const d of dias) for (const b of d.bloques) for (const e of b.ejercicios) if (e.fotoUrl) urls.push(e.fotoUrl);
    }
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const fotos = await prepararFotos(urls, pedido.opciones.estilo, {
      origenPermitido: supabaseUrl ? new URL(supabaseUrl).origin : null,
    });

    const pdf = await generarPdf(modelo, fotos);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(pdf.length),
        // El navegador usa el nombre para guardar el archivo; `filename*` admite tildes.
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(modelo.nombreArchivo)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[exportar-rutina] no se pudo generar el PDF", e);
    return json(500, "No pudimos generar el PDF. Probá de nuevo.");
  }
}

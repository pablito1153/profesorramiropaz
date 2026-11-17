import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import {
  listarEjercicios,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
} from "@/lib/rutina-admin";
import { listarPlantillas, obtenerPlantillaPorId } from "@/lib/plantillas-admin";
import { listarPlantillasDia, obtenerPlantillaDiaPorId } from "@/lib/plantillas-dia-admin";
import { bloquesDesdePlantilla, bloquesDesdePlantillaDia, type BloqueBorrador } from "../../constructor/tipos";
import { EditorPlantilla, type TipoPlantilla } from "../EditorPlantilla";

const RUTA_LISTA = "/admin/entrenamientos/plantillas";

/**
 * El editor de plantillas, con tres formas de entrar según los parámetros:
 *
 * - `?tipo=dia`             → editor vacío, al guardar crea.
 * - `?tipo=dia&desde=<id>`  → copia de esa plantilla, al guardar crea otra.
 * - `?tipo=dia&id=<id>`     → esa plantilla, al guardar la pisa.
 *
 * `desde` sólo se usa para llenar el borrador y nunca llega al guardado: la
 * plantilla de origen se copia con `id: null` en todo, así que no queda
 * ninguna referencia por la que pudiera modificarse.
 */
export default async function EditorPlantillaPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; id?: string; desde?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { tipo: tipoCrudo, id, desde } = await searchParams;
  if (tipoCrudo !== "bloque" && tipoCrudo !== "dia") redirect(RUTA_LISTA);
  const tipo: TipoPlantilla = tipoCrudo;

  // Editar pisa la plantilla; copiar parte de ella pero crea una nueva. Si
  // vinieran los dos, editar manda: es el más específico.
  const origenId = id ?? desde;

  const [catalogo, recientes, masUtilizados, plantillas, plantillasDia] = await Promise.all([
    listarEjercicios(),
    listarEjerciciosRecientes(),
    listarEjerciciosMasUtilizados(),
    listarPlantillas(),
    listarPlantillasDia(),
  ]);

  let nombreInicial = "";
  let bloquesIniciales: BloqueBorrador[] = [];

  if (origenId) {
    if (tipo === "bloque") {
      const plantilla = await obtenerPlantillaPorId(origenId);
      if (!plantilla) redirect(RUTA_LISTA);
      nombreInicial = plantilla.nombre;
      bloquesIniciales = bloquesDesdePlantilla(plantilla);
    } else {
      const plantilla = await obtenerPlantillaDiaPorId(origenId);
      if (!plantilla) redirect(RUTA_LISTA);
      nombreInicial = plantilla.nombre;
      bloquesIniciales = bloquesDesdePlantillaDia(plantilla);
    }
    if (!id) nombreInicial = `${nombreInicial} (copia)`;
  }

  return (
    <main className="flex w-full flex-1 flex-col px-4 py-5 lg:px-6">
      <EditorPlantilla
        adminId={admin.id}
        origenId={desde && !id ? desde : null}
        tipo={tipo}
        plantillaId={id ?? null}
        nombreInicial={nombreInicial}
        bloquesIniciales={bloquesIniciales}
        esCopia={Boolean(desde) && !id}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        plantillas={plantillas}
        plantillasDia={plantillasDia}
      />
    </main>
  );
}

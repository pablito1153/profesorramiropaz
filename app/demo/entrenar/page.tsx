import { hoyDemo } from "../datos";
import { EntrenarDemo } from "./EntrenarDemo";

export default async function PaginaEntrenarDemo({ searchParams }: { searchParams: Promise<{ dia?: string | string[] }> }) {
  const { dia } = await searchParams;
  return <EntrenarDemo hoyISO={hoyDemo()} diaInicialId={typeof dia === "string" ? dia : null} />;
}

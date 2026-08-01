import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Los tests que viven dentro de `app/` importan con el alias `@/…` igual que
// el resto de la app (los módulos bajo prueba lo usan internamente), así que
// vitest necesita el mismo mapeo que `tsconfig.json`.
const raiz = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": raiz,
      // `server-only` existe para reventar si un módulo de servidor termina en
      // el bundle del cliente. En los tests no hay bundle, así que se usa el
      // mismo archivo vacío que Next resuelve en el servidor.
      "server-only": path.join(raiz, "node_modules/server-only/empty.js"),
    },
  },
});

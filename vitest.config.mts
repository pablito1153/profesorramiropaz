import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Los tests que viven dentro de `app/` importan con el alias `@/…` igual que
// el resto de la app (los módulos bajo prueba lo usan internamente), así que
// vitest necesita el mismo mapeo que `tsconfig.json`.
const raiz = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@": raiz },
  },
});

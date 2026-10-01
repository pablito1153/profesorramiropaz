# Mensajes de alumnos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un alumno pueda mandarle al profe una sugerencia o el aviso de que algo no funciona desde su Perfil (máx. un mensaje cada 15 segundos), y que Rami los vea y los marque (nuevo, leído, aprobado, resuelto, descartado) en una bandeja del admin.

**Architecture:** Una tabla nueva `app_comentarios` con RLS (el alumno solo inserta, el admin gestiona) y un trigger que impone el límite de un mensaje cada 15 segundos por alumno. Lógica pura (validación, estados por tipo) en `lib/mensajes-alumnos.ts`, con tests. Acción del servidor para el alumno, formulario en el Perfil, link en el pie de página, y pantalla `/admin/mensajes` copiando el patrón de las sugerencias de recetas.

**Tech Stack:** Next.js (App Router, Server Actions, versión con cambios: `headers()` es async), React, TypeScript, Supabase (Postgres + RLS), Tailwind, Vitest, lucide-react.

**Spec:** `docs/superpowers/specs/2026-10-01-mensajes-alumnos-design.md`

## Prerequisites (antes de la Task 1)

- **Rama.** `finanzas-cierre` tiene trabajo sin commitear de antes (comida libre 2.07 y el botón de fotos). Antes de empezar, el usuario tiene que decir en qué rama va esto. Recomendado: commitear lo ya terminado en dos commits y crear `mensajes-alumnos` a partir de ahí. **No commitear ni pushear nada sin esa confirmación.**
- La Task 2 escribe en la **Supabase real** (la misma de producción): pedir OK explícito antes de aplicar la migración.

## Global Constraints

- Textos de cara al alumno en español rioplatense (voseo: "Escribí", "Probá"); decir "app", no "web". El nombre de la app es "RP Entrenamiento".
- Versión de la app al terminar: `VERSION_APP = "2.08"` en `lib/version.ts` (hoy está en "2.07").
- Límites: mensaje de 1 a **1000** caracteres (se cuentan caracteres reales, no unidades UTF-16: un emoji cuenta 1); `pantalla` hasta **200**; `dispositivo` hasta **300**.
- Límite de ritmo: **un mensaje cada 15 segundos por alumno**, aplicado en la base (trigger con lock por alumno), no solo en la app. El número está en dos lugares que tienen que coincidir: `interval '15 seconds'` en la migración y `SEGUNDOS_ENTRE_MENSAJES = 15` en `lib/mensajes-alumnos.ts`.
- Estados: `nuevo`, `leido`, `aprobado`, `resuelto`, `descartado`. `aprobado` solo en sugerencias; `resuelto` solo en bugs.
- El alumno no lee, edita ni borra sus mensajes. No ve estados ni respuestas. Sin adjuntos.
- `alumno_id` sale siempre de la sesión (`auth.getUser()`), nunca del cliente.
- El texto del alumno se muestra siempre como texto (React lo escapa), nunca como HTML.
- Next: leer `node_modules/next/dist/docs/` antes de usar una API nueva (`AGENTS.md`). `headers()` es async: `await headers()`.
- Links nuevos en listas o pies de página con `prefetch={false}` (optimización de invocaciones ya hecha en el proyecto).
- Migraciones: archivos en `supabase/migrations/`, aplicadas con OK previo, antes de pushear el código.

## Review Focus

Entradas o condiciones que el spec implica y que ninguna tarea cubriría sola; cada una tiene su prueba en la tarea que es dueña del código:

1. **Emoji y caracteres multibyte en el límite de 1000** — el alumno pega 1000 emojis: tiene que entrar (cuentan 1 cada uno) y 1001 no. (Task 1, test de `validarMensaje`.)
2. **`?desde=` manipulado** — `//sitio-malo.com`, `javascript:alert(1)` o `/\evil` en la URL del Perfil no deben terminar guardados como "pantalla". (Task 1, test de `normalizarPantalla`.)
3. **Alumno dado de baja** — una cuenta con `activo = false` no puede enviar, aunque llame a la acción a mano. (Task 2, caso SQL.)
4. **Texto con HTML o `<script>`** — en la bandeja se ve literal, sin ejecutarse ni romper el diseño. (Task 6, verificación manual.)
5. **Doble clic o reintento al enviar** — el botón queda deshabilitado mientras envía, y si el servidor responde que hay que esperar 15 segundos entre mensajes, el texto escrito se conserva. (Task 4, verificación manual.)

---

## File Structure

**Crear:**
- `lib/mensajes-alumnos.ts` — lógica pura compartida: tipos, estados, validación, normalización, helpers del link. Sin `server-only`.
- `lib/mensajes-alumnos.test.ts` — tests de lo anterior.
- `lib/mensajes-alumnos-datos.ts` — `server-only`: leer la bandeja y contar los nuevos.
- `supabase/migrations/20261001200000_crear_app_comentarios.sql` — tabla, checks, trigger, RLS.
- `app/entrenamientos/perfil/actions.ts` — `enviarMensajeAction`.
- `app/entrenamientos/perfil/FormularioMensaje.tsx` — formulario del alumno (client).
- `components/LinkReportar.tsx` — link del pie de página (client, usa `usePathname`).
- `app/admin/mensajes/page.tsx` — página de la bandeja.
- `app/admin/mensajes/PanelMensajes.tsx` — la bandeja (client).
- `app/admin/mensajes/actions.ts` — `cambiarEstadoMensajeAction`.

**Modificar:**
- `app/entrenamientos/perfil/page.tsx` — sección "Ayuda" y `searchParams.desde`.
- `app/layout.tsx` — `<LinkReportar />` en el pie.
- `components/admin/NavegacionAdmin.tsx` — entrada "Mensajes".
- `app/admin/page.tsx` — tarjeta "Mensajes de alumnos".
- `lib/version.ts` — `2.08`.

**Nota sobre `lib/rate-limit.ts`:** ya existe un limitador (`permitir()`), pero se descartó para esto: cuenta por ventana fija y solo protege la acción del servidor. El alumno tiene permiso de INSERT por RLS y podría insertar directo con su sesión saltándolo. El trigger cubre ambas vías y es exacto.

**Cambios respecto del spec** (más robustos, mismo comportamiento para el usuario):
- El dispositivo se lee del header `user-agent` en el servidor (`headers()`), no lo manda el navegador.
- La pantalla de origen llega por `?desde=` en el link del pie, porque `document.referrer` no se actualiza en la navegación interna de Next.
- El link del pie se oculta en `/admin` y `/login` con `usePathname` (el layout raíz no conoce la sesión y volverlo async sumaría una consulta por página).
- La policy de INSERT exige además que el alumno esté `activo`, y el trigger toma un lock por alumno para que dos envíos simultáneos no se salteen el límite.

---

### Task 1: Lógica pura compartida

**Files:**
- Create: `lib/mensajes-alumnos.ts`
- Test: `lib/mensajes-alumnos.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces (las usan las Tasks 3 a 6):
  - Constantes: `LARGO_MAXIMO_MENSAJE = 1000`, `LARGO_MAXIMO_PANTALLA = 200`, `LARGO_MAXIMO_DISPOSITIVO = 300`, `SEGUNDOS_ENTRE_MENSAJES = 15`, `RUTA_PERFIL = "/entrenamientos/perfil"`.
  - Tipos: `TipoMensaje = "sugerencia" | "bug"`, `EstadoMensaje = "nuevo" | "leido" | "aprobado" | "resuelto" | "descartado"`, `MensajeValidado`.
  - Valores: `TIPOS_MENSAJE`, `ESTADOS_MENSAJE`, `ESTADOS_POR_TIPO: Record<TipoMensaje, readonly EstadoMensaje[]>`, `ETIQUETA_TIPO`, `ETIQUETA_ESTADO`.
  - Funciones: `esTipoMensaje(valor: unknown): valor is TipoMensaje`, `esEstadoMensaje(valor: unknown): valor is EstadoMensaje`, `esEstadoValido(tipo: TipoMensaje, estado: EstadoMensaje): boolean`, `validarMensaje(tipo: unknown, texto: unknown): MensajeValidado`, `recortarTexto(valor: unknown, max: number): string | null`, `normalizarPantalla(valor: unknown): string | null`, `mostrarLinkReportar(pathname: string): boolean`, `hrefReportar(pathname: string): string`.

- [ ] **Step 1: Escribir los tests que fallan**

Crear `lib/mensajes-alumnos.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  ESTADOS_MENSAJE,
  ESTADOS_POR_TIPO,
  LARGO_MAXIMO_MENSAJE,
  RUTA_PERFIL,
  esEstadoMensaje,
  esEstadoValido,
  esTipoMensaje,
  hrefReportar,
  mostrarLinkReportar,
  normalizarPantalla,
  recortarTexto,
  validarMensaje,
} from "./mensajes-alumnos";

describe("validarMensaje", () => {
  it("devuelve el tipo y el texto sin espacios de los costados", () => {
    expect(validarMensaje("sugerencia", "  Estaría bueno un modo claro  ")).toEqual({
      ok: true,
      tipo: "sugerencia",
      mensaje: "Estaría bueno un modo claro",
    });
  });

  it("conserva los saltos de línea del medio (es un texto largo, no una sola línea)", () => {
    const resultado = validarMensaje("bug", "Pasa esto:\n1) toco\n2) se cierra");
    expect(resultado).toEqual({ ok: true, tipo: "bug", mensaje: "Pasa esto:\n1) toco\n2) se cierra" });
  });

  it("unifica los saltos de línea de Windows en uno solo", () => {
    expect(validarMensaje("bug", "a\r\nb")).toEqual({ ok: true, tipo: "bug", mensaje: "a\nb" });
  });

  it("rechaza un texto vacío o de puros espacios y saltos de línea", () => {
    expect(validarMensaje("bug", "")).toEqual({ ok: false, error: "Escribí tu mensaje." });
    expect(validarMensaje("bug", "  \n \t ")).toEqual({ ok: false, error: "Escribí tu mensaje." });
  });

  it("rechaza lo que no es texto", () => {
    expect(validarMensaje("bug", undefined)).toEqual({ ok: false, error: "Escribí tu mensaje." });
    expect(validarMensaje("bug", 42)).toEqual({ ok: false, error: "Escribí tu mensaje." });
  });

  it("rechaza un tipo desconocido", () => {
    const resultado = validarMensaje("queja", "hola");
    expect(resultado.ok).toBe(false);
    expect(validarMensaje(undefined, "hola").ok).toBe(false);
  });

  it("acepta justo el largo máximo y rechaza uno más", () => {
    const justo = "a".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("bug", justo)).toEqual({ ok: true, tipo: "bug", mensaje: justo });
    expect(validarMensaje("bug", `${justo}a`)).toEqual({ ok: false, error: "Usá hasta 1000 caracteres." });
  });

  it("cuenta el largo después de limpiar los espacios de los costados", () => {
    const justo = "a".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("bug", `   ${justo}   `).ok).toBe(true);
  });

  it("cuenta cada emoji como un carácter (como la base), no como dos", () => {
    const mil = "😀".repeat(LARGO_MAXIMO_MENSAJE);
    expect(validarMensaje("sugerencia", mil)).toEqual({ ok: true, tipo: "sugerencia", mensaje: mil });
    expect(validarMensaje("sugerencia", `${mil}😀`).ok).toBe(false);
  });
});

describe("estados según el tipo", () => {
  it("una sugerencia se puede aprobar, pero no marcar como resuelta", () => {
    expect(esEstadoValido("sugerencia", "aprobado")).toBe(true);
    expect(esEstadoValido("sugerencia", "resuelto")).toBe(false);
  });

  it("un bug se puede resolver, pero no aprobar", () => {
    expect(esEstadoValido("bug", "resuelto")).toBe(true);
    expect(esEstadoValido("bug", "aprobado")).toBe(false);
  });

  it("nuevo, leído y descartado valen para los dos tipos", () => {
    for (const tipo of ["sugerencia", "bug"] as const) {
      for (const estado of ["nuevo", "leido", "descartado"] as const) {
        expect(esEstadoValido(tipo, estado)).toBe(true);
      }
    }
  });

  it("todo estado existe en al menos un tipo, y ningún tipo lista uno inexistente", () => {
    const usados = new Set([...ESTADOS_POR_TIPO.sugerencia, ...ESTADOS_POR_TIPO.bug]);
    expect([...usados].sort()).toEqual([...ESTADOS_MENSAJE].sort());
  });

  it("reconoce tipos y estados válidos y descarta el resto", () => {
    expect(esTipoMensaje("bug")).toBe(true);
    expect(esTipoMensaje("Bug")).toBe(false);
    expect(esEstadoMensaje("leido")).toBe(true);
    expect(esEstadoMensaje("leído")).toBe(false);
    expect(esEstadoMensaje(null)).toBe(false);
  });
});

describe("recortarTexto", () => {
  it("limpia los costados y corta al máximo", () => {
    expect(recortarTexto("  hola mundo  ", 4)).toBe("hola");
  });

  it("devuelve null si no hay texto", () => {
    expect(recortarTexto("   ", 10)).toBeNull();
    expect(recortarTexto(null, 10)).toBeNull();
    expect(recortarTexto(5, 10)).toBeNull();
  });

  it("no parte un emoji por la mitad al cortar", () => {
    expect(recortarTexto("😀😀😀", 2)).toBe("😀😀");
  });
});

describe("normalizarPantalla", () => {
  it("acepta una ruta de la app", () => {
    expect(normalizarPantalla("/nutricion/agenda")).toBe("/nutricion/agenda");
  });

  it("rechaza lo que no es una ruta propia (enlaces a otro sitio o esquemas raros)", () => {
    expect(normalizarPantalla("//sitio-malo.com/x")).toBeNull();
    expect(normalizarPantalla("/\\evil.com")).toBeNull();
    expect(normalizarPantalla("javascript:alert(1)")).toBeNull();
    expect(normalizarPantalla("https://sitio-malo.com")).toBeNull();
    expect(normalizarPantalla("nutricion")).toBeNull();
  });

  it("rechaza rutas con caracteres de control", () => {
    expect(normalizarPantalla("/a\nb")).toBeNull();
  });

  it("rechaza lo que no es texto o está vacío", () => {
    expect(normalizarPantalla(undefined)).toBeNull();
    expect(normalizarPantalla("")).toBeNull();
  });

  it("corta una ruta larguísima al máximo", () => {
    expect(normalizarPantalla(`/${"a".repeat(500)}`)?.length).toBe(200);
  });
});

describe("link del pie de página", () => {
  it("se oculta en el panel admin y en el login", () => {
    expect(mostrarLinkReportar("/admin")).toBe(false);
    expect(mostrarLinkReportar("/admin/finanzas")).toBe(false);
    expect(mostrarLinkReportar("/login")).toBe(false);
    expect(mostrarLinkReportar("/login/olvide-password")).toBe(false);
  });

  it("se muestra en el resto, incluidas rutas que solo empiezan parecido", () => {
    expect(mostrarLinkReportar("/")).toBe(true);
    expect(mostrarLinkReportar("/nutricion/agenda")).toBe(true);
    expect(mostrarLinkReportar("/administracion")).toBe(true);
    expect(mostrarLinkReportar("/loginx")).toBe(true);
  });

  it("lleva al Perfil con la pantalla de origen codificada", () => {
    expect(hrefReportar("/nutricion/agenda")).toBe(`${RUTA_PERFIL}?desde=%2Fnutricion%2Fagenda#ayuda`);
  });

  it("codifica caracteres especiales de la ruta", () => {
    expect(hrefReportar("/nutricion/recetas/ñoquis & más")).toBe(
      `${RUTA_PERFIL}?desde=${encodeURIComponent("/nutricion/recetas/ñoquis & más")}#ayuda`,
    );
  });

  it("estando ya en el Perfil, no se agrega pantalla de origen", () => {
    expect(hrefReportar(RUTA_PERFIL)).toBe(`${RUTA_PERFIL}#ayuda`);
  });
});
```

- [ ] **Step 2: Correr los tests y verificar que fallan**

Run: `npx vitest run lib/mensajes-alumnos.test.ts`
Expected: FAIL (no se puede importar `./mensajes-alumnos`).

- [ ] **Step 3: Implementar el módulo**

Crear `lib/mensajes-alumnos.ts`:

```ts
/**
 * Mensajes de los alumnos al profe (sugerencias de mejora y avisos de que algo
 * no funciona). Sin `server-only`: lo usan el formulario del Perfil, la acción
 * del servidor y la bandeja del admin, y es lógica pura.
 */

/** Mismo tope que el `check` de `app_comentarios.mensaje`: si se cambia uno hay que cambiar el otro. */
export const LARGO_MAXIMO_MENSAJE = 1000;
export const LARGO_MAXIMO_PANTALLA = 200;
export const LARGO_MAXIMO_DISPOSITIVO = 300;

/** Mismo número que el `interval '15 seconds'` del trigger `app_comentarios_limitar_ritmo`: si se cambia uno hay que cambiar el otro. */
export const SEGUNDOS_ENTRE_MENSAJES = 15;

export const RUTA_PERFIL = "/entrenamientos/perfil";

export const TIPOS_MENSAJE = ["sugerencia", "bug"] as const;
export type TipoMensaje = (typeof TIPOS_MENSAJE)[number];

export const ESTADOS_MENSAJE = ["nuevo", "leido", "aprobado", "resuelto", "descartado"] as const;
export type EstadoMensaje = (typeof ESTADOS_MENSAJE)[number];

/**
 * Qué estados puede tener cada tipo: una sugerencia se aprueba (se va a hacer)
 * y un bug se resuelve (ya se arregló). Es la misma regla que el `check` de la
 * tabla; acá sirve para armar los botones y para validar antes de ir a la base.
 */
export const ESTADOS_POR_TIPO: Record<TipoMensaje, readonly EstadoMensaje[]> = {
  sugerencia: ["nuevo", "leido", "aprobado", "descartado"],
  bug: ["nuevo", "leido", "resuelto", "descartado"],
};

export const ETIQUETA_TIPO: Record<TipoMensaje, string> = {
  sugerencia: "Sugerencia",
  bug: "Algo no funciona",
};

export const ETIQUETA_ESTADO: Record<EstadoMensaje, string> = {
  nuevo: "Nuevo",
  leido: "Leído",
  aprobado: "Aprobado",
  resuelto: "Resuelto",
  descartado: "Descartado",
};

export function esTipoMensaje(valor: unknown): valor is TipoMensaje {
  return typeof valor === "string" && (TIPOS_MENSAJE as readonly string[]).includes(valor);
}

export function esEstadoMensaje(valor: unknown): valor is EstadoMensaje {
  return typeof valor === "string" && (ESTADOS_MENSAJE as readonly string[]).includes(valor);
}

export function esEstadoValido(tipo: TipoMensaje, estado: EstadoMensaje): boolean {
  return ESTADOS_POR_TIPO[tipo].includes(estado);
}

/** Largo en caracteres reales (un emoji cuenta uno), que es como cuenta la base con `char_length`. */
function largo(texto: string): number {
  return Array.from(texto).length;
}

export type MensajeValidado = { ok: true; tipo: TipoMensaje; mensaje: string } | { ok: false; error: string };

/**
 * Limpia y valida lo que escribe el alumno. A diferencia de un campo de una
 * línea, conserva los saltos de línea del medio (es un texto largo). Se usa en
 * el formulario (para habilitar "Enviar") y otra vez en la acción del servidor,
 * que es la que manda: el cliente nunca es la única validación.
 */
export function validarMensaje(tipo: unknown, texto: unknown): MensajeValidado {
  if (!esTipoMensaje(tipo)) {
    return { ok: false, error: "Elegí si es una sugerencia o algo que no funciona." };
  }
  if (typeof texto !== "string") return { ok: false, error: "Escribí tu mensaje." };

  const mensaje = texto.replace(/\r\n?/g, "\n").trim();
  if (mensaje.length === 0) return { ok: false, error: "Escribí tu mensaje." };
  if (largo(mensaje) > LARGO_MAXIMO_MENSAJE) {
    return { ok: false, error: `Usá hasta ${LARGO_MAXIMO_MENSAJE} caracteres.` };
  }
  return { ok: true, tipo, mensaje };
}

/** Limpia un texto de contexto (pantalla, dispositivo) y lo corta al máximo sin partir un emoji; null si queda vacío. */
export function recortarTexto(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  if (limpio.length === 0) return null;
  return Array.from(limpio).slice(0, max).join("").trim() || null;
}

/**
 * La pantalla desde la que el alumno abrió el formulario llega por la URL
 * (`?desde=`), o sea que cualquiera puede escribirla a mano: solo se acepta una
 * ruta propia de la app, nunca otro sitio ni un esquema raro.
 */
export function normalizarPantalla(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const ruta = valor.trim();
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(ruta)) return null;
  return recortarTexto(ruta, LARGO_MAXIMO_PANTALLA);
}

const SIN_LINK_REPORTAR = ["/admin", "/login"];

/** El link "Reportar un problema" del pie no tiene sentido en el panel del profe ni en el login. */
export function mostrarLinkReportar(pathname: string): boolean {
  return !SIN_LINK_REPORTAR.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

/** Destino del link del pie: la sección de ayuda del Perfil, recordando de qué pantalla viene el alumno. */
export function hrefReportar(pathname: string): string {
  if (pathname === RUTA_PERFIL || pathname.startsWith(`${RUTA_PERFIL}/`)) return `${RUTA_PERFIL}#ayuda`;
  return `${RUTA_PERFIL}?desde=${encodeURIComponent(pathname)}#ayuda`;
}
```

- [ ] **Step 4: Correr los tests y verificar que pasan**

Run: `npx vitest run lib/mensajes-alumnos.test.ts`
Expected: PASS (todos los casos).

- [ ] **Step 5: Commit** (solo con la rama confirmada, ver Prerequisites)

```bash
git add lib/mensajes-alumnos.ts lib/mensajes-alumnos.test.ts
git commit -m "Mensajes de alumnos: lógica pura de validación y estados"
```

---

### Task 2: Migración, límite de ritmo y RLS

**Files:**
- Create: `supabase/migrations/20261001200000_crear_app_comentarios.sql`

**Interfaces:**
- Consumes: tablas `public.alumnos(id, activo)` y `public.admins(id)`.
- Produces (lo usan las Tasks 3, 4 y 6): tabla `public.app_comentarios(id, alumno_id, tipo, mensaje, estado, version_app, pantalla, dispositivo, created_at)`. El error del límite de ritmo tiene el mensaje exacto `ritmo_limitado`.

- [ ] **Step 1: Escribir la migración**

Crear `supabase/migrations/20261001200000_crear_app_comentarios.sql`:

```sql
-- Mensajes de los alumnos al profe: sugerencias de mejora de la app y avisos
-- de que algo no funciona. El alumno solo puede insertar; el profe (admin) los
-- lee y cambia el estado. Aditiva: no toca ninguna tabla existente.

create table public.app_comentarios (
  id          uuid primary key default gen_random_uuid(),
  alumno_id   uuid not null references public.alumnos(id) on delete cascade,
  tipo        text not null check (tipo in ('sugerencia', 'bug')),
  -- Mismo tope que LARGO_MAXIMO_MENSAJE en lib/mensajes-alumnos.ts. Sin
  -- espacios en los costados, como los deja la validación de la app.
  mensaje     text not null check (char_length(mensaje) between 1 and 1000 and mensaje = btrim(mensaje)),
  estado      text not null default 'nuevo'
              check (estado in ('nuevo', 'leido', 'aprobado', 'resuelto', 'descartado')),
  -- Contexto que arma la app sola, para que el profe no tenga que preguntar.
  version_app text check (version_app is null or char_length(version_app) <= 20),
  pantalla    text check (pantalla is null or char_length(pantalla) <= 200),
  dispositivo text check (dispositivo is null or char_length(dispositivo) <= 300),
  created_at  timestamptz not null default now(),
  -- Una sugerencia se aprueba y un bug se resuelve; no al revés.
  constraint app_comentarios_estado_segun_tipo_chk check (
    (estado <> 'aprobado' or tipo = 'sugerencia')
    and (estado <> 'resuelto' or tipo = 'bug')
  )
);

-- La bandeja filtra por estado y ordena por fecha; el límite de ritmo y la FK
-- buscan por alumno y fecha.
create index app_comentarios_estado_idx on public.app_comentarios (estado, created_at desc);
create index app_comentarios_alumno_idx on public.app_comentarios (alumno_id, created_at desc);

alter table public.app_comentarios enable row level security;

-- Límite de ritmo: un mensaje cada 15 segundos por alumno (mismo número que
-- SEGUNDOS_ENTRE_MENSAJES en lib/mensajes-alumnos.ts). Vive en la base y no solo
-- en la acción del servidor porque el alumno tiene permiso de INSERT y podría
-- insertar directo con su sesión. Es `security definer` porque el alumno no
-- tiene policy de SELECT: con sus propios permisos no vería sus mensajes
-- anteriores y el límite nunca saltaría. El lock por alumno hace que dos envíos
-- simultáneos se turnen en vez de pasar los dos.
create function public.app_comentarios_limitar_ritmo()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.alumno_id::text, 0));

  if exists (
    select 1 from public.app_comentarios
    where alumno_id = new.alumno_id
      and created_at > now() - interval '15 seconds'
  ) then
    raise exception 'ritmo_limitado' using errcode = 'P0001';
  end if;

  return new;
end
$$;

-- Nadie la llama a mano; el trigger la ejecuta igual.
revoke all on function public.app_comentarios_limitar_ritmo() from public, anon, authenticated;

create trigger app_comentarios_limitar_ritmo
  before insert on public.app_comentarios
  for each row execute function public.app_comentarios_limitar_ritmo();

-- El alumno solo inserta lo suyo y estando activo (auth.uid() decide quién es
-- el dueño, nunca lo que mande el cliente). No tiene select, update ni delete.
create policy "alumno envia sus mensajes"
  on public.app_comentarios for insert to authenticated
  with check (
    (select auth.uid()) = alumno_id
    and exists (
      select 1 from public.alumnos a
      where a.id = (select auth.uid()) and a.activo
    )
  );

create policy "admins gestionan los mensajes"
  on public.app_comentarios for all to authenticated
  using (exists (select 1 from public.admins where id = (select auth.uid())))
  with check (exists (select 1 from public.admins where id = (select auth.uid())));
```

- [ ] **Step 2: Pedir OK al usuario para aplicarla**

Es la Supabase real (la misma de producción). Pedir OK explícito. Es aditiva y no toca filas existentes.

- [ ] **Step 3: Aplicar la migración**

Con `mcp__supabase__apply_migration`, `name: "crear_app_comentarios"` y `query` igual al contenido del archivo (todo el SQL de arriba).
Expected: `{"success":true}`.

- [ ] **Step 4: Verificar el esquema**

Con `mcp__supabase__execute_sql`:

```sql
select
 (select json_agg(conname order by conname) from pg_constraint where conrelid='public.app_comentarios'::regclass and contype='c') as checks,
 (select json_agg(policyname order by policyname) from pg_policies where schemaname='public' and tablename='app_comentarios') as policies,
 (select json_agg(tgname) from pg_trigger where tgrelid='public.app_comentarios'::regclass and not tgisinternal) as triggers,
 (select count(*) from public.app_comentarios) as filas;
```
Expected: checks con `app_comentarios_estado_segun_tipo_chk` y los checks de columna; policies `admins gestionan los mensajes` y `alumno envia sus mensajes`; trigger `app_comentarios_limitar_ritmo`; `filas = 0`.

- [ ] **Step 5: Buscar un alumno de prueba y un admin**

```sql
select
 (select json_agg(id) from (select id from public.alumnos where es_prueba and activo limit 2) a) as alumnos_prueba,
 (select json_agg(id) from (select id from public.admins limit 1) b) as admin;
```
Anotar los ids: el primero de `alumnos_prueba` es `A`, el segundo `B`, y el admin `ADM`.

- [ ] **Step 6: Probar RLS, límite y checks, con rollback**

Con `mcp__supabase__execute_sql`, reemplazando `A`, `B` y `ADM` por los ids reales. El bloque termina con `raise exception`, que deshace todo: no queda ningún dato.

```sql
do $$
declare
  a   uuid := 'A';
  b   uuid := 'B';
  adm uuid := 'ADM';
  salida text := '';
  n int;
  id_sug uuid; id_bug uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (b, 'bug', 'a nombre de otro');
    salida := salida || '1 a nombre de otro: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '1 a nombre de otro: bloqueado | '; end;

  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (a, 'sugerencia', 'Estaría bueno un modo claro');
    salida := salida || '2 propio: OK | ';
  exception when others then salida := salida || '2 propio: FALLO ' || sqlerrm || ' | '; end;

  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (a, 'bug', 'se cierra sola');
    salida := salida || '3 segundo al instante: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '3 segundo al instante: ' || sqlerrm || ' | '; end;

  -- Borde del límite. El primer mensaje "envejece" (con permisos del dueño de la
  -- base): a los 10 segundos todavía bloquea, a los 20 ya deja pasar.
  reset role;
  update public.app_comentarios set created_at = now() - interval '10 seconds' where alumno_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (a, 'bug', 'se cierra sola');
    salida := salida || '3b a los 10 segundos: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '3b a los 10 segundos: ' || sqlerrm || ' | '; end;

  reset role;
  update public.app_comentarios set created_at = now() - interval '20 seconds' where alumno_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (a, 'bug', 'se cierra sola');
    salida := salida || '4 a los 20 segundos: OK | ';
  exception when others then salida := salida || '4 a los 20 segundos: FALLO ' || sqlerrm || ' | '; end;

  select count(*) into n from public.app_comentarios;
  salida := salida || '5 el alumno ve: ' || n || ' (debe ser 0) | ';
  update public.app_comentarios set estado = 'leido';
  get diagnostics n = row_count;
  salida := salida || '6 el alumno edita: ' || n || ' filas (debe ser 0) | ';
  delete from public.app_comentarios;
  get diagnostics n = row_count;
  salida := salida || '7 el alumno borra: ' || n || ' filas (debe ser 0) | ';

  -- Checks de contenido, con el alumno B para no chocar con el límite de A.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (b, 'queja', 'x');
    salida := salida || '8 tipo inválido: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '8 tipo inválido: bloqueado | '; end;
  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (b, 'bug', repeat('a', 1001));
    salida := salida || '9 1001 caracteres: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '9 1001 caracteres: bloqueado | '; end;
  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (b, 'bug', 'con espacio ');
    salida := salida || '10 espacio al final: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '10 espacio al final: bloqueado | '; end;
  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (b, 'bug', repeat('😀', 1000));
    salida := salida || '11 1000 emojis: OK | ';
  exception when others then salida := salida || '11 1000 emojis: FALLO ' || sqlerrm || ' | '; end;

  -- Alumno dado de baja: no puede enviar (se desactiva dentro de la transacción).
  reset role;
  update public.alumnos set activo = false where id = a;
  -- (los mensajes de A "envejecen" para que el límite de ritmo no interfiera con esta prueba)
  update public.app_comentarios set created_at = now() - interval '1 minute' where alumno_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin insert into public.app_comentarios(alumno_id, tipo, mensaje) values (a, 'bug', 'estoy dado de baja');
    salida := salida || '12 alumno inactivo: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '12 alumno inactivo: bloqueado | '; end;

  -- Admin: lee todo y cambia estados, respetando el tipo.
  reset role;
  select id into id_sug from public.app_comentarios where tipo = 'sugerencia' limit 1;
  select id into id_bug from public.app_comentarios where tipo = 'bug' limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.app_comentarios;
  salida := salida || '13 el admin ve: ' || n || ' (debe ser >= 3) | ';
  begin update public.app_comentarios set estado = 'aprobado' where id = id_sug;
    salida := salida || '14 admin aprueba sugerencia: OK | ';
  exception when others then salida := salida || '14 admin aprueba sugerencia: FALLO ' || sqlerrm || ' | '; end;
  begin update public.app_comentarios set estado = 'aprobado' where id = id_bug;
    salida := salida || '15 admin aprueba un bug: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '15 admin aprueba un bug: bloqueado | '; end;
  begin update public.app_comentarios set estado = 'resuelto' where id = id_sug;
    salida := salida || '16 admin resuelve una sugerencia: PERMITIDO (MAL) | ';
  exception when others then salida := salida || '16 admin resuelve una sugerencia: bloqueado | '; end;
  begin update public.app_comentarios set estado = 'resuelto' where id = id_bug;
    salida := salida || '17 admin resuelve un bug: OK | ';
  exception when others then salida := salida || '17 admin resuelve un bug: FALLO ' || sqlerrm || ' | '; end;

  raise exception 'RESULTADO >> %', salida;
end
$$;
```

Expected: el error devuelto contiene `RESULTADO >>` y cada caso en su valor esperado: 1 bloqueado; 2 OK; 3 `ritmo_limitado`; 3b `ritmo_limitado` (a los 10 segundos todavía bloquea); 4 OK (a los 20 segundos ya deja pasar); 5 `0`; 6 `0 filas`; 7 `0 filas`; 8, 9 y 10 bloqueado; 11 OK; 12 bloqueado; 13 `>= 3`; 14 OK; 15 y 16 bloqueado; 17 OK. Si algún caso dice "(MAL)" o "FALLO", frenar y corregir la migración antes de seguir.

- [ ] **Step 7: Confirmar que no quedó nada**

```sql
select count(*) as filas, (select count(*) from public.alumnos where not activo and es_prueba) as pruebas_inactivas from public.app_comentarios;
```
Expected: `filas = 0`. Si `pruebas_inactivas` es mayor que antes de la prueba, el rollback falló: reactivar a mano esa cuenta de prueba y avisar.

- [ ] **Step 8: Commit**

```bash
git add supabase/migrations/20261001200000_crear_app_comentarios.sql
git commit -m "Mensajes de alumnos: tabla, límite de un mensaje cada 15 segundos y RLS (ya aplicada)"
```

---

### Task 3: Lectura de la bandeja (capa de datos)

**Files:**
- Create: `lib/mensajes-alumnos-datos.ts`

**Interfaces:**
- Consumes: `TipoMensaje`, `EstadoMensaje` de `lib/mensajes-alumnos.ts` (Task 1); `primero` y `UnoOMuchos` de `lib/nutricion.ts`; tabla de la Task 2.
- Produces: tipo `MensajeAlumno`, `listarMensajesAdmin(): Promise<MensajeAlumno[]>`, `contarMensajesNuevos(): Promise<number>`.

- [ ] **Step 1: Escribir el módulo**

Crear `lib/mensajes-alumnos-datos.ts`:

```ts
import "server-only";
import { createClient } from "./supabase/server";
import { primero, type UnoOMuchos } from "./nutricion";
import type { EstadoMensaje, TipoMensaje } from "./mensajes-alumnos";

export type MensajeAlumno = {
  id: string;
  tipo: TipoMensaje;
  mensaje: string;
  estado: EstadoMensaje;
  versionApp: string | null;
  pantalla: string | null;
  dispositivo: string | null;
  /** Timestamp completo (ISO) de cuando lo envió el alumno. */
  creadoEn: string;
  alumno: { nombre: string; email: string } | null;
};

const SELECT_MENSAJE = `
  id, tipo, mensaje, estado, version_app, pantalla, dispositivo, created_at,
  alumno:alumnos(nombre, email)
`;

type FilaMensaje = {
  id: string;
  tipo: TipoMensaje;
  mensaje: string;
  estado: EstadoMensaje;
  version_app: string | null;
  pantalla: string | null;
  dispositivo: string | null;
  created_at: string;
  alumno: UnoOMuchos<{ nombre: string; email: string }>;
};

/** Tope de seguridad: la bandeja es chica (alumnos de un solo profe) y se filtra en el cliente. */
const MAXIMO_MENSAJES = 500;

/** Todos los mensajes, para la bandeja del admin — RLS solo devuelve filas si quien pide es admin. */
export async function listarMensajesAdmin(): Promise<MensajeAlumno[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("app_comentarios")
    .select(SELECT_MENSAJE)
    .order("created_at", { ascending: false })
    .limit(MAXIMO_MENSAJES);
  if (error) {
    console.error("[mensajes-alumnos] listar:", error.message);
    throw new Error("No se pudieron cargar los mensajes.");
  }

  return ((data ?? []) as unknown as FilaMensaje[]).map((fila) => {
    const alumno = primero(fila.alumno);
    return {
      id: fila.id,
      tipo: fila.tipo,
      mensaje: fila.mensaje,
      estado: fila.estado,
      versionApp: fila.version_app,
      pantalla: fila.pantalla,
      dispositivo: fila.dispositivo,
      creadoEn: fila.created_at,
      alumno: alumno ? { nombre: alumno.nombre, email: alumno.email } : null,
    };
  });
}

/** Cuántos mensajes están sin ver — para la tarjeta del Inicio del admin. */
export async function contarMensajesNuevos(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;

  const { count, error } = await supabase
    .from("app_comentarios")
    .select("id", { count: "exact", head: true })
    .eq("estado", "nuevo");
  if (error) return 0;
  return count ?? 0;
}
```

- [ ] **Step 2: Verificar que compila**

Run: `npx tsc --noEmit`
Expected: sin errores.

- [ ] **Step 3: Commit**

```bash
git add lib/mensajes-alumnos-datos.ts
git commit -m "Mensajes de alumnos: lectura de la bandeja para el admin"
```

---

### Task 4: Lado del alumno (acción, formulario y sección del Perfil)

**Files:**
- Create: `app/entrenamientos/perfil/actions.ts`
- Create: `app/entrenamientos/perfil/FormularioMensaje.tsx`
- Modify: `app/entrenamientos/perfil/page.tsx` (imports, `searchParams`, sección nueva y prop `id` de `Seccion`)

**Interfaces:**
- Consumes: de `lib/mensajes-alumnos.ts` (Task 1): `validarMensaje`, `recortarTexto`, `normalizarPantalla`, `LARGO_MAXIMO_MENSAJE`, `LARGO_MAXIMO_PANTALLA`, `LARGO_MAXIMO_DISPOSITIVO`, `RUTA_PERFIL`, `TipoMensaje`; `VERSION_APP` de `lib/version.ts`; tabla de la Task 2 (error `ritmo_limitado`).
- Produces: `enviarMensajeAction(tipo: string, mensaje: string, pantalla: string): Promise<EnviarMensajeState>` con `EnviarMensajeState = { ok: true } | { ok: false; error: string }`; `<FormularioMensaje pantalla={string} />`.

- [ ] **Step 1: Escribir la acción del servidor**

Crear `app/entrenamientos/perfil/actions.ts`:

```ts
"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { VERSION_APP } from "@/lib/version";
import {
  LARGO_MAXIMO_DISPOSITIVO,
  SEGUNDOS_ENTRE_MENSAJES,
  normalizarPantalla,
  recortarTexto,
  validarMensaje,
} from "@/lib/mensajes-alumnos";

export type EnviarMensajeState = { ok: true } | { ok: false; error: string };

/**
 * Manda al profe una sugerencia o el aviso de que algo no funciona.
 *
 * `alumno_id` sale de la sesión, nunca del cliente. El texto se vuelve a
 * validar acá (lo que valida el formulario es sólo comodidad) y los `check` de
 * la tabla son la última barrera. El límite de un mensaje cada 15 segundos lo impone
 * un trigger en la base: acá sólo se traduce su error. Inserta sin `.select()`
 * porque el alumno no tiene policy de lectura sobre la tabla.
 */
export async function enviarMensajeAction(
  tipo: string,
  mensaje: string,
  pantalla: string,
): Promise<EnviarMensajeState> {
  const validado = validarMensaje(tipo, mensaje);
  if (!validado.ok) return validado;

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  const dispositivo = (await headers()).get("user-agent");

  const { error } = await supabase.from("app_comentarios").insert({
    alumno_id: user.id,
    tipo: validado.tipo,
    mensaje: validado.mensaje,
    version_app: VERSION_APP,
    pantalla: normalizarPantalla(pantalla),
    dispositivo: recortarTexto(dispositivo, LARGO_MAXIMO_DISPOSITIVO),
  });

  if (error) {
    if (error.message.includes("ritmo_limitado")) {
      return {
        ok: false,
        error: `Podés enviar un mensaje cada ${SEGUNDOS_ENTRE_MENSAJES} segundos. Probá de nuevo en un momento.`,
      };
    }
    console.error("[mensajes-alumnos] enviar:", error.message);
    return { ok: false, error: "No se pudo enviar. Probá de nuevo." };
  }

  return { ok: true };
}
```

- [ ] **Step 2: Escribir el formulario**

Crear `app/entrenamientos/perfil/FormularioMensaje.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { ETIQUETA_TIPO, LARGO_MAXIMO_MENSAJE, validarMensaje, type TipoMensaje } from "@/lib/mensajes-alumnos";
import { enviarMensajeAction } from "./actions";

const OPCIONES: { valor: TipoMensaje; ayuda: string; placeholder: string }[] = [
  { valor: "sugerencia", ayuda: "Una idea para mejorar la app", placeholder: "Contanos qué te gustaría que tenga o cambie…" },
  { valor: "bug", ayuda: "Un error o algo que anda mal", placeholder: "Contanos qué pasó y en qué pantalla estabas…" },
];

type Aviso = { ok: true } | { ok: false; error: string };

/**
 * Formulario para mandarle al profe una sugerencia o un problema. La pantalla
 * de origen, la versión y el dispositivo no se piden: llegan solos. Si el
 * servidor rechaza el envío (por ejemplo, otro mensaje hace menos de un
 * 15 segundos) el texto se conserva, para no perder lo que se escribió.
 */
export function FormularioMensaje({ pantalla }: { pantalla: string }) {
  const [tipo, setTipo] = useState<TipoMensaje>("sugerencia");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [enviando, empezarTransicion] = useTransition();

  const validado = validarMensaje(tipo, texto);
  const opcion = OPCIONES.find((o) => o.valor === tipo)!;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!validado.ok || enviando) return;
    setAviso(null);
    empezarTransicion(async () => {
      const resultado = await enviarMensajeAction(tipo, texto, pantalla);
      if (resultado.ok) setTexto("");
      setAviso(resultado);
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de mensaje">
        {OPCIONES.map(({ valor, ayuda }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={tipo === valor}
            onClick={() => setTipo(valor)}
            className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light ${
              tipo === valor ? "border-blue bg-blue/15" : "border-surface-high bg-surface hover:border-blue-light"
            }`}
          >
            <span className={`text-sm font-bold ${tipo === valor ? "text-ink" : "text-body"}`}>{ETIQUETA_TIPO[valor]}</span>
            <span className="text-xs text-muted">{ayuda}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="mensaje-profe" className="sr-only">
          Tu mensaje
        </label>
        <textarea
          id="mensaje-profe"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAviso(null);
          }}
          rows={4}
          maxLength={LARGO_MAXIMO_MENSAJE}
          placeholder={opcion.placeholder}
          className="hover-field w-full resize-y rounded-lg bg-surface-high px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        <p className="text-right text-[0.6875rem] text-muted" aria-live="polite">
          {Array.from(texto).length}/{LARGO_MAXIMO_MENSAJE}
        </p>
      </div>

      {aviso && (
        <p
          role={aviso.ok ? "status" : "alert"}
          className={`flex items-center gap-2.5 rounded-lg p-3 text-sm ${
            aviso.ok ? "border border-blue-light/25 bg-blue/10 text-ink" : "bg-surface-high text-danger"
          }`}
        >
          {aviso.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-light" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {aviso.ok ? "Gracias, ya le llegó al profe." : aviso.error}
        </p>
      )}

      <button
        type="submit"
        disabled={!validado.ok || enviando}
        className="glow-blue flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-blue-light disabled:pointer-events-none disabled:opacity-50"
      >
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Enviar
      </button>
    </form>
  );
}
```

- [ ] **Step 3: Agregar la sección al Perfil**

En `app/entrenamientos/perfil/page.tsx`:

a) Imports: agregar `LifeBuoy` al import de `lucide-react` (junto a `KeyRound`), y estas dos líneas debajo de `import { CuestionarioForm } ...`:

```tsx
import { RUTA_PERFIL, normalizarPantalla } from "@/lib/mensajes-alumnos";
import { FormularioMensaje } from "./FormularioMensaje";
```

b) Firma de la página y desestructuración. Cambiar:

```tsx
export default async function PerfilPage({ searchParams }: { searchParams: Promise<{ guardado?: string }> }) {
```
por:
```tsx
export default async function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ guardado?: string; desde?: string }>;
}) {
```
y cambiar `const [perfil, { data: filaPerfil }, { guardado }] = await Promise.all([` por `const [perfil, { data: filaPerfil }, { guardado, desde }] = await Promise.all([`.

c) Insertar la sección nueva **entre** la sección "Novedades" y la de "Contraseña":

```tsx
      <Seccion id="ayuda" icono={LifeBuoy} eyebrow="Ayuda" titulo="Sugerencias y errores">
        <p className="text-sm text-body">
          Contanos qué mejorarías de la app o qué no te está funcionando. Le llega directo al profe.
        </p>
        <FormularioMensaje pantalla={normalizarPantalla(desde) ?? RUTA_PERFIL} />
      </Seccion>
```

d) En el componente `Seccion` (al final del archivo), agregar la prop opcional `id`: en la firma agregar `id,` antes de `icono: Icono,` y `id?: string;` en el tipo, y cambiar la etiqueta `<section className="inicio-entrar flex flex-col gap-4 rounded-lg border border-surface-high bg-surface p-5">` por:

```tsx
    <section
      id={id}
      className="inicio-entrar flex scroll-mt-4 flex-col gap-4 rounded-lg border border-surface-high bg-surface p-5"
    >
```

- [ ] **Step 4: Verificar tipos y lint**

Run: `npx tsc --noEmit` y `npx eslint app/entrenamientos/perfil lib/mensajes-alumnos.ts`
Expected: sin errores. (Si `LifeBuoy` no existe en la versión instalada de lucide-react, usar `MessageCircleQuestion` o `Headset`.)

- [ ] **Step 5: Verificación manual con el alumno (Review Focus 5)**

Con el servidor local y una cuenta de alumno, en `/entrenamientos/perfil#ayuda`:
- Enviar un mensaje: aparece "Gracias, ya le llegó al profe." y el campo se vacía.
- Enviar otro enseguida: aparece "Podés enviar un mensaje cada 15 segundos. Probá de nuevo en un momento." y **el texto sigue en el campo**.
- Esperar un poco más de 15 segundos y volver a apretar "Enviar" con ese mismo texto: ahora sí se envía.
- Apretar "Enviar" dos veces rápido: sale un solo mensaje (el botón queda deshabilitado mientras envía).
- Con el campo vacío o de espacios, "Enviar" está deshabilitado.

Verificar en la base: `select tipo, mensaje, version_app, pantalla, left(dispositivo, 40) from public.app_comentarios order by created_at desc limit 3;` muestra `version_app = 2.08` (después de la Task 7), la pantalla y el dispositivo.

- [ ] **Step 6: Commit**

```bash
git add app/entrenamientos/perfil/actions.ts app/entrenamientos/perfil/FormularioMensaje.tsx app/entrenamientos/perfil/page.tsx
git commit -m "Mensajes de alumnos: formulario en el Perfil"
```

---

### Task 5: Link "Reportar un problema" en el pie de página

**Files:**
- Create: `components/LinkReportar.tsx`
- Modify: `app/layout.tsx` (import, y el `<nav>` del pie)

**Interfaces:**
- Consumes: `mostrarLinkReportar(pathname: string): boolean` y `hrefReportar(pathname: string): string` (Task 1).
- Produces: `<LinkReportar />` (sin props).

- [ ] **Step 1: Escribir el componente**

Crear `components/LinkReportar.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hrefReportar, mostrarLinkReportar } from "@/lib/mensajes-alumnos";

/**
 * "Reportar un problema" del pie de página: lleva a la sección de ayuda del
 * Perfil, recordando desde qué pantalla venía el alumno. Se decide con la ruta
 * y no con la sesión porque el layout raíz no la conoce, y volverlo async
 * sumaría una consulta a Supabase en cada página. No se muestra en el panel
 * del profe ni en el login.
 */
export function LinkReportar() {
  const pathname = usePathname();
  if (!mostrarLinkReportar(pathname)) return null;

  return (
    <Link
      prefetch={false}
      href={hrefReportar(pathname)}
      className="underline underline-offset-2 transition-colors hover:text-blue-light"
    >
      Reportar un problema
    </Link>
  );
}
```

- [ ] **Step 2: Ponerlo en el pie**

En `app/layout.tsx`, agregar el import debajo de `import { DotBackground } ...`:

```tsx
import { LinkReportar } from "@/components/LinkReportar";
```

Y reemplazar el `<nav>` del pie:

```tsx
            <nav className="flex items-center gap-4 sm:justify-self-center">
              <Link
                href="/terminos"
```
por:
```tsx
            <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-self-center">
              <Link
                href="/terminos"
```
y agregar `<LinkReportar />` como último hijo del `<nav>`, justo después del `<Link href="/privacidad" ...>Políticas de privacidad</Link>`.

- [ ] **Step 3: Verificar**

Run: `npx tsc --noEmit` y `npx eslint components/LinkReportar.tsx app/layout.tsx`
Expected: sin errores.

Manual: en una pantalla de alumno (por ejemplo `/nutricion/agenda`) el pie muestra "Reportar un problema"; al tocarlo abre el Perfil, baja a la sección de ayuda y el mensaje enviado guarda `pantalla = /nutricion/agenda`. En `/admin` y en `/login` el link no aparece. En un celular angosto los tres links del pie se acomodan en dos líneas sin salirse de la pantalla.

- [ ] **Step 4: Commit**

```bash
git add components/LinkReportar.tsx app/layout.tsx
git commit -m "Mensajes de alumnos: link Reportar un problema en el pie"
```

---

### Task 6: Bandeja del admin

**Files:**
- Create: `app/admin/mensajes/actions.ts`
- Create: `app/admin/mensajes/page.tsx`
- Create: `app/admin/mensajes/PanelMensajes.tsx`
- Modify: `components/admin/NavegacionAdmin.tsx` (entrada "Mensajes")
- Modify: `app/admin/page.tsx` (tarjeta del Inicio)

**Interfaces:**
- Consumes: de `lib/mensajes-alumnos.ts`: `esEstadoMensaje`, `esTipoMensaje`, `esEstadoValido`, `ESTADOS_POR_TIPO`, `ETIQUETA_ESTADO`, `ETIQUETA_TIPO`, `EstadoMensaje`, `TipoMensaje`; de `lib/mensajes-alumnos-datos.ts`: `MensajeAlumno`, `listarMensajesAdmin`, `contarMensajesNuevos`; `getAdminActual` de `lib/admin-auth`; `SuccessToast`; `fechaCortaConAnio` y `fechaISODesdeTimestamp` de `lib/fecha`.
- Produces: `cambiarEstadoMensajeAction(id: string, estado: string): Promise<CambiarEstadoState>` con `CambiarEstadoState = { ok: true } | { ok: false; error: string }`; ruta `/admin/mensajes`.

- [ ] **Step 1: Escribir la acción del admin**

Crear `app/admin/mensajes/actions.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { esEstadoMensaje, esEstadoValido, esTipoMensaje } from "@/lib/mensajes-alumnos";

export type CambiarEstadoState = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Cambia el estado de un mensaje. Se lee primero el tipo para no dejar pasar un
 * estado que no le corresponde (aprobar un bug, resolver una sugerencia): el
 * `check` de la tabla también lo frena, pero acá el error sale con un texto
 * claro. Cualquier estado válido para ese tipo se puede poner en cualquier
 * momento, incluido volver a "nuevo".
 */
export async function cambiarEstadoMensajeAction(id: string, estado: string): Promise<CambiarEstadoState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "El mensaje no es válido." };
  if (!esEstadoMensaje(estado)) return { ok: false, error: "Ese estado no existe." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: fila, error: errorLectura } = await supabase
    .from("app_comentarios")
    .select("tipo")
    .eq("id", id)
    .maybeSingle();
  if (errorLectura || !fila) return { ok: false, error: "No se encontró el mensaje." };
  if (!esTipoMensaje(fila.tipo) || !esEstadoValido(fila.tipo, estado)) {
    return { ok: false, error: "Ese estado no corresponde a este tipo de mensaje." };
  }

  const { error } = await supabase.from("app_comentarios").update({ estado }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar el estado." };

  revalidatePath("/admin/mensajes");
  revalidatePath("/admin");
  return { ok: true };
}
```

- [ ] **Step 2: Escribir la página**

Crear `app/admin/mensajes/page.tsx`:

```tsx
import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { listarMensajesAdmin } from "@/lib/mensajes-alumnos-datos";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { PanelMensajes } from "./PanelMensajes";

export default async function MensajesPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const mensajes = await listarMensajesAdmin();

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Mensajes"
          descripcion="Sugerencias y problemas que te mandan los alumnos desde la app. Marcá cada uno según lo que hagas con él."
        />

        <PanelMensajes mensajesIniciales={mensajes} />
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Escribir el panel**

Crear `app/admin/mensajes/PanelMensajes.tsx`:

```tsx
"use client";

import { useMemo, useState, useTransition } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Bug, CheckCircle2, Clock, Eye, Inbox, Lightbulb, X, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SuccessToast } from "@/components/SuccessToast";
import { fechaCortaConAnio, fechaISODesdeTimestamp } from "@/lib/fecha";
import {
  ESTADOS_POR_TIPO,
  ETIQUETA_ESTADO,
  ETIQUETA_TIPO,
  type EstadoMensaje,
  type TipoMensaje,
} from "@/lib/mensajes-alumnos";
import type { MensajeAlumno } from "@/lib/mensajes-alumnos-datos";
import { cambiarEstadoMensajeAction } from "./actions";

const TODOS = "todos";
type FiltroTipo = typeof TODOS | TipoMensaje;

const CHIPS_ESTADO: { estado: EstadoMensaje; etiqueta: string }[] = [
  { estado: "nuevo", etiqueta: "Nuevos" },
  { estado: "leido", etiqueta: "Leídos" },
  { estado: "aprobado", etiqueta: "Aprobados" },
  { estado: "resuelto", etiqueta: "Resueltos" },
  { estado: "descartado", etiqueta: "Descartados" },
];

const CHIPS_TIPO: { valor: FiltroTipo; etiqueta: string }[] = [
  { valor: TODOS, etiqueta: "Todos" },
  { valor: "sugerencia", etiqueta: "Sugerencias" },
  { valor: "bug", etiqueta: "Bugs" },
];

const ESTILO_ESTADO: Record<EstadoMensaje, { clase: string; Icono: LucideIcon }> = {
  nuevo: { clase: "bg-blue/15 text-blue-light", Icono: Clock },
  leido: { clase: "bg-surface-high text-muted", Icono: Eye },
  aprobado: { clase: "bg-emerald-500/15 text-emerald-500", Icono: CheckCircle2 },
  resuelto: { clase: "bg-emerald-500/15 text-emerald-500", Icono: CheckCircle2 },
  descartado: { clase: "bg-danger/10 text-danger", Icono: XCircle },
};

type Aviso = { titulo: string; descripcion: string };

/**
 * Bandeja de los mensajes de los alumnos. Se filtra en el cliente (son pocos y
 * llegan todos de una): por estado, con un contador en cada chip, y por tipo.
 * Cada tarjeta muestra los botones de los estados que valen para su tipo
 * (una sugerencia se aprueba, un bug se resuelve); el estado actual queda
 * marcado y se puede cambiar por cualquiera de los otros, incluido "Nuevo".
 */
export function PanelMensajes({ mensajesIniciales }: { mensajesIniciales: MensajeAlumno[] }) {
  const [mensajes, setMensajes] = useState(mensajesIniciales);
  const [filtroEstado, setFiltroEstado] = useState<EstadoMensaje>("nuevo");
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>(TODOS);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();

  const delTipo = useMemo(
    () => (filtroTipo === TODOS ? mensajes : mensajes.filter((m) => m.tipo === filtroTipo)),
    [mensajes, filtroTipo],
  );
  const cantidadPorEstado = useMemo(() => {
    const cuentas = new Map<EstadoMensaje, number>();
    for (const m of delTipo) cuentas.set(m.estado, (cuentas.get(m.estado) ?? 0) + 1);
    return cuentas;
  }, [delTipo]);
  const visibles = useMemo(() => delTipo.filter((m) => m.estado === filtroEstado), [delTipo, filtroEstado]);

  function cambiar(mensaje: MensajeAlumno, estado: EstadoMensaje) {
    if (estado === mensaje.estado || procesando) return;
    setError(null);
    setProcesandoId(mensaje.id);
    empezarTransicion(async () => {
      const resultado = await cambiarEstadoMensajeAction(mensaje.id, estado);
      setProcesandoId(null);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setMensajes((actuales) => actuales.map((m) => (m.id === mensaje.id ? { ...m, estado } : m)));
      setAviso({
        titulo: "Estado actualizado",
        descripcion: `${ETIQUETA_ESTADO[estado]} · ${mensaje.alumno?.nombre ?? "Alumno"}`,
      });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          {CHIPS_ESTADO.map(({ estado, etiqueta }) => {
            const cantidad = cantidadPorEstado.get(estado) ?? 0;
            return (
              <FiltroChip key={estado} activo={filtroEstado === estado} onClick={() => setFiltroEstado(estado)}>
                {etiqueta} {cantidad > 0 && `(${cantidad})`}
              </FiltroChip>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
          {CHIPS_TIPO.map(({ valor, etiqueta }) => (
            <FiltroChip key={valor} activo={filtroTipo === valor} onClick={() => setFiltroTipo(valor)} chico>
              {etiqueta}
            </FiltroChip>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-surface-high p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-high text-blue-light">
            <Inbox className="h-6 w-6" />
          </span>
          <p className="font-extrabold text-ink">No hay mensajes acá</p>
          <p className="text-sm text-muted">
            {filtroEstado === "nuevo" ? "No hay nada nuevo por ahora." : "Probá con otro estado o con otro tipo."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibles.map((mensaje) => (
            <TarjetaMensaje
              key={mensaje.id}
              mensaje={mensaje}
              ocupado={procesandoId === mensaje.id}
              deshabilitado={procesando}
              onCambiar={(estado) => cambiar(mensaje, estado)}
            />
          ))}
        </div>
      )}

      <AnimatePresence>
        {aviso && <SuccessToast titulo={aviso.titulo} descripcion={aviso.descripcion} onClose={() => setAviso(null)} />}
      </AnimatePresence>
    </div>
  );
}

function TarjetaMensaje({
  mensaje,
  ocupado,
  deshabilitado,
  onCambiar,
}: {
  mensaje: MensajeAlumno;
  ocupado: boolean;
  deshabilitado: boolean;
  onCambiar: (estado: EstadoMensaje) => void;
}) {
  const TipoIcono = mensaje.tipo === "bug" ? Bug : Lightbulb;
  const { clase, Icono } = ESTILO_ESTADO[mensaje.estado];
  const contexto = [mensaje.versionApp && `Versión ${mensaje.versionApp}`, mensaje.pantalla].filter(Boolean).join(" · ");

  return (
    <article className="rounded-lg border border-surface-high bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue/15 text-blue-light">
            <TipoIcono className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
              {ETIQUETA_TIPO[mensaje.tipo]}
            </p>
            <p className="font-extrabold leading-tight text-ink">{mensaje.alumno?.nombre ?? "Alumno"}</p>
            <p className="mt-0.5 break-all text-xs text-muted">
              {mensaje.alumno?.email} · {fechaCortaConAnio(fechaISODesdeTimestamp(mensaje.creadoEn))}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${clase}`}
        >
          <Icono className="h-3 w-3" />
          {ETIQUETA_ESTADO[mensaje.estado]}
        </span>
      </div>

      {/* Texto del alumno: se muestra tal cual, nunca como HTML. */}
      <p className="mt-3 whitespace-pre-line break-words text-sm text-body">{mensaje.mensaje}</p>

      {(contexto || mensaje.dispositivo) && (
        <div className="mt-3 flex flex-col gap-0.5 text-xs text-muted">
          {contexto && <p>{contexto}</p>}
          {mensaje.dispositivo && (
            <p className="line-clamp-1 break-all" title={mensaje.dispositivo}>
              {mensaje.dispositivo}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-surface-high pt-3" role="group" aria-label="Cambiar estado">
        {ESTADOS_POR_TIPO[mensaje.tipo].map((estado) => (
          <button
            key={estado}
            type="button"
            aria-pressed={mensaje.estado === estado}
            disabled={deshabilitado || mensaje.estado === estado}
            onClick={() => onCambiar(estado)}
            className={`min-h-9 rounded-full border px-3.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light disabled:pointer-events-none ${
              mensaje.estado === estado
                ? "border-blue bg-blue text-ink"
                : "border-surface-high text-body hover:border-blue-light hover:text-ink disabled:opacity-60"
            } ${ocupado ? "animate-pulse" : ""}`}
          >
            {ETIQUETA_ESTADO[estado]}
          </button>
        ))}
      </div>
    </article>
  );
}

function FiltroChip({
  activo,
  onClick,
  chico = false,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  chico?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border font-bold transition-colors ${chico ? "px-3 py-1.5 text-[0.6875rem]" : "px-3.5 py-2 text-xs"} ${
        activo ? "border-blue bg-blue text-ink" : "border-surface-high bg-surface text-body hover:border-blue-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
```

- [ ] **Step 4: Agregar la entrada a la navegación**

En `components/admin/NavegacionAdmin.tsx`: agregar `Inbox` al import de `lucide-react` (en orden alfabético, después de `House`), y en el grupo "Gestión" de `GRUPOS`, agregar **después** de Estadísticas:

```tsx
      { href: "/admin/mensajes", etiqueta: "Mensajes", icono: Inbox },
```

- [ ] **Step 5: Agregar la tarjeta del Inicio**

En `app/admin/page.tsx`:

a) Agregar `Inbox` al import de `lucide-react` (`ArrowRight, CalendarDays, Inbox, Lightbulb, ...`) y debajo de `import { contarSugerenciasPendientes } ...`:

```tsx
import { contarMensajesNuevos } from "@/lib/mensajes-alumnos-datos";
```

b) Cambiar `const [alumnos, turnos, finanzas, sugerencias] = await Promise.all([` por `const [alumnos, turnos, finanzas, sugerencias, mensajes] = await Promise.all([` y agregar, como último elemento del arreglo, después de `contarSugerenciasPendientes().catch(() => null),`:

```tsx
    contarMensajesNuevos().catch(() => null),
```

c) Agregar la tarjeta **después** de la de "Sugerencias de recetas" (antes del `</div>` que cierra la grilla):

```tsx
          <Tarjeta
            icono={Inbox}
            titulo="Mensajes de alumnos"
            cantidad={mensajes}
            verTodo={{ href: "/admin/mensajes", etiqueta: "Revisar" }}
          >
            {mensajes === null ? (
              <Vacio>No se pudieron cargar los mensajes.</Vacio>
            ) : mensajes === 0 ? (
              <Vacio>No hay mensajes nuevos de alumnos.</Vacio>
            ) : (
              <p className="text-sm text-body">
                {mensajes === 1
                  ? "Un alumno te escribió y todavía no lo viste."
                  : `Hay ${mensajes} mensajes de alumnos sin ver.`}
              </p>
            )}
          </Tarjeta>
```

- [ ] **Step 6: Verificar**

Run: `npx tsc --noEmit` y `npx eslint app/admin components/admin lib/mensajes-alumnos-datos.ts`
Expected: sin errores.

- [ ] **Step 7: Verificación manual del admin (Review Focus 4)**

Con el servidor local y el admin logueado, con al menos un mensaje enviado desde el alumno (puede ser uno de prueba):
- `/admin/mensajes` abre en "Nuevos" y muestra el mensaje con tipo, alumno, fecha, versión, pantalla y dispositivo.
- Cambiar el estado actualiza la tarjeta y aparece el aviso; si deja de coincidir con el chip activo, la tarjeta sale de la lista y el contador de ese chip baja. En una sugerencia los botones son Nuevo, Leído, Aprobado y Descartado; en un bug, Nuevo, Leído, Resuelto y Descartado.
- Los contadores de los chips cambian según el filtro de tipo.
- La tarjeta del Inicio del admin muestra el número de "Nuevos" y "Revisar" lleva a la bandeja. "Mensajes" aparece en la nav (lateral y en "Más" en el celular).
- **Texto con HTML:** enviar desde el alumno `<b>negrita</b> <script>alert(1)</script>`; en la bandeja se ve literal, sin negrita, sin ejecutar nada y sin romper el diseño.
- Una pestaña vieja intentando poner un estado inválido no puede: la acción responde "Ese estado no corresponde a este tipo de mensaje."

- [ ] **Step 8: Commit**

```bash
git add app/admin/mensajes components/admin/NavegacionAdmin.tsx app/admin/page.tsx
git commit -m "Mensajes de alumnos: bandeja del admin con estados"
```

---

### Task 7: Versión y verificación final

**Files:**
- Modify: `lib/version.ts`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: la app en `2.08`, verificada de punta a punta.

- [ ] **Step 1: Subir la versión**

En `lib/version.ts` cambiar:

```ts
export const VERSION_APP = "2.07";
```
por:
```ts
export const VERSION_APP = "2.08";
```

- [ ] **Step 2: Verificación completa**

Run, en este orden:
- `npx vitest run` → Expected: todos los tests pasan, incluidos los de `lib/mensajes-alumnos.test.ts`.
- `npx tsc --noEmit` → Expected: sin errores.
- `npx eslint app/admin app/entrenamientos/perfil components lib/mensajes-alumnos.ts lib/mensajes-alumnos-datos.ts app/layout.tsx` → Expected: sin errores.
- `npx next build` → Expected: compila y lista `/admin/mensajes` como ruta dinámica.

- [ ] **Step 3: Confirmar que no quedaron datos de prueba**

Con `mcp__supabase__execute_sql`: `select count(*), min(created_at) from public.app_comentarios;`
Expected: solo los mensajes que se enviaron a propósito en las verificaciones manuales de las Tasks 4 y 6. Si el usuario quiere la bandeja vacía antes del lanzamiento, pedirle OK y borrar esos mensajes de prueba (`delete from public.app_comentarios where …`), nunca con un `delete` sin filtro.

- [ ] **Step 4: Guardar la nota en la memoria del proyecto**

Crear `project_mensajes_alumnos.md` en la carpeta de memoria con: qué es, que la migración `20261001200000_crear_app_comentarios.sql` ya está aplicada en la base real, la decisión del trigger (y por qué no se usó `lib/rate-limit.ts`), la regla tipo/estado, que la pantalla llega por `?desde=` y el dispositivo por `headers()`, y en qué rama quedó el código. Agregar la línea al índice `MEMORY.md`.

- [ ] **Step 5: Commit**

```bash
git add lib/version.ts
git commit -m "Mensajes de alumnos: versión 2.08"
```

- [ ] **Step 6: Avisar al usuario**

Resumir qué quedó hecho y verificado, qué se probó solo con SQL y qué falta que él mire en pantalla, y preguntar por el push y el PR (no hacerlos sin su OK).

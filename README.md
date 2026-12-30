# Profesor Ramiro Paz

Plataforma web para un profesor de entrenamiento: rutinas, nutrición, turnos, comunicación con los alumnos y finanzas. Se usa desde el celular y se puede instalar como aplicación.

**Sitio online:** https://proframipaz.vercel.app (requiere cuenta)

## Funcionalidades

**Alumno**
- Rutina por semana y día, con registro de series, peso, esfuerzo y descansos.
- Biseries, drop sets y bloques AMRAP y EMOM con cronómetro.
- Historial de entrenamientos y fotos de progreso.
- Recetas, objetivos, suplementación, agenda nutricional e IMC.
- Conversación con el profesor, con audios y videos de técnica.

**Profesor**
- Editor de rutinas, plantillas y base de ejercicios.
- Exportación de rutinas a PDF.
- Agenda de turnos de antropometría.
- Finanzas: cuotas, ingresos, gastos, ahorros e informes.
- Notificaciones, estadísticas y recetas sugeridas por los alumnos.

## Decisiones técnicas

- **Seguridad en la base:** Row Level Security en Supabase. La clave de servicio se usa solo del lado del servidor.
- **Videos comprimidos en el celular** con WebCodecs antes de subirlos, y `MediaRecorder` como alternativa.
- **Migraciones ensayadas:** los tests SQL corren en un Postgres en memoria (PGlite), sin tocar la base real.
- **Lógica separada de la interfaz:** las reglas viven en `lib/`, con más de 90 archivos de test.

## Tecnologías

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth y Storage) · Framer Motion · React PDF · Resend · Vitest · Vercel

## Estructura

| Carpeta | Qué contiene |
| --- | --- |
| `app/` | Rutas del alumno, del panel y de la API |
| `components/` | Componentes por área |
| `lib/` | Reglas de negocio y acceso a datos |
| `supabase/` | Migraciones y tests SQL |
| `docs/` | Diseño y planes de cada funcionalidad |

## Correrlo localmente

Requiere un proyecto propio de Supabase.

```bash
npm install
cp .env.local.example .env.local   # completar los valores
npm run dev
```

```bash
npm test                           # tests unitarios
npm run test:sql -- --sin-datos    # tests de migraciones, solo con el esquema
npm run lint
```

## Derechos

El código se publica como muestra de trabajo. La marca, los textos y las imágenes no se pueden reutilizar sin permiso.

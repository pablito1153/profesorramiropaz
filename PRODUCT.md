# Product

## Register

product

## Users

- **Pacientes públicos**: personas que siguen a Profesor Ramiro Paz en Instagram y quieren reservar un turno de antropometría (medición corporal) desde el celular, típicamente llegando desde una story o post. Buscan resolver la reserva en menos de un minuto, sin fricción.
- **Rami (admin)**: el profesor, dueño de la marca personal. No atiende todos los días, así que necesita cargar visualmente qué días va a estar disponible y con qué horario, y deshacer un día si se equivoca. Entra desde un panel con PIN, probablemente también desde el celular.

## Product Purpose

Turnero de antropometrías: un flujo público de reserva (día → hora → datos → confirmación) y un panel de administración donde Rami define sus días de atención y ve quién se anotó. Éxito = pacientes reservan sin fricción y sin llamar/escribir por privado, y Rami gestiona su disponibilidad real (irregular) sin depender de nadie más.

## Brand Personality

Agresivo y directo: tono motivador-duro, "sin excusas", el mismo lenguaje visual y de voz del carrusel de Instagram de Rami (títulos en mayúsculas, alto contraste, fondo oscuro con acentos neón, iconografía dura). No es un wellness suave — es una marca de entrenamiento/rendimiento con autoridad técnica (antropometría, datos, resultados concretos).

## Anti-references

Nada de estética wellness/spa: sin pasteles, sin celestes/verdes suaves, sin tipografía redondeada tipo salud genérica. Eso traicionaría la marca real de Rami, que es dura y de alto contraste.

## Design Principles

1. **Claridad de tarea sobre espectáculo**: el flujo de reserva y el calendario admin son herramientas de uso rápido, no una landing para scrollear. La estética agresiva viste la función, no la reemplaza.
2. **Autoridad visual prestada del Instagram de Rami**: negro/azul marino y un único acento rojo crimson (sin verde — el carrusel real de Rami es monocromático en rojo, confirmado contra el código shippeado y corregido vía `/impeccable document` el 2026-07-25 después de que una versión anterior de este documento asumiera azul por error), tipografía condensada en mayúsculas para títulos — el sitio tiene que sentirse inequívocamente "de Rami", no un template genérico con esos colores encima.
3. **Alto contraste, cero tibieza**: nada de grises apagados ni acentos pastel; si un elemento lleva color, que sea con la misma energía que el carrusel.
4. **Accesible a pesar de la intensidad**: contraste AA real en texto sobre negro/oscuro (el neón sobre negro es fácil de romper si no se verifica), y `prefers-reduced-motion` respetado pese a que la marca es de alta energía.
5. **Mobile-first**: el paciente llega desde una story de Instagram en el celular; el flujo de reserva tiene que brillar primero ahí, el desktop es secundario.

## Accessibility & Inclusion

Objetivo WCAG AA. Sin requerimientos de usuarios específicos declarados. Puntos de atención propios de esta estética: el rojo de marca no alcanza 4.5:1 sobre fondo oscuro a tamaño de texto normal, así que el sistema usa dos variantes (una rica solo para rellenos con texto claro encima, una clara para texto/íconos/bordes sueltos — ver DESIGN.md); y ofrecer alternativa sin movimiento para toda animación (crossfade o instantáneo) vía `prefers-reduced-motion`.

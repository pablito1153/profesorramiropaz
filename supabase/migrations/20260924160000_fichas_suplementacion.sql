-- Fichas de Suplementación de la nutricionista de la app (2026-09-24), como
-- tips de la sección 'suplementacion' agrupados por familia (categoria).
--
-- Formato de lib/texto-tip.ts en variante ficha: "Qué es: …", "Cuándo: …",
-- "Cuánto: …" como rótulos; "Función:" solo en un renglón + lista.
--
-- Correcciones sobre el original, pedidas por el usuario: la creatina no es
-- una proteína (es un compuesto que el cuerpo forma a partir de tres
-- aminoácidos), y el texto de la proteína whey se reescribió sin las frases
-- copiadas de un blog ("como comentamos en la anterior entrada"). El resto se
-- mantiene como lo escribió ella.
--
-- Publicadas: las que tienen contenido. Borrador: las que en el documento
-- solo tienen el nombre, para que la nutricionista las complete desde el admin.
-- El borrador viejo "Que es la creatina" (categoría "Creatina") no se toca.
--
-- `orden` por familia: 10 Rendimiento · 20 Clínicos · 30 Alimentos deportivos
-- · 40 Otros.

insert into public.nutricion_tips (seccion, categoria, titulo, contenido, orden, estado) values
('suplementacion', 'Suplementos para el rendimiento', 'Cafeína',
 $$Qué es: una sustancia psicoactiva, estimulante del sistema nervioso central, presente en ciertos alimentos. Las principales fuentes de cafeína son los granos de café, las hojas de té, los granos de cacao y la cola.
Función:
- Mejora el estado de alerta
- Más atención y concentración
- Reduce la fatiga
- Mejora el estado de ánimo
- Favorece la resistencia
- Mejora la potencia
- Retrasa el agotamiento
Cuándo: antes de entrenar, entre 45 y 60 minutos antes.
Cuánto: de 3 a 6 mg por kg de peso (aproximadamente, 1 pastilla de 200 mg).
Posibles efectos adversos: insomnio, irritabilidad, cefaleas, taquicardia, ansiedad.$$, 10, 'publicada'),

('suplementacion', 'Suplementos para el rendimiento', 'Beta-alanina',
 $$Qué es: un aminoácido no esencial y el único aminoácido beta natural. Eleva sustancialmente el contenido de carnosina del músculo esquelético; la carnosina funciona como un amortiguador dentro de la célula.
Función:
- Los altos niveles de carnosina muscular conducen a un mejor rendimiento en ejercicios de alta intensidad
- Mantiene el equilibrio ácido-base
- Retrasa la fatiga
Cuándo: 4 veces al día, una dosis en cada comida. Funciona por acumulación. Viene en polvo o en pastillas.
Cuánto: de 3,2 a 6,4 g por día, durante 4 a 10 semanas.
Posibles efectos adversos: parestesia (hormigueo).$$, 11, 'publicada'),

('suplementacion', 'Suplementos para el rendimiento', 'Creatina',
 $$Qué es: un compuesto que el cuerpo forma a partir de tres aminoácidos: arginina, glicina y metionina. Se encuentra en los músculos y en las células nerviosas, y se puede obtener de forma natural (de los alimentos) o como suplemento.
Función:
- Mantiene la disponibilidad de ATP dentro de la célula
- Retrasa la fatiga
- Aumenta la fuerza
- Mejora la resistencia
- Acelera la recuperación muscular
Cuándo: en cualquier momento del día.
Cuánto: en la fase de mantenimiento, de 3 a 5 g por día.
Importante: se recomienda tomar mucha agua, ya que la creatina tiende a requerir más agua para su absorción.$$, 12, 'publicada'),

('suplementacion', 'Suplementos para el rendimiento', 'Proteína (whey)',
 $$Qué es: proteína que se extrae del suero lácteo. Para obtenerla, el suero se somete a procesos de filtrado o de intercambio de iones y, según el procedimiento utilizado, se obtienen distintos grados de pureza.
Función: aporta proteína de rápida absorción y con una alta cantidad de aminoácidos de cadena ramificada (BCAA), en especial leucina, que son los que más estimulan la síntesis de tejido muscular.
Cuándo: justo después del ejercicio. Por su rápida absorción, es una muy buena opción cuando la siguiente comida va a ser entre 2 y 3 horas después.
Cuánto: de 20 a 25 g por toma, en batido.$$, 13, 'publicada'),

('suplementacion', 'Suplementos para el rendimiento', 'Bicarbonato de sodio',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 14, 'borrador'),
('suplementacion', 'Suplementos para el rendimiento', 'Colágeno',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 15, 'borrador'),

('suplementacion', 'Suplementos clínicos', 'Multivitamínicos',
 $$Su uso puede estar justificado cuando:
- Hay una deficiencia inevitable en la ingesta de energía o nutrientes
- Se viaja a países con un suministro de alimentos inadecuado o limitado
- Hay un período prolongado de restricción de energía para controlar objetivos de peso o composición corporal
- Hay intolerancias alimentarias significativas y no se puede o no se quiere ampliar la variedad de alimentos$$, 20, 'publicada'),
('suplementacion', 'Suplementos clínicos', 'Omega 3',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 21, 'borrador'),
('suplementacion', 'Suplementos clínicos', 'Magnesio',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 22, 'borrador'),
('suplementacion', 'Suplementos clínicos', 'Vitamina C',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 23, 'borrador'),

('suplementacion', 'Alimentos deportivos', 'Bebidas deportivas',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 30, 'borrador'),
('suplementacion', 'Alimentos deportivos', 'Barras deportivas',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 31, 'borrador'),
('suplementacion', 'Alimentos deportivos', 'Geles deportivos',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 32, 'borrador'),
('suplementacion', 'Alimentos deportivos', 'Suplementos de electrolitos',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 33, 'borrador'),

('suplementacion', 'Otros', 'Ganadores de peso',
 $$Qué es: un suplemento dietario a base de proteínas, hidratos de carbono, aminoácidos, vitaminas, minerales y fibra.
Función:
- Aumento de la ingesta calórica
- Aumento de peso
- Aumento de masa muscular
Cuándo: después de entrenar.
Cuánto: entre 2 y 3 medidas.$$, 40, 'publicada'),
('suplementacion', 'Otros', 'Carnitina',
 $$Pendiente: la nutricionista todavía no completó esta ficha (qué es, función, cuándo y cuánto).$$, 41, 'borrador');

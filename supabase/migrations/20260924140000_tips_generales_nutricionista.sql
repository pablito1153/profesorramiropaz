-- Tips generales de la nutricionista de la app (2026-09-24).
--
-- Reemplazan a los tips de "Antes de entrenar", "Hidratación" y "Descanso",
-- que pasan a borrador (no se borran: se pueden recuperar desde el admin).
-- "Durante el entrenamiento" y "Energía y síntomas" se mantienen, por decisión
-- del usuario. Suman dos temas nuevos: "Después de entrenar" y "Hábitos".
--
-- El contenido usa el formato liviano de lib/texto-tip.ts: un renglón por
-- párrafo, "- " para listas, "Algo:" solo en un renglón para un subtítulo.
--
-- `orden` define también el orden de los temas (el primer tip de cada tema
-- manda), así que va de a decenas por tema:
--   10 Antes · 20 Durante · 30 Después · 40 Hidratación · 50 Energía
--   60 Hábitos · 70 Descanso.

update public.nutricion_tips
set estado = 'borrador', orden = orden + 900
where seccion = 'contenido'
  and categoria in ('Antes de entrenar', 'Hidratación', 'Descanso')
  and estado = 'publicada';

update public.nutricion_tips set orden = case titulo
    when '¿Hay que comer durante el entrenamiento?' then 20
    when 'Cuándo tomar agua durante el entrenamiento' then 21
  end
where seccion = 'contenido' and categoria = 'Durante el entrenamiento'
  and titulo in ('¿Hay que comer durante el entrenamiento?', 'Cuándo tomar agua durante el entrenamiento');

update public.nutricion_tips set orden = case titulo
    when 'Si te sentís mareado entrenando' then 50
    when 'Si te quedás sin energía a mitad de entrenamiento' then 51
  end
where seccion = 'contenido' and categoria = 'Energía y síntomas'
  and titulo in ('Si te sentís mareado entrenando', 'Si te quedás sin energía a mitad de entrenamiento');

insert into public.nutricion_tips (seccion, categoria, titulo, contenido, orden, estado) values
('contenido', 'Antes de entrenar', 'Energía para entrenar',
 $$Incorporá fuentes de hidratos de carbono antes del entrenamiento.$$, 10, 'publicada'),

('contenido', 'Antes de entrenar', 'Organizá tu pre-entreno',
 $$Si realizás una comida completa, procurá consumirla con suficiente anticipación al entrenamiento para favorecer una buena digestión.
Si disponés de poco tiempo y faltan aproximadamente 30–60 minutos para entrenar, elegí una opción liviana, de fácil digestión y principalmente fuente de hidratos de carbono, que aporte energía sin generar demasiada pesadez.
Algunas opciones:
- 1 fruta
- 1 porción de dulce de membrillo o de batata
- 1 rodaja de pan blanco con mermelada o miel
- 2 tostadas de arroz con miel
- 3–4 unidades de frutas desecadas (pasas de uva, dátiles, ciruelas, pelones, etc.)
- 1 porción de queso y dulce
- 1 sándwich pequeño de pan blanco
- 1 barrita de cereal
- 1 vaso de jugo de naranja
Tip: cuanto menos tiempo falte para entrenar, priorizá preparaciones simples y evitá comidas muy abundantes o con un alto contenido de grasas y fibra, ya que pueden enlentecer la digestión.$$, 11, 'publicada'),

('contenido', 'Antes de entrenar', '¿Entrenás en ayunas?',
 $$El entrenamiento en ayunas puede generar algunas adaptaciones, aunque sus beneficios dependen del tipo de ejercicio, la alimentación y las características de cada persona.
Posibles efectos:
- Puede favorecer una mayor utilización de grasas como fuente de energía durante el ejercicio.
- Puede contribuir a mejorar la sensibilidad a la insulina.
- Puede generar adaptaciones favorables en ejercicios de resistencia aeróbica.
Importante: entrenar en ayunas no garantiza una mayor pérdida de grasa corporal. Los resultados dependen principalmente de la alimentación total, el entrenamiento, la recuperación y la constancia.
¡Prestá atención a cómo responde tu cuerpo y asegurate de mantener una alimentación e hidratación adecuadas durante el resto del día!$$, 12, 'publicada'),

('contenido', 'Después de entrenar', 'Después de entrenar, recuperá',
 $$Después de entrenar, procurá realizar una comida completa y equilibrada, combinando una fuente de proteínas (por ejemplo, huevo) con hidratos de carbono (por ejemplo, pan), junto con frutas y/o vegetales.$$, 30, 'publicada'),

('contenido', 'Hidratación', 'Hidratate durante todo el día',
 $$No esperes a tener sed para comenzar a tomar agua. Mantené una hidratación adecuada antes, durante y después de entrenar.$$, 40, 'publicada'),

('contenido', 'Hábitos', 'Incluí proteínas en tus comidas',
 $$Procurá incorporar una fuente de proteínas en las principales comidas del día: desayuno, almuerzo, merienda y cena. Distribuir su consumo a lo largo del día contribuye al mantenimiento y desarrollo de la masa muscular y acompaña la recuperación después del ejercicio.$$, 60, 'publicada'),

('contenido', 'Hábitos', 'Mirá el día completo, no una sola comida',
 $$El pre y el post entrenamiento son importantes, pero los resultados dependen del conjunto de la alimentación, el entrenamiento, la hidratación y el descanso mantenidos en el tiempo.$$, 61, 'publicada'),

('contenido', 'Hábitos', 'Escuchá las señales de tu cuerpo',
 $$No te obligues a comer si no tenés hambre. Aprendé a reconocer tus señales de hambre y saciedad, respetándolas y acompañándolas con una alimentación organizada según tus necesidades y rutina.$$, 62, 'publicada'),

('contenido', 'Descanso', 'El descanso también forma parte del entrenamiento',
 $$Una alimentación adecuada debe estar acompañada de un buen descanso. Dormir entre 7 y 8 horas es lo recomendable para recuperarse correctamente, y contribuye al rendimiento y a la recuperación muscular.$$, 70, 'publicada');

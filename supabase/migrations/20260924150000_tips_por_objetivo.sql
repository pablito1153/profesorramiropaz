-- "Tips para tu objetivo": tips propios de cada objetivo de Nutrición, en la
-- misma tabla que los tips generales y los de Suplementación, así se cargan y
-- editan desde el mismo panel admin.
--
-- Sección nueva 'objetivo' + columna objetivo_id. Un tip de sección
-- 'objetivo' siempre apunta a un objetivo, y los de las otras secciones nunca
-- (check nutricion_tips_objetivo_check). Las policies no cambian: los alumnos
-- leen lo publicado y los admins gestionan todo, sea de la sección que sea.

alter table public.nutricion_tips
  add column objetivo_id uuid references public.nutricion_objetivos(id) on delete cascade;

alter table public.nutricion_tips drop constraint nutricion_tips_seccion_check;
alter table public.nutricion_tips
  add constraint nutricion_tips_seccion_check
  check (seccion in ('contenido', 'suplementacion', 'objetivo'));

alter table public.nutricion_tips
  add constraint nutricion_tips_objetivo_check
  check ((seccion = 'objetivo') = (objetivo_id is not null));

create index nutricion_tips_objetivo_idx on public.nutricion_tips (objetivo_id, orden)
  where objetivo_id is not null;

-- Tips de la nutricionista (2026-09-24), por slug y no por id: los ids de los
-- objetivos se generan en cada base.
insert into public.nutricion_tips (seccion, objetivo_id, categoria, titulo, contenido, orden, estado)
select 'objetivo', o.id, 'Tips para tu objetivo', t.titulo, t.contenido, t.orden, 'publicada'
from (values
  ('descenso-de-peso', 'Dale protagonismo a los vegetales y frutas',
   $$Procurá que ocupen una buena parte de tus comidas principales. Aportan volumen y fibra, ayudando a aumentar la saciedad.$$, 10),
  ('descenso-de-peso', 'Cuidá la cantidad de grasas',
   $$Elegí fuentes de buena calidad nutricional, pero prestá atención a las porciones, ya que aportan una elevada cantidad de energía.$$, 20),
  ('descenso-de-peso', 'Prestá atención a las porciones',
   $$No siempre es necesario eliminar alimentos. Ajustar las cantidades puede ayudarte a disminuir el aporte energético manteniendo una alimentación variada.$$, 30),
  ('descenso-de-peso', 'Evitá las restricciones extremas',
   $$No necesitás eliminar completamente el pan, las pastas, los dulces u otros alimentos que disfrutes. La frecuencia y la cantidad también forman parte del equilibrio.$$, 40),

  ('ganar-masa-muscular', 'Aumentá tu aporte de energía de manera progresiva',
   $$No necesitás aumentar bruscamente la cantidad de comida. Podés comenzar incorporando porciones un poco mayores o sumando alimentos a tus comidas habituales.$$, 10),
  ('ganar-masa-muscular', 'Dale lugar a los hidratos de carbono',
   $$Procurá incluirlos en el almuerzo y la cena, especialmente los días de entrenamiento, para ayudarte a cubrir el mayor aporte energético.$$, 20),
  ('ganar-masa-muscular', 'Sumá energía de buena calidad',
   $$Los alimentos fuente de grasas saludables permiten aumentar el aporte energético sin necesitar grandes volúmenes de comida.$$, 30),
  ('ganar-masa-muscular', 'Si te cuesta comer grandes cantidades, distribuí mejor tus comidas',
   $$Podés incorporar colaciones o comidas más pequeñas a lo largo del día para facilitar un mayor aporte de energía sin generar tanta sensación de pesadez.$$, 40),
  ('ganar-masa-muscular', 'Los suplementos son un complemento',
   $$Si con la alimentación habitual resulta difícil cubrir las necesidades, algunos suplementos, como la proteína en polvo o los ganadores de peso, pueden ser una herramienta práctica.$$, 50),

  ('mantenimiento', 'Mantené platos equilibrados y variados',
   $$Combiná vegetales, proteínas, hidratos de carbono y una porción de grasas saludables, variando los alimentos que elegís, para aportar la energía y los nutrientes que necesitás.$$, 10),
  ('mantenimiento', 'Variá tus frutas y verduras',
   $$Elegí diferentes tipos y colores a lo largo de la semana para incorporar una mayor variedad de vitaminas, minerales y fibra.$$, 20),
  ('mantenimiento', 'Mantené las porciones que acompañan tu objetivo',
   $$Buscá cantidades que te permitan mantener tu composición corporal, teniendo en cuenta también tu hambre, tu saciedad y tu nivel de actividad física.$$, 30),
  ('mantenimiento', 'No necesitás restringir alimentos',
   $$Una alimentación equilibrada también puede incluir alimentos que disfrutás. Lo importante es encontrar un balance entre frecuencia, cantidad y calidad.$$, 40),
  ('mantenimiento', 'Adaptá tu alimentación a tu actividad',
   $$Tus necesidades pueden cambiar si aumenta o disminuye tu entrenamiento. Ajustá gradualmente tu alimentación según tu nivel de actividad y tu rutina cotidiana.$$, 50)
) as t(slug, titulo, contenido, orden)
join public.nutricion_objetivos o on o.slug = t.slug;

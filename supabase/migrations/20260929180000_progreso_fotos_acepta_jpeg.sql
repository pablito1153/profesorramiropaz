-- Fotos de progreso desde iPhone: Safari no sabe codificar WebP en el canvas,
-- así que el navegador comprime a JPEG (lib/media-client.ts, comprimirFoto) y
-- la acción lo sube como image/jpeg. El bucket sólo aceptaba image/webp y
-- Storage rechazaba esas subidas con 400.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'progreso-fotos';

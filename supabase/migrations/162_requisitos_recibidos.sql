-- ============================================================
-- Qué requisitos de una solicitud ya se recibieron.
--
-- Decisión del negocio del 2026-12-26: el analista marca cada requisito como recibido, sin adjuntar el documento por ahora. Uno sin recibir
-- se avisa en la pantalla y no frena la decisión.
--
-- Va en la fila de la solicitud y no en una tabla aparte, como las decisiones (134): así la supresión del titular, los derechos del titular
-- y el control de seguridad ya lo cubren. Ninguna marca se borra: desmarcar agrega otra, y vale la última de cada requisito.
--
-- La escribe sólo marcar_requisito(), desde la función evaluar-solicitud con la clave de servicio: agrega en una sola sentencia, para que
-- dos analistas a la vez no se pisen una marca.
--
-- evaluar-solicitud pasa a depender de esta migración: sube ESQUEMA_MINIMO.
-- ============================================================

alter table solicitudes
  -- Cada elemento: { codigo, recibido, marcadoPor, marcadoEl }.
  add column requisitos_recibidos jsonb not null default '[]'::jsonb;

comment on column solicitudes.requisitos_recibidos is
  'Las marcas de cada requisito, la vigente al final (162). Lo que se pide está en resultado->analisis->requisitos.';

create function public.marcar_requisito(p_id uuid, p_codigo text, p_recibido boolean, p_actor uuid)
 returns setof solicitudes
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if p_recibido is null then
    raise exception 'Falta decir si el requisito se recibió.';
  end if;
  return query
    update solicitudes s
       -- Marcar dos veces lo mismo (doble clic, dos pestañas) no agrega otra fila al historial.
       set requisitos_recibidos = case
             when coalesce((select (m.marca ->> 'recibido')::boolean
                              from jsonb_array_elements(s.requisitos_recibidos) with ordinality m(marca, n)
                             where m.marca ->> 'codigo' = p_codigo
                             order by m.n desc limit 1), false) = p_recibido
             then s.requisitos_recibidos
             else s.requisitos_recibidos || jsonb_build_array(jsonb_build_object(
               'codigo', p_codigo, 'recibido', p_recibido, 'marcadoPor', p_actor, 'marcadoEl', now()))
           end
     where s.id = p_id
       and s.estado = 'evaluada'
       -- Sólo lo que pidió el análisis de esta solicitud.
       and jsonb_path_exists(s.resultado, '$.analisis.requisitos[*] ? (@.codigo == $codigo)', jsonb_build_object('codigo', p_codigo))
    returning s.*;
end;
$function$;

revoke all on function public.marcar_requisito(uuid, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.marcar_requisito(uuid, text, boolean, uuid) to service_role;

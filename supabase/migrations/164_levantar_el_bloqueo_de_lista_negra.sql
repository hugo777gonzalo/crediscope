-- ============================================================
-- El administrador levanta el bloqueo de quien estuvo en la lista negra y ya no aparece.
--
-- Desde el PR 311 ese bloqueo se mantiene cuando la lista viene vacía, porque vacía contesta igual que caída, y no vence solo: hacía falta una
-- salida para cuando Proveedor_Info_1 confirma que la persona salió de la lista (negocio, 2026-12-28).
--
-- No hay tabla nueva: el levantamiento ES su fila de audit_log, que nadie puede modificar ni borrar (113). Lo lee
-- _shared/bloqueo-de-lista-negra.ts, que desde esa fecha deja de mirar las consultas anteriores. Si la lista vuelve a traer a la persona, se
-- bloquea de nuevo. Los derechos del titular y el control de seguridad ya cubren audit_log.
--
-- Sólo levanta un bloqueo MANTENIDO (`vistoEl`): si la fuente la trae hoy en la lista, no hay nada que verificar y se rechaza.
-- El perfil guardado no se toca: es lo que se supo ese día. El levantamiento rige desde el próximo análisis.
--
-- No sube ESQUEMA_MINIMO: las funciones leen audit_log, que ya existe.
-- ============================================================

create function public.levantar_bloqueo_de_lista_negra(p_client_id uuid, p_motivo text)
returns timestamptz
language plpgsql
-- Definer porque audit_log no tiene política de escritura para la pantalla.
security definer
set search_path = public
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_visto_el text;
  v_consultado_el timestamptz;
  v_levantado_el timestamptz;
begin
  if not exists (select 1 from profiles where id = auth.uid() and rol = 'admin') then
    raise exception 'Sólo un administrador puede levantar el bloqueo.' using errcode = '42501';
  end if;
  if length(v_motivo) < 10 or length(v_motivo) > 500 then
    raise exception 'Escribí el motivo: cómo se verificó que la persona salió de la lista (de 10 a 500 caracteres).';
  end if;

  -- Dos administradores a la vez dejarían dos constancias del mismo levantamiento.
  perform 1 from clients where id = p_client_id for update;

  select h.hallazgo ->> 'vistoEl', p.created_at
    into v_visto_el, v_consultado_el
    from (select created_at, control_bloqueo from client_profiles
           where client_id = p_client_id order by created_at desc limit 1) p
    cross join lateral jsonb_array_elements(coalesce(p.control_bloqueo -> 'hallazgos', '[]'::jsonb)) h(hallazgo)
   where h.hallazgo ->> 'code' = 'lista_negra' and (h.hallazgo ->> 'bloqueante')::boolean
   limit 1;

  if v_consultado_el is null then
    raise exception 'La última consulta de esta persona no tiene un bloqueo por lista negra.';
  end if;
  if v_visto_el is null then
    raise exception 'La lista negra trae hoy a esta persona: el bloqueo no se puede levantar mientras figure.';
  end if;
  if exists (select 1 from audit_log where client_id = p_client_id
              and action = 'bloqueo.lista_negra_levantado' and created_at >= v_consultado_el) then
    raise exception 'Este bloqueo ya se levantó. Rige desde el próximo análisis.';
  end if;

  insert into audit_log (actor, action, client_id, meta)
  values (auth.uid(), 'bloqueo.lista_negra_levantado', p_client_id, jsonb_build_object('motivo', v_motivo, 'vistoEl', v_visto_el))
  returning created_at into v_levantado_el;
  return v_levantado_el;
end;
$$;

revoke all on function public.levantar_bloqueo_de_lista_negra(uuid, text) from public, anon, authenticated;
grant execute on function public.levantar_bloqueo_de_lista_negra(uuid, text) to authenticated;

-- Se lee en cada consulta con la lista vacía: sin esto recorre toda la auditoría.
create index audit_log_levantamientos_idx on audit_log (client_id, created_at desc) where action = 'bloqueo.lista_negra_levantado';

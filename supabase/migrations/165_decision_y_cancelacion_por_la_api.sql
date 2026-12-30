-- ============================================================
-- La institución informa su decisión y cancela una evaluación por la API
-- (api/openapi.yaml: /evaluaciones/{id}/decision y /cancelacion).
--
-- EL NÚMERO SE TOMA AL APLICARLA (CLAUDE.md, regla 1). La 164 la usa marco-v38, en un PR abierto: el corredor aplica sólo números mayores
-- que el último, así que si ésta se aplica primero, aquélla se vuelve a numerar.
--
-- 1. `cancelada` es un estado propio y final. No se reutiliza `fallida`: la pantalla ofrece reintentar una fallida, y una cancelada
--    (el titular retiró su autorización) no se puede volver a poner en marcha.
--
-- 2. informar_decision() y no decidir_solicitud() (134), que es la de la pantalla: por la API el motivo es opcional, quien decide es un
--    usuario de la institución y no una cuenta de CrediScope, la hora es la de la decisión, y repetir el pedido con la misma clave de
--    idempotencia no puede anotar la decisión dos veces. La fila se bloquea para que dos pedidos iguales a la vez no pasen los dos.
--    Queda en las mismas columnas, así que la supresión y los derechos del titular ya la cubren.
-- ============================================================

alter table solicitudes drop constraint solicitudes_estado_check;
alter table solicitudes add constraint solicitudes_estado_check check (estado in ('en_evaluacion', 'evaluada', 'fallida', 'cancelada'));

-- Qué pasó: registrada, repetida, clave_reutilizada, estado_no_permite o no_encontrada.
create function public.informar_decision(
  p_id uuid, p_decision text, p_decidida_el timestamptz, p_motivo text, p_informada jsonb, p_clave text, p_huella text, p_actor uuid
)
 returns text
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_solicitud solicitudes;
  v_huella text;
begin
  if p_decision not in ('aprobado', 'rechazado', 'desistido') then
    raise exception 'La decisión es aprobado, rechazado o desistido.';
  end if;
  select * into v_solicitud from solicitudes where id = p_id and origen = 'api' for update;
  if not found then
    return 'no_encontrada';
  end if;
  select d ->> 'huella' into v_huella from jsonb_array_elements(v_solicitud.decisiones) d where d ->> 'clave' = p_clave limit 1;
  if found then
    return case when v_huella = p_huella then 'repetida' else 'clave_reutilizada' end;
  end if;
  if v_solicitud.estado <> 'evaluada' then
    return 'estado_no_permite';
  end if;
  update solicitudes
     set decision = p_decision,
         decision_motivo = p_motivo,
         decidida_por = p_actor,
         decidida_el = p_decidida_el,
         -- `informada` es lo que mandó la institución: su palabra exacta, quién decidió, el monto y el plazo.
         decisiones = decisiones || jsonb_build_array(jsonb_build_object(
           'decision', p_decision, 'motivo', p_motivo, 'decididaPor', p_actor, 'decididaEl', p_decidida_el,
           'origen', 'api', 'informadaEl', now(), 'informada', p_informada, 'clave', p_clave, 'huella', p_huella))
   where id = p_id;
  return 'registrada';
end;
$function$;

revoke all on function public.informar_decision(uuid, text, timestamptz, text, jsonb, text, text, uuid) from public, anon, authenticated;
grant execute on function public.informar_decision(uuid, text, timestamptz, text, jsonb, text, text, uuid) to service_role;

-- ============================================================
-- La Respuesta de la institución y el Seguimiento de una solicitud, por separado (docs/definiciones-estados-y-respuestas.md, etapa 3).
--
-- EL NÚMERO SE TOMA AL APLICARLA (CLAUDE.md, regla 1). La 170 la usa el PR 327, todavía abierto: el corredor aplica sólo números mayores
-- que el último, así que si aquélla se aplica primero, ésta se vuelve a numerar, y con ella ESQUEMA_MINIMO.
--
-- Decisiones del negocio del 2026-12-29:
--   - la Respuesta es Aprobada, Aprobada con condiciones o Negada. Hasta acá la segunda sólo la conocía la API, que la guardaba como Aprobada;
--   - lo que decide quien pidió el crédito va aparte, en el Seguimiento. Guardado como una decisión más (134), desistir tapaba la aprobación;
--   - una persona de la institución puede reabrir una solicitud respondida, con motivo; la Respuesta anterior queda en el historial.
--
-- SÓLO AGREGA: `desistido` se sigue aceptando y decidir_solicitud() queda como está, para que la pantalla y las funciones publicadas anden
-- hasta desplegar las nuevas. Retirarlos es otra migración, cuando nada los use (docs/pendientes.md).
--
-- El estado de la solicitud (Ingresada, En análisis, Por decidir, Respondida, Anulada) no se guarda: se calcula de estas columnas
-- (_shared/respuesta-de-la-solicitud.ts). `solicitudes.estado` sigue siendo el de su evaluación.
--
-- Todo va en la misma fila, como en la 134: la supresión, los derechos del titular y el control de seguridad ya la cubren.
-- ============================================================

alter table solicitudes drop constraint solicitudes_decision_check;
alter table solicitudes add constraint solicitudes_decision_check
  check (decision is null or decision in ('aprobado', 'aprobado_con_condiciones', 'rechazado', 'desistido'));

alter table solicitudes
  add column decision_condiciones jsonb,
  add column seguimiento          text check (seguimiento is null or seguimiento in ('en_decision', 'acepta', 'desiste', 'no_acepta_condiciones', 'nueva_solicitud')),
  add column seguimiento_motivo   text,
  add column seguimiento_por      uuid references profiles(id),
  add column seguimiento_el       timestamptz,
  -- Cada elemento: { seguimiento, motivo, anotadoPor, anotadoEl }.
  add column seguimientos         jsonb not null default '[]'::jsonb,
  add column viene_de             uuid references solicitudes(id) on delete set null;

comment on column solicitudes.decision is
  'La Respuesta vigente de la institución (134, 169): la marca una persona. No es la recomendación. Sin valor: falta responder, o se reabrió.';
comment on column solicitudes.decisiones is
  'Todas las respuestas, en orden, y cada vez que se reabrió (`decision` = reabierta, con su motivo) (134, 169).';
comment on column solicitudes.decision_condiciones is
  'Con qué se aprobó: monto, plazoMeses, tasaNominalAnualPorcentaje, tasaDesgravamenPorcentaje, tasaSeguroVehicularPorcentaje, otra (169).';
comment on column solicitudes.seguimiento is
  'Qué decidió quien pidió el crédito (169). Sin valor y con una aprobación: todavía no contesta.';
comment on column solicitudes.seguimientos is
  'Todos los seguimientos anotados, en orden (169).';
comment on column solicitudes.viene_de is
  'La solicitud que ésta continúa con otras condiciones (169). No es reemplaza_a, que es volver a evaluar el mismo pedido.';

create index solicitudes_viene_de_idx on solicitudes (viene_de) where viene_de is not null;

-- Responder. Devuelve la fila, o nada si la evaluación no terminó, ya tenía una Respuesta (se reabre primero: dos analistas a la vez no se
-- pisan) o quien pidió desistió.
create function public.responder_solicitud(p_id uuid, p_respuesta text, p_condiciones jsonb, p_motivo text, p_actor uuid)
 returns setof solicitudes
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_ahora timestamptz := now();
begin
  if p_respuesta not in ('aprobado', 'aprobado_con_condiciones', 'rechazado') then
    raise exception 'La respuesta es aprobado, aprobado_con_condiciones o rechazado.';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Falta el motivo de la respuesta.';
  end if;
  if p_respuesta = 'aprobado_con_condiciones' and coalesce(p_condiciones, '{}'::jsonb) = '{}'::jsonb then
    raise exception 'Faltan las condiciones con que se aprueba.';
  end if;
  return query
    update solicitudes
       set decision = p_respuesta,
           decision_motivo = trim(p_motivo),
           decision_condiciones = case when p_respuesta = 'aprobado_con_condiciones' then p_condiciones end,
           decidida_por = p_actor,
           decidida_el = v_ahora,
           decisiones = decisiones || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
             'decision', p_respuesta, 'motivo', trim(p_motivo), 'decididaPor', p_actor, 'decididaEl', v_ahora,
             'condiciones', case when p_respuesta = 'aprobado_con_condiciones' then p_condiciones end)))
     where id = p_id
       and estado = 'evaluada'
       and decision is null
       and seguimiento is distinct from 'desiste'
    returning *;
end;
$function$;

-- Anotar el Seguimiento. `nueva_solicitud` no entra por acá: la marca enlazar_solicitud() al crearse la otra, para que nunca diga que hay
-- una nueva sin que exista.
create function public.seguir_solicitud(p_id uuid, p_seguimiento text, p_motivo text, p_actor uuid)
 returns setof solicitudes
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_ahora timestamptz := now();
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if p_seguimiento not in ('en_decision', 'acepta', 'desiste', 'no_acepta_condiciones') then
    raise exception 'El seguimiento es en_decision, acepta, desiste o no_acepta_condiciones.';
  end if;
  return query
    update solicitudes s
       set seguimiento = p_seguimiento,
           seguimiento_motivo = v_motivo,
           seguimiento_por = p_actor,
           seguimiento_el = v_ahora,
           seguimientos = s.seguimientos || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
             'seguimiento', p_seguimiento, 'motivo', v_motivo, 'anotadoPor', p_actor, 'anotadoEl', v_ahora))),
           -- Quien está por tomar un paso compara esta marca (evaluar-solicitud y el trabajador de la API): si desistió mientras tanto, no lo
           -- toma. Los pasos que faltan pueden consultar fuentes o cobrarse.
           actualizada_el = v_ahora,
           -- La de la API la espera una institución y ocupa lugar en el tope de evaluaciones en curso: si no se cierra, queda «en proceso»
           -- hasta su plazo. La de la pantalla se queda quieta y se puede reabrir.
           estado = case when v.cierra then 'cancelada' else s.estado end,
           terminada_el = case when v.cierra then v_ahora else s.terminada_el end,
           reclamada_hasta = case when v.cierra then null else s.reclamada_hasta end,
           proximo_intento_el = case when v.cierra then null else s.proximo_intento_el end
      from (select i.id, p_seguimiento = 'desiste' and i.origen = 'api' and i.estado = 'en_evaluacion' as cierra
              from solicitudes i where i.id = p_id for update) v
     where s.id = v.id
       and s.estado <> 'cancelada'
       and case p_seguimiento
             -- Desistir se puede antes y después de la Respuesta; de algo que se negó no hay de qué desistir.
             when 'desiste' then s.decision is null or s.decision in ('aprobado', 'aprobado_con_condiciones')
             when 'no_acepta_condiciones' then s.decision = 'aprobado_con_condiciones'
             else s.decision in ('aprobado', 'aprobado_con_condiciones')
           end
    returning s.*;
end;
$function$;

-- Reabrir vuelve la solicitud a Por decidir (o a su evaluación, si se había desistido antes de terminar). La Respuesta y el Seguimiento
-- anteriores quedan en sus historiales. Una evaluación cancelada no se reabre: para la API ese estado es final.
create function public.reabrir_solicitud(p_id uuid, p_motivo text, p_actor uuid)
 returns setof solicitudes
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Falta el motivo para reabrir.';
  end if;
  return query
    update solicitudes
       set decision = null, decision_motivo = null, decision_condiciones = null, decidida_por = null, decidida_el = null,
           seguimiento = null, seguimiento_motivo = null, seguimiento_por = null, seguimiento_el = null,
           decisiones = decisiones || jsonb_build_array(jsonb_build_object(
             'decision', 'reabierta', 'motivo', trim(p_motivo), 'decididaPor', p_actor, 'decididaEl', now())),
           actualizada_el = now()
     where id = p_id
       and estado <> 'cancelada'
       and (decision is not null or seguimiento is not null)
    returning *;
end;
$function$;

-- Una solicitud que continúa otra (`viene_de`) deja marcada a la anterior en la misma sentencia que la crea.
create function public.enlazar_solicitud() returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  update solicitudes
     set seguimiento = 'nueva_solicitud', seguimiento_motivo = null, seguimiento_por = new.creada_por, seguimiento_el = now(),
         seguimientos = seguimientos || jsonb_build_array(jsonb_build_object(
           'seguimiento', 'nueva_solicitud', 'solicitudId', new.id, 'anotadoPor', new.creada_por, 'anotadoEl', now()))
   where id = new.viene_de
     and identificacion = new.identificacion
     and decision in ('aprobado', 'aprobado_con_condiciones', 'rechazado');
  if not found then
    raise exception 'La solicitud anterior tiene que ser de la misma persona y tener una respuesta.';
  end if;
  return null;
end;
$function$;

create trigger solicitudes_enlazar after insert on solicitudes
  for each row when (new.viene_de is not null)
  execute function enlazar_solicitud();

-- La de la API (165), con la misma firma: la función desplegada la sigue llamando igual. Acepta la palabra `aprobado_con_condiciones`, guarda
-- las condiciones y anota `desistido` como Seguimiento. Una Respuesta nueva abre un Seguimiento nuevo: el de antes era sobre otra respuesta.
create or replace function public.informar_decision(
  p_id uuid, p_decision text, p_decidida_el timestamptz, p_motivo text, p_informada jsonb, p_clave text, p_huella text, p_actor uuid
)
 returns text
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_solicitud solicitudes;
  v_huella text;
  v_comun jsonb;
begin
  if p_decision not in ('aprobado', 'aprobado_con_condiciones', 'rechazado', 'desistido') then
    raise exception 'La decisión es aprobado, aprobado_con_condiciones, rechazado o desistido.';
  end if;
  select * into v_solicitud from solicitudes where id = p_id and origen = 'api' for update;
  if not found then
    return 'no_encontrada';
  end if;
  select d ->> 'huella' into v_huella from jsonb_array_elements(v_solicitud.decisiones || v_solicitud.seguimientos) d where d ->> 'clave' = p_clave limit 1;
  if found then
    return case when v_huella = p_huella then 'repetida' else 'clave_reutilizada' end;
  end if;
  if v_solicitud.estado <> 'evaluada' then
    return 'estado_no_permite';
  end if;
  -- `informada` es lo que mandó la institución: su palabra exacta, quién decidió y las condiciones.
  v_comun := jsonb_build_object('motivo', p_motivo, 'origen', 'api', 'informadaEl', now(), 'informada', p_informada, 'clave', p_clave, 'huella', p_huella);
  if p_decision = 'desistido' then
    update solicitudes
       set seguimiento = 'desiste', seguimiento_motivo = p_motivo, seguimiento_por = p_actor, seguimiento_el = p_decidida_el,
           seguimientos = seguimientos || jsonb_build_array(v_comun || jsonb_build_object(
             'seguimiento', 'desiste', 'anotadoPor', p_actor, 'anotadoEl', p_decidida_el))
     where id = p_id;
    return 'registrada';
  end if;
  update solicitudes
     set decision = p_decision,
         decision_motivo = p_motivo,
         decision_condiciones = p_informada -> 'condiciones',
         decidida_por = p_actor,
         decidida_el = p_decidida_el,
         seguimiento = null, seguimiento_motivo = null, seguimiento_por = null, seguimiento_el = null,
         decisiones = decisiones || jsonb_build_array(v_comun || jsonb_strip_nulls(jsonb_build_object(
           'decision', p_decision, 'decididaPor', p_actor, 'decididaEl', p_decidida_el, 'condiciones', p_informada -> 'condiciones')))
   where id = p_id;
  return 'registrada';
end;
$function$;

revoke all on function public.responder_solicitud(uuid, text, jsonb, text, uuid) from public, anon, authenticated;
revoke all on function public.seguir_solicitud(uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.reabrir_solicitud(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.enlazar_solicitud() from public, anon, authenticated;
grant execute on function public.responder_solicitud(uuid, text, jsonb, text, uuid) to service_role;
grant execute on function public.seguir_solicitud(uuid, text, text, uuid) to service_role;
grant execute on function public.reabrir_solicitud(uuid, text, uuid) to service_role;

-- ------------------------------------------------------------
-- Cuánto vale una calificación (negocio, 2026-12-29: lo fija cada institución en sus parámetros). El dato ya existía (61) y lo cambia el
-- administrador; lo que faltaba es que quien analiza pueda leerlo. Sólo esa fila: los topes y el presupuesto siguen siendo del administrador.
-- El límite va en la base porque se escribe directo desde la pantalla: con 0 días se consultaría a la persona en cada paso, y con más de 30
-- se decidiría con los datos de otro corte.
-- ------------------------------------------------------------
create policy config_operativa_lectura_validez on config_operativa for select
  using (clave = 'dias_validez_perfil' and exists (select 1 from profiles where id = auth.uid() and rol in ('analista', 'admin')));

alter table config_operativa add constraint config_operativa_validez_check
  check (case
    when clave <> 'dias_validez_perfil' then true
    when jsonb_typeof(valor) <> 'number' then false
    else valor::numeric between 1 and 30 and valor::numeric = trunc(valor::numeric)
  end);

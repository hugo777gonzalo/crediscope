-- ============================================================
-- La bandeja de solicitudes y la pantalla Personas (docs/definiciones-estados-y-respuestas.md, etapa 4).
--
-- Decisión del negocio del 2026-12-29: la bandeja es de SOLICITUDES, una fila por solicitud, y las personas van en su propia pantalla. Hasta acá
-- `bandeja_solicitudes` (063) listaba personas con ese nombre; se queda como está, porque la leen el Expediente y Fuentes de Ingreso.
--
-- SÓLO AGREGA: dos funciones de cálculo, dos vistas y dos conteos. No guarda nada nuevo: en qué está una solicitud y el estado de
-- calificación de una persona se siguen calculando.
--
-- Por qué en la base y no en la pantalla: la lista se filtra, se ordena y se pagina por esos datos, y con 2.000 solicitudes por mes no se
-- puede traer todo al navegador. Son la copia en SQL de `estadoDeLaSolicitud()`, `vigenteHasta()` y `estadoDeCalificacion()`
-- (_shared/respuesta-de-la-solicitud.ts y _shared/estado-de-la-persona.ts): si cambia una, cambia la otra.
-- scripts/probar-listas-de-solicitudes-y-personas.mjs las compara caso por caso en cada PR.
-- ============================================================

-- Las dos funciones de cálculo van sin `set search_path` y sin subconsultas para que Postgres las escriba adentro de la vista: con eso no lo
-- hace, y las llama fila por fila. No leen ninguna tabla, así que el esquema no les cambia nada.
--
-- En qué está. `desistido` como decisión es de antes de la 169: ninguna fila lo tiene (2026-12-29) y se retira con decidir_solicitud().
create function public.estado_de_la_solicitud(p_estado text, p_decision text, p_seguimiento text, p_intentos integer, p_pasos jsonb)
 returns text
 language sql
 immutable
as $function$
  select case
    when p_decision in ('aprobado', 'aprobado_con_condiciones', 'rechazado') then 'respondida'
    when p_seguimiento = 'desiste' or p_decision = 'desistido' or p_estado = 'cancelada' then 'anulada'
    when p_estado = 'evaluada' then 'por_decidir'
    -- Ningún paso corrió ni se intentó: la «recibida» de la API.
    when p_estado = 'en_evaluacion' and p_intentos = 0 and jsonb_array_length(p_pasos) > 0
         and not jsonb_path_exists(p_pasos, '$[*] ? (!exists(@.estado) || @.estado != "pendiente" || (@.detalle != null && @.detalle != ""))')
      then 'ingresada'
    else 'en_analisis'
  end;
$function$;

comment on function public.estado_de_la_solicitud(text, text, text, integer, jsonb) is
  'En qué está una solicitud: ingresada, en_analisis, por_decidir, respondida o anulada (171). Copia de estadoDeLaSolicitud().';

-- Hasta cuándo valen los datos con que se calificó: los días que guardó la evaluación (7 si no los guardó) y, si se usó Equifax, nunca más
-- allá de su corte del mes, el 18 a las 00:00 de Ecuador (DIA_DE_CORTE de vigencia-mensual.ts).
create function public.calificacion_vigente_hasta(p_resultado jsonb)
 returns timestamptz
 language sql
 stable
as $function$
  select case when p_resultado -> 'perfil' ->> 'perfilDel' is not null then least(
    (p_resultado -> 'perfil' ->> 'perfilDel')::timestamptz
      + make_interval(days => coalesce(nullif(greatest((p_resultado -> 'perfil' ->> 'diasDeValidez')::numeric::integer, 0), 0), 7)),
    -- Restar 17 días lleva al mes del último corte; un mes más es el próximo. Sin Equifax da nulo, y `least` no lo cuenta.
    ((date_trunc('month', (p_resultado -> 'buro' ->> 'consultadoEl')::timestamptz at time zone 'America/Guayaquil' - interval '17 days')
      + interval '1 month 17 days') at time zone 'America/Guayaquil') - interval '1 second') end;
$function$;

comment on function public.calificacion_vigente_hasta(jsonb) is
  'Hasta cuándo vale la calificación de una solicitud, según su resultado (171). Copia de vigenteHasta().';

-- La bandeja: una fila por solicitud. Sin dos cosas que no son una solicitud de nadie:
--   - las pruebas de la API (identificaciones simuladas, 00…), que eran 20 de las 25 filas al escribir esto;
--   - la que se volvió a evaluar: hasta la etapa 5 el mismo pedido crea otra fila (`reemplaza_a`), y vale la última.
-- `estado`, `pasos`, `intentos`, `decision`, `decisiones`... van enteros: con ellos la pantalla escribe en qué está con textoDeLaSolicitud().
create view public.solicitudes_en_lista with (security_invoker = true) as
select s.id,
       s.identificacion,
       s.client_id,
       r.nombre,
       coalesce(r.tiene_bloqueante, false) as tiene_bloqueante,
       s.creada_el,
       s.origen,
       s.modalidad,
       s.monto,
       s.plazo_meses,
       estado_de_la_solicitud(s.estado, s.decision, s.seguimiento, s.intentos, s.pasos) as en_que_esta,
       s.estado,
       s.pasos,
       s.intentos,
       s.evaluada_el,
       s.decision,
       s.decision_motivo,
       s.decision_condiciones,
       s.decidida_el,
       s.decisiones,
       -- Con una aprobación y nada anotado, todavía no contesta: la misma regla que seguimientoDe().
       case when s.decision = 'desistido' then 'desiste'
            when s.seguimiento is not null then s.seguimiento
            when s.decision in ('aprobado', 'aprobado_con_condiciones') then 'en_decision'
       end as seguimiento,
       s.seguimiento_el,
       s.requisitos_recibidos,
       s.viene_de,
       v.creada_el as viene_de_creada_el,
       s.resultado -> 'analisis' ->> 'recomendacion' as recomendacion,
       s.resultado -> 'analisis' ->> 'salida' as salida,
       -- Lo que se filtra: la salida, y la recomendación de tres valores en los análisis anteriores a marco-v37, que no la tenían.
       coalesce(s.resultado -> 'analisis' ->> 'salida', s.resultado -> 'analisis' ->> 'recomendacion') as recomendada,
       (s.resultado -> 'analisis' ->> 'score')::numeric::integer as score,
       s.resultado -> 'analisis' -> 'oferta' as oferta,
       s.resultado -> 'analisis' -> 'requisitos' as requisitos,
       calificacion_vigente_hasta(s.resultado) as vigente_hasta,
       -- Las demás de la misma persona que están en esta lista, anuladas incluidas: el enlace de la fila abre esa lista, y el número tiene
       -- que coincidir con lo que se ve. No es otrasSolicitudes(), que avisa de las que siguieron su curso.
       (select count(*)::integer
          from solicitudes o
         where o.identificacion = s.identificacion
           and o.id <> s.id
           and not exists (select 1 from solicitudes n where n.reemplaza_a = o.id)) as otras
  from solicitudes s
  -- Por la cédula y no por `client_id`: una Ingresada todavía no lo tiene, aunque a la persona ya se la conozca.
  left join resumen_por_persona r on r.cedula = s.identificacion
  left join solicitudes v on v.id = s.viene_de
 where s.identificacion not like '00%'
   and not exists (select 1 from solicitudes n where n.reemplaza_a = s.id);

comment on view public.solicitudes_en_lista is
  'La bandeja: una fila por solicitud, sin las pruebas de la API ni las que se volvieron a evaluar (171).';

-- Las personas, con su estado de calificación. Con varias solicitudes manda la última que siga abierta y, si no hay, la última respondida
-- (negocio, 2026-12-29). Una Ingresada, una que no se completó y una anulada no dicen nada de la persona.
create view public.personas_en_lista with (security_invoker = true) as
select r.client_id,
       r.cedula,
       r.nombre,
       r.edad,
       r.provincia,
       r.es_sintetico,
       r.fuente_segmento,
       r.fuente_estado,
       r.fuente_piso_ingreso,
       r.fuente_corte,
       r.empleos_vigentes,
       r.perfil_id,
       r.perfil_at,
       r.ultima_actividad,
       r.score_ok as score,
       r.estado as estado_de_la_consulta,
       r.estado <> 'sin_consulta' as consultada,
       -- Faltó una fuente obligatoria o no contestó ninguna: van al final en cualquier orden. En el QA del 2026-11-05 la lista abría con una
       -- consulta incompleta arriba de todo, un Expediente vacío como primera vista.
       r.estado in ('consulta_incompleta', 'consulta_fallida') as volver_a_consultar,
       r.consulta_posterior_incompleta,
       r.tiene_bloqueante,
       case
         when s.abierta = 'evaluada' then 'analizado'
         when s.abierta is not null then 'en_analisis'
         when s.respuesta is not null then 'calificado'
         when r.analisis_ok_id is not null or s.analizada then 'analizado'
         else 'sin_analizar'
       end as estado_de_calificacion,
       case when s.abierta is null then s.respuesta end as respuesta,
       s.cuantas as solicitudes
  from resumen_por_persona r
  -- Persona por persona y no agrupando todas las solicitudes: agrupadas, el planificador podía rehacer el grupo por cada persona, y contar
  -- 19.000 personas con 24.000 solicitudes pasaba de un minuto. Así busca por el índice de la identificación.
  cross join lateral (
    select (array_agg(h.estado order by h.creada_el desc, h.id desc)
              filter (where h.en_que_esta = 'por_decidir' or (h.en_que_esta = 'en_analisis' and h.estado = 'en_evaluacion')))[1] as abierta,
           (array_agg(h.decision order by h.decidida_el desc nulls last, h.id desc) filter (where h.en_que_esta = 'respondida'))[1] as respuesta,
           bool_or(h.analysis_result_id is not null) as analizada,
           (count(*) filter (where not h.reemplazada))::integer as cuantas
      from (
        select x.id, x.creada_el, x.estado, x.decision, x.decidida_el, x.analysis_result_id,
               estado_de_la_solicitud(x.estado, x.decision, x.seguimiento, x.intentos, x.pasos) as en_que_esta,
               exists (select 1 from solicitudes n where n.reemplaza_a = x.id) as reemplazada
          from solicitudes x
         where x.identificacion = r.cedula
      ) h
  ) s;

comment on view public.personas_en_lista is
  'La pantalla Personas: una fila por persona con su estado de calificación (171). Copia de estadoDeCalificacion().';

-- Los números de arriba de cada lista. Con los mismos filtros que la lista, salvo el estado: es lo que se elige al tocarlos.
create function public.solicitudes_por_estado(
  p_busqueda text default null, p_recomendada text default null, p_origen text default null,
  p_respuesta text default null, p_seguimiento text default null, p_desde timestamptz default null, p_hasta timestamptz default null)
 returns table (en_que_esta text, cuantas bigint)
 language sql
 stable
 set search_path to 'public'
as $function$
  select l.en_que_esta, count(*)
    from solicitudes_en_lista l
   where (p_recomendada is null or l.recomendada = p_recomendada)
     and (p_origen is null or l.origen = p_origen)
     and (p_respuesta is null or l.decision = p_respuesta)
     and (p_seguimiento is null or l.seguimiento = p_seguimiento)
     and (p_desde is null or l.creada_el >= p_desde)
     and (p_hasta is null or l.creada_el <= p_hasta)
     and (p_busqueda is null
          or (p_busqueda ~ '^\d+$' and l.identificacion like p_busqueda || '%')
          or (p_busqueda !~ '^\d+$' and l.nombre ilike '%' || p_busqueda || '%'))
   group by l.en_que_esta;
$function$;

-- `p_consulta`: consultadas, volver (hay que consultarla otra vez), manual, nunca. `p_solicitudes`: con, varias, sin.
create function public.personas_por_estado(
  p_busqueda text default null, p_segmento text default null, p_consulta text default null, p_solicitudes text default null)
 returns table (estado_de_calificacion text, cuantas bigint)
 language sql
 stable
 set search_path to 'public'
as $function$
  select l.estado_de_calificacion, count(*)
    from personas_en_lista l
   where not l.es_sintetico
     and (p_segmento is null or l.fuente_segmento = p_segmento)
     and case p_consulta
           when 'consultadas' then l.consultada
           when 'volver' then l.volver_a_consultar
           when 'manual' then l.estado_de_la_consulta = 'revision_manual'
           when 'nunca' then not l.consultada
           else true
         end
     and case p_solicitudes when 'con' then l.solicitudes > 0 when 'varias' then l.solicitudes > 1 when 'sin' then l.solicitudes = 0 else true end
     and (p_busqueda is null
          or (p_busqueda ~ '^\d+$' and l.cedula like p_busqueda || '%')
          or (p_busqueda !~ '^\d+$' and l.nombre ilike '%' || p_busqueda || '%'))
   group by l.estado_de_calificacion;
$function$;

-- ---------- ACCESO ----------
-- Las vistas leen con los permisos de quien pregunta: valen las políticas de `solicitudes` y de `resumen_por_persona`.
revoke all on solicitudes_en_lista, personas_en_lista from public, anon, authenticated;
grant select on solicitudes_en_lista, personas_en_lista to authenticated, service_role;

revoke all on function
  estado_de_la_solicitud(text, text, text, integer, jsonb),
  calificacion_vigente_hasta(jsonb),
  solicitudes_por_estado(text, text, text, text, text, timestamptz, timestamptz),
  personas_por_estado(text, text, text, text)
  from public, anon;
grant execute on function
  estado_de_la_solicitud(text, text, text, integer, jsonb),
  calificacion_vigente_hasta(jsonb),
  solicitudes_por_estado(text, text, text, text, text, timestamptz, timestamptz),
  personas_por_estado(text, text, text, text)
  to authenticated, service_role;

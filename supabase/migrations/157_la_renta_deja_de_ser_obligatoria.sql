-- 157 · La renta deja de frenar la consulta también en la bandeja
--
-- Decisión del negocio (2026-12-22): con el extractor del SRI apagado, la renta
-- falla en 36 de 40 personas. Se guarda como error, queda «sin dato» y no frena
-- el análisis (`FUENTES`, fuentes-obligatorias-v2). Si la bandeja siguiera con la
-- lista de la 145, diría «Consulta incompleta» de personas que ya se analizan.
--
-- El impedimento para cargos públicos falla en 40 de 40 y deja de ser de peso
-- (negocio, 2026-12-23): si no, «aprobar» se mostraría siempre como «revisar».
--
-- Sólo cambian las listas: 20 obligatorias en vez de 21 y 7 de peso en vez de 8.
-- Una prueba de Deno compara las funciones de este archivo con `FUENTES`.

create or replace function fuentes_obligatorias_sin_respuesta(p_estado jsonb)
returns text[]
language sql
immutable
as $$
  -- Sin detalle por fuente no hay nada que juzgar (perfiles anteriores al 2026-09-17).
  select case
    when p_estado is null or p_estado = '{}'::jsonb then '{}'::text[]
    else coalesce((
      select array_agg(f order by f)
        from unnest(array[
          'general', 'listaNegra', 'demandas', 'listasControl', 'denuncias', 'antecedentesPenales',
          'basesInternas', 'contribuyente', 'jubilados', 'afiliacionIssfacCertMedico', 'afiliacionSiisspol',
          'establecimientoActEconomica', 'empleados',
          'buroCreditoSuper', 'creditoQuirografario', 'creditoHipotecario', 'buroCreditoCoop',
          'buroCreditoDiners', 'retails', 'pensionAlimenticiaProveedorInfo1'
        ]) f
       where not (
         coalesce(p_estado ->> f, '') in ('ok', 'ok_vacio', 'deshabilitado')
         -- Los antecedentes fallan siempre en las mismas personas: su «no hay» es faltante.
         or (p_estado ->> f = 'faltante' and f in ('antecedentesPenales'))
       )
    ), '{}'::text[])
  end;
$$;

create or replace function fuentes_de_peso_con_error(p_estado jsonb)
returns text[]
language sql
immutable
as $$
  select coalesce((
    select array_agg(f order by f)
      from unnest(array[
        'trabajoHistoricosMecanizado', 'trabajoHistoricos', 'vehiculos', 'demandasOfendido',
        'inversiones', 'cumplimientoPatronal', 'bienesInmueble'
      ]) f
     where p_estado ->> f = 'error'
  ), '{}'::text[]);
$$;

-- Al día, sólo quien podía estar marcado por esto.
select refrescar_resumen_por_persona(coalesce(array_agg(client_id), '{}'::uuid[]))
  from resumen_por_persona
 where estado in ('consulta_incompleta', 'revision_manual')
    or analisis_parcial
    or analisis_sobre_consulta_incompleta;

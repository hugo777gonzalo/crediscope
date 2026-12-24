-- 158 · Una fuente obligatoria apagada cuenta como que falta, también en la bandeja
--
-- Decisión del negocio (2026-12-24). Hasta acá `deshabilitado` contaba como
-- respuesta: con la lista negra apagada desde Configuración, la consulta figuraba
-- completa, el modelo corría y el bloqueo no se veía. Es la copia en SQL de
-- `laObligatoriaContesto()` (`_shared/calidad-de-la-consulta.ts`,
-- fuentes-obligatorias-v3): si cambia una, cambia la otra, y una prueba de Deno
-- compara la lista y los estados que cuentan.
--
-- La definición es la de la base viva (2026-12-24, igual a la 157); sólo sale
-- 'deshabilitado'. No refresca `resumen_por_persona`: medido ese día sobre 6.770
-- perfiles con detalle por fuente, ninguno tiene una obligatoria apagada, así que
-- ninguna persona cambia de estado.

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
         coalesce(p_estado ->> f, '') in ('ok', 'ok_vacio')
         -- Los antecedentes fallan siempre en las mismas personas: su «no hay» es faltante.
         or (p_estado ->> f = 'faltante' and f in ('antecedentesPenales'))
       )
    ), '{}'::text[])
  end;
$$;

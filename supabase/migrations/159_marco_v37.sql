-- 159 · marco-v37: las reglas calculan la salida y la IA parte de ella
--
-- La fila de la versión (sin ella el primer análisis falla por la clave foránea
-- de analysis_results.rules_version) y lo que un análisis guarda desde ahora:
-- la salida, de dónde salió y con qué crédito y qué estándar se midió. Es lo que
-- devuelve `columnasDeLaV37()` (`_shared/analisis-v37.ts`); si cambia una,
-- cambia la otra, y una prueba de Deno las compara.
--
-- Todas aceptan null: un análisis anterior no las tiene y la pantalla lo muestra
-- como siempre. No se rellena hacia atrás: nadie calculó esa salida.
--
-- Los datos de la persona quedan cubiertos: suprimir_titular() borra la fila
-- entera de analysis_results y la exportación del titular la lee completa.
-- No cambia permisos ni políticas.
--
-- Primero se migra y después se despliega (ESQUEMA_MINIMO = 159). El número se
-- toma al aplicarla (regla 1 de CLAUDE.md): si está tomado, se renombra.

insert into scoring_rules_versions (version, description) values
  ('marco-v37',
   'Las reglas de la institución (el estándar) calculan el nivel de riesgo, la capacidad y la salida entre seis (Aprobación Directa, Aprobar, Cambio de Condiciones, Aprobado con Requisitos, Revisar y Negar); la IA parte de esa salida, se mueve sólo dentro de un margen citando un dato del perfil, y la explica. El score va dentro de la banda del nivel de riesgo. La carga máxima depende del riesgo (60, 50 y 40% en la Base).')
on conflict (version) do nothing;

alter table analysis_results
  add column salida text,
  add column salida_base text,
  add column motivo_de_la_salida_base text,
  add column requisitos jsonb,
  add column oferta jsonb,
  add column estandar_version text,
  add column estandar_huella text,
  add column veredicto_riesgo text,
  add column veredicto_capacidad text,
  add column veredicto_celda text,
  add column movimiento_de_la_ia jsonb,
  add column score_fuera_de_banda integer,
  add column banda_del_score jsonb,
  add column condiciones_medidas jsonb,
  add constraint analysis_results_salida_valida check (
    salida in ('aprobacion_directa', 'aprobar', 'cambio_de_condiciones', 'condicionado', 'revisar', 'negar')),
  add constraint analysis_results_salida_base_valida check (
    salida_base in ('aprobacion_directa', 'aprobar', 'cambio_de_condiciones', 'condicionado', 'revisar', 'negar'));

comment on column analysis_results.salida is
  'La salida final (marco-v37): la de las reglas o la que movió la IA dentro de su margen. null en un análisis anterior o si el modelo no contestó.';
comment on column analysis_results.salida_base is 'La salida que calcularon las reglas antes de la IA.';
comment on column analysis_results.motivo_de_la_salida_base is 'El código de la regla que decidió la salida base.';
comment on column analysis_results.oferta is 'El monto y el plazo que sí alcanzan, cuando la salida trae una oferta.';
comment on column analysis_results.estandar_huella is 'La huella del estándar de la institución con que se midió: dice exactamente con qué parámetros.';
comment on column analysis_results.movimiento_de_la_ia is 'Si la IA quiso moverse de la salida base: a dónde, con qué dato, y por qué no valió si no valió. null si se quedó.';
comment on column analysis_results.score_fuera_de_banda is 'El score que dio el modelo cuando estaba fuera de la banda del riesgo y se recortó.';
comment on column analysis_results.condiciones_medidas is 'El crédito con que se midió: el pedido o, sin una solicitud, el de referencia de la institución (esDeReferencia).';

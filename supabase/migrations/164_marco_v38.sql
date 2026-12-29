-- 164 · marco-v38: tres frases del marco
--
-- Sólo la fila de la versión: sin ella el primer análisis falla por la clave
-- foránea de analysis_results.rules_version. No cambia tablas, permisos ni
-- políticas, ni toca los análisis de marco-v37.
--
-- Primero se migra y después se despliega (ESQUEMA_MINIMO = 164). El número se
-- toma al aplicarla (regla 1 de CLAUDE.md): si está tomado, se renombra.

insert into scoring_rules_versions (version, description) values
  ('marco-v38',
   'marco-v37 con tres correcciones: las cuotas estimadas ya están sumadas y pueden ser mayores o menores, así que no empujan para ningún lado; explica cuándo la salida depende de ellas; y el número de 1 a 999 se llama score.')
on conflict (version) do nothing;

-- Línea base del esquema de CrediScope: migraciones 001 a 168.
-- La escribe scripts/generar-linea-base.mjs leyendo el catálogo de la plantilla:
-- no se edita a mano. Se aplica SÓLO a una base vacía y SÓLO con
-- scripts/armar-base-nueva.mjs (docs/alta-de-una-institucion.md), en una
-- transacción: o entra entera o no entra nada. No abre la suya.
-- Lleva marcadores (<<PROYECTO_URL>>, <<VIGIA_CLAVE>>) que se rellenan fuera del
-- repositorio. No trae ninguna fila de personas ni de usuarios.

set local search_path = '';

-- ------------------------------------------------------------
-- Extensiones
-- ------------------------------------------------------------
create extension if not exists "pg_cron";
create extension if not exists "pg_net" with schema "extensions";
create extension if not exists "pgcrypto" with schema "extensions";
create extension if not exists "uuid-ossp" with schema "extensions";

-- ------------------------------------------------------------
-- Permisos por defecto
-- ------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant delete, insert, maintain, references, select, trigger, truncate, update on tables to authenticated;
alter default privileges for role postgres in schema public grant delete, insert, maintain, references, select, trigger, truncate, update on tables to service_role;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant select, update, usage on sequences to authenticated;
alter default privileges for role postgres in schema public grant select, update, usage on sequences to service_role;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated, service_role;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public grant execute on functions to authenticated;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

-- ------------------------------------------------------------
-- Tipos
-- ------------------------------------------------------------
create type public."ingestion_status_t" as enum ('en_progreso', 'completado', 'fallido');

-- ------------------------------------------------------------
-- Secuencias
-- ------------------------------------------------------------
create sequence public."criterio_version_numero_seq" as bigint start with 1 increment by 1 minvalue 1 maxvalue 9223372036854775807 cache 1;

-- ------------------------------------------------------------
-- Tablas
-- ------------------------------------------------------------
create table public."alertas" (
  "id" uuid not null,
  "tipo" text not null,
  "referencia" text not null,
  "canal" text,
  "estado" text not null,
  "titulo" text not null,
  "cuerpo" text,
  "detalle" text,
  "created_at" timestamp with time zone not null
);
create table public."analysis_results" (
  "id" uuid not null,
  "ingestion_run_id" uuid not null,
  "client_id" uuid not null,
  "crediscope_score" integer not null,
  "rules_version" text not null,
  "positives" jsonb not null,
  "negatives" jsonb not null,
  "missing_info" jsonb not null,
  "inconsistencies" jsonb not null,
  "narrative_summary" text,
  "created_at" timestamp with time zone not null,
  "llm_model" text,
  "llm_stop_reason" text,
  "llm_usage" jsonb,
  "llm_request_id" text,
  "duracion_ingesta_ms" integer,
  "duracion_llm_ms" integer,
  "recomendacion" text,
  "criterio_version_id" uuid,
  "client_profile_id" uuid,
  "client_profile_vinculo" text not null,
  "indicador_riesgo" text,
  "indicador_historial" text,
  "acciones_sugeridas" jsonb not null,
  "fallo" text,
  "fallo_tipo" text,
  "veredicto_origen" text not null,
  "mensaje_al_modelo" jsonb,
  "huella_pedido" text,
  "reutiliza_analisis_id" uuid,
  "salida" text,
  "salida_base" text,
  "motivo_de_la_salida_base" text,
  "requisitos" jsonb,
  "oferta" jsonb,
  "estandar_version" text,
  "estandar_huella" text,
  "veredicto_riesgo" text,
  "veredicto_capacidad" text,
  "veredicto_celda" text,
  "movimiento_de_la_ia" jsonb,
  "score_fuera_de_banda" integer,
  "banda_del_score" jsonb,
  "condiciones_medidas" jsonb
);
create table public."api_aserciones" (
  "client_id" text not null,
  "huella" text not null,
  "vence_el" timestamp with time zone not null
);
create table public."api_avisos" (
  "id" uuid not null,
  "solicitud_id" uuid not null,
  "client_id" text not null,
  "estado" text not null,
  "ocurrido_el" timestamp with time zone not null,
  "intentos" integer not null,
  "proximo_intento_el" timestamp with time zone not null,
  "reclamado_hasta" timestamp with time zone,
  "ultimo_resultado" text,
  "entregado_el" timestamp with time zone
);
create table public."api_clientes" (
  "client_id" text not null,
  "nombre" text not null,
  "sandbox" boolean not null,
  "activo" boolean not null,
  "claves_publicas" jsonb not null,
  "alcances" text[] not null,
  "ips_permitidas" cidr[] not null,
  "cuenta_id" uuid not null,
  "creado_el" timestamp with time zone not null,
  "aviso_url" text
);
create table public."api_consumo" (
  "quien" text not null,
  "tope" text not null,
  "ventana" timestamp with time zone not null,
  "usados" integer not null
);
create table public."api_fichas" (
  "huella" text not null,
  "client_id" text not null,
  "alcances" text[] not null,
  "emitida_el" timestamp with time zone not null,
  "vence_el" timestamp with time zone not null
);
create table public."audit_log" (
  "id" uuid not null,
  "actor" uuid,
  "action" text not null,
  "client_id" uuid,
  "meta" jsonb not null,
  "created_at" timestamp with time zone not null
);
create table public."aval_field_config" (
  "grupo" text not null,
  "campo" text not null,
  "enabled" boolean not null,
  "motivo" text,
  "updated_at" timestamp with time zone not null
);
create table public."client_profiles" (
  "id" uuid not null,
  "client_id" uuid not null,
  "standard_profile" jsonb not null,
  "structure_version" text not null,
  "requested_by" uuid,
  "created_at" timestamp with time zone not null,
  "control_bloqueo" jsonb,
  "duracion_ms" integer,
  "fuente_segmento" text,
  "fuente_estado" text,
  "fuente_version" text,
  "fuente_piso_ingreso" numeric(14,2),
  "fuente_corte" text,
  "duracion_fuentes_ms" integer,
  "origen" text not null,
  "lote_id" uuid,
  "ejes_ok" integer,
  "estado_por_fuente" jsonb,
  "fuentes_ok" integer,
  "fuentes_totales" integer,
  "perfil_laboral" text,
  "indicios_ingreso" text[],
  "crudo_ruta" text,
  "duracion_por_fuente_ms" jsonb
);
create table public."clients" (
  "id" uuid not null,
  "cedula" text not null,
  "created_at" timestamp with time zone not null,
  "es_sintetico" boolean not null
);
create table public."config_operativa" (
  "clave" text not null,
  "valor" jsonb not null,
  "descripcion" text not null,
  "actualizado_at" timestamp with time zone not null,
  "actualizado_por" uuid
);
create table public."consultas_aval" (
  "id" uuid not null,
  "identificacion" text not null,
  "tipo_identificacion" text not null,
  "client_id" uuid,
  "respuesta_cruda" jsonb not null,
  "perfil" jsonb not null,
  "perfil_version" text not null,
  "response_code" text not null,
  "transaction_number" text,
  "score" integer,
  "total_deuda" numeric(14,2),
  "num_tarjetas_vigentes" integer,
  "consultas_12m" integer,
  "tasa_malos" numeric,
  "nombre_sujeto" text,
  "duracion_ms" integer,
  "requested_by" uuid,
  "origen" text not null,
  "created_at" timestamp with time zone not null,
  "estructura" jsonb,
  "estructura_version" text,
  "ambiente" text not null
);
create table public."consultas_equifax" (
  "id" uuid not null,
  "identificacion" text not null,
  "tipo_identificacion" text not null,
  "client_id" uuid,
  "respuesta_cruda" jsonb,
  "http_equifax" integer not null,
  "cabeceras_respuesta" jsonb not null,
  "parametros" jsonb not null,
  "duracion_ms" integer,
  "intentos" integer not null,
  "requested_by" uuid,
  "origen" text not null,
  "base_legal" text not null,
  "ambiente" text not null,
  "created_at" timestamp with time zone not null,
  "tablas_version" text,
  "tablas_hechas_el" timestamp with time zone,
  "estructura" jsonb,
  "estructura_version" text,
  "estructura_hecha_el" timestamp with time zone,
  "crudo_ruta" text
);
create table public."consultas_por_dia" (
  "dia" date not null,
  "perfiles" integer not null
);
create table public."consultas_por_dia_y_fuente" (
  "dia" date not null,
  "fuente" text not null,
  "consultas" integer not null,
  "con_datos" integer not null,
  "vacias" integer not null,
  "errores" integer not null,
  "otras" integer not null,
  "ultima" timestamp with time zone not null
);
create table public."criterio_versiones" (
  "id" uuid not null,
  "numero" integer not null,
  "ajustes" jsonb not null,
  "huella" text not null,
  "motivo" text,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null
);
create table public."despliegues" (
  "id" uuid not null,
  "base" text not null,
  "commit_git" text not null,
  "funciones" text[] not null,
  "esquema" integer not null,
  "usuario_equipo" text not null,
  "desplegado_en" timestamp with time zone not null
);
create table public."ejecuciones_operativas" (
  "id" uuid not null,
  "guion" text not null,
  "modo" text not null,
  "argumentos" jsonb not null,
  "estado" text not null,
  "filas" integer,
  "detalle" jsonb not null,
  "error" text,
  "commit_git" text not null,
  "arbol_limpio" boolean not null,
  "usuario_equipo" text not null,
  "iniciada_en" timestamp with time zone not null,
  "terminada_en" timestamp with time zone
);
create table public."equifax_analisis_credito" (
  "consulta_equifax_id" uuid not null,
  "mayor_credito_aprobado_monto_usd" numeric(16,2),
  "mayor_credito_aprobado_fecha_concesion" date,
  "mayor_credito_reciente_monto_usd" numeric(16,2),
  "mayor_credito_reciente_fecha_concesion" date,
  "mayor_credito_actual_monto_usd" numeric(16,2),
  "mayor_credito_actual_fecha_concesion" date,
  "deuda_total_adeudada_usd" numeric(16,2),
  "instituciones_con_deuda_numero" integer,
  "creditos_aprobados_numero" integer,
  "creditos_aprobados_valor_usd" numeric(16,2),
  "saldos_vigentes_usd" numeric(16,2),
  "deuda_actual_usd" numeric(16,2),
  "deuda_hace_3_meses_usd" numeric(16,2)
);
create table public."equifax_codeudor_garante" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "vigente" boolean not null,
  "tipo_deudor" text,
  "institucion" text,
  "deuda_total_usd" numeric(16,2)
);
create table public."equifax_consultas_recibidas" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "entidad" text not null,
  "mes" date not null,
  "es_novacredit" boolean not null
);
create table public."equifax_creditos" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "origen" text not null,
  "institucion" text,
  "estado_operacion" text,
  "tipo_credito" text,
  "valor_operacion_usd" numeric(16,2),
  "titular_usd" numeric(16,2),
  "codeudor_usd" numeric(16,2),
  "garante_usd" numeric(16,2),
  "fecha_concesion" date,
  "fecha_vencimiento" date,
  "fecha_corte" date,
  "fecha_cancelacion" date
);
create table public."equifax_deuda_por_sistema_y_mes" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "origen" text not null,
  "sistema" text not null,
  "fecha_corte" date,
  "por_vencer_usd" numeric(16,2),
  "no_devenga_intereses_usd" numeric(16,2),
  "vencido_usd" numeric(16,2),
  "saldo_deuda_usd" numeric(16,2),
  "demanda_judicial_usd" numeric(16,2),
  "cartera_castigada_usd" numeric(16,2),
  "vencido_0_a_1_mes_usd" numeric(16,2),
  "vencido_1_a_2_meses_usd" numeric(16,2),
  "vencido_2_a_3_meses_usd" numeric(16,2),
  "vencido_3_a_6_meses_usd" numeric(16,2),
  "vencido_6_a_9_meses_usd" numeric(16,2),
  "vencido_9_a_12_meses_usd" numeric(16,2),
  "vencido_12_a_24_meses_usd" numeric(16,2),
  "vencido_24_a_36_meses_usd" numeric(16,2),
  "vencido_mas_de_36_meses_usd" numeric(16,2)
);
create table public."equifax_historia_mensual" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "sistema" text not null,
  "institucion" text not null,
  "fecha_corte" date not null,
  "rol" text not null,
  "rol_original" text,
  "tipo_credito" text,
  "cupo_monto_original_usd" numeric(16,2),
  "fecha_apertura" date,
  "fecha_vencimiento" date,
  "por_vencer_usd" numeric(16,2),
  "no_devenga_intereses_usd" numeric(16,2),
  "vencido_usd" numeric(16,2),
  "demanda_judicial_usd" numeric(16,2),
  "cartera_castigada_usd" numeric(16,2),
  "saldo_deuda_usd" numeric(16,2),
  "dias_morosidad" integer
);
create table public."equifax_indicadores_por_periodo" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "origen" text not null,
  "indicador" text not null,
  "retroactivo_meses" integer,
  "valor_numero" numeric(18,2),
  "valor_texto" text,
  "fecha" date
);
create table public."equifax_operaciones" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "sistema" text not null,
  "institucion" text not null,
  "fecha_corte" date,
  "rol" text not null,
  "rol_original" text,
  "tipo_credito" text,
  "cupo_monto_original_usd" numeric(16,2),
  "fecha_apertura" date,
  "fecha_vencimiento" date,
  "por_vencer_usd" numeric(16,2),
  "no_devenga_intereses_usd" numeric(16,2),
  "vencido_usd" numeric(16,2),
  "demanda_judicial_usd" numeric(16,2),
  "cartera_castigada_usd" numeric(16,2),
  "saldo_deuda_usd" numeric(16,2),
  "cuota_mensual_usd" numeric(16,2),
  "dias_morosidad" integer
);
create table public."equifax_resumen" (
  "consulta_equifax_id" uuid not null,
  "impagos_numero" integer,
  "impagos_monto_usd" numeric(16,2),
  "demanda_judicial_numero" integer,
  "demanda_judicial_monto_usd" numeric(16,2),
  "cartera_castigada_numero" integer,
  "cartera_castigada_monto_usd" numeric(16,2),
  "morosidades_numero" integer,
  "morosidades_monto_usd" numeric(16,2),
  "morosidades_total_operaciones" integer,
  "protestos_numero" integer,
  "cuota_estimada_mensual_usd" numeric(16,2),
  "cuota_creditos_comerciales_numero" integer,
  "cuota_total_vencido_usd" numeric(16,2),
  "cuota_total_demanda_usd" numeric(16,2),
  "cuota_total_cartera_usd" numeric(16,2),
  "cuota_creditos_iece_numero" integer,
  "cuota_operaciones_excluidas_numero" integer,
  "inhabilitaciones_numero" integer,
  "ultima_inhabilitacion_fecha" date,
  "ultima_inhabilitacion_accion" text,
  "ultima_inhabilitacion_motivo" text,
  "primer_credito_fecha" date,
  "factores_operaciones_historicas_numero" integer,
  "factores_operaciones_vigentes_numero" integer,
  "factores_operaciones_vencidas_numero" integer,
  "factores_saldo_por_vencer_usd" numeric(16,2),
  "factores_saldo_vencido_usd" numeric(16,2),
  "factores_saldo_demanda_judicial_usd" numeric(16,2),
  "factores_saldo_cartera_castigada_usd" numeric(16,2),
  "factores_maximo_saldo_vencido_usd" numeric(16,2),
  "factores_meses_desde_el_primer_credito" integer,
  "factores_vencidos_actuales_numero" integer,
  "factores_maximo_dias_vencido" integer,
  "factores_saldo_deuda_nuevos_creditos_usd" numeric(16,2),
  "sri_tiene_ruc" boolean,
  "sri_estado_contribuyente" text,
  "sri_clase_contribuyente" text,
  "sri_obligado_a_contabilidad" boolean,
  "sri_fecha_inicio_actividades" date,
  "sri_fecha_suspension_definitiva" date,
  "sri_codigo_ciiu" text,
  "impacto_economico_indicador" integer,
  "impacto_economico_ingreso_usd" numeric(16,2),
  "impacto_economico_cuota_financiera_usd" numeric(16,2),
  "sujetos_al_dia_numero" integer,
  "consultas_recibidas_mes_inicial" date,
  "consultas_recibidas_mes_final" date,
  "estado_de_cartera_codigo" integer,
  "estado_de_cartera_descripcion" text,
  "estado_de_cartera_interpretacion" text,
  "ingreso_estimado_usd" numeric(16,2)
);
create table public."equifax_scores" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "tipo" text not null,
  "retroactivo_meses" integer,
  "score" numeric(10,2),
  "score_minimo" numeric(10,2),
  "score_maximo" numeric(10,2),
  "total_acumulado_porcentaje" numeric(10,2),
  "tasa_de_malos_acumulada_porcentaje" numeric(10,2),
  "fecha_inicial" date,
  "fecha_final" date,
  "rango_texto" text,
  "segmentacion" text,
  "porcentaje" numeric(10,2),
  "probabilidad_porcentaje" numeric(10,2)
);
create table public."equifax_tarjetas" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "estado" text not null,
  "institucion" text,
  "emisor" text,
  "antiguedad_meses" integer,
  "cupo_usd" numeric(16,2),
  "saldo_actual_usd" numeric(16,2),
  "saldo_promedio_6_meses_usd" numeric(16,2),
  "uso_segun_equifax_porcentaje" numeric(14,2),
  "fecha_corte" date,
  "fecha_cancelacion" date
);
create table public."equifax_vencimientos" (
  "consulta_equifax_id" uuid not null,
  "orden" integer not null,
  "origen" text not null,
  "sistema" text,
  "institucion" text,
  "fecha_corte" date,
  "por_vencer_usd" numeric(16,2),
  "vencido_usd" numeric(16,2),
  "no_devenga_intereses_usd" numeric(16,2),
  "saldo_deuda_usd" numeric(16,2),
  "demanda_judicial_usd" numeric(16,2),
  "cartera_castigada_usd" numeric(16,2),
  "por_vencer_0_a_1_mes_usd" numeric(16,2),
  "por_vencer_1_a_3_meses_usd" numeric(16,2),
  "por_vencer_3_a_6_meses_usd" numeric(16,2),
  "por_vencer_6_a_12_meses_usd" numeric(16,2),
  "por_vencer_mas_de_12_meses_usd" numeric(16,2),
  "vencido_0_a_1_mes_usd" numeric(16,2),
  "vencido_1_a_2_meses_usd" numeric(16,2),
  "vencido_2_a_3_meses_usd" numeric(16,2),
  "vencido_3_a_6_meses_usd" numeric(16,2),
  "vencido_6_a_9_meses_usd" numeric(16,2),
  "vencido_9_a_12_meses_usd" numeric(16,2),
  "vencido_12_a_24_meses_usd" numeric(16,2),
  "vencido_24_a_36_meses_usd" numeric(16,2),
  "vencido_mas_de_36_meses_usd" numeric(16,2)
);
create table public."esquema_version" (
  "version" integer not null,
  "archivo" text not null,
  "aplicada_en" timestamp with time zone not null,
  "aplicada_por" text not null
);
create table public."estandares_de_institucion" (
  "id" uuid not null,
  "version" text not null,
  "plantilla" text not null,
  "contenido" jsonb not null,
  "huella" text not null,
  "vigente_desde" date not null,
  "pedido_por" text not null,
  "aplicado_por" uuid not null,
  "creado_en" timestamp with time zone not null
);
create table public."estimaciones_de_ingreso" (
  "id" uuid not null,
  "creada_el" timestamp with time zone not null,
  "creada_por" uuid not null,
  "client_id" uuid not null,
  "client_profile_id" uuid,
  "solicitud_id" uuid,
  "modelo_id" uuid not null,
  "nivel" smallint not null,
  "version_variables" text not null,
  "consultada_el" timestamp with time zone not null,
  "variables" jsonb not null,
  "sin_dato" text[] not null,
  "cuantiles_log" double precision[] not null,
  "minimo_90" numeric(14,2) not null,
  "minimo_85" numeric(14,2) not null,
  "valor_central" numeric(14,2) not null,
  "calibracion" jsonb,
  "respuesta" jsonb not null
);
create table public."fuente_grupo" (
  "fuente" text not null,
  "grupo" text not null,
  "created_at" timestamp with time zone not null
);
create table public."fuentes_ingreso_versiones" (
  "version" text not null,
  "descripcion" text not null,
  "vigente_desde" timestamp with time zone not null,
  "created_at" timestamp with time zone not null
);
create table public."incidentes" (
  "id" uuid not null,
  "componente" text not null,
  "causa" text not null,
  "inicio" timestamp with time zone not null,
  "fin" timestamp with time zone,
  "chequeos_fallidos" integer not null,
  "detalle" text,
  "responsable" text,
  "notificado_at" timestamp with time zone,
  "created_at" timestamp with time zone not null
);
create table public."ingestion_runs" (
  "id" uuid not null,
  "client_id" uuid not null,
  "status" public.ingestion_status_t not null,
  "requested_by" uuid,
  "created_at" timestamp with time zone not null,
  "completed_at" timestamp with time zone
);
create table public."ingresos_totales_estimados" (
  "id" uuid not null,
  "creada_el" timestamp with time zone not null,
  "client_id" uuid not null,
  "client_profile_id" uuid not null,
  "modelo_id" uuid not null,
  "consulta_equifax" text,
  "version" text not null,
  "total" integer not null,
  "desde" integer not null,
  "hasta" integer not null,
  "confianza" text not null,
  "camino" text not null,
  "variables" jsonb not null
);
create table public."lab_cargas" (
  "id" uuid not null,
  "etiqueta" text not null,
  "institucion" text,
  "origen" text not null,
  "es_sintetica" boolean not null,
  "regla_plantada" jsonb,
  "archivo_nombre" text,
  "archivo_ruta" text,
  "fecha_corte" date not null,
  "estado" text not null,
  "conciliacion" jsonb,
  "errores" jsonb,
  "cargada_por" uuid,
  "created_at" timestamp with time zone not null,
  "cerrada_en" timestamp with time zone,
  "institucion_en_buro" jsonb,
  "institucion_id" uuid,
  "proyecto_id" uuid
);
create table public."lab_catalogo_variables" (
  "id" text not null,
  "ruta" text[] not null,
  "nombre" text not null,
  "grupo" text not null,
  "tipo" text not null,
  "uso" text not null,
  "en_perfil_del_modelo" boolean not null,
  "activa" boolean not null
);
create table public."lab_corte_operaciones" (
  "corte_id" uuid not null,
  "operacion_id" uuid not null,
  "carga_id" uuid not null,
  "cedula" text not null,
  "producto" text,
  "monto" numeric(14,2),
  "fecha_desembolso" date,
  "incluida" boolean not null,
  "motivo_exclusion" text,
  "malo" boolean,
  "fuente_puntaje" text,
  "puntaje" integer,
  "recomendacion" text,
  "marco_version" text,
  "structure_version" text,
  "veredicto_origen" text,
  "primera_de_la_persona" boolean,
  "client_profile_id" uuid,
  "analysis_result_id" uuid,
  "variables" jsonb,
  "observacion" boolean
);
create table public."lab_corte_solicitudes" (
  "corte_id" uuid not null,
  "solicitud_id" uuid not null,
  "carga_id" uuid not null,
  "cedula" text not null,
  "desembolsada" boolean not null,
  "recomendacion" text,
  "puntaje" integer,
  "fuente_puntaje" text,
  "incluida" boolean not null,
  "motivo_exclusion" text,
  "malo" boolean,
  "origen_resultado" text not null,
  "donde" text[],
  "recibio_credito_de_otro" boolean,
  "fecha_default" date,
  "cuota_mensual" numeric(14,2),
  "variables" jsonb,
  "observacion" boolean,
  "observable_buro" boolean,
  "motivo_buro" text,
  "malo_buro" boolean,
  "observacion_buro" boolean,
  "fuentes_no_medidas" text[]
);
create table public."lab_cortes" (
  "id" uuid not null,
  "nombre" text not null,
  "carga_ids" uuid[] not null,
  "definicion_default_id" uuid not null,
  "ventana_meses" integer not null,
  "filtros" jsonb not null,
  "es_sintetico" boolean not null,
  "resumen" jsonb,
  "creado_por" uuid,
  "congelado_en" timestamp with time zone not null
);
create table public."lab_decisiones_institucion" (
  "id" uuid not null,
  "carga_id" uuid not null,
  "cedula" text not null,
  "fecha_solicitud" date not null,
  "decision" text not null,
  "observaciones" text
);
create table public."lab_definiciones_default" (
  "id" uuid not null,
  "nombre" text not null,
  "dias_mora_minimo" integer not null,
  "calificacion_peor_que" text,
  "cuenta_castigo" boolean not null,
  "cuenta_reestructuracion" boolean not null,
  "cuenta_judicial" boolean not null,
  "sistemas" text[] not null,
  "retail_monto_minimo" numeric(14,2) not null,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null,
  "dias_mora_mas_de" integer not null,
  "calificaciones_impago" text[] not null,
  "retail_deuda_mas_de" numeric(14,2) not null,
  "dias_observacion" integer,
  "calificaciones_observacion" text[],
  "tabla_calificacion_version" integer
);
create table public."lab_eventos" (
  "id" uuid not null,
  "reconsulta_id" uuid not null,
  "carga_id" uuid not null,
  "tipo" text not null,
  "clase" text not null,
  "fecha" date,
  "detalle" jsonb not null
);
create table public."lab_instituciones" (
  "id" uuid not null,
  "nombre" text not null,
  "ruc" text,
  "tipo" text not null,
  "segmento" text,
  "estado" text not null,
  "contacto" text,
  "notas" text,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null
);
create table public."lab_operaciones" (
  "id" uuid not null,
  "carga_id" uuid not null,
  "cedula" text not null,
  "numero_operacion" text not null,
  "producto" text not null,
  "monto" numeric(14,2) not null,
  "plazo_meses" integer not null,
  "fecha_desembolso" date not null,
  "estado_operacion" text not null,
  "dias_mora_max_12m" integer,
  "dias_mora_max_24m" integer,
  "peor_calificacion_12m" text,
  "peor_calificacion_24m" text,
  "fecha_primer_default" date,
  "observaciones" text,
  "sintetico" jsonb,
  "client_id" uuid,
  "analysis_result_id" uuid,
  "client_profile_id" uuid,
  "vinculo" text,
  "analisis_fallido" boolean not null,
  "dias_consulta_desembolso" integer,
  "primera_de_la_persona" boolean,
  "cuota_mensual" numeric(14,2),
  "canal" text
);
create table public."lab_propuestas" (
  "id" uuid not null,
  "titulo" text not null,
  "hallazgo" text not null,
  "tipo" text not null,
  "corte_id" uuid,
  "evidencia" jsonb not null,
  "cambio_propuesto" text,
  "impacto_estimado" jsonb,
  "limitaciones" text,
  "validacion_posterior" text,
  "estado" text not null,
  "es_sintetica" boolean not null,
  "comentario_revisor" text,
  "revisada_por" uuid,
  "revisada_en" timestamp with time zone,
  "vigente_desde" timestamp with time zone,
  "aplicada_en" text,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null
);
create table public."lab_proyectos" (
  "id" uuid not null,
  "institucion_id" uuid not null,
  "nombre" text not null,
  "objetivo" text,
  "estado" text not null,
  "fecha_inicio" date,
  "fecha_fin" date,
  "notas" text,
  "creado_por" uuid,
  "created_at" timestamp with time zone not null
);
create table public."lab_reconsultas" (
  "id" uuid not null,
  "solicitud_id" uuid not null,
  "carga_id" uuid not null,
  "origen" text not null,
  "fecha" date not null,
  "corte_iess" text,
  "crudo_ruta" text not null,
  "client_profile_id" uuid,
  "perfil_t0" jsonb,
  "perfil_t1" jsonb,
  "structure_version" text,
  "fuentes_version" text,
  "resultado" jsonb,
  "procesada_en" timestamp with time zone
);
create table public."lab_resultados" (
  "id" uuid not null,
  "corte_id" uuid not null,
  "tipo" text not null,
  "metodologia" jsonb not null,
  "resultado" jsonb not null,
  "n" integer,
  "n_malos" integer,
  "calculado_por" uuid,
  "created_at" timestamp with time zone not null,
  "huella" text,
  "origen" text not null
);
create table public."lab_simulacion_verdad" (
  "solicitud_id" uuid not null,
  "carga_id" uuid not null,
  "probabilidad" numeric(6,4) not null,
  "eventos" jsonb not null,
  "malo" boolean not null,
  "fecha_default" date,
  "motivos" jsonb not null,
  "anticipable" text,
  "se_puso_al_dia" boolean not null,
  "eventos_reconsulta_real" jsonb,
  "fuentes_caidas" text[]
);
create table public."lab_solicitudes" (
  "id" uuid not null,
  "carga_id" uuid not null,
  "cedula" text not null,
  "client_id" uuid,
  "client_profile_id" uuid,
  "analysis_result_id" uuid,
  "fecha_solicitud" date not null,
  "recomendacion" text,
  "puntaje" integer,
  "fuente_puntaje" text,
  "desembolsada" boolean not null,
  "operacion_id" uuid,
  "decision_institucion" text
);
create table public."lab_tablas_calificacion" (
  "version" integer not null,
  "sistema" text not null,
  "categoria" text not null,
  "dias_desde" integer not null,
  "dias_hasta" integer,
  "fuente" text not null,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null
);
create table public."lab_variables_candidatas" (
  "id" uuid not null,
  "nombre" text not null,
  "definicion" text not null,
  "origen" text not null,
  "formula" text,
  "ruta_crudo" text,
  "derivacion" text,
  "variable_catalogo" text,
  "fuente" text,
  "disponible_desde" date,
  "estado" text not null,
  "evidencia" jsonb not null,
  "corte_id" uuid,
  "propuesta_id" uuid,
  "notas" text,
  "historial" jsonb not null,
  "creada_por" uuid,
  "created_at" timestamp with time zone not null,
  "actualizada_en" timestamp with time zone not null
);
create table public."llm_llamadas" (
  "id" uuid not null,
  "funcion" text not null,
  "modelo" text not null,
  "client_id" uuid,
  "analysis_result_id" uuid,
  "contexto" jsonb not null,
  "exito" boolean not null,
  "error" text,
  "stop_reason" text,
  "tokens_entrada" integer not null,
  "tokens_salida" integer not null,
  "tokens_cache_escritura" integer not null,
  "tokens_cache_lectura" integer not null,
  "duracion_ms" integer,
  "request_id" text,
  "es_prueba" boolean not null,
  "actor" uuid,
  "created_at" timestamp with time zone not null,
  "razonamiento" text,
  "max_tokens" integer,
  "origen_medicion" text not null,
  "tokens_razonamiento" integer,
  "fallo_tipo" text,
  "tarifa" text not null
);
create table public."llm_precios" (
  "id" uuid not null,
  "modelo" text not null,
  "vigente_desde" date not null,
  "usd_entrada" numeric(10,4) not null,
  "usd_salida" numeric(10,4) not null,
  "usd_cache_escritura" numeric(10,4) not null,
  "usd_cache_lectura" numeric(10,4) not null,
  "fuente" text,
  "created_at" timestamp with time zone not null
);
create table public."lote_items" (
  "id" uuid not null,
  "lote_id" uuid not null,
  "ingresado" text not null,
  "fila_archivo" integer,
  "cedula" text,
  "tipo_identificacion" text not null,
  "estado" text not null,
  "motivo" text,
  "client_profile_id" uuid,
  "duracion_ms" integer,
  "intentos" integer not null,
  "procesado_at" timestamp with time zone,
  "created_at" timestamp with time zone not null,
  "tomado_at" timestamp with time zone
);
create table public."lotes" (
  "id" uuid not null,
  "nombre" text not null,
  "archivo" text,
  "estado" text not null,
  "total_lineas" integer not null,
  "total_validas" integer not null,
  "total_duplicadas" integer not null,
  "total_descartadas" integer not null,
  "creado_por" uuid,
  "created_at" timestamp with time zone not null,
  "iniciado_at" timestamp with time zone,
  "terminado_at" timestamp with time zone,
  "base_legal" text
);
create table public."modelos_de_ingreso" (
  "id" uuid not null,
  "version" text not null,
  "nivel" smallint not null,
  "estado" text not null,
  "huella_sha256" text not null,
  "entrenado_el" date not null,
  "poblacion" text not null,
  "metricas" jsonb not null,
  "origen" jsonb not null,
  "ruta_archivo" text not null,
  "calibracion" jsonb,
  "publicado_el" timestamp with time zone not null,
  "vigente_desde" timestamp with time zone,
  "retirado_el" timestamp with time zone,
  "tipo" text not null
);
create table public."profiles" (
  "id" uuid not null,
  "nombre_corto" text not null,
  "entidad" text,
  "rol" text not null,
  "created_at" timestamp with time zone not null,
  "updated_at" timestamp with time zone not null
);
create table public."proveedor_info_1_resource_config" (
  "recurso" text not null,
  "bloque" text not null,
  "enabled" boolean not null,
  "motivo" text,
  "updated_at" timestamp with time zone not null,
  "proveedor" text,
  "ruta" text,
  "la_lee_alguien" boolean,
  "estado_del_recurso" text
);
create table public."proveedores" (
  "clave" text not null,
  "nombre" text not null,
  "activo" boolean not null,
  "notas" text,
  "created_at" timestamp with time zone not null,
  "es_buro" boolean not null
);
create table public."resumen_por_persona" (
  "client_id" uuid not null,
  "cedula" text not null,
  "ingreso_at" timestamp with time zone not null,
  "es_sintetico" boolean not null,
  "nombre" text,
  "edad" integer,
  "provincia" text,
  "perfil_id" uuid,
  "perfil_at" timestamp with time zone,
  "perfil_origen" text,
  "lote_id" uuid,
  "structure_version" text,
  "fuente_segmento" text,
  "fuente_piso_ingreso" numeric(14,2),
  "fuente_estado" text,
  "fuente_corte" text,
  "empleos_vigentes" integer,
  "consultas" bigint not null,
  "analisis_id" uuid,
  "analisis_at" timestamp with time zone,
  "score" integer,
  "recomendacion" text,
  "indicador_riesgo" text,
  "indicador_historial" text,
  "rules_version" text,
  "fallo_tipo" text,
  "veredicto_origen" text,
  "ultima_actividad" timestamp with time zone not null,
  "estado" text not null,
  "hallazgos_control" integer not null,
  "tiene_bloqueante" boolean not null,
  "ejes_ok" integer not null,
  "consulta_util" boolean not null,
  "fuentes_ok" integer,
  "indicios_ingreso" text[],
  "perfil_laboral" text,
  "fuentes_ingreso" jsonb,
  "tiene_demanda_cobro" boolean,
  "calificacion_baja" boolean,
  "tiene_mora" boolean,
  "bloqueo_activo" boolean,
  "es_independiente" boolean,
  "empleo_vigente" boolean,
  "es_jubilado" boolean,
  "es_pensionista" boolean,
  "respaldo_patrimonial" boolean,
  "valor_colateral" numeric,
  "analisis_ok_id" uuid,
  "score_ok" integer,
  "recomendacion_ok" text,
  "actualizado_en" timestamp with time zone not null,
  "consulta_buro_id" uuid,
  "analisis_parcial" boolean not null,
  "analisis_sobre_consulta_incompleta" boolean not null,
  "consulta_posterior_incompleta" boolean not null
);
create table public."scoring_rules_versions" (
  "id" uuid not null,
  "version" text not null,
  "description" text,
  "weights" jsonb not null,
  "created_at" timestamp with time zone not null
);
create table public."servicio_estado" (
  "componente" text not null,
  "estado" text not null,
  "desde" timestamp with time zone not null,
  "ultimo_chequeo" timestamp with time zone,
  "ultimo_fallo_tipo" text,
  "ultimo_error" text,
  "duracion_ms" integer,
  "incidente_id" uuid
);
create table public."solicitudes" (
  "id" uuid not null,
  "identificacion" text not null,
  "client_id" uuid,
  "creada_el" timestamp with time zone not null,
  "creada_por" uuid not null,
  "actualizada_el" timestamp with time zone not null,
  "modalidad" text not null,
  "producto" text not null,
  "monto" numeric(14,2),
  "plazo_meses" integer,
  "tasa_nominal_anual" numeric(6,3),
  "sistema" text,
  "desgravamen" jsonb,
  "ingreso_declarado" numeric(14,2),
  "estado" text not null,
  "pasos" jsonb not null,
  "client_profile_id" uuid,
  "consulta_equifax_id" uuid,
  "analysis_result_id" uuid,
  "resultado" jsonb,
  "decision" text,
  "decision_motivo" text,
  "decidida_por" uuid,
  "decidida_el" timestamp with time zone,
  "decisiones" jsonb not null,
  "evaluada_el" timestamp with time zone,
  "autorizacion_id" text,
  "autorizacion_otorgada_el" timestamp with time zone,
  "autorizacion_vigente_hasta" date,
  "autorizacion_canal" text,
  "autorizacion_finalidad" text,
  "autorizacion_huella" text,
  "referencia" text,
  "operador_id" text,
  "operador_agencia" text,
  "prioridad" text,
  "reemplaza_a" uuid,
  "origen" text not null,
  "clave_idempotencia" text,
  "huella_del_pedido" text,
  "plazo_hasta" timestamp with time zone,
  "reclamada_hasta" timestamp with time zone,
  "proximo_intento_el" timestamp with time zone,
  "intentos" integer not null,
  "fallo_codigo" text,
  "terminada_el" timestamp with time zone,
  "destino" text,
  "garantia" text,
  "requisitos_recibidos" jsonb not null,
  "api_cliente" text
);
create table public."standard_profile_field_config" (
  "grupo" text not null,
  "campo" text not null,
  "enabled" boolean not null,
  "motivo" text,
  "updated_at" timestamp with time zone not null
);
create table public."standard_profile_segment_config" (
  "grupo" text not null,
  "modo" text not null,
  "motivo" text,
  "updated_at" timestamp with time zone not null
);

-- ------------------------------------------------------------
-- Funciones
-- ------------------------------------------------------------
set local check_function_bodies = off;
CREATE OR REPLACE FUNCTION public.activar_modelo_de_ingreso(p_modelo uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_nivel smallint;
  v_tipo text;
begin
  select nivel, tipo into v_nivel, v_tipo from modelos_de_ingreso where id = p_modelo and estado <> 'vigente';
  if v_nivel is null then
    raise exception 'El modelo no existe o ya está vigente.';
  end if;
  -- Sólo el del mismo tipo: activar el adicional no retira el modelo del ingreso total del mismo nivel.
  update modelos_de_ingreso set estado = 'retirado', retirado_el = now() where nivel = v_nivel and tipo = v_tipo and estado = 'vigente';
  update modelos_de_ingreso set estado = 'vigente', vigente_desde = now(), retirado_el = null where id = p_modelo;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.agregar_por_campo(p_campo text, p_tipo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  ruta text[];
  total bigint;
  con_dato bigint;
  resultado jsonb;
begin
  -- La ruta se parte acá y se usa con #> , que toma un arreglo de
  -- claves: así el campo no se concatena nunca dentro del SQL.
  ruta := string_to_array(p_campo, '.');
  if array_length(ruta, 1) is null or array_length(ruta, 1) > 4 then
    return jsonb_build_object('tipo', 'vacio', 'conDato', 0);
  end if;

  with perfil as (
    select cp.standard_profile from resumen_por_persona r join client_profiles cp on cp.id = r.perfil_id where not r.es_sintetico
  ),
  valores as (
    select standard_profile #> ruta as v from perfil
  )
  select
    (select count(*) from valores),
    (select count(*) from valores where v is not null and jsonb_typeof(v) <> 'null' and v::text <> '""')
  into total, con_dato;

  if con_dato = 0 then
    return jsonb_build_object('tipo', 'vacio', 'conDato', 0);
  end if;

  if p_tipo = 'booleano_si_true' then
    with perfil as (select cp.standard_profile from resumen_por_persona r join client_profiles cp on cp.id = r.perfil_id where not r.es_sintetico)
    select jsonb_build_object(
      'tipo', 'porcentaje', 'conDato', con_dato,
      'pct', case when total = 0 then 0 else round(100.0 * count(*) filter (where (standard_profile #> ruta)::text = 'true') / total) end
    ) into resultado from perfil;
    return resultado;
  end if;

  if p_tipo in ('numero', 'moneda', 'meses') then
    with perfil as (select cp.standard_profile from resumen_por_persona r join client_profiles cp on cp.id = r.perfil_id where not r.es_sintetico)
    select jsonb_build_object('tipo', 'promedio', 'conDato', con_dato,
      'promedio', avg((standard_profile #> ruta)::text::numeric))
    into resultado
    from perfil
    where jsonb_typeof(standard_profile #> ruta) = 'number';
    return resultado;
  end if;

  -- Texto, lista o estado: los seis valores más frecuentes. Las listas
  -- se abren y cada elemento cuenta por separado, igual que antes.
  with perfil as (select cp.standard_profile from resumen_por_persona r join client_profiles cp on cp.id = r.perfil_id where not r.es_sintetico),
  crudos as (
    select standard_profile #> ruta as v
    from perfil
    where standard_profile #> ruta is not null and jsonb_typeof(standard_profile #> ruta) <> 'null'
  ),
  -- Dos ramas unidas y no un CASE: Postgres no acepta una función que
  -- devuelve varias filas adentro de un CASE.
  sueltos as (
    select jsonb_array_elements_text(v) as v from crudos where jsonb_typeof(v) = 'array'
    union all
    select v #>> '{}' from crudos where jsonb_typeof(v) <> 'array'
  )
  select jsonb_build_object('tipo', 'distribucion', 'conDato', con_dato,
    'top', coalesce(jsonb_agg(jsonb_build_array(v, n) order by n desc), '[]'::jsonb))
  into resultado
  from (select v, count(*) as n from sueltos where v is not null and v <> '' group by v order by count(*) desc limit 6) t;

  return resultado;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.anotar_aviso_de_la_api()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  insert into api_avisos (solicitud_id, client_id)
    select new.id, c.client_id from api_clientes c where c.client_id = new.api_cliente and c.aviso_url is not null
  on conflict (solicitud_id) do nothing;
  return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.anotar_cambio_de_configuracion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  -- Primer argumento: las columnas que identifican la fila. Segundo: las que no se copian (fechas, textos largos, el nombre de la cuenta).
  v_clave    text[] := string_to_array(tg_argv[0], ',');
  v_sin      text[] := string_to_array(coalesce(tg_argv[1], ''), ',');
  v_antes    jsonb := '{}';
  v_despues  jsonb := '{}';
  v_fila     jsonb;
  v_meta     jsonb := jsonb_build_object('tabla', tg_table_name, 'operacion', lower(tg_op),
                        'conexion', coalesce(nullif(auth.role(), ''), session_user::text));
begin
  if tg_op = 'TRUNCATE' then
    insert into audit_log (actor, action, meta) values (auth.uid(), 'configuracion.cambio', v_meta);
    return null;
  end if;

  if tg_op <> 'INSERT' then v_antes := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_despues := to_jsonb(new); end if;
  v_fila := case when tg_op = 'DELETE' then v_antes else v_despues end;

  v_meta := v_meta || jsonb_build_object('fila', (select jsonb_object_agg(k, v_fila -> k) from unnest(v_clave) k));
  v_antes := v_antes - v_sin;
  v_despues := v_despues - v_sin;

  if tg_op = 'UPDATE' then
    -- Guardar lo mismo no es un cambio (la pantalla reescribe la fecha cada vez).
    if v_antes = v_despues then return null; end if;
    select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_despues -> k) into v_antes, v_despues
      from jsonb_object_keys(v_despues) k where v_antes -> k is distinct from v_despues -> k;
  end if;

  insert into audit_log (actor, action, meta)
  values (auth.uid(), 'configuracion.cambio', v_meta || jsonb_build_object('antes', v_antes, 'despues', v_despues));
  return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.audit_log_inalterable()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  raise exception 'audit_log no se modifica ni se borra: es la prueba de quién consultó a quién (113).';
end;
$function$
;
CREATE OR REPLACE FUNCTION public.bandeja_conteos(p_desde timestamp with time zone DEFAULT NULL::timestamp with time zone, p_hasta timestamp with time zone DEFAULT NULL::timestamp with time zone, p_busqueda text DEFAULT NULL::text, p_recomendacion text DEFAULT NULL::text, p_segmento text DEFAULT NULL::text, p_estado text DEFAULT NULL::text, p_origen text DEFAULT NULL::text)
 RETURNS TABLE(total bigint, aprobar bigint, observar bigint, revisar bigint, negar bigint, sin_analisis bigint, no_completado bigint, consulta_fallida bigint, con_bloqueo bigint, piso_mediana numeric, consulta_incompleta bigint, revision_manual bigint)
 LANGUAGE sql
 STABLE
AS $function$
  select
    count(*)                                                   as total,
    count(*) filter (where b.recomendacion = 'aprobar')        as aprobar,
    count(*) filter (where b.recomendacion = 'observar')       as observar,
    count(*) filter (where b.recomendacion = 'revisar')        as revisar,
    count(*) filter (where b.recomendacion = 'negar')          as negar,
    count(*) filter (where b.estado = 'sin_analisis')          as sin_analisis,
    count(*) filter (where b.estado = 'no_completado')         as no_completado,
    count(*) filter (where b.estado = 'consulta_fallida')      as consulta_fallida,
    count(*) filter (where b.tiene_bloqueante)                 as con_bloqueo,
    percentile_cont(0.5) within group (order by b.fuente_piso_ingreso)
      filter (where b.fuente_piso_ingreso is not null)         as piso_mediana,
    count(*) filter (where b.estado = 'consulta_incompleta')   as consulta_incompleta,
    count(*) filter (where b.estado = 'revision_manual')       as revision_manual
  from bandeja_solicitudes b
  where not b.es_sintetico
    and (p_desde is null or b.ultima_actividad >= p_desde)
    and (p_hasta is null or b.ultima_actividad <= p_hasta)
    and (p_recomendacion is null or b.recomendacion = p_recomendacion)
    and (p_segmento is null or b.fuente_segmento = p_segmento)
    and (p_estado is null or b.estado = p_estado)
    and (p_origen is null or b.perfil_origen = p_origen)
    and (
      p_busqueda is null
      or (p_busqueda ~ '^\d+$' and b.cedula like p_busqueda || '%')
      or (p_busqueda !~ '^\d+$' and b.nombre ilike '%' || p_busqueda || '%')
    );
$function$
;
CREATE OR REPLACE FUNCTION public.buro_vigente_de_la_persona(p_client_id uuid, p_ahora timestamp with time zone DEFAULT now())
 RETURNS TABLE(id uuid, created_at timestamp with time zone, estructura jsonb)
 LANGUAGE sql
 STABLE
AS $function$
  select u.id, u.created_at, u.estructura
    from (
      select ce.id, ce.created_at, ce.estructura
        from public.consultas_equifax ce
       where ce.client_id = p_client_id
         and ce.ambiente = 'produccion'
         and ce.http_equifax = 200
         and ce.estructura is not null
         and ce.created_at <= p_ahora
         and exists (select 1 from public.proveedores pr where pr.clave = 'equifax' and pr.es_buro)
       order by ce.created_at desc, ce.id desc
       limit 1
    ) u
   where u.created_at >= public.corte_vigente_mensual(p_ahora)
     and coalesce(u.estructura #>> '{consulta,identidadVerificada}', '') <> 'false';
$function$
;
CREATE OR REPLACE FUNCTION public.cancelar_lote(p_lote uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
declare
  v_liberados integer;
begin
  update lotes set estado = 'cancelado', terminado_at = now()
   where id = p_lote and estado in ('preparado', 'en_proceso');

  if not found then
    raise exception 'El lote ya no estaba en curso';
  end if;

  update lote_items
     set estado = 'descartado',
         motivo = 'El lote se canceló antes de llegar a esta cédula.',
         tomado_at = null,
         procesado_at = now()
   where lote_id = p_lote
     and estado in ('pendiente', 'en_curso');

  get diagnostics v_liberados = row_count;
  return v_liberados;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.cedula_bien_formada(p_cedula text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$
  select case
    when p_cedula is null or p_cedula !~ '^[0-9]{10}$' then false
    when not (left(p_cedula, 2)::int between 1 and 24 or left(p_cedula, 2) = '30') then false
    else (
      select (10 - sum(case when p > 9 then p - 9 else p end) % 10) % 10 = right(p_cedula, 1)::int
      from (select substr(p_cedula, i, 1)::int * (case when i % 2 = 1 then 2 else 1 end) as p from generate_series(1, 9) i) d
    )
  end
$function$
;
CREATE OR REPLACE FUNCTION public.cliente_de_la_api(p_client_id text, p_ip text)
 RETURNS TABLE(client_id text, sandbox boolean, claves_publicas jsonb, alcances text[], cuenta_id uuid, ip_permitida boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_ip inet;
begin
  -- Se convierte acá y no adentro de la consulta: con un «case», el planificador evalúa la conversión antes y corta con error.
  begin
    v_ip := p_ip::inet;
  exception when invalid_text_representation then
    v_ip := null;
  end;
  return query
    select c.client_id, c.sandbox, c.claves_publicas, c.alcances, c.cuenta_id,
           coalesce((select bool_or(v_ip <<= r) from unnest(c.ips_permitidas) r), false)
      from api_clientes c
     where c.client_id = p_client_id and c.activo;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.consultas_equifax_crudo_inmutable()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.respuesta_cruda is distinct from old.respuesta_cruda then
    -- Único cambio permitido: el crudo pasa de la fila a Storage (la ruta ya puesta antes, o puesta
    -- en esta misma actualización).
    if not (old.respuesta_cruda is not null and new.respuesta_cruda is null
            and new.crudo_ruta is not null and (old.crudo_ruta is null or old.crudo_ruta = new.crudo_ruta)) then
      raise exception 'consultas_equifax.respuesta_cruda no se modifica: es lo que Equifax contestó.';
    end if;
  end if;
  if new.crudo_ruta is distinct from old.crudo_ruta and old.crudo_ruta is not null then
    raise exception 'consultas_equifax.crudo_ruta no se cambia una vez puesta.';
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.consumir_topes_de_la_api(p_quien text, p_topes jsonb)
 RETURNS TABLE(nombre text, entra boolean, quedan integer, renueva_en integer)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_ahora numeric := extract(epoch from now());
  v_leidos jsonb;
  v_entran boolean;
begin
  -- Dos pedidos a la vez de la misma credencial no pueden leer el mismo conteo.
  perform pg_advisory_xact_lock(hashtext('api_consumo:' || p_quien));
  delete from api_consumo where quien = p_quien and ventana < now() - interval '2 days';

  select jsonb_agg(jsonb_build_object('nombre', t.nombre, 'tope', t.tope, 'segundos', t.segundos, 'ventana', v.ventana, 'usados', coalesce(c.usados, 0))),
         bool_and(coalesce(c.usados, 0) < t.tope)
    into v_leidos, v_entran
    from jsonb_to_recordset(p_topes) as t(nombre text, tope integer, segundos integer)
    cross join lateral (select to_timestamp(floor((v_ahora - 18000) / t.segundos) * t.segundos + 18000) as ventana) v
    left join api_consumo c on c.quien = p_quien and c.tope = t.nombre and c.ventana = v.ventana;

  if v_entran then
    insert into api_consumo as c (quien, tope, ventana, usados)
      select p_quien, t.nombre, t.ventana, 1 from jsonb_to_recordset(v_leidos) as t(nombre text, ventana timestamptz)
      on conflict (quien, tope, ventana) do update set usados = c.usados + 1;
  end if;
  return query
    select t.nombre, t.usados < t.tope, greatest(t.tope - t.usados - case when v_entran then 1 else 0 end, 0),
           greatest(1, ceil(extract(epoch from t.ventana) + t.segundos - v_ahora)::integer)
      from jsonb_to_recordset(v_leidos) as t(nombre text, tope integer, segundos integer, ventana timestamptz, usados integer);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.corte_iess_vigente()
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select max(mes)
  from (
    select p.fuente_corte as mes
    from client_profiles p
    where p.created_at >= now() - interval '90 days'
      and p.fuente_corte ~ '^\d{4}-\d{2}$'
      -- Un mes futuro no puede ser un corte: sería un dato corrupto.
      and p.fuente_corte <= to_char(now() at time zone 'UTC', 'YYYY-MM')
      and p.standard_profile->'fuentesIngreso'->>'apareceEnUltimoCorte' = 'true'
    group by p.fuente_corte
    having count(distinct p.client_id) >= 20
  ) respaldados;
$function$
;
CREATE OR REPLACE FUNCTION public.corte_vigente_mensual(p_ahora timestamp with time zone DEFAULT now())
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
AS $function$
  -- Diecisiete días antes cae en el mes del ciclo: el 18 de ese mes es el corte.
  select (date_trunc('month', (p_ahora at time zone 'America/Guayaquil') - interval '17 days') + interval '17 days')
         at time zone 'America/Guayaquil';
$function$
;
CREATE OR REPLACE FUNCTION public.crear_lote(p_nombre text, p_archivo text, p_total_lineas integer, p_total_validas integer, p_total_duplicadas integer, p_total_descartadas integer, p_items jsonb, p_base_legal text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  v_lote uuid;
  v_insertados integer;
begin
  if length(trim(coalesce(p_base_legal, ''))) < 10 then
    raise exception 'Falta la base legal del lote: bajo qué contrato o base legal se consulta a estas personas.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El lote no trae cédulas';
  end if;

  insert into lotes (nombre, archivo, estado, total_lineas, total_validas,
                     total_duplicadas, total_descartadas, creado_por, base_legal)
  values (p_nombre, p_archivo, 'preparado', p_total_lineas, p_total_validas,
          p_total_duplicadas, p_total_descartadas, auth.uid(), trim(p_base_legal))
  returning id into v_lote;

  insert into lote_items (lote_id, ingresado, fila_archivo, cedula, tipo_identificacion, estado, motivo)
  select
    v_lote,
    i ->> 'ingresado',
    (i ->> 'fila')::integer,
    i ->> 'cedula',
    i ->> 'tipo',
    i ->> 'estado',
    nullif(i ->> 'motivo', '')
  from jsonb_array_elements(p_items) i;

  get diagnostics v_insertados = row_count;

  -- El número que el archivo dijo traer contra el que de verdad entró.
  -- Si no coinciden, algo se perdió en el camino y es mejor que no
  -- exista el lote que que exista a medias.
  if v_insertados <> jsonb_array_length(p_items) then
    raise exception 'Se esperaban % cédulas y entraron %', jsonb_array_length(p_items), v_insertados;
  end if;

  return v_lote;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.decidir_solicitud(p_id uuid, p_decision text, p_motivo text, p_actor uuid)
 RETURNS SETOF public.solicitudes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_ahora timestamptz := now();
begin
  if p_decision not in ('aprobado', 'rechazado', 'desistido') then
    raise exception 'La decisión es aprobado, rechazado o desistido.';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Falta el motivo de la decisión.';
  end if;
  return query
    update solicitudes
       set decision = p_decision,
           decision_motivo = trim(p_motivo),
           decidida_por = p_actor,
           decidida_el = v_ahora,
           decisiones = decisiones || jsonb_build_array(jsonb_build_object(
             'decision', p_decision, 'motivo', trim(p_motivo), 'decididaPor', p_actor, 'decididaEl', v_ahora))
     where id = p_id
       -- Aprobar o rechazar, sólo con la evaluación terminada; desistir, en cualquier momento.
       and (p_decision = 'desistido' or estado = 'evaluada')
    returning *;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.elegir_buro(p_clave text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_filas integer;
begin
  if p_clave is not null and p_clave not in ('aval', 'equifax') then
    raise exception 'Sólo Aval o Equifax pueden ser el buró: %', p_clave;
  end if;

  update proveedores set es_buro = false where es_buro;

  if p_clave is null then
    return null;
  end if;

  update proveedores set es_buro = true where clave = p_clave;
  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    raise exception 'No se pudo elegir el buró: sólo la administración puede cambiarlo';
  end if;
  return p_clave;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.emitir_ficha_de_la_api(p_client_id text, p_asercion text, p_asercion_vence timestamp with time zone, p_ficha text, p_alcances text[], p_ficha_vence timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  delete from api_aserciones where vence_el < now() - interval '1 day';
  delete from api_fichas where vence_el < now() - interval '1 day';
  insert into api_aserciones (client_id, huella, vence_el) values (p_client_id, p_asercion, p_asercion_vence) on conflict do nothing;
  if not found then
    return false;
  end if;
  insert into api_fichas (huella, client_id, alcances, vence_el) values (p_ficha, p_client_id, p_alcances, p_ficha_vence);
  return true;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.equifax_reemplazar_tablas(p_consulta uuid, p_tablas jsonb, p_estructura jsonb, p_version_tablas text, p_version_estructura text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_conteos jsonb := '{}'::jsonb;
  v_n       integer;
begin
  if not exists (select 1 from consultas_equifax where id = p_consulta) then
    raise exception 'No existe la consulta de Equifax %.', p_consulta;
  end if;

  delete from equifax_operaciones where consulta_equifax_id = p_consulta;
  delete from equifax_historia_mensual where consulta_equifax_id = p_consulta;
  delete from equifax_deuda_por_sistema_y_mes where consulta_equifax_id = p_consulta;
  delete from equifax_vencimientos where consulta_equifax_id = p_consulta;
  delete from equifax_tarjetas where consulta_equifax_id = p_consulta;
  delete from equifax_creditos where consulta_equifax_id = p_consulta;
  delete from equifax_consultas_recibidas where consulta_equifax_id = p_consulta;
  delete from equifax_scores where consulta_equifax_id = p_consulta;
  delete from equifax_indicadores_por_periodo where consulta_equifax_id = p_consulta;
  delete from equifax_codeudor_garante where consulta_equifax_id = p_consulta;
  delete from equifax_resumen where consulta_equifax_id = p_consulta;
  delete from equifax_analisis_credito where consulta_equifax_id = p_consulta;

  insert into equifax_operaciones
    select * from jsonb_populate_recordset(null::equifax_operaciones,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_operaciones', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_operaciones', v_n);

  insert into equifax_historia_mensual
    select * from jsonb_populate_recordset(null::equifax_historia_mensual,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_historia_mensual', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_historia_mensual', v_n);

  insert into equifax_deuda_por_sistema_y_mes
    select * from jsonb_populate_recordset(null::equifax_deuda_por_sistema_y_mes,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_deuda_por_sistema_y_mes', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_deuda_por_sistema_y_mes', v_n);

  insert into equifax_vencimientos
    select * from jsonb_populate_recordset(null::equifax_vencimientos,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_vencimientos', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_vencimientos', v_n);

  insert into equifax_tarjetas
    select * from jsonb_populate_recordset(null::equifax_tarjetas,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_tarjetas', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_tarjetas', v_n);

  insert into equifax_creditos
    select * from jsonb_populate_recordset(null::equifax_creditos,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_creditos', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_creditos', v_n);

  insert into equifax_consultas_recibidas
    select * from jsonb_populate_recordset(null::equifax_consultas_recibidas,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_consultas_recibidas', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_consultas_recibidas', v_n);

  insert into equifax_scores
    select * from jsonb_populate_recordset(null::equifax_scores,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_scores', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_scores', v_n);

  insert into equifax_indicadores_por_periodo
    select * from jsonb_populate_recordset(null::equifax_indicadores_por_periodo,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_indicadores_por_periodo', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_indicadores_por_periodo', v_n);

  insert into equifax_codeudor_garante
    select * from jsonb_populate_recordset(null::equifax_codeudor_garante,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_codeudor_garante', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_codeudor_garante', v_n);

  insert into equifax_resumen
    select * from jsonb_populate_recordset(null::equifax_resumen,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_resumen', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_resumen', v_n);

  insert into equifax_analisis_credito
    select * from jsonb_populate_recordset(null::equifax_analisis_credito,
      (select coalesce(jsonb_agg(f || jsonb_build_object('consulta_equifax_id', p_consulta)), '[]'::jsonb)
         from jsonb_array_elements(coalesce(p_tablas -> 'equifax_analisis_credito', '[]'::jsonb)) f));
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('equifax_analisis_credito', v_n);

  update consultas_equifax
     set tablas_version = p_version_tablas,
         tablas_hechas_el = now(),
         estructura = p_estructura,
         estructura_version = p_version_estructura,
         estructura_hecha_el = now()
   where id = p_consulta;

  return v_conteos;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.estandar_vigente()
 RETURNS SETOF public.estandares_de_institucion
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select * from estandares_de_institucion
  where vigente_desde <= (now() at time zone 'America/Guayaquil')::date
  order by vigente_desde desc
  limit 1;
$function$
;
CREATE OR REPLACE FUNCTION public.estandares_de_institucion_inalterable()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  raise exception 'Una versión del estándar no se modifica ni se borra: se agrega una versión nueva (155).';
end;
$function$
;
CREATE OR REPLACE FUNCTION public.fecha_ec(t timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$
  select (t at time zone 'America/Guayaquil')::date;
$function$
;
CREATE OR REPLACE FUNCTION public.ficha_de_la_api(p_ficha text, p_ip text)
 RETURNS TABLE(client_id text, sandbox boolean, alcances text[], cuenta_id uuid, ip_permitida boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select c.client_id, c.sandbox, array(select unnest(f.alcances) intersect select unnest(c.alcances)), c.cuenta_id, c.ip_permitida
    from api_fichas f
    cross join lateral cliente_de_la_api(f.client_id, p_ip) c
   where f.huella = p_ficha and f.vence_el > now();
$function$
;
CREATE OR REPLACE FUNCTION public.fuentes_de_peso_con_error(p_estado jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce((
    select array_agg(f order by f)
      from unnest(array[
        'trabajoHistoricosMecanizado', 'trabajoHistoricos', 'vehiculos', 'demandasOfendido',
        'inversiones', 'cumplimientoPatronal', 'bienesInmueble'
      ]) f
     where p_estado ->> f = 'error'
  ), '{}'::text[]);
$function$
;
CREATE OR REPLACE FUNCTION public.fuentes_obligatorias_sin_respuesta(p_estado jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.fuentes_que_no_se_van(p_client uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  v_ultima_en timestamptz;
  v_ultima    jsonb;
  v_anteriores timestamptz[];
  v_estados    jsonb[];
  v_fuente text;
  v_e      text;
  i        integer;
  v_salen  text[] := '{}';
begin
  select created_at, estado_por_fuente into v_ultima_en, v_ultima
    from client_profiles where client_id = p_client order by created_at desc limit 1;
  if not found then
    return v_salen;
  end if;
  select array_agg(created_at order by created_at desc), array_agg(estado_por_fuente order by created_at desc)
    into v_anteriores, v_estados
    from (select created_at, estado_por_fuente from client_profiles
           where client_id = p_client order by created_at desc offset 1 limit 9) t;
  foreach v_fuente in array fuentes_obligatorias_sin_respuesta(v_ultima) loop
    if v_ultima ->> v_fuente is distinct from 'faltante' then
      continue;
    end if;
    for i in 1 .. coalesce(cardinality(v_anteriores), 0) loop
      v_e := v_estados[i] ->> v_fuente;
      if v_e in ('ok', 'ok_vacio') then
        exit;
      end if;
      if v_e = 'faltante' and v_ultima_en - v_anteriores[i] >= interval '1 day' then
        v_salen := v_salen || v_fuente;
        exit;
      end if;
    end loop;
  end loop;
  return v_salen;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.grupo_de_antes(p_grupo jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  r jsonb;
  c record;
begin
  if p_grupo is null or jsonb_typeof(p_grupo -> 'camposSinDato') is distinct from 'object' then
    return p_grupo;
  end if;
  r := p_grupo - 'camposSinDato';
  -- Un campo con punto es de un objeto anidado del grupo («detalle.aportesPorMes»).
  for c in select key, value from jsonb_each(p_grupo -> 'camposSinDato') loop
    r := jsonb_set(r, string_to_array(c.key, '.'), c.value, true);
  end loop;
  return r;
end
$function$
;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, nombre_corto, entidad, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre_corto', split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data->>'entidad', ''),
    'analista'
  );
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.informar_decision(p_id uuid, p_decision text, p_decidida_el timestamp with time zone, p_motivo text, p_informada jsonb, p_clave text, p_huella text, p_actor uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.lab_calidad_de_la_carga(p_carga uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with ops as (
    select * from lab_operaciones where carga_id = p_carga
  ), otras as (
    select o.cedula, o.fecha_desembolso, o.monto
      from lab_operaciones o join lab_cargas c on c.id = o.carga_id
     where o.carga_id <> p_carga and c.estado <> 'anulada'
  )
  select jsonb_build_object(
    'operaciones', (select count(*) from ops),
    'personas', (select count(distinct cedula) from ops),
    'personas_con_varias', (select count(*) from (select cedula from ops group by cedula having count(*) > 1) x),
    -- La misma operación (persona, fecha y monto) ya cargada en otra carga viva.
    'repetidas_en_otras_cargas', (select count(*) from ops o where exists (select 1 from otras x where x.cedula = o.cedula and x.fecha_desembolso = o.fecha_desembolso and x.monto = o.monto)),
    'personas_en_otras_cargas', (select count(distinct o.cedula) from ops o where exists (select 1 from otras x where x.cedula = o.cedula)),
    'impago_antes_del_desembolso', (select count(*) from ops where fecha_primer_default < fecha_desembolso),
    'cayo_sin_fecha', (select count(*) from ops where fecha_primer_default is null
                         and (coalesce(dias_mora_max_12m, 0) >= 90 or coalesce(dias_mora_max_24m, 0) >= 90 or estado_operacion in ('castigada', 'judicial'))),
    'mora_24_menor_que_12', (select count(*) from ops where dias_mora_max_24m < dias_mora_max_12m),
    'sin_mora_registrada', (select count(*) from ops where dias_mora_max_12m is null and dias_mora_max_24m is null),
    'sin_cuota', (select count(*) from ops where cuota_mensual is null),
    'sin_canal', (select count(*) from ops where canal is null),
    'analisis_fallidos', (select count(*) from ops where analisis_fallido),
    'por_vinculo', (select coalesce(jsonb_object_agg(coalesce(vinculo, 'sin vincular'), n), '{}'::jsonb) from (select vinculo, count(*) as n from ops group by vinculo) x),
    'por_estado', (select coalesce(jsonb_object_agg(estado_operacion, n), '{}'::jsonb) from (select estado_operacion, count(*) as n from ops group by estado_operacion) x),
    'por_producto', (select coalesce(jsonb_object_agg(producto, n), '{}'::jsonb) from (select producto, count(*) as n from ops group by producto) x),
    'desembolsos', (select jsonb_build_object('desde', min(fecha_desembolso), 'hasta', max(fecha_desembolso)) from ops)
  );
$function$
;
CREATE OR REPLACE FUNCTION public.lab_candidata_historial()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.actualizada_en := now();
  if new.estado is distinct from old.estado then
    new.historial := old.historial || jsonb_build_object('de', old.estado, 'a', new.estado, 'cuando', now(), 'quien', auth.uid());
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_categorias_desde(p_version integer, p_sistema text, p_dias integer)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(categoria order by dias_desde), '{}')
    from lab_tablas_calificacion
   where version = p_version and sistema = p_sistema and dias_desde >= p_dias;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_cayo_en_el_anio(p_op jsonb, p_def public.lab_definiciones_default)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce((p_op ->> 'medidaEnT0')::boolean, true)
     and not coalesce((p_op ->> 'entidadRecienReportada')::boolean, false)
     and lab_operacion_en_default(p_op, p_def)
     and not lab_operacion_en_default(p_op, p_def, 'T0');
$function$
;
CREATE OR REPLACE FUNCTION public.lab_centro_de_datos(p_dias integer DEFAULT 120)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with ventana as (
    select (now() at time zone 'America/Guayaquil')::date as hoy,
           (now() at time zone 'America/Guayaquil')::date - p_dias + 1 as desde,
           coalesce((select max(dia) from consultas_por_dia), date '1900-01-01') as resumido
  ),
  -- Lo que la tarea de la noche todavía no resumió (normalmente, sólo hoy).
  vivos as (
    select (p.created_at at time zone 'America/Guayaquil')::date as dia, p.estado_por_fuente, p.created_at
      from client_profiles p, ventana v
     where p.created_at >= (greatest(v.resumido + 1, v.desde))::timestamp at time zone 'America/Guayaquil'
       and p.estado_por_fuente is not null
       and not exists (select 1 from clients c where c.id = p.client_id and c.es_sintetico)
  ),
  pares as (
    select d.dia, d.fuente, d.consultas, d.con_datos, d.vacias, d.errores, d.otras, d.ultima
      from consultas_por_dia_y_fuente d, ventana v
     where d.dia >= v.desde and d.dia <= v.resumido
    union all
    select p.dia, e.key, count(*),
           count(*) filter (where e.value #>> '{}' = 'ok'),
           count(*) filter (where e.value #>> '{}' = 'ok_vacio'),
           count(*) filter (where e.value #>> '{}' = 'error'),
           count(*) filter (where e.value #>> '{}' not in ('ok', 'ok_vacio', 'error')),
           max(p.created_at)
      from vivos p cross join lateral jsonb_each(p.estado_por_fuente) e
     group by 1, 2
  ),
  por_fuente as (
    select fuente, sum(consultas) as consultas, sum(con_datos) as con_datos, sum(vacias) as vacias,
           sum(errores) as errores, sum(otras) as otras,
           coalesce(sum(consultas) filter (where dia >= v.hoy - 6), 0) as recientes,
           coalesce(sum(con_datos + vacias) filter (where dia >= v.hoy - 6), 0) as recientes_contestaron,
           coalesce(sum(consultas) filter (where dia < v.hoy - 6 and dia >= v.hoy - 36), 0) as antes,
           coalesce(sum(con_datos + vacias) filter (where dia < v.hoy - 6 and dia >= v.hoy - 36), 0) as antes_contestaron,
           max(ultima) as ultima
      from pares, ventana v
     group by fuente
  ), por_semana as materialized (
    select fuente, date_trunc('week', dia::timestamp)::date as semana, sum(consultas) as n,
           sum(con_datos + vacias) as contestaron, sum(con_datos) as con_datos
      from pares group by 1, 2
  )
  select jsonb_build_object(
    'dias', p_dias,
    'perfiles', (select coalesce(sum(c.perfiles), 0) from consultas_por_dia c, ventana v where c.dia >= v.desde and c.dia <= v.resumido)
                + (select count(*) from vivos),
    'corte_iess', corte_iess_vigente(),
    'fuentes', coalesce((select jsonb_agg(jsonb_build_object(
        'fuente', f.fuente, 'consultas', f.consultas, 'con_datos', f.con_datos, 'vacias', f.vacias, 'errores', f.errores, 'otras', f.otras, 'ultima', f.ultima,
        'contesto_ultima_semana', case when f.recientes > 0 then round(f.recientes_contestaron::numeric / f.recientes, 4) end,
        'contesto_mes_anterior', case when f.antes > 0 then round(f.antes_contestaron::numeric / f.antes, 4) end,
        'consultas_ultima_semana', f.recientes,
        'semanas', (select jsonb_agg(jsonb_build_object('semana', s.semana, 'n', s.n, 'contestaron', s.contestaron, 'con_datos', s.con_datos) order by s.semana) from por_semana s where s.fuente = f.fuente))
        order by f.fuente) from por_fuente f), '[]'::jsonb)
  );
$function$
;
CREATE OR REPLACE FUNCTION public.lab_cerrar_carga(p_carga uuid, p_ventana_dias integer DEFAULT 90)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_carga   lab_cargas;
  v_errores jsonb;
  v_conc    jsonb;
begin
  select * into v_carga from lab_cargas where id = p_carga for update;
  if not found then raise exception 'No existe la carga %', p_carga; end if;
  if v_carga.estado = 'anulada' then raise exception 'La carga está anulada'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('operacion', numero_operacion, 'motivo', motivo) order by numero_operacion), '[]'::jsonb)
    into v_errores
  from (
    select numero_operacion, 'el desembolso es posterior a la fecha de corte del archivo' as motivo
      from lab_operaciones where carga_id = p_carga and fecha_desembolso > v_carga.fecha_corte
    union all
    select numero_operacion, 'tiene días de mora a 12 meses pero no cumplió 12 meses al corte'
      from lab_operaciones where carga_id = p_carga and dias_mora_max_12m is not null
       and fecha_desembolso + interval '12 months' > v_carga.fecha_corte
    union all
    select numero_operacion, 'tiene días de mora a 24 meses pero no cumplió 24 meses al corte'
      from lab_operaciones where carga_id = p_carga and dias_mora_max_24m is not null
       and fecha_desembolso + interval '24 months' > v_carga.fecha_corte
    union all
    -- Sólo una cartera sintética puede tener fecha de corte futura.
    select '(toda la carga)', 'la fecha de corte es futura y la carga no es sintética'
     where not v_carga.es_sintetica and v_carga.fecha_corte > fecha_ec(now())
  ) e;

  -- El vínculo. El límite es el fin del día del desembolso EN ECUADOR: correrlo
  -- cinco horas puede elegir un perfil que el analista no vio.
  with base as (
    select o.id, o.fecha_desembolso, c.id as client_id,
           ((o.fecha_desembolso + 1)::timestamp at time zone 'America/Guayaquil') as limite,
           ((o.fecha_desembolso - p_ventana_dias)::timestamp at time zone 'America/Guayaquil') as inicio
      from lab_operaciones o
      left join clients c on c.cedula = o.cedula
     where o.carga_id = p_carga
  ), elegido as (
    select b.*, a.id as analisis_id, a.client_profile_id as perfil_del_analisis,
           a.client_profile_vinculo, a.created_at as analisis_en,
           pv.id as perfil_ventana, pv.created_at as perfil_ventana_en,
           (select p.id from client_profiles p
             where p.client_id = b.client_id and a.id is not null and p.created_at <= a.created_at
             order by p.created_at desc limit 1) as perfil_antes_del_analisis,
           exists (select 1 from analysis_results f
                    where f.client_id = b.client_id and f.fallo is not null
                      and f.created_at < b.limite and f.created_at >= b.inicio) as hubo_fallido,
           exists (select 1 from client_profiles p
                    where p.client_id = b.client_id and p.created_at < b.inicio) as hay_anterior_viejo,
           exists (select 1 from client_profiles p
                    where p.client_id = b.client_id and p.created_at >= b.limite) as hay_posterior
      from base b
      left join lateral (
        select * from analysis_results a
         where a.client_id = b.client_id and a.fallo is null
           and a.created_at < b.limite and a.created_at >= b.inicio
         order by a.created_at desc limit 1
      ) a on true
      left join lateral (
        select p.id, p.created_at from client_profiles p
         where p.client_id = b.client_id and p.created_at < b.limite and p.created_at >= b.inicio
         order by p.created_at desc limit 1
      ) pv on true
  )
  update lab_operaciones o set
    client_id = e.client_id,
    analysis_result_id = e.analisis_id,
    client_profile_id = case
      when e.analisis_id is not null and e.client_profile_vinculo in ('exacto', 'inferido_anterior') then e.perfil_del_analisis
      when e.analisis_id is not null then e.perfil_antes_del_analisis
      else e.perfil_ventana end,
    vinculo = case
      when e.client_id is null then 'sin_consulta'
      when e.analisis_id is not null and e.client_profile_vinculo in ('exacto', 'inferido_anterior') then 'exacto'
      when e.analisis_id is not null then 'perfil_inferido'
      when e.perfil_ventana is not null then 'solo_perfil'
      when e.hay_anterior_viejo then 'fuera_de_ventana'
      when e.hay_posterior then 'consulta_posterior'
      else 'sin_consulta' end,
    analisis_fallido = (e.hubo_fallido and e.analisis_id is null),
    dias_consulta_desembolso = case
      when coalesce(e.analisis_en, e.perfil_ventana_en) is null then null
      else e.fecha_desembolso - fecha_ec(coalesce(e.analisis_en, e.perfil_ventana_en)) end
  from elegido e
  where o.id = e.id;

  -- Una persona con varias operaciones no pesa doble en las variables.
  update lab_operaciones o set primera_de_la_persona = (x.n = 1)
    from (select id, row_number() over (partition by cedula order by fecha_desembolso, numero_operacion) as n
            from lab_operaciones where carga_id = p_carga) x
   where o.id = x.id;

  select jsonb_build_object(
    'operaciones', count(*),
    'personas', count(distinct cedula),
    'exacto', count(*) filter (where vinculo = 'exacto'),
    'perfil_inferido', count(*) filter (where vinculo = 'perfil_inferido'),
    'solo_perfil', count(*) filter (where vinculo = 'solo_perfil'),
    'consulta_posterior', count(*) filter (where vinculo = 'consulta_posterior'),
    'fuera_de_ventana', count(*) filter (where vinculo = 'fuera_de_ventana'),
    'sin_consulta', count(*) filter (where vinculo = 'sin_consulta'),
    'analisis_fallido', count(*) filter (where analisis_fallido),
    'bloqueados', count(*) filter (where exists (
        select 1 from analysis_results a where a.id = o.analysis_result_id and a.veredicto_origen = 'control_bloqueo')),
    'inmaduras_12m', count(*) filter (where fecha_desembolso + interval '12 months' > v_carga.fecha_corte),
    'inmaduras_24m', count(*) filter (where fecha_desembolso + interval '24 months' > v_carga.fecha_corte),
    'ventana_dias', p_ventana_dias
  ) into v_conc
  from lab_operaciones o where carga_id = p_carga;

  update lab_cargas set
    conciliacion = v_conc,
    errores = v_errores,
    estado = case when jsonb_array_length(v_errores) > 0 then 'con_errores' else 'lista' end,
    cerrada_en = now()
  where id = p_carga;

  return v_conc || jsonb_build_object('errores', jsonb_array_length(v_errores));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_cobertura_de_la_estructura(p_corte uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with perfiles as (
    select p.id, p.structure_version, p.standard_profile
      from client_profiles p
     where p.id in (select s.client_profile_id from lab_corte_solicitudes cs join lab_solicitudes s on s.id = cs.solicitud_id where cs.corte_id = p_corte
                    union
                    select co.client_profile_id from lab_corte_operaciones co
                     where co.corte_id = p_corte and not exists (select 1 from lab_corte_solicitudes x where x.corte_id = p_corte))
  ), pares as (
    select p.structure_version, g.key as grupo, c.key as campo,
           (c.value is not null and jsonb_typeof(c.value) <> 'null'
            and not (jsonb_typeof(c.value) = 'array' and jsonb_array_length(c.value) = 0)
            and not (jsonb_typeof(c.value) = 'object' and c.value = '{}'::jsonb)) as con
      from perfiles p
      cross join lateral jsonb_each(p.standard_profile) g
      cross join lateral jsonb_each(case when jsonb_typeof(g.value) = 'object' then g.value else '{}'::jsonb end) c
  ), por_version as (
    select grupo, campo, structure_version, count(*) filter (where con) as con_valor from pares group by 1, 2, 3
  ), totales as (
    select structure_version, count(*) as n from perfiles group by 1
  ), configurados as (
    select f.grupo, f.campo, f.enabled,
           coalesce(sum(pv.con_valor), 0) as con_valor,
           jsonb_object_agg(pv.structure_version, round(pv.con_valor::numeric / t.n, 4)) filter (where pv.structure_version is not null) as por_version
      from standard_profile_field_config f
      left join por_version pv on pv.grupo = f.grupo and pv.campo = f.campo
      left join totales t on t.structure_version = pv.structure_version
     group by f.grupo, f.campo, f.enabled
  ), sin_configurar as (
    select pv.grupo, pv.campo, sum(pv.con_valor) as con_valor
      from por_version pv
     where not exists (select 1 from standard_profile_field_config f where f.grupo = pv.grupo and f.campo = pv.campo)
     group by pv.grupo, pv.campo
  )
  select jsonb_build_object(
    'perfiles', (select count(*) from perfiles),
    'versiones', (select jsonb_object_agg(structure_version, n) from totales),
    'campos', (select jsonb_agg(jsonb_build_object(
        'grupo', grupo, 'campo', campo, 'habilitado', enabled, 'con_valor', con_valor, 'por_version', coalesce(por_version, '{}'::jsonb))
        order by grupo, campo) from configurados),
    'sin_configurar', coalesce((select jsonb_agg(jsonb_build_object('grupo', grupo, 'campo', campo, 'con_valor', con_valor) order by grupo, campo) from sin_configurar), '[]'::jsonb)
  );
$function$
;
CREATE OR REPLACE FUNCTION public.lab_congelar_corte(p_nombre text, p_cargas uuid[], p_definicion uuid, p_ventana integer, p_filtros jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_id      uuid;
  v_tipos   boolean[];
  v_def     lab_definiciones_default;
begin
  if p_ventana not in (12, 24) then raise exception 'La ventana es de 12 o de 24 meses'; end if;
  if coalesce(array_length(p_cargas, 1), 0) = 0 then raise exception 'Falta elegir al menos una carga'; end if;
  if exists (select 1 from unnest(p_cargas) c where not exists (select 1 from lab_cargas k where k.id = c and k.estado = 'lista')) then
    raise exception 'Todas las cargas tienen que estar listas (vinculadas y sin errores)';
  end if;
  select array_agg(distinct es_sintetica) into v_tipos from lab_cargas where id = any(p_cargas);
  if array_length(v_tipos, 1) > 1 then raise exception 'No se mezclan cargas reales con sintéticas'; end if;
  select * into v_def from lab_definiciones_default where id = p_definicion;
  if not found then raise exception 'No existe esa definición de default'; end if;

  insert into lab_cortes (nombre, carga_ids, definicion_default_id, ventana_meses, filtros, es_sintetico, creado_por)
  values (p_nombre, p_cargas, p_definicion, p_ventana, coalesce(p_filtros, '{}'::jsonb), v_tipos[1], auth.uid())
  returning id into v_id;

  insert into lab_corte_operaciones (
    corte_id, operacion_id, carga_id, cedula, producto, monto, fecha_desembolso, incluida, motivo_exclusion, malo,
    fuente_puntaje, puntaje, recomendacion, marco_version, structure_version, veredicto_origen,
    primera_de_la_persona, client_profile_id, analysis_result_id, variables, observacion
  )
  select v_id, o.id, o.carga_id, o.cedula, o.producto, o.monto, o.fecha_desembolso,
         m.motivo is null, m.motivo,
         case when m.motivo is null then imp.impago end,
         f.fuente,
         case f.fuente when 'analisis' then a.crediscope_score when 'sintetico' then (o.sintetico ->> 'puntaje')::integer end,
         case f.fuente
           when 'analisis' then case a.recomendacion when 'observar' then 'revisar' else a.recomendacion end
           when 'sintetico' then o.sintetico ->> 'recomendacion' end,
         case f.fuente when 'analisis' then a.rules_version end,
         coalesce(rc.structure_version, p.structure_version),
         case f.fuente when 'analisis' then a.veredicto_origen end,
         o.primera_de_la_persona, o.client_profile_id, o.analysis_result_id,
         case when coalesce(rc.perfil_t0, p.standard_profile) is null then null else
           (select jsonb_object_agg(cv.id, coalesce(rc.perfil_t0, p.standard_profile) #> cv.ruta) from lab_catalogo_variables cv where cv.activa) end,
         -- Observación: el primer año, aunque la ventana del corte sea de 24.
         case when m.motivo is null and v_def.dias_observacion is not null then
           imp.impago
           or coalesce(o.dias_mora_max_12m >= v_def.dias_observacion, false)
           or coalesce(o.peor_calificacion_12m = any(v_def.calificaciones_observacion), false) end
    from lab_operaciones o
    join lab_cargas k on k.id = o.carga_id
    left join analysis_results a on a.id = o.analysis_result_id
    left join client_profiles p on p.id = o.client_profile_id
    left join lab_solicitudes s on s.operacion_id = o.id
    left join lab_reconsultas rc on rc.solicitud_id = s.id and rc.procesada_en is not null
    cross join lateral (select
      case when p_ventana = 12 then o.dias_mora_max_12m else o.dias_mora_max_24m end as dias,
      case when p_ventana = 12 then o.peor_calificacion_12m else o.peor_calificacion_24m end as calificacion,
      (o.fecha_primer_default is null or o.fecha_primer_default <= o.fecha_desembolso + make_interval(months => p_ventana)) as dentro
    ) x
    cross join lateral (select (
      coalesce(x.dias > v_def.dias_mora_mas_de, false)
      or coalesce(x.calificacion = any(v_def.calificaciones_impago), false)
      -- El estado de la operación cuenta si el impago cayó dentro de la
      -- ventana (o no se sabe cuándo cayó).
      or (x.dentro and ((v_def.cuenta_castigo and o.estado_operacion = 'castigada')
                     or (v_def.cuenta_reestructuracion and o.estado_operacion = 'reestructurada')
                     or (v_def.cuenta_judicial and o.estado_operacion = 'judicial')))
    ) as impago) imp
    cross join lateral (select
      case when k.es_sintetica and o.sintetico ? 'puntaje' then 'sintetico'
           when a.id is not null and a.fallo is null then 'analisis' end as fuente
    ) f
    cross join lateral (select case
      when o.vinculo = 'consulta_posterior' then 'consulta posterior al desembolso (fuga)'
      when o.vinculo = 'fuera_de_ventana' then 'consulta más vieja que la ventana'
      when o.vinculo = 'sin_consulta' then 'nunca se consultó'
      when o.fecha_desembolso + make_interval(months => p_ventana) > k.fecha_corte then 'inmadura'
      when (case when p_ventana = 12 then o.dias_mora_max_12m else o.dias_mora_max_24m end) is null
       and (case when p_ventana = 12 then o.peor_calificacion_12m else o.peor_calificacion_24m end) is null
       and o.estado_operacion not in ('castigada', 'reestructurada', 'judicial') then 'sin dato de mora en la ventana'
      when p_filtros ? 'productos' and not (o.producto = any(array(select jsonb_array_elements_text(p_filtros -> 'productos')))) then 'filtro: producto'
      when p_filtros ? 'desde' and o.fecha_desembolso < (p_filtros ->> 'desde')::date then 'filtro: fecha'
      when p_filtros ? 'hasta' and o.fecha_desembolso > (p_filtros ->> 'hasta')::date then 'filtro: fecha'
      when p_filtros ? 'marcos' and f.fuente = 'analisis'
       and not (a.rules_version = any(array(select jsonb_array_elements_text(p_filtros -> 'marcos')))) then 'filtro: versión del marco'
    end as motivo) m
   where o.carga_id = any(p_cargas);

  update lab_cortes set resumen = (
    select jsonb_build_object(
      'operaciones', count(*),
      'incluidas', count(*) filter (where incluida),
      'malos', count(*) filter (where incluida and malo),
      'en_observacion', count(*) filter (where incluida and observacion and not malo),
      'con_puntaje', count(*) filter (where incluida and puntaje is not null),
      'excluidas', coalesce((select jsonb_object_agg(motivo_exclusion, n) from (
          select motivo_exclusion, count(*) as n from lab_corte_operaciones
           where corte_id = v_id and not incluida group by motivo_exclusion) e), '{}'::jsonb))
    from lab_corte_operaciones where corte_id = v_id)
  where id = v_id;

  if exists (select 1 from lab_solicitudes where carga_id = any(p_cargas)) then
    perform lab_congelar_solicitudes(v_id);
  end if;
  return v_id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_congelar_solicitudes(p_corte uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_def   lab_definiciones_default;
  v_res   jsonb;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;
  if exists (select 1 from lab_corte_solicitudes where corte_id = p_corte) then raise exception 'El corte ya tiene sus solicitudes congeladas'; end if;
  select * into v_def from lab_definiciones_default where id = v_corte.definicion_default_id;

  insert into lab_corte_solicitudes (
    corte_id, solicitud_id, carga_id, cedula, desembolsada, recomendacion, puntaje, fuente_puntaje, incluida, motivo_exclusion,
    malo, origen_resultado, donde, recibio_credito_de_otro, fecha_default, cuota_mensual, variables,
    observacion, observable_buro, motivo_buro, malo_buro, observacion_buro, fuentes_no_medidas
  )
  select p_corte, s.id, s.carga_id, s.cedula, s.desembolsada, s.recomendacion, s.puntaje, s.fuente_puntaje,
         m.motivo is null, m.motivo,
         case when m.motivo is not null then null when s.desembolsada then co.malo else b.malo_otros end,
         case when s.desembolsada then 'archivo' else 'buro' end,
         case when m.motivo is not null then null
              when s.desembolsada then case when co.malo then array['credito_institucion'] end
              else b.donde end,
         (rc.resultado ->> 'recibio_credito_de_otro')::boolean,
         case when s.desembolsada and co.malo then o.fecha_primer_default end,
         o.cuota_mensual,
         case when coalesce(rc.perfil_t0, p.standard_profile) is null then null else
           (select jsonb_object_agg(cv.id, coalesce(rc.perfil_t0, p.standard_profile) #> cv.ruta) from lab_catalogo_variables cv where cv.activa) end,
         case when m.motivo is not null or v_def.dias_observacion is null then null
              when s.desembolsada then co.observacion
              else b.malo_otros or b.observacion_otros end,
         mb.motivo is null,
         mb.motivo,
         -- El crédito de la institución, si el buró no lo trae, se lee del
         -- archivo: sin eso, un desembolsado que sólo cayó con nosotros
         -- pasaría por bueno.
         case when mb.motivo is null then
           b.malo_otros or (s.desembolsada and coalesce(b.malo_institucion, co.malo, false)) end,
         case when mb.motivo is null and v_def.dias_observacion is not null then
           b.malo_otros or b.observacion_otros
           or (s.desembolsada and coalesce(b.malo_institucion or b.observacion_institucion, co.observacion, co.malo, false)) end,
         nm.no_medidas
    from lab_solicitudes s
    left join lab_reconsultas rc on rc.solicitud_id = s.id
    left join lab_operaciones o on o.id = s.operacion_id
    left join lab_corte_operaciones co on co.corte_id = p_corte and co.operacion_id = s.operacion_id
    left join client_profiles p on p.id = s.client_profile_id
    cross join lateral (select
      case when rc.resultado -> 'disponibilidad' is null then null
           else array(select jsonb_array_elements_text(rc.resultado -> 'disponibilidad' -> 'noContestaron')) end as no_medidas,
      -- Las reconsultas procesadas antes de la 110 no dicen qué fuentes
      -- contestaron: se toman como medidas, igual que entonces.
      coalesce((rc.resultado -> 'disponibilidad' ->> 'buroMedido')::boolean, true) as buro_medido
    ) nm
    cross join lateral (
      select
        coalesce(bool_or(lab_cayo_en_el_anio(op, v_def)) filter (where not coalesce((op ->> 'deLaInstitucion')::boolean, false)), false) as malo_otros,
        coalesce(bool_or(lab_observacion_en_el_anio(op, v_def)) filter (where not coalesce((op ->> 'deLaInstitucion')::boolean, false)), false) as observacion_otros,
        bool_or(lab_cayo_en_el_anio(op, v_def)) filter (where coalesce((op ->> 'deLaInstitucion')::boolean, false)) as malo_institucion,
        bool_or(lab_observacion_en_el_anio(op, v_def)) filter (where coalesce((op ->> 'deLaInstitucion')::boolean, false)) as observacion_institucion,
        nullif(array_remove(array[
          case when bool_or(lab_cayo_en_el_anio(op, v_def)) filter (where coalesce((op ->> 'nueva')::boolean, false) and not coalesce((op ->> 'deLaInstitucion')::boolean, false)) then 'credito_nuevo' end,
          case when bool_or(lab_cayo_en_el_anio(op, v_def)) filter (where not coalesce((op ->> 'nueva')::boolean, false)) then 'credito_previo' end
        ], null), '{}') as donde
      from jsonb_array_elements(
        -- Antes de la 110 el procesamiento guardaba sólo los créditos nuevos y
        -- los deterioros; desde la 110, cada operación con su estado en t0.
        case when rc.resultado -> 'buro' ? 'operaciones' then rc.resultado -> 'buro' -> 'operaciones'
             else coalesce((select jsonb_agg(c || jsonb_build_object('nueva', true)) from jsonb_array_elements(rc.resultado -> 'buro' -> 'creditosNuevos') c), '[]'::jsonb)
               || coalesce((select jsonb_agg(d || jsonb_build_object('nueva', false)) from jsonb_array_elements(rc.resultado -> 'buro' -> 'deterioros') d), '[]'::jsonb)
        end) op
    ) b
    cross join lateral (select case
      when rc.id is null then 'sin reconsulta'
      when rc.procesada_en is null then 'reconsulta sin procesar'
      when s.desembolsada and co.operacion_id is null then 'la operación no está en el corte'
      when s.desembolsada and not co.incluida then 'operación excluida: ' || co.motivo_exclusion
      when not s.desembolsada and not nm.buro_medido then 'el buró no contestó en t0 o en t1'
      -- Sin crédito con nadie no hay nada que observar: ni pagó ni cayó.
      when not s.desembolsada and not coalesce((rc.resultado ->> 'recibio_credito_de_otro')::boolean, false)
           and jsonb_array_length(coalesce(rc.resultado -> 'entidades_t0', '[]')) = 0 then 'sin crédito con nadie: no se puede observar'
    end as motivo) m
    cross join lateral (select case
      when rc.id is null then 'sin reconsulta'
      when rc.procesada_en is null then 'reconsulta sin procesar'
      when not nm.buro_medido then 'el buró no contestó en t0 o en t1'
      when s.desembolsada and b.malo_institucion is null and co.malo is null then 'el crédito de la institución no se ve: ni en el buró ni en el corte'
      when not s.desembolsada and not coalesce((rc.resultado ->> 'recibio_credito_de_otro')::boolean, false)
           and jsonb_array_length(coalesce(rc.resultado -> 'entidades_t0', '[]')) = 0 then 'sin crédito con nadie: no se puede observar'
    end as motivo) mb
   where s.carga_id = any(v_corte.carga_ids);

  select jsonb_build_object(
    'solicitudes', count(*),
    'desembolsadas', count(*) filter (where desembolsada),
    'incluidas', count(*) filter (where incluida),
    'malos', count(*) filter (where incluida and malo),
    'en_observacion', count(*) filter (where incluida and observacion and not malo),
    'observables_buro', count(*) filter (where observable_buro),
    'malos_buro', count(*) filter (where observable_buro and malo_buro),
    'buro_sin_contestar', count(*) filter (where motivo_buro = 'el buró no contestó en t0 o en t1'),
    'excluidas', coalesce((select jsonb_object_agg(motivo_exclusion, n) from (
        select motivo_exclusion, count(*) as n from lab_corte_solicitudes
         where corte_id = p_corte and not incluida group by motivo_exclusion) e), '{}'::jsonb))
    into v_res
    from lab_corte_solicitudes where corte_id = p_corte;
  update lab_cortes set resumen = coalesce(resumen, '{}'::jsonb) || jsonb_build_object('solicitudes', v_res) where id = p_corte;
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_contar_calificacion(p_corte uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_res   jsonb;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;
  if not v_corte.es_sintetico then raise exception 'Sólo un corte sintético tiene una verdad contra la que calificarse'; end if;
  if not exists (select 1 from lab_simulacion_verdad v where v.carga_id = any(v_corte.carga_ids)) then raise exception 'La carga no tiene verdad plantada'; end if;

  with sol as (
    select cs.*, v.malo as malo_plantado, v.eventos as plantados, v.eventos_reconsulta_real as reales, v.motivos as motivos_plantados,
           v.se_puso_al_dia, rc.id as reconsulta_id
      from lab_corte_solicitudes cs
      join lab_simulacion_verdad v on v.solicitud_id = cs.solicitud_id
      join lab_reconsultas rc on rc.solicitud_id = cs.solicitud_id
     where cs.corte_id = p_corte
  ), plantado as (
    select distinct s.solicitud_id, e ->> 'tipo' as tipo from sol s, jsonb_array_elements(s.plantados) e
  ), real_semana as (
    select distinct s.solicitud_id, e ->> 'tipo' as tipo from sol s, jsonb_array_elements(coalesce(s.reales, '[]')) e
  ), detectado as (
    select distinct s.solicitud_id, e.tipo from sol s join lab_eventos e on e.reconsulta_id = s.reconsulta_id
     where e.tipo <> 'credito_institucion'
  ), tipos as (
    select tipo from plantado union select tipo from detectado
  ), eventos as (
    select t.tipo,
           (select count(*) from plantado p where p.tipo = t.tipo) as plantados,
           (select count(*) from detectado d where d.tipo = t.tipo) as detectados,
           (select count(*) from plantado p join detectado d using (solicitud_id, tipo) where p.tipo = t.tipo) as encontrados,
           (select count(*) from detectado d where d.tipo = t.tipo
             and not exists (select 1 from plantado p where p.solicitud_id = d.solicitud_id and p.tipo = d.tipo)
             and exists (select 1 from real_semana r where r.solicitud_id = d.solicitud_id and r.tipo = d.tipo)) as reales_de_la_semana,
           (select count(*) from detectado d where d.tipo = t.tipo
             and not exists (select 1 from plantado p where p.solicitud_id = d.solicitud_id and p.tipo = d.tipo)
             and not exists (select 1 from real_semana r where r.solicitud_id = d.solicitud_id and r.tipo = d.tipo)) as inventados
      from tipos t
  ), sin_credito as (
    select * from sol where not desembolsada
  ), motivos as (
    -- ¿El motivo principal plantado aparece entre los eventos detectados? Sólo
    -- los que son eventos (los de t0 no se detectan: se ven en las variables).
    select s.solicitud_id, s.motivos_plantados -> 0 ->> 'motivo' as principal,
           exists (select 1 from detectado d where d.solicitud_id = s.solicitud_id and d.tipo = s.motivos_plantados -> 0 ->> 'motivo') as detectado
      from sol s
     where s.malo_plantado and s.incluida and s.malo
       and s.motivos_plantados -> 0 ->> 'motivo' in ('perdida_trabajo', 'cierre_negocio', 'pension_alimenticia', 'demanda_civil', 'proceso_fiscalia', 'credito_otra_institucion')
  ), variables as (
    select resultado from lab_resultados where corte_id = p_corte and tipo = 'variables'
     order by (metodologia ->> 'poblacion' = 'solicitudes') desc nulls last, created_at desc limit 1
  ), crudo as (
    select resultado from lab_resultados where corte_id = p_corte and tipo = 'crudo' order by created_at desc limit 1
  ), regla_crudo as (
    select c.regla_plantada -> 'capas' -> 'dato_solo_crudo' as r
      from lab_cargas c
     where c.id = any(v_corte.carga_ids) and c.regla_plantada -> 'capas' -> 'dato_solo_crudo' ? 'ruta'
     limit 1
  ), hallazgos as (
    select h, o from crudo, jsonb_array_elements(crudo.resultado -> 'hallazgos') with ordinality as t(h, o)
  ), no_vistos as (
    -- Lo que la pantalla del explorador pone primero: significativo, el
    -- modelo no lo tenía y la estructura no lo lee.
    select h, row_number() over (order by o) as puesto from hallazgos
     where (h ->> 'significativa')::boolean and h ->> 'el_modelo' = 'no_lo_tenia' and not (h ->> 'nombrado')::boolean
  ), crudo_plantado as (
    select hl.h, hl.o, (select nv.puesto from no_vistos nv where nv.h = hl.h) as puesto_no_visto
      from hallazgos hl, regla_crudo rc
     where hl.h ->> 'ruta' = rc.r ->> 'ruta'
       and hl.h ->> 'derivacion' in (select jsonb_array_elements_text(rc.r -> 'derivaciones'))
     order by (select nv.puesto from no_vistos nv where nv.h = hl.h) nulls last, hl.o
     limit 1
  )
  select jsonb_build_object(
    'eventos', (select jsonb_agg(to_jsonb(e) order by e.plantados desc) from eventos e),
    'coherencia_del_credito_de_la_institucion', jsonb_build_object(
      'desembolsados', (select count(*) from sol where desembolsada),
      'visto_en_el_buro', (select count(*) from sol s where desembolsada and exists (select 1 from lab_eventos e where e.reconsulta_id = s.reconsulta_id and e.tipo = 'credito_institucion'))),
    'resultado_sin_credito', jsonb_build_object(
      'solicitudes', (select count(*) from sin_credito),
      'malos_plantados', (select count(*) from sin_credito where malo_plantado),
      'observados', (select count(*) from sin_credito where incluida),
      'malo_plantado_y_visto', (select count(*) from sin_credito where incluida and malo and malo_plantado),
      'malo_plantado_no_visto_observado', (select count(*) from sin_credito where incluida and not malo and malo_plantado),
      'malo_plantado_sin_observar', (select count(*) from sin_credito where not incluida and malo_plantado),
      'se_puso_al_dia_y_escapo', (select count(*) from sin_credito where malo_plantado and se_puso_al_dia and not coalesce(malo, false)),
      'visto_malo_sin_plantar', (select count(*) from sin_credito where incluida and malo and not malo_plantado)),
    'motivo_principal_plantado_detectado', jsonb_build_object(
      'malos_con_motivo_de_evento', (select count(*) from motivos), 'detectado', (select count(*) from motivos where detectado),
      'por_motivo', (select jsonb_object_agg(principal, jsonb_build_array(d, n)) from (select principal, count(*) filter (where detectado) as d, count(*) as n from motivos group by 1) x)),
    -- Los pares para el AUC contra el impago PLANTADO: con los desembolsados
    -- (lo que vería una prueba real) y con todos (lo que sólo se puede saber
    -- en una simulación). Sin los bloqueados, como todo AUC.
    'puntajes_contra_lo_plantado', jsonb_build_object(
      'desembolsados', coalesce((select jsonb_agg(jsonb_build_array(puntaje, malo_plantado)) from sol
                                  where desembolsada and puntaje is not null and recomendacion is distinct from 'bloqueado'), '[]'::jsonb),
      'todos', coalesce((select jsonb_agg(jsonb_build_array(puntaje, malo_plantado)) from sol
                          where puntaje is not null and recomendacion is distinct from 'bloqueado'), '[]'::jsonb)),
    'variables', (select jsonb_build_object(
        'calculadas', true,
        'puestos', (select jsonb_object_agg(v ->> 'variable', jsonb_build_object('puesto', o, 'iv', v -> 'iv', 'llega_al_modelo', v -> 'llega_al_modelo'))
                      from jsonb_array_elements(resultado -> 'variables') with ordinality as t(v, o)
                     where v ->> 'variable' in ('meses_con_aporte_24', 'peor_calificacion', 'deuda_en_atraso', 'demandas_de_cobro', 'continuidad_laboral_meses')))
        from variables),
    'dato_solo_crudo', case
      when not exists (select 1 from crudo) then jsonb_build_object('calculado', false)
      else jsonb_build_object(
        'calculado', true,
        'campo', (select r ->> 'campo' from regla_crudo),
        'ruta', (select r ->> 'ruta' from regla_crudo),
        'hallazgos', (select count(*) from hallazgos),
        'no_vistos', (select count(*) from no_vistos),
        'encontrado', coalesce((select (h ->> 'significativa')::boolean from crudo_plantado), false),
        'puesto', (select o from crudo_plantado),
        'puesto_entre_no_vistos', (select puesto_no_visto from crudo_plantado),
        'derivacion', (select h ->> 'derivacion' from crudo_plantado),
        'con', (select h -> 'con' from crudo_plantado),
        'tasa_con', (select h -> 'tasa_con' from crudo_plantado),
        'tasa_sin', (select h -> 'tasa_sin' from crudo_plantado),
        'iv', (select h -> 'iv' from crudo_plantado),
        'el_modelo', (select h ->> 'el_modelo' from crudo_plantado),
        'parte_no_explicada', (select h -> 'parte_no_explicada' from crudo_plantado),
        'nombrado', (select h -> 'nombrado' from crudo_plantado))
      end,
    'n', (select count(*) from sol),
    'n_malos_plantados', (select count(*) from sol where malo_plantado),
    'advertencias', to_jsonb(array[
      'Califica al Laboratorio, no al motor: la verdad es la que plantamos.',
      'Los eventos reales de la semana entre la consulta de septiembre y la reconsulta se cuentan aparte: no son inventos del detector.'])
  ) into v_res;
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_contar_cuadrantes(p_corte uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_res   jsonb;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;
  if not exists (select 1 from lab_corte_solicitudes where corte_id = p_corte) then
    raise exception 'El corte no tiene solicitudes: los cuadrantes necesitan una carga con solicitudes y reconsultas';
  end if;

  with base as (
    select *, coalesce(recomendacion, 'sin recomendación') as rec from lab_corte_solicitudes where corte_id = p_corte
  ), cuad as (
    select rec, desembolsada, count(*) as solicitudes,
           count(*) filter (where incluida) as observadas,
           count(*) filter (where incluida and malo) as malos,
           count(*) filter (where recibio_credito_de_otro) as con_credito_de_otro,
           count(*) filter (where incluida and malo and 'credito_nuevo' = any(donde)) as malos_en_credito_nuevo,
           count(*) filter (where incluida and malo and 'credito_previo' = any(donde)) as malos_en_credito_previo
      from base group by rec, desembolsada
  )
  select jsonb_build_object(
    'es_sintetico', v_corte.es_sintetico,
    'n', (select count(*) from base),
    'n_malos', (select count(*) from base where incluida and malo),
    'cuadrantes', (select jsonb_agg(jsonb_build_object(
        'recomendacion', rec, 'desembolsada', desembolsada, 'solicitudes', solicitudes, 'observadas', observadas, 'malos', malos,
        'tasa', case when observadas > 0 then round(malos::numeric / observadas, 4) end,
        'con_credito_de_otro', con_credito_de_otro, 'malos_en_credito_nuevo', malos_en_credito_nuevo, 'malos_en_credito_previo', malos_en_credito_previo)
        order by array_position(array['aprobar', 'revisar', 'negar', 'bloqueado', 'sin recomendación'], rec), desembolsada desc) from cuad),
    -- Aprobado por el motor = aprobar o revisar (decisión del negocio).
    'aprobados_que_cayeron', (select count(*) from base where desembolsada and incluida and malo and rec in ('aprobar', 'revisar')),
    'negados_desembolsados', (select count(*) from base where desembolsada and rec = 'negar'),
    'negados_desembolsados_que_cayeron', (select count(*) from base where desembolsada and incluida and malo and rec = 'negar'),
    'negados_sin_credito', (select count(*) from base where not desembolsada and rec = 'negar'),
    'negados_con_credito_de_otro', (select count(*) from base where not desembolsada and rec = 'negar' and recibio_credito_de_otro),
    'negados_que_cayeron_con_otro', (select count(*) from base where not desembolsada and rec = 'negar' and incluida and malo),
    'negados_que_pagaron_con_otro', (select count(*) from base where not desembolsada and rec = 'negar' and incluida and not malo and recibio_credito_de_otro),
    'negados_sin_observar', (select count(*) from base where not desembolsada and rec = 'negar' and not incluida),
    'advertencias', to_jsonb(array_remove(array[
        'Sin el crédito de la institución, la caída se ve en el buró: en un crédito de otro (que no es el nuestro: otro monto, otro plazo, otra evaluación) o en uno que ya tenía. Es evidencia, no el resultado que habría tenido nuestro crédito.',
        'Sólo se puede observar a quien tuvo crédito con alguien: el resto no cuenta ni como bueno ni como malo.',
        'El buró de bancos es una foto: quien cayó y se puso al día antes de la reconsulta no se ve.',
        case when (select count(*) from base where incluida and malo) < 30 then 'Menos de 30 malos: las tasas son orientativas.' end,
        case when v_corte.es_sintetico then 'Corte sintético: el resultado y el puntaje son inventados. No es desempeño del motor.' end
      ], null))
  ) into v_res;
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_contar_matriz(p_corte uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_res   jsonb;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;

  with base as (
    -- El negado por bloqueo es una negación por política: cuenta como
    -- marcado malo, en su propia columna.
    select co.malo, co.observacion, co.puntaje, co.variables,
           case when co.veredicto_origen = 'control_bloqueo' then 'bloqueado' else co.recomendacion end as rec
      from lab_corte_operaciones co
     where co.corte_id = p_corte and co.incluida and co.recomendacion is not null and co.malo is not null
  ), celdas as (
    select rec, count(*) filter (where malo) as cayeron, count(*) filter (where not malo) as pagaron,
           count(*) filter (where not malo and observacion) as en_observacion
      from base group by rec
  ), lecturas as (
    select * from (values
      ('negar', 'El motor dice impago cuando manda negar; aprobar y revisar son "no impago"', array['negar', 'bloqueado'])
    ) v(clave, texto, marcados)
  ), conteos as (
    select l.clave, l.texto,
           count(*) filter (where b.rec = any(l.marcados) and b.malo) as vp,
           count(*) filter (where b.rec = any(l.marcados) and not b.malo) as fp,
           count(*) filter (where not b.rec = any(l.marcados) and b.malo) as fn,
           count(*) filter (where not b.rec = any(l.marcados) and not b.malo) as vn
      from lecturas l cross join base b group by l.clave, l.texto
  ), medidas as (
    select clave, texto, vp, fp, fn, vn,
           round((vp + vn)::numeric / nullif(vp + fp + fn + vn, 0), 4) as exactitud,
           round(vp::numeric / nullif(vp + fp, 0), 4) as precision,
           round(vp::numeric / nullif(vp + fn, 0), 4) as sensibilidad,
           round(vn::numeric / nullif(vn + fp, 0), 4) as especificidad,
           round((fn + vn)::numeric / nullif(vp + fp + fn + vn, 0), 4) as tasa_aprobacion,
           round(fn::numeric / nullif(fn + vn, 0), 4) as tasa_default_aprobados
      from conteos
  ), por_decision as (
    select rec, count(*) as n, count(*) filter (where malo) as malos,
           count(*) filter (where not malo and observacion) as en_observacion,
           percentile_cont(0.5) within group (order by puntaje) filter (where malo) as puntaje_malos,
           percentile_cont(0.5) within group (order by puntaje) filter (where not malo) as puntaje_buenos,
           count(*) filter (where variables ->> 'estado_ingreso' is distinct from 'confirmada') as ingreso_sin_confirmar,
           count(*) filter (where malo and variables ->> 'estado_ingreso' is distinct from 'confirmada') as malos_ingreso_sin_confirmar
      from base group by rec
  ), negados_sin_credito as (
    select count(*) as n, count(*) filter (where incluida) as observados,
           count(*) filter (where incluida and malo) as cayeron_con_otro
      from lab_corte_solicitudes where corte_id = p_corte and not desembolsada and recomendacion = 'negar'
  )
  select jsonb_build_object(
    'es_sintetico', v_corte.es_sintetico,
    'n', (select count(*) from base),
    'n_malos', (select count(*) from base where malo),
    'n_observacion', (select count(*) from base where not malo and observacion),
    'matriz', (select jsonb_agg(jsonb_build_object('recomendacion', rec, 'cayeron', cayeron, 'pagaron', pagaron, 'en_observacion', en_observacion)
        order by array_position(array['aprobar', 'revisar', 'negar', 'bloqueado'], rec)) from celdas),
    'medidas', (select jsonb_agg(jsonb_build_object(
        'lectura', clave, 'texto', texto, 'cayo_y_lo_marco', vp, 'pago_y_lo_marco', fp, 'cayo_y_no_lo_marco', fn, 'pago_y_no_lo_marco', vn,
        'exactitud', exactitud, 'precision', precision, 'sensibilidad', sensibilidad, 'especificidad', especificidad,
        'f1', case when precision + sensibilidad > 0 then round(2 * precision * sensibilidad / (precision + sensibilidad), 4) end,
        'tasa_aprobacion', tasa_aprobacion, 'tasa_default_aprobados', tasa_default_aprobados) order by clave) from medidas),
    'por_decision', (select jsonb_agg(jsonb_build_object(
        'recomendacion', rec, 'n', n, 'malos', malos, 'tasa', round(malos::numeric / n, 4),
        'en_observacion', en_observacion,
        'puntaje_mediano_malos', round(puntaje_malos::numeric), 'puntaje_mediano_buenos', round(puntaje_buenos::numeric),
        'ingreso_sin_confirmar', ingreso_sin_confirmar, 'malos_ingreso_sin_confirmar', malos_ingreso_sin_confirmar)
        order by array_position(array['aprobar', 'revisar', 'negar', 'bloqueado'], rec)) from por_decision),
    'negados_sin_credito', case when exists (select 1 from lab_corte_solicitudes where corte_id = p_corte)
        then (select to_jsonb(x) from negados_sin_credito x) end,
    'advertencias', to_jsonb(array_remove(array[
        'Con pocos malos, la exactitud engaña: decir que todos pagan acierta casi siempre. Mirar primero el AUC y la sensibilidad.',
        'Revisar cuenta como "no impago" (decisión del negocio del 2026-10-06): un revisar que cayó es un error del modelo.',
        'La institución casi no desembolsa a los negados: la columna "impago" de lo desembolsado queda casi vacía. La otra mitad la dan los negados sin crédito, por el buró ("Con y sin crédito").',
        case when (select count(*) from base where malo) < 30 then 'Menos de 30 malos: las medidas son orientativas.' end,
        case when v_corte.es_sintetico then 'Corte sintético: el resultado y el puntaje son inventados. No es desempeño del motor.' end
      ], null))
  ) into v_res;
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_contar_motivos(p_corte uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_res   jsonb;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;
  if not exists (select 1 from lab_corte_solicitudes where corte_id = p_corte) then raise exception 'El corte no tiene solicitudes'; end if;

  with base as (
    select cs.* from lab_corte_solicitudes cs
      join lab_reconsultas rc on rc.solicitud_id = cs.solicitud_id
     where cs.corte_id = p_corte and cs.incluida
  ), clasif as (
    select * from lab_motivos_de_cada_malo(p_corte)
  ), golpes as (
    select e.tipo, b.solicitud_id, b.malo, b.puntaje, b.variables
      from (select distinct solicitud_id, tipo from lab_eventos_del_corte(p_corte) where clase in ('causa_externa', 'causa_interna')) e
      join base b using (solicitud_id)
  ), por_evento as (
    select tipo, count(*) as con_evento, count(*) filter (where malo) as malos,
           round(avg(puntaje) filter (where malo)) as puntaje_malos, round(avg(puntaje) filter (where not malo)) as puntaje_buenos,
           round(avg((variables ->> 'continuidad_laboral_meses')::numeric) filter (where malo), 1) as continuidad_malos,
           round(avg((variables ->> 'continuidad_laboral_meses')::numeric) filter (where not malo), 1) as continuidad_buenos,
           round(avg((variables ->> 'meses_con_aporte_24')::numeric) filter (where malo), 1) as aporte24_malos,
           round(avg((variables ->> 'meses_con_aporte_24')::numeric) filter (where not malo), 1) as aporte24_buenos,
           round(avg(case when (variables ->> 'deuda_en_atraso')::numeric > 0 then 1.0 else 0 end) filter (where malo), 3) as con_atraso_malos,
           round(avg(case when (variables ->> 'deuda_en_atraso')::numeric > 0 then 1.0 else 0 end) filter (where not malo), 3) as con_atraso_buenos
      from golpes group by tipo
  )
  select jsonb_build_object(
    'es_sintetico', v_corte.es_sintetico,
    'n', (select count(*) from base),
    'n_malos', (select count(*) from clasif),
    'tasa_general', (select round(count(*) filter (where malo)::numeric / nullif(count(*), 0), 4) from base),
    'por_motivo_principal', (select jsonb_agg(jsonb_build_object('motivo', principal, 'malos', n, 'con_credito', con) order by n desc)
        from (select principal, count(*) as n, count(*) filter (where desembolsada) as con from clasif group by principal) x),
    'motivos_presentes', (select jsonb_agg(jsonb_build_object('motivo', motivo, 'malos', n) order by n desc)
        from (select unnest(motivos) as motivo, count(*) as n from clasif group by 1) x),
    'se_podia_ver', (select jsonb_object_agg(se_podia_ver, n) from (select se_podia_ver, count(*) as n from clasif group by 1) x),
    'empezo_afuera', (select count(*) from clasif where empezo_afuera),
    'por_evento', (select jsonb_agg(jsonb_build_object(
        'evento', tipo, 'con_evento', con_evento, 'malos', malos, 'tasa', round(malos::numeric / con_evento, 4),
        'malos_vs_buenos', jsonb_build_object(
          'puntaje', jsonb_build_array(puntaje_malos, puntaje_buenos),
          'continuidad_laboral_meses', jsonb_build_array(continuidad_malos, continuidad_buenos),
          'meses_con_aporte_24', jsonb_build_array(aporte24_malos, aporte24_buenos),
          'con_deuda_en_atraso', jsonb_build_array(con_atraso_malos, con_atraso_buenos)))
        order by con_evento desc) from por_evento),
    'advertencias', to_jsonb(array_remove(array[
        'Asociación no es causa: un evento antes de la caída es un candidato, no una prueba.',
        'El buró de bancos no fecha las operaciones: un crédito de otro sin fecha puede ser anterior o posterior a la caída.',
        case when (select count(*) from clasif) < 30 then 'Menos de 30 malos: los motivos son orientativos.' end,
        case when v_corte.es_sintetico then 'Corte sintético: los eventos y el impago son inventados.' end
      ], null))
  ) into v_res;
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_crear_definicion(p_nombre text, p_dias_mas_de integer, p_retail_mas_de numeric, p_dias_observacion integer, p_tabla_version integer DEFAULT NULL::integer, p_cuenta_castigo boolean DEFAULT true, p_cuenta_reestructuracion boolean DEFAULT true, p_cuenta_judicial boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_tabla integer;
  v_id    uuid;
begin
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Falta el nombre de la definición'; end if;
  if p_dias_mas_de is null or p_dias_mas_de < 0 then raise exception 'Los días del impago van de 0 en adelante'; end if;
  if p_retail_mas_de is null or p_retail_mas_de < 0 then raise exception 'El monto de retail va de 0 en adelante'; end if;
  if p_dias_observacion is not null and (p_dias_observacion < 1 or p_dias_observacion > p_dias_mas_de) then
    raise exception 'La observación va de 1 día hasta los días del impago';
  end if;
  v_tabla := coalesce(p_tabla_version, (select max(version) from lab_tablas_calificacion));
  if v_tabla is null or not exists (select 1 from lab_tablas_calificacion where version = v_tabla) then
    raise exception 'No existe esa versión de la tabla de calificación';
  end if;

  insert into lab_definiciones_default (
    nombre, dias_mora_minimo, calificacion_peor_que, cuenta_castigo, cuenta_reestructuracion, cuenta_judicial, retail_monto_minimo,
    dias_mora_mas_de, calificaciones_impago, retail_deuda_mas_de, dias_observacion, calificaciones_observacion, tabla_calificacion_version, creada_por
  ) values (
    trim(p_nombre), p_dias_mas_de + 1, null, p_cuenta_castigo, p_cuenta_reestructuracion, p_cuenta_judicial, p_retail_mas_de,
    p_dias_mas_de, lab_categorias_desde(v_tabla, 'bancos', p_dias_mas_de + 1), p_retail_mas_de,
    p_dias_observacion, case when p_dias_observacion is null then null else lab_categorias_desde(v_tabla, 'bancos', p_dias_observacion) end,
    v_tabla, auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_eventos_del_corte(p_corte uuid)
 RETURNS TABLE(solicitud_id uuid, tipo text, clase text, fecha date, detalle jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select cs.solicitud_id, e.tipo, e.clase, e.fecha, e.detalle
    from lab_corte_solicitudes cs
    join lab_reconsultas rc on rc.solicitud_id = cs.solicitud_id
    join lab_eventos e on e.reconsulta_id = rc.id
   where cs.corte_id = p_corte and cs.incluida
     and e.tipo <> 'credito_institucion'
     -- Una entidad que empezó a reportar en el año no es un crédito nuevo (14.9).
     and not coalesce((e.detalle ->> 'entidad_recien_reportada')::boolean, false);
$function$
;
CREATE OR REPLACE FUNCTION public.lab_guardar_tabla_calificacion(p_filas jsonb, p_fuente text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_version      integer;
  v_escala       text[] := array['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2', 'D', 'E'];
  v_sistema      text;
  v_desde        integer;
  v_hasta        integer;
  v_hasta_previa integer;
  v_i            integer;
begin
  if coalesce(trim(p_fuente), '') = '' then raise exception 'Falta decir de dónde sale la tabla (la norma o el documento)'; end if;
  foreach v_sistema in array array['bancos', 'cooperativas'] loop
    v_hasta_previa := null;
    for v_i in 1 .. array_length(v_escala, 1) loop
      v_desde := null;
      v_hasta := null;
      select (f ->> 'dias_desde')::integer, nullif(f ->> 'dias_hasta', '')::integer into v_desde, v_hasta
        from jsonb_array_elements(p_filas) f
       where f ->> 'sistema' = v_sistema and f ->> 'categoria' = v_escala[v_i];
      if v_desde is null then raise exception 'Falta la categoría % de %', v_escala[v_i], v_sistema; end if;
      if v_i = 1 and v_desde <> 0 then raise exception 'En %, A1 tiene que empezar en 0 días', v_sistema; end if;
      if v_i < array_length(v_escala, 1) and v_hasta is null then raise exception 'En %, sólo la última categoría va sin tope', v_sistema; end if;
      if v_i = array_length(v_escala, 1) and v_hasta is not null then raise exception 'En %, E va sin tope', v_sistema; end if;
      if v_hasta is not null and v_hasta < v_desde then raise exception 'En %, % termina antes de empezar', v_sistema, v_escala[v_i]; end if;
      if v_hasta_previa is not null and v_desde <> v_hasta_previa + 1 then
        raise exception 'En %, % tiene que empezar el día siguiente al último de % (%)', v_sistema, v_escala[v_i], v_escala[v_i - 1], v_hasta_previa + 1;
      end if;
      v_hasta_previa := v_hasta;
    end loop;
  end loop;
  if (select count(*) from jsonb_array_elements(p_filas)) <> 2 * array_length(v_escala, 1) then
    raise exception 'La tabla lleva nueve categorías por sistema, ni más ni menos';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from lab_tablas_calificacion;
  insert into lab_tablas_calificacion (version, sistema, categoria, dias_desde, dias_hasta, fuente, creada_por)
  select v_version, f ->> 'sistema', f ->> 'categoria', (f ->> 'dias_desde')::integer, nullif(f ->> 'dias_hasta', '')::integer, trim(p_fuente), auth.uid()
    from jsonb_array_elements(p_filas) f;
  return v_version;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_motivos_de_cada_malo(p_corte uuid)
 RETURNS TABLE(solicitud_id uuid, desembolsada boolean, recomendacion text, puntaje integer, principal text, motivos text[], se_podia_ver text, empezo_afuera boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with base as (
    select cs.*, rc.fecha as fecha_t1,
           (cs.variables ->> 'ingreso_reportado_iess')::numeric as ingreso,
           cs.variables ->> 'estado_ingreso' as estado_ingreso
      from lab_corte_solicitudes cs
      join lab_reconsultas rc on rc.solicitud_id = cs.solicitud_id
     where cs.corte_id = p_corte and cs.incluida
  ), ev as (
    select e.*, b.malo, coalesce(b.fecha_default, b.fecha_t1) as limite
      from lab_eventos_del_corte(p_corte) e join base b using (solicitud_id)
  ), causas as (
    -- Visibles en t0. La cuota y la capacidad, sólo con nuestro crédito.
    select solicitud_id, 'cuota_no_cabia' as motivo, null::date as fecha, 1 as orden from base
     where malo and desembolsada and cuota_mensual is not null and ingreso > 0 and cuota_mensual / ingreso > 0.35
    union all
    select solicitud_id, 'capacidad_no_medible', null, 2 from base
     where malo and desembolsada and (estado_ingreso is distinct from 'confirmada' or coalesce(ingreso, 0) = 0)
    union all
    select solicitud_id, 'el_modelo_lo_vio', null, 3 from base
     where malo and recomendacion in ('negar', 'bloqueado')
    union all
    -- Posteriores: antes de la caída o sin fecha. A quien no recibió nuestro
    -- crédito, el crédito de otro es donde se lo observa, no una causa.
    select ev.solicitud_id, ev.tipo, ev.fecha, 4 from ev join base b using (solicitud_id)
     where ev.malo and ev.clase in ('causa_externa', 'causa_interna') and (ev.fecha is null or ev.fecha <= ev.limite)
       and not (ev.tipo = 'credito_otra_institucion' and not b.desembolsada)
  ), principal as (
    -- La primera causa posterior con fecha; si no hay, lo visible en t0; si
    -- no, una posterior sin fecha.
    select distinct on (solicitud_id) solicitud_id, motivo
      from causas
     order by solicitud_id, (orden = 4 and fecha is not null) desc, (orden < 4) desc, fecha nulls last, orden
  ), por_malo as (
    select b.solicitud_id, b.desembolsada, b.recomendacion, b.puntaje, b.variables,
           coalesce(p.motivo, 'sin_causa_visible') as principal,
           coalesce((select array_agg(distinct c.motivo order by c.motivo) from causas c where c.solicitud_id = b.solicitud_id), '{}') as motivos,
           exists (select 1 from ev where ev.solicitud_id = b.solicitud_id and ev.tipo = 'mora_credito_previo'
                    and ev.fecha is not null and b.fecha_default is not null and ev.fecha < b.fecha_default) as empezo_afuera
      from base b left join principal p using (solicitud_id)
     where b.malo
  )
  select solicitud_id, desembolsada, recomendacion, puntaje, principal, motivos,
         case
           when recomendacion in ('negar', 'bloqueado') then 'el_modelo_lo_vio'
           when motivos && array['cuota_no_cabia', 'capacidad_no_medible'] then 'anticipable_no_visto'
           when principal = 'sin_causa_visible' then 'sin_causa_visible'
           when variables ->> 'estado_ingreso' is distinct from 'confirmada'
             or coalesce((variables ->> 'continuidad_laboral_meses')::numeric, 0) < 12
             or coalesce((variables ->> 'deuda_en_atraso')::numeric, 0) > 0 then 'vulnerabilidad_visible'
           else 'no_anticipable' end,
         empezo_afuera
    from por_malo;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_observacion_en_el_anio(p_op jsonb, p_def public.lab_definiciones_default)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce((p_op ->> 'medidaEnT0')::boolean, true)
     and not coalesce((p_op ->> 'entidadRecienReportada')::boolean, false)
     and lab_operacion_en_observacion(p_op, p_def)
     and not lab_operacion_en_observacion(p_op, p_def, 'T0');
$function$
;
CREATE OR REPLACE FUNCTION public.lab_operacion_cuenta(p_op jsonb, p_def public.lab_definiciones_default)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_op ->> 'canal'
           when 'bancos' then 'bancos' = any(p_def.sistemas)
           when 'cooperativas' then 'cooperativas' = any(p_def.sistemas)
           when 'retail' then 'retail_grande' = any(p_def.sistemas) and coalesce((p_op ->> 'saldo')::numeric, 0) > p_def.retail_deuda_mas_de
           else true end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_operacion_en_default(p_op jsonb, p_def public.lab_definiciones_default, p_sufijo text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select lab_operacion_cuenta(p_op, p_def)
     and (coalesce((p_op ->> ('dias' || p_sufijo))::numeric, 0) > p_def.dias_mora_mas_de
          or coalesce(p_op ->> ('calificacion' || p_sufijo) = any(p_def.calificaciones_impago), false)
          or (p_def.cuenta_castigo and coalesce((p_op ->> ('castigo' || p_sufijo))::boolean, false))
          or (p_def.cuenta_judicial and coalesce((p_op ->> ('judicial' || p_sufijo))::boolean, false)));
$function$
;
CREATE OR REPLACE FUNCTION public.lab_operacion_en_observacion(p_op jsonb, p_def public.lab_definiciones_default, p_sufijo text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select p_def.dias_observacion is not null and lab_operacion_cuenta(p_op, p_def)
     and (coalesce((p_op ->> ('dias' || p_sufijo))::numeric, 0) >= p_def.dias_observacion
          or coalesce(p_op ->> ('calificacion' || p_sufijo) = any(p_def.calificaciones_observacion), false)
          or lab_operacion_en_default(p_op, p_def, p_sufijo));
$function$
;
CREATE OR REPLACE FUNCTION public.lab_simular_politica(p_corte uuid, p_regla jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_corte lab_cortes;
  v_res   jsonb;
  v_mal   text;
begin
  select * into v_corte from lab_cortes where id = p_corte;
  if not found then raise exception 'No existe el corte'; end if;
  if coalesce(p_regla ->> 'entonces', '') <> 'negar' then raise exception 'Por ahora una regla sólo puede negar'; end if;
  if jsonb_array_length(coalesce(p_regla -> 'condiciones', '[]'::jsonb)) = 0 then raise exception 'La regla no tiene condiciones'; end if;
  select string_agg(c ->> 'variable', ', ') into v_mal
    from jsonb_array_elements(p_regla -> 'condiciones') c
   where not exists (select 1 from lab_catalogo_variables cv where cv.id = c ->> 'variable')
      or (c ->> 'op') not in ('>', '>=', '<', '<=', '=', '!=');
  if v_mal is not null then raise exception 'Condición inválida (variable u operador): %', v_mal; end if;

  with ops as (
    select * from lab_corte_operaciones
     where corte_id = p_corte and incluida and puntaje is not null and recomendacion in ('aprobar', 'revisar', 'negar')
  ), cond as (
    select c ->> 'variable' as var, c ->> 'op' as op, c -> 'valor' as val from jsonb_array_elements(p_regla -> 'condiciones') c
  ), eval as (
    select o.operacion_id, bool_and(
      case
        when jsonb_typeof(o.variables -> cond.var) = 'number' and jsonb_typeof(cond.val) = 'number' then
          case cond.op
            when '>' then (o.variables ->> cond.var)::numeric > (cond.val #>> '{}')::numeric
            when '>=' then (o.variables ->> cond.var)::numeric >= (cond.val #>> '{}')::numeric
            when '<' then (o.variables ->> cond.var)::numeric < (cond.val #>> '{}')::numeric
            when '<=' then (o.variables ->> cond.var)::numeric <= (cond.val #>> '{}')::numeric
            when '=' then (o.variables ->> cond.var)::numeric = (cond.val #>> '{}')::numeric
            when '!=' then (o.variables ->> cond.var)::numeric <> (cond.val #>> '{}')::numeric
          end
        when cond.op = '=' then (o.variables ->> cond.var) = (cond.val #>> '{}')
        when cond.op = '!=' then (o.variables ->> cond.var) is distinct from (cond.val #>> '{}')
        else false
      end) as cumple
      from ops o cross join cond group by o.operacion_id
  ), j as (
    select o.*, coalesce(e.cumple, false) as cumple, o.recomendacion in ('aprobar', 'revisar') as aprobado
      from ops o left join eval e using (operacion_id)
  )
  select jsonb_build_object(
    'es_sintetico', v_corte.es_sintetico,
    'regla', p_regla,
    'operaciones', count(*),
    'aprobados_antes', count(*) filter (where aprobado),
    'malos_aprobados_antes', count(*) filter (where aprobado and malo),
    'tasa_malos_aprobados_antes', round((count(*) filter (where aprobado and malo))::numeric / nullif(count(*) filter (where aprobado), 0), 4),
    'pasan_a_negar', count(*) filter (where aprobado and cumple),
    'malos_evitados', count(*) filter (where aprobado and cumple and malo),
    'buenos_perdidos', count(*) filter (where aprobado and cumple and not malo),
    'aprobados_despues', count(*) filter (where aprobado and not cumple),
    'malos_aprobados_despues', count(*) filter (where aprobado and not cumple and malo),
    'tasa_malos_aprobados_despues', round((count(*) filter (where aprobado and not cumple and malo))::numeric / nullif(count(*) filter (where aprobado and not cumple), 0), 4),
    'negados_que_ya_cumplian', count(*) filter (where not aprobado and cumple)
  ) into v_res from j;

  insert into lab_resultados (corte_id, tipo, metodologia, resultado, n, n_malos, calculado_por)
  values (p_corte, 'simulacion_politica', jsonb_build_object('version', 1, 'aprobado', 'aprobar o revisar'), v_res,
          (v_res ->> 'operaciones')::integer, (v_res ->> 'malos_aprobados_antes')::integer, auth.uid());
  return v_res;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.lab_volumen_de_analisis()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'recomendacion', recomendacion, 'n', n, 'fallidos', fallidos) order by mes, recomendacion), '[]'::jsonb)
    from (select to_char(created_at at time zone 'America/Guayaquil', 'YYYY-MM') as mes, coalesce(recomendacion, 'sin recomendación') as recomendacion,
                 count(*) as n, count(*) filter (where fallo is not null) as fallidos
            from analysis_results group by 1, 2) x;
$function$
;
CREATE OR REPLACE FUNCTION public.levantar_bloqueo_de_lista_negra(p_client_id uuid, p_motivo text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.liberar_items_abandonados(minutos integer DEFAULT 10)
 RETURNS integer
 LANGUAGE sql
AS $function$
  with liberados as (
    update lote_items
       set estado = 'pendiente', tomado_at = null
     where estado = 'en_curso'
       and (tomado_at is null or tomado_at < now() - (minutos || ' minutes')::interval)
    returning id
  )
  select count(*)::integer from liberados;
$function$
;
CREATE OR REPLACE FUNCTION public.marcar_requisito(p_id uuid, p_codigo text, p_recibido boolean, p_actor uuid)
 RETURNS SETOF public.solicitudes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.metricas_gerenciales()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
with perfil as (
  -- El último perfil de cada persona, sin las sintéticas (118), del resumen (124).
  select * from resumen_por_persona where perfil_id is not null and not es_sintetico
),
analisis as (
  -- El último análisis que terminó, de cada persona.
  select score_ok as crediscope_score, recomendacion_ok as recomendacion
  from resumen_por_persona where analisis_ok_id is not null
),
cartera as (
  -- Las consultas, no las personas: la actividad mide el volumen de trabajo.
  -- Sin las sintéticas (118). Sólo columnas chicas: nada de standard_profile.
  select cp.created_at, cp.requested_by, cp.duracion_ms from client_profiles cp
  where not exists (select 1 from clients c where c.id = cp.client_id and c.es_sintetico)
),
base as (
  select
    (select count(*) from perfil)   as total_clientes,
    (select count(*) from analisis) as total_analizados
)
select jsonb_build_object(
  'totalClientes', b.total_clientes,
  'totalAnalizados', b.total_analizados,
  'scorePromedio', (select round(avg(crediscope_score)) from analisis),

  'distribucionScore', jsonb_build_object(
    'bueno', (select count(*) from analisis where crediscope_score >= 700),
    'medio', (select count(*) from analisis where crediscope_score >= 400 and crediscope_score < 700),
    'malo',  (select count(*) from analisis where crediscope_score < 400)
  ),

  -- Los análisis anteriores a marco-v14 no tienen recomendación: van
  -- aparte para no inflar ninguna categoría con datos que no existen.
  'distribucionRecomendacion', jsonb_build_object(
    'aprobar',  (select count(*) from analisis where recomendacion = 'aprobar'),
    'revisar',  (select count(*) from analisis where recomendacion = 'revisar'),
    'observar', (select count(*) from analisis where recomendacion = 'observar'),
    'negar',    (select count(*) from analisis where recomendacion = 'negar'),
    'sinDato',  (select count(*) from analisis where recomendacion is null)
  ),

  'riesgo', (
    select jsonb_agg(x order by orden) from (
      select 1 as orden, jsonb_build_object('etiqueta', 'Con demanda de cobro/crediticia',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end) as x
      from (select count(*) as n from perfil where tiene_demanda_cobro) t
      union all
      select 2, jsonb_build_object('etiqueta', 'Más de 90 días de mora en bancos (D o E)',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where calificacion_baja) t
      union all
      select 3, jsonb_build_object('etiqueta', 'Mora bancaria o en cooperativas',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where tiene_mora) t
      union all
      select 4, jsonb_build_object('etiqueta', 'Control de bloqueo activo',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where bloqueo_activo) t
    ) s
  ),

  'laboral', (
    select jsonb_agg(x order by orden) from (
      select 1 as orden, jsonb_build_object('etiqueta', 'Independientes',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end) as x
      from (select count(*) as n from perfil where es_independiente) t
      union all
      select 2, jsonb_build_object('etiqueta', 'Dependientes (empleo vigente)',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where empleo_vigente) t
      union all
      select 3, jsonb_build_object('etiqueta', 'Jubilados',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where es_jubilado) t
      union all
      select 4, jsonb_build_object('etiqueta', 'Pensionistas',
        'valor', n, 'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end)
      from (select count(*) as n from perfil where es_pensionista) t
    ) s
  ),

  'patrimonio', (
    select jsonb_build_object(
      'conRespaldoPatrimonial', n,
      'pct', case when b.total_clientes = 0 then 0 else round(100.0 * n / b.total_clientes) end,
      'valorColateralTotal', (select coalesce(sum(valor_colateral), 0) from perfil)
    )
    from (select count(*) as n from perfil where respaldo_patrimonial) t
  ),

  -- Actividad: sobre TODAS las consultas, no deduplicadas. Deduplicar
  -- acá escondería el volumen real de trabajo, que es justo lo que esta
  -- sección mide.
  'consultasPorMes', (
    select coalesce(jsonb_agg(jsonb_build_object('clave', clave, 'etiqueta', etiqueta, 'total', total) order by clave), '[]'::jsonb)
    from (
      select
        to_char(m, 'YYYY-MM')                                          as clave,
        -- El nombre del mes a mano y no con to_char: el idioma del
        -- servidor es inglés y salían "apr 26", "aug 26" en un tablero
        -- que está entero en castellano.
        (array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'])[extract(month from m)]
          || ' ' || to_char(m, 'YY')                                   as etiqueta,
        (select count(*) from cartera cp
          where date_trunc('month', cp.created_at at time zone 'America/Guayaquil') = m) as total
      from generate_series(
        date_trunc('month', (now() at time zone 'America/Guayaquil') - interval '5 months'),
        date_trunc('month', (now() at time zone 'America/Guayaquil')),
        interval '1 month'
      ) m
    ) t
  ),

  'actividadPorAnalista', (
    select coalesce(jsonb_agg(jsonb_build_array(nombre, n) order by n desc), '[]'::jsonb)
    from (
      select coalesce(pr.nombre_corto, 'Sin asignar') as nombre, count(*) as n
      from cartera cp
      left join profiles pr on pr.id = cp.requested_by
      group by 1
    ) t
  ),

  'tiempos', jsonb_build_object(
    'ingesta', (
      select jsonb_build_object('n', count(*), 'promedioMs', round(avg(v)), 'minMs', min(v), 'maxMs', max(v))
      from (
        select duracion_ms as v from cartera where duracion_ms >= 0
        union all
        select duracion_ingesta_ms from analysis_results where duracion_ingesta_ms >= 0
      ) t
    ),
    'llm', (
      select jsonb_build_object('n', count(*), 'promedioMs', round(avg(duracion_llm_ms)), 'minMs', min(duracion_llm_ms), 'maxMs', max(duracion_llm_ms))
      from analysis_results where duracion_llm_ms >= 0
    )
  )
)
from base b;
$function$
;
CREATE OR REPLACE FUNCTION public.reclamar_avisos_de_la_api(p_max integer DEFAULT 8)
 RETURNS TABLE(id uuid, solicitud_id uuid, url text, secreto text, ocurrido_el timestamp with time zone, intentos integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('reclamar_avisos_de_la_api'));
  return query
  with listos as (
    select a.id, a.proximo_intento_el,
           row_number() over (partition by a.client_id order by a.proximo_intento_el)
             + (select count(*) from api_avisos o where o.client_id = a.client_id and o.estado = 'pendiente' and o.reclamado_hasta > now()) as lugar
      from api_avisos a
     where a.estado = 'pendiente' and a.proximo_intento_el <= now() and (a.reclamado_hasta is null or a.reclamado_hasta <= now())
  ), tomados as (
    update api_avisos a
       set intentos = a.intentos + 1, reclamado_hasta = now() + interval '60 seconds'
      from api_clientes c, vault.decrypted_secrets s
     where a.id in (select l.id from listos l where l.lugar <= 4 order by l.proximo_intento_el limit p_max)
       and c.client_id = a.client_id and c.activo and c.aviso_url is not null
       and s.name = 'aviso_api_' || c.client_id
    returning a.id, a.solicitud_id, c.aviso_url, s.decrypted_secret, a.ocurrido_el, a.intentos
  )
  select * from tomados;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.reclamar_evaluaciones(p_max integer DEFAULT 4, p_tope_en_vuelo integer DEFAULT 8, p_segundos integer DEFAULT 180)
 RETURNS SETOF public.solicitudes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_en_vuelo integer;
  v_cupo integer;
begin
  perform pg_advisory_xact_lock(hashtext('reclamar_evaluaciones'));

  select count(*) into v_en_vuelo
    from solicitudes
   where origen = 'api' and estado = 'en_evaluacion' and reclamada_hasta > now();
  v_cupo := least(p_max, p_tope_en_vuelo - v_en_vuelo);
  if v_cupo <= 0 then
    return;
  end if;

  return query
  with elegidas as (
    select id
      from solicitudes
     where origen = 'api'
       and estado = 'en_evaluacion'
       and (reclamada_hasta is null or reclamada_hasta <= now())
       and (proximo_intento_el is null or proximo_intento_el <= now())
       -- Quien desistió no sigue: los pasos que faltan pueden consultar fuentes o cobrarse.
       and decision is distinct from 'desistido'
     order by (coalesce(prioridad, 'interactiva') = 'diferida'), creada_el
       for update skip locked
     limit v_cupo
  )
  update solicitudes s
     set reclamada_hasta = now() + make_interval(secs => p_segundos),
         actualizada_el = now()
    from elegidas e
   where s.id = e.id
  returning s.*;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.reconstruir_resumen_por_persona()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_grupo uuid[];
  v_id uuid;
  v_hechas integer := 0;
  v_fallas integer := 0;
begin
  delete from resumen_por_persona r where not exists (select 1 from clients c where c.id = r.client_id);
  for v_grupo in
    select array_agg(id) from (select id, (row_number() over (order by id) - 1) / 500 as grupo from clients) x group by grupo
  loop
    begin
      perform refrescar_resumen_por_persona(v_grupo);
      v_hechas := v_hechas + cardinality(v_grupo);
    exception when others then
      foreach v_id in array v_grupo loop
        begin
          perform refrescar_resumen_por_persona(array[v_id]);
          v_hechas := v_hechas + 1;
        exception when others then
          v_fallas := v_fallas + 1;
          raise warning 'resumen_por_persona: no se pudo rehacer %: %', v_id, sqlerrm;
        end;
      end loop;
    end;
  end loop;
  return jsonb_build_object('personas', v_hechas, 'fallas', v_fallas);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.refrescar_consultas_por_dia(p_desde date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_hasta date := (now() at time zone 'America/Guayaquil')::date - 1;
  v_desde date := p_desde;
  v_pares integer;
begin
  if v_desde is null then
    select coalesce(min((created_at at time zone 'America/Guayaquil')::date), v_hasta)
      into v_desde from client_profiles;
  end if;

  delete from consultas_por_dia_y_fuente where dia >= v_desde;
  delete from consultas_por_dia where dia >= v_desde;

  insert into consultas_por_dia (dia, perfiles)
  select d::date, coalesce(n.perfiles, 0)
    from generate_series(v_desde, v_hasta, interval '1 day') d
    left join (
      select (p.created_at at time zone 'America/Guayaquil')::date as dia, count(*) as perfiles
        from client_profiles p
       where p.created_at >= v_desde::timestamp at time zone 'America/Guayaquil'
         and p.created_at < (v_hasta + 1)::timestamp at time zone 'America/Guayaquil'
         and p.estado_por_fuente is not null
         and not exists (select 1 from clients c where c.id = p.client_id and c.es_sintetico)
       group by 1
    ) n on n.dia = d::date;

  insert into consultas_por_dia_y_fuente (dia, fuente, consultas, con_datos, vacias, errores, otras, ultima)
  select (p.created_at at time zone 'America/Guayaquil')::date, e.key, count(*),
         count(*) filter (where e.value #>> '{}' = 'ok'),
         count(*) filter (where e.value #>> '{}' = 'ok_vacio'),
         count(*) filter (where e.value #>> '{}' = 'error'),
         count(*) filter (where e.value #>> '{}' not in ('ok', 'ok_vacio', 'error')),
         max(p.created_at)
    from client_profiles p
    cross join lateral jsonb_each(p.estado_por_fuente) e
   where p.created_at >= v_desde::timestamp at time zone 'America/Guayaquil'
     and p.created_at < (v_hasta + 1)::timestamp at time zone 'America/Guayaquil'
     and p.estado_por_fuente is not null
     and not exists (select 1 from clients c where c.id = p.client_id and c.es_sintetico)
   group by 1, 2;
  get diagnostics v_pares = row_count;

  return jsonb_build_object('desde', v_desde, 'hasta', v_hasta, 'filas', v_pares);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.refrescar_resumen_por_persona(p_clientes uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  delete from resumen_por_persona r
   where r.client_id = any(p_clientes)
     and not exists (select 1 from clients c where c.id = r.client_id);

  insert into resumen_por_persona as r (
    client_id, cedula, ingreso_at, es_sintetico, nombre, edad, provincia,
    perfil_id, perfil_at, perfil_origen, lote_id, structure_version,
    fuente_segmento, fuente_piso_ingreso, fuente_estado, fuente_corte,
    empleos_vigentes, consultas, analisis_id, analisis_at, score,
    recomendacion, indicador_riesgo, indicador_historial, rules_version,
    fallo_tipo, veredicto_origen, ultima_actividad, estado,
    hallazgos_control, tiene_bloqueante, ejes_ok, consulta_util, fuentes_ok,
    indicios_ingreso, perfil_laboral, fuentes_ingreso, tiene_demanda_cobro,
    calificacion_baja, tiene_mora, bloqueo_activo, es_independiente,
    empleo_vigente, es_jubilado, es_pensionista, respaldo_patrimonial,
    valor_colateral, analisis_ok_id, score_ok, recomendacion_ok,
    actualizado_en, consulta_buro_id, analisis_parcial,
    analisis_sobre_consulta_incompleta, consulta_posterior_incompleta
  )
  select
    c.id, c.cedula, c.created_at, c.es_sintetico,
    p.sp -> 'identidad' ->> 'nombreCompleto',
    (p.sp -> 'identidad' ->> 'edad')::integer,
    p.sp -> 'identidad' ->> 'provinciaNacimiento',
    p.id, p.created_at, p.origen, p.lote_id, p.structure_version,
    p.fuente_segmento, p.fuente_piso_ingreso, p.fuente_estado, p.fuente_corte,
    case
      when jsonb_typeof(valor_de_antes(p.sp, 'laboral', 'empleosActuales')) = 'array'
        then jsonb_array_length(valor_de_antes(p.sp, 'laboral', 'empleosActuales'))
      when jsonb_typeof(p.sp -> 'laboral' -> 'empleoActual') = 'object' then 1
      else 0
    end,
    coalesce(n.consultas, 0),
    a.id, a.created_at,
    case when a.fallo_tipo is null then a.crediscope_score end,
    -- La entrega: «aprobar» sobre una consulta parcial no pasa de «revisar».
    -- El análisis guardado no se toca (completitudDeLaConsulta).
    case when a.fallo_tipo is null then
      case when a.recomendacion = 'aprobar' and coalesce(ap.marca or ap.peso, false) then 'revisar' else a.recomendacion end
    end,
    a.indicador_riesgo, a.indicador_historial, a.rules_version, a.fallo_tipo, a.veredicto_origen,
    greatest(coalesce(a.created_at, c.created_at), coalesce(p.created_at, c.created_at)),
    case
      when p.id is null then 'sin_consulta'
      when coalesce(p.fuentes_ok, p.ejes_ok, 0) = 0 then 'consulta_fallida'
      when a.id is null and q.inc and rm.no_se_va then 'revision_manual'
      when a.id is null and q.inc then 'consulta_incompleta'
      when a.id is null then 'sin_analisis'
      when a.fallo_tipo is not null then 'no_completado'
      else 'analizado'
    end,
    coalesce(jsonb_array_length(p.control_bloqueo -> 'hallazgos'), 0),
    coalesce((select bool_or((h.value ->> 'bloqueante')::boolean)
                from jsonb_array_elements(coalesce(p.control_bloqueo -> 'hallazgos', '[]'::jsonb)) h(value)), false),
    coalesce(p.ejes_ok, 0),
    coalesce(p.fuentes_ok, p.ejes_ok, 0) > 0,
    p.fuentes_ok,
    p.indicios_ingreso,
    p.perfil_laboral,
    grupo_de_antes(p.sp -> 'fuentesIngreso'),
    (p.sp -> 'riesgoJudicialCrediticio' ->> 'numeroDemandasComoDemandado')::int > 0,
    -- Con una consulta vigente del buró (132): más de 90 días de mora en
    -- bancos como titular, que es D o E en la tabla de la Superintendencia
    -- para consumo (D empieza a los 91 días). Diners va dentro de bancos en
    -- Equifax, como en Proveedor_Info_1. Un grupo que Equifax no trajo queda sin medir
    -- (null), no en falso.
    case when b.id is not null then
      case when jsonb_typeof(b.estructura #> '{deudaActualTitular,bancos}') = 'object'
        then coalesce((b.estructura #>> '{deudaActualTitular,bancos,maximoDiasDeMora}')::numeric, 0) > 90 end
    else p.sp -> 'comportamientoBancario' ->> 'peorCalificacionRiesgo' in ('D', 'E') end,
    -- Con buró, el mismo monto en atraso que con Proveedor_Info_1 (vencido, no
    -- devenga, demanda o castigo), en bancos o cooperativas como titular. No
    -- los días: Equifax marca días de mora sin monto hasta los 30 días (16 de
    -- las 62 personas con consulta el 2026-10-16), y la marca diría otra cosa
    -- que con Proveedor_Info_1.
    case when b.id is not null then
      (select bool_or(coalesce((b.estructura #>> array['deudaActualTitular', sistema, campo])::numeric, 0) > 0)
         from unnest(array['bancos', 'cooperativas']) sistema,
              unnest(array['saldoVencidoUsd', 'saldoNoDevengaInteresesUsd', 'saldoDemandaJudicialUsd', 'saldoCarteraCastigadaUsd']) campo
        where jsonb_typeof(b.estructura #> array['deudaActualTitular', sistema]) = 'object')
    else coalesce((p.sp -> 'comportamientoBancario' ->> 'deudaEnAtraso')::numeric,
                  (p.sp -> 'comportamientoBancario' ->> 'saldoEnMoraBuroCredito')::numeric, 0) > 0
           or coalesce((p.sp -> 'comportamientoCooperativas' ->> 'saldoEnMora')::numeric, 0) > 0 end,
    (p.control_bloqueo ->> 'bloqueado')::boolean,
    (valor_de_antes(p.sp, 'laboral', 'esIndependiente') #>> '{}')::boolean,
    -- Las dos formas del dato: `empleoActual` (antes de marco-v20) y
    -- `empleosActuales`.
    jsonb_typeof(p.sp -> 'laboral' -> 'empleoActual') = 'object'
      or (case when jsonb_typeof(valor_de_antes(p.sp, 'laboral', 'empleosActuales')) = 'array'
               then jsonb_array_length(valor_de_antes(p.sp, 'laboral', 'empleosActuales')) else 0 end) > 0,
    (p.sp -> 'seguridadSocial' ->> 'esJubilado')::boolean,
    (p.sp -> 'seguridadSocial' ->> 'esPensionista')::boolean,
    (p.sp -> 'patrimonio' ->> 'tieneVehiculos')::boolean
      or coalesce((p.sp -> 'patrimonio' ->> 'numeroInmuebles')::int, 0) > 0,
    (p.sp -> 'patrimonio' ->> 'valorColateralVehiculos')::numeric,
    k.id, k.crediscope_score,
    case when k.recomendacion = 'aprobar' and coalesce(kp.marca or kp.peso, false) then 'revisar' else k.recomendacion end,
    now(),
    b.id,
    coalesce(ap.marca or ap.peso, false),
    coalesce(ap.marca, false),
    coalesce(p.es_anterior, false)
  from clients c
  -- El último perfil y cuántas obligatorias le faltan.
  left join lateral (
    select cp.id, cp.created_at,
           cardinality(fuentes_obligatorias_sin_respuesta(cp.estado_por_fuente)) as faltan
      from client_profiles cp
     where cp.client_id = c.id
     order by cp.created_at desc
     limit 1
  ) u on true
  left join lateral (
    -- El perfil del resumen: el último, o el más reciente entre los anteriores
    -- con el menor número de obligatorias faltantes, sin límite de días (151). Sólo cuentan los que tienen
    -- detalle por fuente y alguna fuente en el estado: sin eso `faltan` sería 0
    -- por no poder juzgarlo. `|| '{}'` deja el perfil descomprimido en memoria una sola vez: cada
    -- `->` sobre la columna lo descomprimiría de nuevo.
    select cp.id, cp.created_at, cp.origen, cp.lote_id, cp.structure_version,
           cp.ejes_ok, cp.fuentes_ok, cp.fuente_segmento, cp.fuente_piso_ingreso,
           cp.fuente_estado, cp.fuente_corte, cp.control_bloqueo, cp.estado_por_fuente,
           cp.indicios_ingreso, cp.perfil_laboral,
           cp.standard_profile || '{}'::jsonb as sp,
           cp.id <> u.id as es_anterior
      from client_profiles cp
     where cp.client_id = c.id
       and (cp.id = u.id
            or (cp.created_at < u.created_at
                and cp.estado_por_fuente is not null
                and cp.estado_por_fuente <> '{}'::jsonb
                and coalesce(cp.fuentes_ok, cp.ejes_ok, 0) > 0
                and cardinality(fuentes_obligatorias_sin_respuesta(cp.estado_por_fuente)) < u.faltan))
     order by (cp.id = u.id),
              cardinality(fuentes_obligatorias_sin_respuesta(cp.estado_por_fuente)),
              cp.created_at desc
     limit 1
  ) p on true
  left join lateral (
    select count(*) as consultas from client_profiles cp where cp.client_id = c.id
  ) n on true
  left join lateral (
    select ar.id, ar.created_at, ar.crediscope_score, ar.recomendacion,
           ar.indicador_riesgo, ar.indicador_historial, ar.rules_version,
           ar.fallo_tipo, ar.veredicto_origen, ar.client_profile_id
      from analysis_results ar
     where ar.client_id = c.id
     order by ar.created_at desc
     limit 1
  ) a on true
  left join lateral (
    select ar.id, ar.crediscope_score, ar.recomendacion, ar.client_profile_id
      from analysis_results ar
     where ar.client_id = c.id and ar.fallo_tipo is null
     order by ar.created_at desc
     limit 1
  ) k on true
  -- La consulta del perfil actual quedó incompleta: tiene alguna fuente en el
  -- estado pero le falta una obligatoria. Sin el detalle por fuente (perfiles
  -- anteriores al 2026-09-17) no hay nada que juzgar y no cuenta.
  left join lateral (
    select p.id is not null
           and coalesce(p.fuentes_ok, p.ejes_ok, 0) > 0
           and cardinality(fuentes_obligatorias_sin_respuesta(p.estado_por_fuente)) > 0 as inc
  ) q on true
  -- Sólo se mira la historia de quien está incompleta y sin análisis.
  left join lateral (
    select coalesce(q.inc and a.id is null and cardinality(fuentes_que_no_se_van(c.id)) > 0, false) as no_se_va
  ) rm on true
  -- El perfil con el que se hizo cada análisis (el último y el último que terminó).
  left join lateral (
    select cardinality(fuentes_obligatorias_sin_respuesta(cp.estado_por_fuente)) > 0 as marca,
           cardinality(fuentes_de_peso_con_error(cp.estado_por_fuente)) > 0 as peso
      from client_profiles cp where cp.id = a.client_profile_id
  ) ap on true
  left join lateral (
    select cardinality(fuentes_obligatorias_sin_respuesta(cp.estado_por_fuente)) > 0 as marca,
           cardinality(fuentes_de_peso_con_error(cp.estado_por_fuente)) > 0 as peso
      from client_profiles cp where cp.id = k.client_profile_id
  ) kp on true
  -- La consulta vigente del buró de la institución, sólo para quien tiene un
  -- perfil: las marcas son de lo que se sabe de la persona, como sin buró.
  left join lateral (
    select v.id, v.estructura from buro_vigente_de_la_persona(c.id) v where p.id is not null
  ) b on true
  where c.id = any(p_clientes)
  on conflict (client_id) do update set
    cedula = excluded.cedula,
    ingreso_at = excluded.ingreso_at,
    es_sintetico = excluded.es_sintetico,
    nombre = excluded.nombre,
    edad = excluded.edad,
    provincia = excluded.provincia,
    perfil_id = excluded.perfil_id,
    perfil_at = excluded.perfil_at,
    perfil_origen = excluded.perfil_origen,
    lote_id = excluded.lote_id,
    structure_version = excluded.structure_version,
    fuente_segmento = excluded.fuente_segmento,
    fuente_piso_ingreso = excluded.fuente_piso_ingreso,
    fuente_estado = excluded.fuente_estado,
    fuente_corte = excluded.fuente_corte,
    empleos_vigentes = excluded.empleos_vigentes,
    consultas = excluded.consultas,
    analisis_id = excluded.analisis_id,
    analisis_at = excluded.analisis_at,
    score = excluded.score,
    recomendacion = excluded.recomendacion,
    indicador_riesgo = excluded.indicador_riesgo,
    indicador_historial = excluded.indicador_historial,
    rules_version = excluded.rules_version,
    fallo_tipo = excluded.fallo_tipo,
    veredicto_origen = excluded.veredicto_origen,
    ultima_actividad = excluded.ultima_actividad,
    estado = excluded.estado,
    hallazgos_control = excluded.hallazgos_control,
    tiene_bloqueante = excluded.tiene_bloqueante,
    ejes_ok = excluded.ejes_ok,
    consulta_util = excluded.consulta_util,
    fuentes_ok = excluded.fuentes_ok,
    indicios_ingreso = excluded.indicios_ingreso,
    perfil_laboral = excluded.perfil_laboral,
    fuentes_ingreso = excluded.fuentes_ingreso,
    tiene_demanda_cobro = excluded.tiene_demanda_cobro,
    calificacion_baja = excluded.calificacion_baja,
    tiene_mora = excluded.tiene_mora,
    bloqueo_activo = excluded.bloqueo_activo,
    es_independiente = excluded.es_independiente,
    empleo_vigente = excluded.empleo_vigente,
    es_jubilado = excluded.es_jubilado,
    es_pensionista = excluded.es_pensionista,
    respaldo_patrimonial = excluded.respaldo_patrimonial,
    valor_colateral = excluded.valor_colateral,
    analisis_ok_id = excluded.analisis_ok_id,
    score_ok = excluded.score_ok,
    recomendacion_ok = excluded.recomendacion_ok,
    actualizado_en = excluded.actualizado_en,
    consulta_buro_id = excluded.consulta_buro_id,
    analisis_parcial = excluded.analisis_parcial,
    analisis_sobre_consulta_incompleta = excluded.analisis_sobre_consulta_incompleta,
    consulta_posterior_incompleta = excluded.consulta_posterior_incompleta;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.registrar_aviso_de_la_api(p_client_id text, p_url text, p_secreto text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_nombre text := 'aviso_api_' || p_client_id;
  v_id uuid;
begin
  if p_url is not null and p_secreto !~ '^whsec_[A-Za-z0-9+/]{43}=$' then
    raise exception 'El secreto son 32 bytes en base64 con el prefijo whsec_.';
  end if;
  update api_clientes set aviso_url = p_url where client_id = p_client_id;
  if not found then
    raise exception 'Esa credencial no existe.';
  end if;
  select id into v_id from vault.secrets where name = v_nombre;
  if p_url is null then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(p_secreto, v_nombre, 'Firma de los avisos de la API (168)');
  else
    perform vault.update_secret(v_id, p_secreto);
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.registrar_evento(p_accion text, p_client_id uuid DEFAULT NULL::uuid, p_meta jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión no se registra nada';
  end if;
  if p_accion not in ('expediente.vista', 'exportacion.solicitudes', 'exportacion.lote',
                      'exportacion.informe_laboratorio', 'exportacion.conciliacion',
                      'exportacion.reporte_equifax') then
    raise exception 'Acción no registrable: %', p_accion;
  end if;
  insert into audit_log (actor, action, client_id, meta)
  values (auth.uid(), p_accion, p_client_id, coalesce(p_meta, '{}'::jsonb));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.resumen_fuentes_ingreso()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
with ultimo as (
  -- El último perfil de cada persona, sin las sintéticas (118), del resumen (124).
  select r.perfil_id as id, r.client_id, r.perfil_at as created_at, r.fuente_segmento, r.fuente_estado,
         r.fuente_piso_ingreso, r.fuente_corte, r.perfil_laboral, r.indicios_ingreso,
         r.fuentes_ingreso as f, r.cedula
  from resumen_por_persona r
  where r.perfil_id is not null and not r.es_sintetico
),
clasificado as (
  select u.* from ultimo u
  where u.fuente_segmento is not null
),
total as (select count(*)::numeric as n from clasificado),
nomina as (
  select c.id, (s->>'valor')::numeric as valor
  from clasificado c, jsonb_array_elements(coalesce(c.f->'senalesDeEscala', '[]')) s
  where s->>'senal' = 'nómina que paga'
),
respaldo as (
  select c.id, c.cedula, c.created_at, c.fuente_segmento, c.fuente_estado, c.f->>'motivoSegmento' as motivo, c.f->'paraConfirmar' as pedir
  from clasificado c
  where c.fuente_estado <> 'confirmada' and jsonb_array_length(coalesce(c.f->'paraConfirmar', '[]')) > 0
)
select jsonb_build_object(
  'total', (select n from total),
  'sinClasificar', (select count(*) from ultimo where fuente_segmento is null),
  'segmentos', coalesce((
    select jsonb_agg(jsonb_build_object('clave', fuente_segmento, 'n', n, 'pct', round(100 * n / nullif((select n from total), 0))) order by n desc)
    from (select fuente_segmento, count(*) as n from clasificado group by 1) x
  ), '[]'),
  'estados', coalesce((
    select jsonb_agg(jsonb_build_object('clave', fuente_estado, 'n', n, 'pct', round(100 * n / nullif((select n from total), 0))) order by n desc)
    from (select fuente_estado, count(*) as n from clasificado group by 1) x
  ), '[]'),
  'evidencias', coalesce((
    select jsonb_agg(jsonb_build_object('clave', clave, 'n', n) order by n desc)
    from (
      select e->>'evidencia' as clave, count(*) as n
      from clasificado c, jsonb_array_elements(coalesce(c.f->'fuentes', '[]')) e
      group by 1
    ) x
  ), '[]'),
  'conPiso', (select count(*) from clasificado where fuente_piso_ingreso > 0),
  'pisoPromedio', (select round(avg(fuente_piso_ingreso)) from clasificado where fuente_piso_ingreso > 0),
  'pisoTotal', (select round(coalesce(sum(fuente_piso_ingreso), 0)) from clasificado where fuente_piso_ingreso > 0),
  -- Sin los jubilados (089): dejaron de aportar porque se jubilaron.
  'desvinculados', (
    select count(*) from clasificado
    where f->>'apareceEnUltimoCorte' = 'false'
      and fuente_segmento not in ('jubilado', 'jubilado_con_ingreso_adicional')
  ),
  'corteDesactualizado', (select count(*) from clasificado where f->>'corteDesactualizado' = 'true'),
  'cortes', coalesce((
    select jsonb_agg(jsonb_build_array(fuente_corte, n) order by n desc)
    from (select fuente_corte, count(*) as n from clasificado where fuente_corte is not null group by 1) x
  ), '[]'),
  'corteVigente', corte_iess_vigente(),
  -- Perfil laboral (migración 085): cuántos son dependientes, independientes,
  -- las dos cosas a la vez, etc. Los perfiles sin la columna calculada
  -- cuentan aparte, para que el hueco se vea.
  'perfilesLaborales', coalesce((
    select jsonb_agg(jsonb_build_object('clave', coalesce(perfil_laboral, 'sin_calcular'), 'n', n, 'pct', round(100 * n / nullif((select n from total), 0))) order by n desc)
    from (select perfil_laboral, count(*) as n from clasificado group by 1) x
  ), '[]'),
  -- El cruce que motivó el perfil: de qué segmento son los que, además de
  -- trabajar para un tercero, tienen actividad propia.
  'dependientesConActividadPorSegmento', coalesce((
    select jsonb_agg(jsonb_build_object('clave', fuente_segmento, 'n', n) order by n desc)
    from (select fuente_segmento, count(*) as n from clasificado where perfil_laboral = 'dependiente_con_actividad_propia' group by 1) x
  ), '[]'),
  'nominaTotal', (select round(coalesce(sum(valor), 0)) from nomina where valor > 0),
  'conNomina', (select count(*) from nomina where valor > 0),
  'obligadosContabilidad', (
    select count(*) from clasificado c
    where exists (select 1 from jsonb_array_elements(coalesce(c.f->'senalesDeEscala', '[]')) s where s->>'senal' = 'obligado a llevar contabilidad')
  ),
  -- Indicios de ingreso mayor (089). Los perfiles sin la columna calculada
  -- cuentan aparte, igual que el perfil laboral.
  'indicios', jsonb_build_object(
    'conAlguno', (select count(*) from clasificado where coalesce(cardinality(indicios_ingreso), 0) > 0),
    'sinCalcular', (select count(*) from clasificado where indicios_ingreso is null),
    'soloRenta', (select count(*) from clasificado where indicios_ingreso = array['impuesto_a_la_renta']),
    'porClave', coalesce((
      select jsonb_agg(jsonb_build_object('clave', clave, 'n', n, 'pct', round(100 * n / nullif((select n from total), 0))) order by n desc)
      from (select unnest(indicios_ingreso) as clave, count(*) as n from clasificado group by 1) x
    ), '[]')
  ),
  'requierenRespaldoTotal', (select count(*) from respaldo),
  'requierenRespaldo', coalesce((
    select jsonb_agg(jsonb_build_object(
      'perfilId', id, 'cedula', cedula, 'segmento', fuente_segmento, 'estado', fuente_estado, 'motivo', motivo, 'pedir', pedir
    ) order by created_at desc)
    from (select * from respaldo order by created_at desc limit 50) x
  ), '[]')
);
$function$
;
CREATE OR REPLACE FUNCTION public.resumen_por_persona_al_cambiar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_clientes uuid[];
begin
  if tg_table_name = 'clients' then
    select array_agg(id) into v_clientes from nuevas;
  elsif tg_op = 'INSERT' then
    select array_agg(distinct client_id) into v_clientes from nuevas;
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct client_id) into v_clientes
      from (select client_id from nuevas union select client_id from viejas) x;
  else
    select array_agg(distinct client_id) into v_clientes from viejas;
  end if;
  if v_clientes is null then
    return null;
  end if;

  if tg_op = 'DELETE' then
    -- Borrar es la supresión de un titular (115): si el resumen no se
    -- pudiera rehacer, quedaría su nombre. Acá un error frena el borrado.
    perform refrescar_resumen_por_persona(v_clientes);
  else
    begin
      perform refrescar_resumen_por_persona(v_clientes);
    exception when others then
      raise warning 'resumen_por_persona: % en % (% personas): %', tg_op, tg_table_name, cardinality(v_clientes), sqlerrm;
    end;
  end if;
  return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.resumen_por_persona_al_cambiar_el_buro()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_clientes uuid[];
begin
  if not exists (select 1 from nuevas n join viejas v using (clave) where n.es_buro is distinct from v.es_buro) then
    return null;
  end if;
  select array_agg(distinct ce.client_id) into v_clientes
    from consultas_equifax ce
   where ce.client_id is not null and ce.ambiente = 'produccion';
  if v_clientes is null then
    return null;
  end if;
  begin
    perform refrescar_resumen_por_persona(v_clientes);
  exception when others then
    raise warning 'resumen_por_persona: al cambiar el buró (% personas): %', cardinality(v_clientes), sqlerrm;
  end;
  return null;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.suprimir_titular(p_cedula text, p_motivo text, p_responsable uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_cliente uuid;
  v_crudos text[];
  v_crudos_equifax text[];
  v_conteos jsonb := '{}'::jsonb;
  v_n integer;
  v_marca text := 'SUPRIMIDA';
begin
  if length(trim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'Falta el motivo de la supresión (quién la pidió y por qué, al menos 10 caracteres).';
  end if;
  if not exists (select 1 from profiles where id = p_responsable) then
    raise exception 'El responsable tiene que ser un usuario existente.';
  end if;

  -- Sin fila en clients puede haber igual lo guardado por la identificación
  -- (136): se borra eso y, si no hay nada, recién ahí no hay registro.
  select id into v_cliente from clients where cedula = p_cedula;

  select coalesce(array_agg(crudo_ruta) filter (where crudo_ruta is not null), '{}')
    into v_crudos from client_profiles where client_id = v_cliente;

  select coalesce(array_agg(crudo_ruta) filter (where crudo_ruta is not null), '{}')
    into v_crudos_equifax from consultas_equifax where client_id = v_cliente or identificacion = p_cedula;

  delete from estimaciones_de_ingreso where client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('estimaciones_de_ingreso', v_n);

  delete from solicitudes where client_id = v_cliente or identificacion = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('solicitudes', v_n);

  delete from analysis_results where client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('analisis', v_n);

  delete from client_profiles where client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('perfiles', v_n);

  delete from consultas_aval where client_id = v_cliente or identificacion = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('consultas_aval', v_n);

  delete from consultas_equifax where client_id = v_cliente or identificacion = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('consultas_equifax', v_n);

  delete from ingestion_runs where client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('corridas_de_ingesta', v_n);

  update llm_llamadas set client_id = null where client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('llamadas_al_modelo_desvinculadas', v_n);

  update lote_items set cedula = v_marca where cedula = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('items_de_lote', v_n);

  update lab_solicitudes set cedula = v_marca, client_id = null where cedula = p_cedula or client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('lab_solicitudes', v_n);

  update lab_operaciones set cedula = v_marca, client_id = null where cedula = p_cedula or client_id = v_cliente;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('lab_operaciones', v_n);

  update lab_corte_solicitudes set cedula = v_marca where cedula = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('lab_corte_solicitudes', v_n);

  update lab_corte_operaciones set cedula = v_marca, client_profile_id = null, analysis_result_id = null where cedula = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('lab_corte_operaciones', v_n);

  update lab_decisiones_institucion set cedula = v_marca where cedula = p_cedula;
  get diagnostics v_n = row_count; v_conteos := v_conteos || jsonb_build_object('lab_decisiones_institucion', v_n);

  if v_cliente is null and not exists (select 1 from jsonb_each_text(v_conteos) where value::integer > 0) then
    raise exception 'No hay ningún registro de esa cédula.';
  end if;

  v_conteos := v_conteos || jsonb_build_object('crudos_a_borrar', coalesce(array_length(v_crudos, 1), 0));
  v_conteos := v_conteos || jsonb_build_object('crudos_de_equifax_a_borrar', coalesce(array_length(v_crudos_equifax, 1), 0));

  insert into audit_log (actor, action, client_id, meta)
  values (p_responsable, 'titular.supresion', v_cliente,
          jsonb_build_object('motivo', trim(p_motivo), 'conteos', v_conteos, 'sin_persona', v_cliente is null));

  return jsonb_build_object('client_id', v_cliente, 'crudos', to_jsonb(v_crudos), 'crudos_equifax', to_jsonb(v_crudos_equifax), 'conteos', v_conteos);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.valor_de_antes(p_perfil jsonb, p_grupo text, p_campo text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select case
    when jsonb_typeof(p_perfil -> p_grupo -> p_campo) = 'null' then p_perfil -> p_grupo -> 'camposSinDato' -> p_campo
    else p_perfil -> p_grupo -> p_campo
  end
$function$
;
CREATE OR REPLACE FUNCTION public.version_del_esquema()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select max(version) from esquema_version;
$function$
;

-- ------------------------------------------------------------
-- Valores por omisión
-- ------------------------------------------------------------
alter table public."alertas" alter column "id" set default gen_random_uuid();
alter table public."alertas" alter column "created_at" set default now();
alter table public."analysis_results" alter column "id" set default gen_random_uuid();
alter table public."analysis_results" alter column "positives" set default '[]'::jsonb;
alter table public."analysis_results" alter column "negatives" set default '[]'::jsonb;
alter table public."analysis_results" alter column "missing_info" set default '[]'::jsonb;
alter table public."analysis_results" alter column "inconsistencies" set default '[]'::jsonb;
alter table public."analysis_results" alter column "created_at" set default now();
alter table public."analysis_results" alter column "client_profile_vinculo" set default 'exacto'::text;
alter table public."analysis_results" alter column "acciones_sugeridas" set default '[]'::jsonb;
alter table public."analysis_results" alter column "veredicto_origen" set default 'modelo'::text;
alter table public."api_avisos" alter column "id" set default gen_random_uuid();
alter table public."api_avisos" alter column "estado" set default 'pendiente'::text;
alter table public."api_avisos" alter column "ocurrido_el" set default now();
alter table public."api_avisos" alter column "intentos" set default 0;
alter table public."api_avisos" alter column "proximo_intento_el" set default now();
alter table public."api_clientes" alter column "sandbox" set default true;
alter table public."api_clientes" alter column "activo" set default true;
alter table public."api_clientes" alter column "creado_el" set default now();
alter table public."api_fichas" alter column "emitida_el" set default now();
alter table public."audit_log" alter column "id" set default gen_random_uuid();
alter table public."audit_log" alter column "meta" set default '{}'::jsonb;
alter table public."audit_log" alter column "created_at" set default now();
alter table public."aval_field_config" alter column "enabled" set default true;
alter table public."aval_field_config" alter column "updated_at" set default now();
alter table public."client_profiles" alter column "id" set default gen_random_uuid();
alter table public."client_profiles" alter column "created_at" set default now();
alter table public."client_profiles" alter column "origen" set default 'consulta'::text;
alter table public."clients" alter column "id" set default gen_random_uuid();
alter table public."clients" alter column "created_at" set default now();
alter table public."clients" alter column "es_sintetico" set default false;
alter table public."config_operativa" alter column "actualizado_at" set default now();
alter table public."consultas_aval" alter column "id" set default gen_random_uuid();
alter table public."consultas_aval" alter column "tipo_identificacion" set default 'C'::text;
alter table public."consultas_aval" alter column "origen" set default 'consulta'::text;
alter table public."consultas_aval" alter column "created_at" set default now();
alter table public."consultas_aval" alter column "ambiente" set default 'prueba'::text;
alter table public."consultas_equifax" alter column "id" set default gen_random_uuid();
alter table public."consultas_equifax" alter column "tipo_identificacion" set default 'C'::text;
alter table public."consultas_equifax" alter column "cabeceras_respuesta" set default '{}'::jsonb;
alter table public."consultas_equifax" alter column "parametros" set default '{}'::jsonb;
alter table public."consultas_equifax" alter column "intentos" set default 1;
alter table public."consultas_equifax" alter column "origen" set default 'consulta'::text;
alter table public."consultas_equifax" alter column "ambiente" set default 'prueba'::text;
alter table public."consultas_equifax" alter column "created_at" set default now();
alter table public."criterio_versiones" alter column "id" set default gen_random_uuid();
alter table public."criterio_versiones" alter column "numero" set default nextval('public.criterio_version_numero_seq'::regclass);
alter table public."criterio_versiones" alter column "ajustes" set default '[]'::jsonb;
alter table public."criterio_versiones" alter column "created_at" set default now();
alter table public."despliegues" alter column "id" set default gen_random_uuid();
alter table public."despliegues" alter column "desplegado_en" set default now();
alter table public."ejecuciones_operativas" alter column "id" set default gen_random_uuid();
alter table public."ejecuciones_operativas" alter column "argumentos" set default '[]'::jsonb;
alter table public."ejecuciones_operativas" alter column "estado" set default 'en_curso'::text;
alter table public."ejecuciones_operativas" alter column "detalle" set default '{}'::jsonb;
alter table public."ejecuciones_operativas" alter column "iniciada_en" set default now();
alter table public."esquema_version" alter column "aplicada_en" set default now();
alter table public."estandares_de_institucion" alter column "id" set default gen_random_uuid();
alter table public."estandares_de_institucion" alter column "creado_en" set default now();
alter table public."estimaciones_de_ingreso" alter column "creada_el" set default now();
alter table public."estimaciones_de_ingreso" alter column "sin_dato" set default '{}'::text[];
alter table public."fuente_grupo" alter column "created_at" set default now();
alter table public."fuentes_ingreso_versiones" alter column "vigente_desde" set default now();
alter table public."fuentes_ingreso_versiones" alter column "created_at" set default now();
alter table public."incidentes" alter column "id" set default gen_random_uuid();
alter table public."incidentes" alter column "inicio" set default now();
alter table public."incidentes" alter column "chequeos_fallidos" set default 1;
alter table public."incidentes" alter column "created_at" set default now();
alter table public."ingestion_runs" alter column "id" set default gen_random_uuid();
alter table public."ingestion_runs" alter column "status" set default 'en_progreso'::public.ingestion_status_t;
alter table public."ingestion_runs" alter column "created_at" set default now();
alter table public."ingresos_totales_estimados" alter column "id" set default gen_random_uuid();
alter table public."ingresos_totales_estimados" alter column "creada_el" set default now();
alter table public."lab_cargas" alter column "id" set default gen_random_uuid();
alter table public."lab_cargas" alter column "es_sintetica" set default false;
alter table public."lab_cargas" alter column "estado" set default 'cargando'::text;
alter table public."lab_cargas" alter column "created_at" set default now();
alter table public."lab_catalogo_variables" alter column "uso" set default 'decision'::text;
alter table public."lab_catalogo_variables" alter column "en_perfil_del_modelo" set default true;
alter table public."lab_catalogo_variables" alter column "activa" set default true;
alter table public."lab_cortes" alter column "id" set default gen_random_uuid();
alter table public."lab_cortes" alter column "filtros" set default '{}'::jsonb;
alter table public."lab_cortes" alter column "congelado_en" set default now();
alter table public."lab_decisiones_institucion" alter column "id" set default gen_random_uuid();
alter table public."lab_definiciones_default" alter column "id" set default gen_random_uuid();
alter table public."lab_definiciones_default" alter column "cuenta_castigo" set default true;
alter table public."lab_definiciones_default" alter column "cuenta_reestructuracion" set default true;
alter table public."lab_definiciones_default" alter column "cuenta_judicial" set default true;
alter table public."lab_definiciones_default" alter column "sistemas" set default '{bancos,cooperativas,mutualistas,retail_grande}'::text[];
alter table public."lab_definiciones_default" alter column "retail_monto_minimo" set default 2000;
alter table public."lab_definiciones_default" alter column "created_at" set default now();
alter table public."lab_eventos" alter column "id" set default gen_random_uuid();
alter table public."lab_eventos" alter column "detalle" set default '{}'::jsonb;
alter table public."lab_instituciones" alter column "id" set default gen_random_uuid();
alter table public."lab_instituciones" alter column "tipo" set default 'cooperativa'::text;
alter table public."lab_instituciones" alter column "estado" set default 'activa'::text;
alter table public."lab_instituciones" alter column "created_at" set default now();
alter table public."lab_operaciones" alter column "id" set default gen_random_uuid();
alter table public."lab_operaciones" alter column "analisis_fallido" set default false;
alter table public."lab_propuestas" alter column "id" set default gen_random_uuid();
alter table public."lab_propuestas" alter column "evidencia" set default '[]'::jsonb;
alter table public."lab_propuestas" alter column "estado" set default 'borrador'::text;
alter table public."lab_propuestas" alter column "es_sintetica" set default false;
alter table public."lab_propuestas" alter column "created_at" set default now();
alter table public."lab_proyectos" alter column "id" set default gen_random_uuid();
alter table public."lab_proyectos" alter column "estado" set default 'en_curso'::text;
alter table public."lab_proyectos" alter column "created_at" set default now();
alter table public."lab_reconsultas" alter column "id" set default gen_random_uuid();
alter table public."lab_resultados" alter column "id" set default gen_random_uuid();
alter table public."lab_resultados" alter column "created_at" set default now();
alter table public."lab_resultados" alter column "origen" set default 'base'::text;
alter table public."lab_simulacion_verdad" alter column "eventos" set default '[]'::jsonb;
alter table public."lab_simulacion_verdad" alter column "motivos" set default '[]'::jsonb;
alter table public."lab_simulacion_verdad" alter column "se_puso_al_dia" set default false;
alter table public."lab_solicitudes" alter column "id" set default gen_random_uuid();
alter table public."lab_tablas_calificacion" alter column "created_at" set default now();
alter table public."lab_variables_candidatas" alter column "id" set default gen_random_uuid();
alter table public."lab_variables_candidatas" alter column "estado" set default 'descubierta'::text;
alter table public."lab_variables_candidatas" alter column "evidencia" set default '{}'::jsonb;
alter table public."lab_variables_candidatas" alter column "historial" set default '[]'::jsonb;
alter table public."lab_variables_candidatas" alter column "created_at" set default now();
alter table public."lab_variables_candidatas" alter column "actualizada_en" set default now();
alter table public."llm_llamadas" alter column "id" set default gen_random_uuid();
alter table public."llm_llamadas" alter column "contexto" set default '{}'::jsonb;
alter table public."llm_llamadas" alter column "tokens_entrada" set default 0;
alter table public."llm_llamadas" alter column "tokens_salida" set default 0;
alter table public."llm_llamadas" alter column "tokens_cache_escritura" set default 0;
alter table public."llm_llamadas" alter column "tokens_cache_lectura" set default 0;
alter table public."llm_llamadas" alter column "es_prueba" set default false;
alter table public."llm_llamadas" alter column "created_at" set default now();
alter table public."llm_llamadas" alter column "origen_medicion" set default 'medida'::text;
alter table public."llm_llamadas" alter column "tarifa" set default 'estandar'::text;
alter table public."llm_precios" alter column "id" set default gen_random_uuid();
alter table public."llm_precios" alter column "usd_cache_escritura" set default 0;
alter table public."llm_precios" alter column "usd_cache_lectura" set default 0;
alter table public."llm_precios" alter column "created_at" set default now();
alter table public."lote_items" alter column "id" set default gen_random_uuid();
alter table public."lote_items" alter column "estado" set default 'pendiente'::text;
alter table public."lote_items" alter column "intentos" set default 0;
alter table public."lote_items" alter column "created_at" set default now();
alter table public."lotes" alter column "id" set default gen_random_uuid();
alter table public."lotes" alter column "estado" set default 'preparado'::text;
alter table public."lotes" alter column "total_lineas" set default 0;
alter table public."lotes" alter column "total_validas" set default 0;
alter table public."lotes" alter column "total_duplicadas" set default 0;
alter table public."lotes" alter column "total_descartadas" set default 0;
alter table public."lotes" alter column "created_at" set default now();
alter table public."modelos_de_ingreso" alter column "id" set default gen_random_uuid();
alter table public."modelos_de_ingreso" alter column "estado" set default 'candidato'::text;
alter table public."modelos_de_ingreso" alter column "publicado_el" set default now();
alter table public."modelos_de_ingreso" alter column "tipo" set default 'ingreso'::text;
alter table public."profiles" alter column "rol" set default 'analista'::text;
alter table public."profiles" alter column "created_at" set default now();
alter table public."profiles" alter column "updated_at" set default now();
alter table public."proveedor_info_1_resource_config" alter column "enabled" set default true;
alter table public."proveedor_info_1_resource_config" alter column "updated_at" set default now();
alter table public."proveedores" alter column "activo" set default true;
alter table public."proveedores" alter column "created_at" set default now();
alter table public."proveedores" alter column "es_buro" set default false;
alter table public."resumen_por_persona" alter column "es_sintetico" set default false;
alter table public."resumen_por_persona" alter column "consultas" set default 0;
alter table public."resumen_por_persona" alter column "hallazgos_control" set default 0;
alter table public."resumen_por_persona" alter column "tiene_bloqueante" set default false;
alter table public."resumen_por_persona" alter column "ejes_ok" set default 0;
alter table public."resumen_por_persona" alter column "consulta_util" set default false;
alter table public."resumen_por_persona" alter column "actualizado_en" set default now();
alter table public."resumen_por_persona" alter column "analisis_parcial" set default false;
alter table public."resumen_por_persona" alter column "analisis_sobre_consulta_incompleta" set default false;
alter table public."resumen_por_persona" alter column "consulta_posterior_incompleta" set default false;
alter table public."scoring_rules_versions" alter column "id" set default gen_random_uuid();
alter table public."scoring_rules_versions" alter column "weights" set default '{}'::jsonb;
alter table public."scoring_rules_versions" alter column "created_at" set default now();
alter table public."servicio_estado" alter column "estado" set default 'desconocido'::text;
alter table public."servicio_estado" alter column "desde" set default now();
alter table public."solicitudes" alter column "id" set default gen_random_uuid();
alter table public."solicitudes" alter column "creada_el" set default now();
alter table public."solicitudes" alter column "actualizada_el" set default now();
alter table public."solicitudes" alter column "producto" set default 'consumo'::text;
alter table public."solicitudes" alter column "estado" set default 'en_evaluacion'::text;
alter table public."solicitudes" alter column "pasos" set default '[]'::jsonb;
alter table public."solicitudes" alter column "decisiones" set default '[]'::jsonb;
alter table public."solicitudes" alter column "origen" set default 'pantalla'::text;
alter table public."solicitudes" alter column "intentos" set default 0;
alter table public."solicitudes" alter column "requisitos_recibidos" set default '[]'::jsonb;
alter table public."standard_profile_field_config" alter column "enabled" set default true;
alter table public."standard_profile_field_config" alter column "updated_at" set default now();
alter table public."standard_profile_segment_config" alter column "modo" set default 'con_datos'::text;
alter table public."standard_profile_segment_config" alter column "updated_at" set default now();

-- ------------------------------------------------------------
-- Claves primarias, únicas y controles
-- ------------------------------------------------------------
alter table public."alertas" add constraint "alertas_pkey" PRIMARY KEY (id);
alter table public."analysis_results" add constraint "analysis_results_pkey" PRIMARY KEY (id);
alter table public."api_aserciones" add constraint "api_aserciones_pkey" PRIMARY KEY (client_id, huella);
alter table public."api_avisos" add constraint "api_avisos_pkey" PRIMARY KEY (id);
alter table public."api_clientes" add constraint "api_clientes_pkey" PRIMARY KEY (client_id);
alter table public."api_consumo" add constraint "api_consumo_pkey" PRIMARY KEY (quien, tope, ventana);
alter table public."api_fichas" add constraint "api_fichas_pkey" PRIMARY KEY (huella);
alter table public."audit_log" add constraint "audit_log_pkey" PRIMARY KEY (id);
alter table public."aval_field_config" add constraint "aval_field_config_pkey" PRIMARY KEY (grupo, campo);
alter table public."client_profiles" add constraint "client_profiles_pkey" PRIMARY KEY (id);
alter table public."clients" add constraint "clients_pkey" PRIMARY KEY (id);
alter table public."config_operativa" add constraint "config_operativa_pkey" PRIMARY KEY (clave);
alter table public."consultas_aval" add constraint "consultas_aval_pkey" PRIMARY KEY (id);
alter table public."consultas_equifax" add constraint "consultas_equifax_pkey" PRIMARY KEY (id);
alter table public."consultas_por_dia" add constraint "consultas_por_dia_pkey" PRIMARY KEY (dia);
alter table public."consultas_por_dia_y_fuente" add constraint "consultas_por_dia_y_fuente_pkey" PRIMARY KEY (dia, fuente);
alter table public."criterio_versiones" add constraint "criterio_versiones_pkey" PRIMARY KEY (id);
alter table public."despliegues" add constraint "despliegues_pkey" PRIMARY KEY (id);
alter table public."ejecuciones_operativas" add constraint "ejecuciones_operativas_pkey" PRIMARY KEY (id);
alter table public."equifax_analisis_credito" add constraint "equifax_analisis_credito_pkey" PRIMARY KEY (consulta_equifax_id);
alter table public."equifax_codeudor_garante" add constraint "equifax_codeudor_garante_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_consultas_recibidas" add constraint "equifax_consultas_recibidas_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_creditos" add constraint "equifax_creditos_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_deuda_por_sistema_y_mes" add constraint "equifax_deuda_por_sistema_y_mes_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_historia_mensual" add constraint "equifax_historia_mensual_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_indicadores_por_periodo" add constraint "equifax_indicadores_por_periodo_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_operaciones" add constraint "equifax_operaciones_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_resumen" add constraint "equifax_resumen_pkey" PRIMARY KEY (consulta_equifax_id);
alter table public."equifax_scores" add constraint "equifax_scores_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_tarjetas" add constraint "equifax_tarjetas_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."equifax_vencimientos" add constraint "equifax_vencimientos_pkey" PRIMARY KEY (consulta_equifax_id, orden);
alter table public."esquema_version" add constraint "esquema_version_pkey" PRIMARY KEY (version);
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_pkey" PRIMARY KEY (id);
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_pkey" PRIMARY KEY (id);
alter table public."fuente_grupo" add constraint "fuente_grupo_pkey" PRIMARY KEY (fuente, grupo);
alter table public."fuentes_ingreso_versiones" add constraint "fuentes_ingreso_versiones_pkey" PRIMARY KEY (version);
alter table public."incidentes" add constraint "incidentes_pkey" PRIMARY KEY (id);
alter table public."ingestion_runs" add constraint "ingestion_runs_pkey" PRIMARY KEY (id);
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_pkey" PRIMARY KEY (id);
alter table public."lab_cargas" add constraint "lab_cargas_pkey" PRIMARY KEY (id);
alter table public."lab_catalogo_variables" add constraint "lab_catalogo_variables_pkey" PRIMARY KEY (id);
alter table public."lab_corte_operaciones" add constraint "lab_corte_operaciones_pkey" PRIMARY KEY (corte_id, operacion_id);
alter table public."lab_corte_solicitudes" add constraint "lab_corte_solicitudes_pkey" PRIMARY KEY (corte_id, solicitud_id);
alter table public."lab_cortes" add constraint "lab_cortes_pkey" PRIMARY KEY (id);
alter table public."lab_decisiones_institucion" add constraint "lab_decisiones_institucion_pkey" PRIMARY KEY (id);
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_pkey" PRIMARY KEY (id);
alter table public."lab_eventos" add constraint "lab_eventos_pkey" PRIMARY KEY (id);
alter table public."lab_instituciones" add constraint "lab_instituciones_pkey" PRIMARY KEY (id);
alter table public."lab_operaciones" add constraint "lab_operaciones_pkey" PRIMARY KEY (id);
alter table public."lab_propuestas" add constraint "lab_propuestas_pkey" PRIMARY KEY (id);
alter table public."lab_proyectos" add constraint "lab_proyectos_pkey" PRIMARY KEY (id);
alter table public."lab_reconsultas" add constraint "lab_reconsultas_pkey" PRIMARY KEY (id);
alter table public."lab_resultados" add constraint "lab_resultados_pkey" PRIMARY KEY (id);
alter table public."lab_simulacion_verdad" add constraint "lab_simulacion_verdad_pkey" PRIMARY KEY (solicitud_id);
alter table public."lab_solicitudes" add constraint "lab_solicitudes_pkey" PRIMARY KEY (id);
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_pkey" PRIMARY KEY (version, sistema, categoria);
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_pkey" PRIMARY KEY (id);
alter table public."llm_llamadas" add constraint "llm_llamadas_pkey" PRIMARY KEY (id);
alter table public."llm_precios" add constraint "llm_precios_pkey" PRIMARY KEY (id);
alter table public."lote_items" add constraint "lote_items_pkey" PRIMARY KEY (id);
alter table public."lotes" add constraint "lotes_pkey" PRIMARY KEY (id);
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_pkey" PRIMARY KEY (id);
alter table public."profiles" add constraint "profiles_pkey" PRIMARY KEY (id);
alter table public."proveedor_info_1_resource_config" add constraint "proveedor_info_1_resource_config_pkey" PRIMARY KEY (recurso);
alter table public."proveedores" add constraint "proveedores_pkey" PRIMARY KEY (clave);
alter table public."resumen_por_persona" add constraint "resumen_por_persona_pkey" PRIMARY KEY (client_id);
alter table public."scoring_rules_versions" add constraint "scoring_rules_versions_pkey" PRIMARY KEY (id);
alter table public."servicio_estado" add constraint "servicio_estado_pkey" PRIMARY KEY (componente);
alter table public."solicitudes" add constraint "solicitudes_pkey" PRIMARY KEY (id);
alter table public."standard_profile_field_config" add constraint "standard_profile_field_config_pkey" PRIMARY KEY (grupo, campo);
alter table public."standard_profile_segment_config" add constraint "standard_profile_segment_config_pkey" PRIMARY KEY (grupo);
alter table public."alertas" add constraint "alertas_tipo_referencia_key" UNIQUE (tipo, referencia);
alter table public."api_avisos" add constraint "api_avisos_solicitud_id_key" UNIQUE (solicitud_id);
alter table public."clients" add constraint "clients_cedula_key" UNIQUE (cedula);
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_version_key" UNIQUE (version);
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_vigente_desde_key" UNIQUE (vigente_desde);
alter table public."lab_decisiones_institucion" add constraint "lab_decisiones_institucion_carga_id_cedula_fecha_solicitud_key" UNIQUE (carga_id, cedula, fecha_solicitud);
alter table public."lab_instituciones" add constraint "lab_instituciones_nombre_key" UNIQUE (nombre);
alter table public."lab_operaciones" add constraint "lab_operaciones_carga_id_numero_operacion_key" UNIQUE (carga_id, numero_operacion);
alter table public."lab_proyectos" add constraint "lab_proyectos_institucion_id_nombre_key" UNIQUE (institucion_id, nombre);
alter table public."lab_reconsultas" add constraint "lab_reconsultas_solicitud_id_key" UNIQUE (solicitud_id);
alter table public."lab_solicitudes" add constraint "lab_solicitudes_carga_id_cedula_key" UNIQUE (carga_id, cedula);
alter table public."llm_precios" add constraint "llm_precios_modelo_vigente_desde_key" UNIQUE (modelo, vigente_desde);
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_huella_sha256_key" UNIQUE (huella_sha256);
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_version_nivel_key" UNIQUE (version, nivel);
alter table public."scoring_rules_versions" add constraint "scoring_rules_versions_version_key" UNIQUE (version);
alter table public."alertas" add constraint "alertas_estado_check" CHECK ((estado = ANY (ARRAY['enviada'::text, 'sin_canal'::text, 'fallida'::text])));
alter table public."analysis_results" add constraint "analysis_results_client_profile_vinculo_check" CHECK ((client_profile_vinculo = ANY (ARRAY['exacto'::text, 'inferido_anterior'::text, 'inferido_posterior'::text, 'sin_perfil'::text])));
alter table public."analysis_results" add constraint "analysis_results_crediscope_score_check" CHECK (((crediscope_score >= 1) AND (crediscope_score <= 999)));
alter table public."analysis_results" add constraint "analysis_results_indicador_historial_check" CHECK (((indicador_historial IS NULL) OR (indicador_historial = ANY (ARRAY['excelente'::text, 'bueno'::text, 'regular'::text, 'malo'::text, 'sin historial'::text]))));
alter table public."analysis_results" add constraint "analysis_results_indicador_riesgo_check" CHECK (((indicador_riesgo IS NULL) OR (indicador_riesgo = ANY (ARRAY['muy bajo'::text, 'bajo'::text, 'moderado'::text, 'alto'::text, 'muy alto'::text]))));
alter table public."analysis_results" add constraint "analysis_results_recomendacion_check" CHECK ((recomendacion = ANY (ARRAY['aprobar'::text, 'revisar'::text, 'observar'::text, 'negar'::text])));
alter table public."analysis_results" add constraint "analysis_results_salida_base_valida" CHECK ((salida_base = ANY (ARRAY['aprobacion_directa'::text, 'aprobar'::text, 'cambio_de_condiciones'::text, 'condicionado'::text, 'revisar'::text, 'negar'::text])));
alter table public."analysis_results" add constraint "analysis_results_salida_valida" CHECK ((salida = ANY (ARRAY['aprobacion_directa'::text, 'aprobar'::text, 'cambio_de_condiciones'::text, 'condicionado'::text, 'revisar'::text, 'negar'::text])));
alter table public."analysis_results" add constraint "analysis_results_veredicto_origen_check" CHECK ((veredicto_origen = ANY (ARRAY['modelo'::text, 'control_bloqueo'::text, 'sin_veredicto'::text])));
alter table public."api_aserciones" add constraint "api_aserciones_huella_check" CHECK ((huella ~ '^[0-9a-f]{64}$'::text));
alter table public."api_avisos" add constraint "api_avisos_estado_check" CHECK ((estado = ANY (ARRAY['pendiente'::text, 'entregado'::text, 'no_entregado'::text])));
alter table public."api_clientes" add constraint "api_clientes_alcances_check" CHECK (((cardinality(alcances) > 0) AND (alcances <@ ARRAY['evaluaciones:crear'::text, 'evaluaciones:leer'::text, 'decisiones:escribir'::text, 'simulaciones:crear'::text, 'capacidades:crear'::text, 'estimaciones:crear'::text])));
alter table public."api_clientes" add constraint "api_clientes_aviso_url_check" CHECK (((aviso_url IS NULL) OR ((length(aviso_url) <= 500) AND (aviso_url ~ '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9](/[^\s#]*)?$'::text))));
alter table public."api_clientes" add constraint "api_clientes_claves_publicas_check" CHECK (((jsonb_typeof(claves_publicas) = 'array'::text) AND (jsonb_array_length(claves_publicas) >= 1) AND (jsonb_array_length(claves_publicas) <= 3) AND (NOT jsonb_path_exists(claves_publicas, '$[*]."d"'::jsonpath))));
alter table public."api_clientes" add constraint "api_clientes_client_id_check" CHECK ((client_id ~ '^[a-z0-9][a-z0-9-]{2,63}$'::text));
alter table public."api_clientes" add constraint "api_clientes_ips_permitidas_check" CHECK (((cardinality(ips_permitidas) > 0) AND (NOT (('0.0.0.0/0'::cidr)::inet = ANY ((ips_permitidas)::inet[]))) AND (NOT (('::/0'::cidr)::inet = ANY ((ips_permitidas)::inet[])))));
alter table public."api_clientes" add constraint "api_clientes_nombre_check" CHECK ((length(btrim(nombre)) > 0));
alter table public."api_consumo" add constraint "api_consumo_usados_check" CHECK ((usados > 0));
alter table public."api_fichas" add constraint "api_fichas_huella_check" CHECK ((huella ~ '^[0-9a-f]{64}$'::text));
alter table public."client_profiles" add constraint "client_profiles_origen_check" CHECK ((origen = ANY (ARRAY['consulta'::text, 'lote'::text])));
alter table public."clients" add constraint "clients_cedula_bien_formada" CHECK (public.cedula_bien_formada(cedula));
alter table public."consultas_aval" add constraint "consultas_aval_ambiente_check" CHECK ((ambiente = ANY (ARRAY['prueba'::text, 'produccion'::text])));
alter table public."consultas_aval" add constraint "consultas_aval_origen_check" CHECK ((origen = ANY (ARRAY['consulta'::text, 'lote'::text])));
alter table public."consultas_aval" add constraint "consultas_aval_tipo_check" CHECK ((tipo_identificacion = ANY (ARRAY['C'::text, 'R'::text, 'E'::text, 'P'::text, 'F'::text])));
alter table public."consultas_equifax" add constraint "consultas_equifax_ambiente_check" CHECK ((ambiente = ANY (ARRAY['prueba'::text, 'produccion'::text])));
alter table public."consultas_equifax" add constraint "consultas_equifax_base_legal_check" CHECK ((length(TRIM(BOTH FROM base_legal)) >= 10));
alter table public."consultas_equifax" add constraint "consultas_equifax_crudo_en_algun_lado" CHECK (((respuesta_cruda IS NOT NULL) OR (crudo_ruta IS NOT NULL)));
alter table public."consultas_equifax" add constraint "consultas_equifax_origen_check" CHECK ((origen = ANY (ARRAY['consulta'::text, 'lote'::text, 'api'::text])));
alter table public."consultas_equifax" add constraint "consultas_equifax_tipo_check" CHECK ((tipo_identificacion = 'C'::text));
alter table public."ejecuciones_operativas" add constraint "ejecuciones_operativas_check" CHECK (((estado = 'en_curso'::text) = (terminada_en IS NULL)));
alter table public."ejecuciones_operativas" add constraint "ejecuciones_operativas_estado_check" CHECK ((estado = ANY (ARRAY['en_curso'::text, 'terminada'::text, 'fallida'::text])));
alter table public."ejecuciones_operativas" add constraint "ejecuciones_operativas_filas_check" CHECK (((filas IS NULL) OR (filas >= 0)));
alter table public."ejecuciones_operativas" add constraint "ejecuciones_operativas_modo_check" CHECK ((modo = ANY (ARRAY['aplicar'::text, 'seco'::text])));
alter table public."equifax_creditos" add constraint "equifax_creditos_origen_check" CHECK ((origen = ANY (ARRAY['creditos_otorgados'::text, 'operaciones_canceladas'::text])));
alter table public."equifax_deuda_por_sistema_y_mes" add constraint "equifax_deuda_por_sistema_y_mes_origen_check" CHECK ((origen = ANY (ARRAY['resumen_actual'::text, 'deuda_historica'::text, 'evolucion'::text])));
alter table public."equifax_deuda_por_sistema_y_mes" add constraint "equifax_deuda_por_sistema_y_mes_sistema_check" CHECK ((sistema = ANY (ARRAY['bancos'::text, 'cooperativas'::text, 'comercial'::text])));
alter table public."equifax_historia_mensual" add constraint "equifax_historia_mensual_rol_check" CHECK ((rol = ANY (ARRAY['titular'::text, 'codeudor'::text, 'garante'::text, 'otro'::text])));
alter table public."equifax_historia_mensual" add constraint "equifax_historia_mensual_sistema_check" CHECK ((sistema = ANY (ARRAY['bancos'::text, 'cooperativas'::text, 'comercial'::text])));
alter table public."equifax_operaciones" add constraint "equifax_operaciones_rol_check" CHECK ((rol = ANY (ARRAY['titular'::text, 'codeudor'::text, 'garante'::text, 'otro'::text])));
alter table public."equifax_operaciones" add constraint "equifax_operaciones_sistema_check" CHECK ((sistema = ANY (ARRAY['bancos'::text, 'cooperativas'::text, 'comercial'::text])));
alter table public."equifax_scores" add constraint "equifax_scores_tipo_check" CHECK ((tipo = ANY (ARRAY['score'::text, 'inclusion'::text, 'sobreendeudamiento'::text, 'historico'::text])));
alter table public."equifax_tarjetas" add constraint "equifax_tarjetas_estado_check" CHECK ((estado = ANY (ARRAY['vigente'::text, 'cancelada'::text])));
alter table public."equifax_vencimientos" add constraint "equifax_vencimientos_origen_check" CHECK ((origen = ANY (ARRAY['estructura_vencimiento'::text, 'detalle_estructura_vencimiento'::text, 'saldos_por_vencer'::text])));
alter table public."equifax_vencimientos" add constraint "equifax_vencimientos_sistema_check" CHECK (((sistema IS NULL) OR (sistema = ANY (ARRAY['bancos'::text, 'cooperativas'::text, 'comercial'::text]))));
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_check" CHECK (((jsonb_typeof(contenido) = 'object'::text) AND ((contenido ->> 'forma'::text) = 'estandar-forma-v1'::text) AND ((contenido ->> 'plantilla'::text) = plantilla)));
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_huella_check" CHECK ((huella ~ '^[0-9a-f]{64}$'::text));
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_pedido_por_check" CHECK ((length(btrim(pedido_por)) > 0));
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_plantilla_check" CHECK ((plantilla = ANY (ARRAY['base'::text, 'conservadora'::text, 'optimista'::text])));
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_version_check" CHECK ((version ~ '^estandar-v[0-9]+$'::text));
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_cuantiles_log_check" CHECK ((cardinality(cuantiles_log) = 12));
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_nivel_check" CHECK ((nivel = ANY (ARRAY[1, 2])));
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_check" CHECK (((desde <= total) AND (total <= hasta)));
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_confianza_check" CHECK ((confianza = ANY (ARRAY['alta'::text, 'media'::text, 'baja'::text])));
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_desde_check" CHECK ((desde > 0));
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_total_check" CHECK ((total > 0));
alter table public."lab_cargas" add constraint "lab_cargas_check" CHECK (((origen = 'sintetica'::text) = es_sintetica));
alter table public."lab_cargas" add constraint "lab_cargas_estado_check" CHECK ((estado = ANY (ARRAY['cargando'::text, 'lista'::text, 'con_errores'::text, 'anulada'::text])));
alter table public."lab_cargas" add constraint "lab_cargas_origen_check" CHECK ((origen = ANY (ARRAY['ifi'::text, 'sintetica'::text, 'reconsulta_buro'::text])));
alter table public."lab_catalogo_variables" add constraint "lab_catalogo_variables_tipo_check" CHECK ((tipo = ANY (ARRAY['numero'::text, 'booleano'::text, 'categoria'::text])));
alter table public."lab_catalogo_variables" add constraint "lab_catalogo_variables_uso_check" CHECK ((uso = ANY (ARRAY['decision'::text, 'protegida'::text])));
alter table public."lab_corte_operaciones" add constraint "lab_corte_operaciones_fuente_puntaje_check" CHECK ((fuente_puntaje = ANY (ARRAY['analisis'::text, 'sintetico'::text])));
alter table public."lab_corte_solicitudes" add constraint "lab_corte_solicitudes_origen_resultado_check" CHECK ((origen_resultado = ANY (ARRAY['archivo'::text, 'buro'::text])));
alter table public."lab_cortes" add constraint "lab_cortes_ventana_meses_check" CHECK ((ventana_meses = ANY (ARRAY[12, 24])));
alter table public."lab_decisiones_institucion" add constraint "lab_decisiones_institucion_cedula_check" CHECK ((cedula ~ '^[0-9]{10}$'::text));
alter table public."lab_decisiones_institucion" add constraint "lab_decisiones_institucion_decision_check" CHECK ((decision = ANY (ARRAY['negada'::text, 'desistio'::text, 'en_tramite'::text])));
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_calificacion_peor_que_check" CHECK ((calificacion_peor_que = ANY (ARRAY['A1'::text, 'A2'::text, 'A3'::text, 'B1'::text, 'B2'::text, 'C1'::text, 'C2'::text, 'D'::text])));
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_dias_mora_mas_de_check" CHECK ((dias_mora_mas_de >= 0));
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_dias_mora_minimo_check" CHECK ((dias_mora_minimo > 0));
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_dias_observacion_check" CHECK ((dias_observacion > 0));
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_retail_deuda_mas_de_check" CHECK ((retail_deuda_mas_de >= (0)::numeric));
alter table public."lab_eventos" add constraint "lab_eventos_clase_check" CHECK ((clase = ANY (ARRAY['coherencia'::text, 'causa_interna'::text, 'causa_externa'::text, 'consecuencia'::text, 'protege'::text])));
alter table public."lab_eventos" add constraint "lab_eventos_tipo_check" CHECK ((tipo = ANY (ARRAY['credito_institucion'::text, 'credito_otra_institucion'::text, 'mora_credito_previo'::text, 'demanda_cobro'::text, 'demanda_civil'::text, 'pension_alimenticia'::text, 'proceso_fiscalia'::text, 'perdida_trabajo'::text, 'cierre_negocio'::text, 'trabajo_nuevo'::text])));
alter table public."lab_instituciones" add constraint "lab_instituciones_estado_check" CHECK ((estado = ANY (ARRAY['activa'::text, 'inactiva'::text])));
alter table public."lab_instituciones" add constraint "lab_instituciones_ruc_check" CHECK (((ruc IS NULL) OR (ruc ~ '^[0-9]{13}$'::text)));
alter table public."lab_instituciones" add constraint "lab_instituciones_tipo_check" CHECK ((tipo = ANY (ARRAY['cooperativa'::text, 'banco'::text, 'mutualista'::text, 'financiera'::text, 'casa_comercial'::text, 'otra'::text])));
alter table public."lab_operaciones" add constraint "lab_operaciones_cedula_check" CHECK ((cedula ~ '^[0-9]{10}$'::text));
alter table public."lab_operaciones" add constraint "lab_operaciones_cuota_mensual_check" CHECK ((cuota_mensual > (0)::numeric));
alter table public."lab_operaciones" add constraint "lab_operaciones_dias_mora_max_12m_check" CHECK ((dias_mora_max_12m >= 0));
alter table public."lab_operaciones" add constraint "lab_operaciones_dias_mora_max_24m_check" CHECK ((dias_mora_max_24m >= 0));
alter table public."lab_operaciones" add constraint "lab_operaciones_estado_operacion_check" CHECK ((estado_operacion = ANY (ARRAY['vigente'::text, 'cancelada'::text, 'castigada'::text, 'reestructurada'::text, 'vencida'::text, 'judicial'::text])));
alter table public."lab_operaciones" add constraint "lab_operaciones_fecha_del_impago" CHECK ((NOT (((COALESCE(dias_mora_max_12m, 0) >= 90) OR (COALESCE(dias_mora_max_24m, 0) >= 90) OR (estado_operacion = ANY (ARRAY['castigada'::text, 'judicial'::text]))) AND (fecha_primer_default IS NULL)))) NOT VALID;
alter table public."lab_operaciones" add constraint "lab_operaciones_monto_check" CHECK ((monto > (0)::numeric));
alter table public."lab_operaciones" add constraint "lab_operaciones_plazo_meses_check" CHECK ((plazo_meses > 0));
alter table public."lab_operaciones" add constraint "lab_operaciones_vinculo_check" CHECK ((vinculo = ANY (ARRAY['exacto'::text, 'perfil_inferido'::text, 'solo_perfil'::text, 'consulta_posterior'::text, 'fuera_de_ventana'::text, 'sin_consulta'::text])));
alter table public."lab_propuestas" add constraint "lab_propuestas_check" CHECK (((NOT es_sintetica) OR (estado = ANY (ARRAY['borrador'::text, 'revisada'::text, 'rechazada'::text, 'retirada'::text]))));
alter table public."lab_propuestas" add constraint "lab_propuestas_estado_check" CHECK ((estado = ANY (ARRAY['borrador'::text, 'revisada'::text, 'presentada'::text, 'aprobada'::text, 'aplicada'::text, 'rechazada'::text, 'retirada'::text])));
alter table public."lab_propuestas" add constraint "lab_propuestas_sin_vigencia" CHECK ((vigente_desde IS NULL));
alter table public."lab_propuestas" add constraint "lab_propuestas_tipo_check" CHECK ((tipo = ANY (ARRAY['cambio_marco'::text, 'regla_politica'::text, 'dato_nuevo'::text])));
alter table public."lab_proyectos" add constraint "lab_proyectos_check" CHECK (((fecha_fin IS NULL) OR (fecha_inicio IS NULL) OR (fecha_fin >= fecha_inicio)));
alter table public."lab_proyectos" add constraint "lab_proyectos_estado_check" CHECK ((estado = ANY (ARRAY['en_curso'::text, 'pausado'::text, 'cerrado'::text])));
alter table public."lab_reconsultas" add constraint "lab_reconsultas_corte_iess_check" CHECK ((corte_iess ~ '^[0-9]{4}-[0-9]{2}$'::text));
alter table public."lab_reconsultas" add constraint "lab_reconsultas_origen_check" CHECK ((origen = ANY (ARRAY['proveedor_info_1'::text, 'simulada'::text])));
alter table public."lab_resultados" add constraint "lab_resultados_origen_check" CHECK ((origen = ANY (ARRAY['base'::text, 'navegador'::text, 'guion'::text])));
alter table public."lab_resultados" add constraint "lab_resultados_tipo_check" CHECK ((tipo = ANY (ARRAY['desempeno'::text, 'variables'::text, 'simulacion_politica'::text, 'simulacion_marco'::text, 'estabilidad'::text, 'cuadrantes'::text, 'motivos'::text, 'crudo'::text, 'calificacion_simulacion'::text, 'matriz'::text, 'calibracion'::text, 'importancia'::text, 'segmentos_kmedias'::text, 'pca'::text, 'discriminacion'::text, 'segmentos'::text, 'cosechas'::text, 'descriptivas'::text, 'faltantes'::text, 'correlaciones'::text, 'significancia'::text, 'los_que_cayeron'::text, 'decisiones_institucion'::text, 'umbrales'::text, 'tramos'::text, 'taller'::text, 'inferencia'::text, 'distribucion'::text, 'estabilidad_variables'::text, 'comparacion'::text])));
alter table public."lab_simulacion_verdad" add constraint "lab_simulacion_verdad_anticipable_check" CHECK ((anticipable = ANY (ARRAY['anticipable'::text, 'vulnerabilidad_visible'::text, 'no_anticipable'::text])));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_cedula_check" CHECK ((cedula ~ '^[0-9]{10}$'::text));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_check" CHECK ((desembolsada = (operacion_id IS NOT NULL)));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_decision_institucion_check" CHECK ((decision_institucion = ANY (ARRAY['desembolsada'::text, 'negada'::text, 'desistio'::text, 'en_tramite'::text])));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_fuente_puntaje_check" CHECK ((fuente_puntaje = ANY (ARRAY['analisis'::text, 'sintetico'::text])));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_puntaje_check" CHECK (((puntaje >= 1) AND (puntaje <= 999)));
alter table public."lab_solicitudes" add constraint "lab_solicitudes_recomendacion_check" CHECK ((recomendacion = ANY (ARRAY['aprobar'::text, 'revisar'::text, 'negar'::text, 'bloqueado'::text])));
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_categoria_check" CHECK ((categoria = ANY (ARRAY['A1'::text, 'A2'::text, 'A3'::text, 'B1'::text, 'B2'::text, 'C1'::text, 'C2'::text, 'D'::text, 'E'::text])));
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_check" CHECK (((dias_hasta IS NULL) OR (dias_hasta >= dias_desde)));
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_dias_desde_check" CHECK ((dias_desde >= 0));
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_sistema_check" CHECK ((sistema = ANY (ARRAY['bancos'::text, 'cooperativas'::text])));
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_version_check" CHECK ((version > 0));
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_check" CHECK (((origen <> 'taller'::text) OR (formula IS NOT NULL)));
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_check1" CHECK (((origen <> 'crudo'::text) OR (ruta_crudo IS NOT NULL)));
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_check2" CHECK (((origen <> 'catalogo'::text) OR (variable_catalogo IS NOT NULL)));
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_estado_check" CHECK ((estado = ANY (ARRAY['descubierta'::text, 'en_revision'::text, 'experimental'::text, 'aceptada'::text, 'rechazada'::text])));
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_origen_check" CHECK ((origen = ANY (ARRAY['crudo'::text, 'taller'::text, 'catalogo'::text])));
alter table public."llm_llamadas" add constraint "llm_llamadas_origen_medicion_check" CHECK ((origen_medicion = ANY (ARRAY['medida'::text, 'reconstruida'::text, 'sin_datos'::text])));
alter table public."llm_llamadas" add constraint "llm_llamadas_razonamiento_check" CHECK (((razonamiento IS NULL) OR (razonamiento = ANY (ARRAY['activo'::text, 'desactivado'::text, 'adaptativo'::text]))));
alter table public."llm_llamadas" add constraint "llm_llamadas_tarifa_check" CHECK ((tarifa = ANY (ARRAY['estandar'::text, 'lote'::text])));
alter table public."lote_items" add constraint "lote_items_estado_check" CHECK ((estado = ANY (ARRAY['pendiente'::text, 'en_curso'::text, 'ok'::text, 'reutilizado'::text, 'error'::text, 'descartado'::text, 'duplicado'::text])));
alter table public."lotes" add constraint "lotes_estado_check" CHECK ((estado = ANY (ARRAY['preparado'::text, 'en_proceso'::text, 'terminado'::text, 'cancelado'::text])));
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_calibracion_check" CHECK (((calibracion IS NULL) OR (jsonb_typeof(calibracion) = 'object'::text)));
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_estado_check" CHECK ((estado = ANY (ARRAY['candidato'::text, 'vigente'::text, 'retirado'::text])));
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_huella_sha256_check" CHECK ((huella_sha256 ~ '^[0-9a-f]{64}$'::text));
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_nivel_check" CHECK ((nivel = ANY (ARRAY[1, 2])));
alter table public."modelos_de_ingreso" add constraint "modelos_de_ingreso_tipo_check" CHECK ((tipo = ANY (ARRAY['ingreso'::text, 'adicional'::text, 'total'::text])));
alter table public."profiles" add constraint "profiles_rol_check" CHECK ((rol = ANY (ARRAY['analista'::text, 'admin'::text])));
alter table public."proveedores" add constraint "proveedores_es_buro_solo_un_buro" CHECK (((NOT es_buro) OR (clave = ANY (ARRAY['aval'::text, 'equifax'::text]))));
alter table public."servicio_estado" add constraint "servicio_estado_estado_check" CHECK ((estado = ANY (ARRAY['operativo'::text, 'caido'::text, 'desconocido'::text])));
alter table public."solicitudes" add constraint "solicitudes_agencia_con_operador" CHECK (((operador_agencia IS NULL) OR (operador_id IS NOT NULL)));
alter table public."solicitudes" add constraint "solicitudes_autorizacion_canal_check" CHECK (((autorizacion_canal IS NULL) OR (autorizacion_canal = ANY (ARRAY['firma_electronica'::text, 'documento_fisico_digitalizado'::text, 'aceptacion_electronica'::text]))));
alter table public."solicitudes" add constraint "solicitudes_autorizacion_completa" CHECK ((((autorizacion_id IS NULL) AND (autorizacion_otorgada_el IS NULL) AND (autorizacion_canal IS NULL) AND (autorizacion_finalidad IS NULL) AND (autorizacion_huella IS NULL) AND (autorizacion_vigente_hasta IS NULL)) OR ((autorizacion_id IS NOT NULL) AND (autorizacion_otorgada_el IS NOT NULL) AND (autorizacion_canal IS NOT NULL) AND (autorizacion_finalidad IS NOT NULL) AND (autorizacion_huella IS NOT NULL))));
alter table public."solicitudes" add constraint "solicitudes_autorizacion_finalidad_check" CHECK (((autorizacion_finalidad IS NULL) OR (autorizacion_finalidad = 'evaluacion_de_credito'::text)));
alter table public."solicitudes" add constraint "solicitudes_autorizacion_huella_check" CHECK (((autorizacion_huella IS NULL) OR (autorizacion_huella ~ '^sha256:[0-9a-f]{64}$'::text)));
alter table public."solicitudes" add constraint "solicitudes_autorizacion_id_check" CHECK (((autorizacion_id IS NULL) OR ((length(autorizacion_id) >= 1) AND (length(autorizacion_id) <= 64))));
alter table public."solicitudes" add constraint "solicitudes_clave_idempotencia_check" CHECK (((clave_idempotencia IS NULL) OR ((length(clave_idempotencia) >= 8) AND (length(clave_idempotencia) <= 255))));
alter table public."solicitudes" add constraint "solicitudes_condiciones_completas" CHECK (((modalidad = 'basico'::text) OR ((monto IS NOT NULL) AND (plazo_meses IS NOT NULL) AND (tasa_nominal_anual IS NOT NULL))));
alter table public."solicitudes" add constraint "solicitudes_decision_check" CHECK (((decision IS NULL) OR (decision = ANY (ARRAY['aprobado'::text, 'rechazado'::text, 'desistido'::text]))));
alter table public."solicitudes" add constraint "solicitudes_destino_check" CHECK (((destino IS NULL) OR (length(destino) <= 200)));
alter table public."solicitudes" add constraint "solicitudes_estado_check" CHECK ((estado = ANY (ARRAY['en_evaluacion'::text, 'evaluada'::text, 'fallida'::text, 'cancelada'::text])));
alter table public."solicitudes" add constraint "solicitudes_fallo_codigo_check" CHECK (((fallo_codigo IS NULL) OR (fallo_codigo = ANY (ARRAY['plazo_vencido'::text, 'fuentes_no_disponibles'::text, 'buro_requiere_consulta_previa'::text, 'tope_diario_agotado'::text, 'buro_no_disponible'::text, 'identificacion_no_encontrada'::text, 'error_interno'::text]))));
alter table public."solicitudes" add constraint "solicitudes_garantia_check" CHECK (((garantia IS NULL) OR (length(garantia) <= 200)));
alter table public."solicitudes" add constraint "solicitudes_huella_del_pedido_check" CHECK (((huella_del_pedido IS NULL) OR (huella_del_pedido ~ '^sha256:[0-9a-f]{64}$'::text)));
alter table public."solicitudes" add constraint "solicitudes_ingreso_declarado_check" CHECK (((ingreso_declarado IS NULL) OR (ingreso_declarado >= (0)::numeric)));
alter table public."solicitudes" add constraint "solicitudes_intentos_check" CHECK ((intentos >= 0));
alter table public."solicitudes" add constraint "solicitudes_modalidad_check" CHECK ((modalidad = ANY (ARRAY['basico'::text, 'pro'::text, 'plus'::text])));
alter table public."solicitudes" add constraint "solicitudes_monto_check" CHECK (((monto IS NULL) OR (monto > (0)::numeric)));
alter table public."solicitudes" add constraint "solicitudes_operador_agencia_check" CHECK (((operador_agencia IS NULL) OR ((length(operador_agencia) >= 1) AND (length(operador_agencia) <= 100))));
alter table public."solicitudes" add constraint "solicitudes_operador_id_check" CHECK (((operador_id IS NULL) OR ((length(operador_id) >= 1) AND (length(operador_id) <= 64))));
alter table public."solicitudes" add constraint "solicitudes_origen_check" CHECK ((origen = ANY (ARRAY['pantalla'::text, 'api'::text])));
alter table public."solicitudes" add constraint "solicitudes_plazo_meses_check" CHECK (((plazo_meses IS NULL) OR ((plazo_meses >= 1) AND (plazo_meses <= 480))));
alter table public."solicitudes" add constraint "solicitudes_prioridad_check" CHECK (((prioridad IS NULL) OR (prioridad = ANY (ARRAY['interactiva'::text, 'diferida'::text]))));
alter table public."solicitudes" add constraint "solicitudes_referencia_check" CHECK (((referencia IS NULL) OR ((length(referencia) >= 1) AND (length(referencia) <= 64) AND (referencia ~ '^[A-Za-z0-9._/-]+$'::text))));
alter table public."solicitudes" add constraint "solicitudes_sistema_check" CHECK (((sistema IS NULL) OR (sistema = ANY (ARRAY['frances'::text, 'aleman'::text]))));
alter table public."solicitudes" add constraint "solicitudes_tasa_nominal_anual_check" CHECK (((tasa_nominal_anual IS NULL) OR (tasa_nominal_anual >= (0)::numeric)));
alter table public."standard_profile_segment_config" add constraint "standard_profile_segment_config_modo_check" CHECK ((modo = ANY (ARRAY['con_datos'::text, 'siempre'::text, 'nunca'::text])));

-- ------------------------------------------------------------
-- Vistas
-- ------------------------------------------------------------
create view public."bandeja_solicitudes" with (security_invoker=true) as
 SELECT client_id,
    cedula,
    ingreso_at,
    nombre,
    edad,
    provincia,
    perfil_id,
    perfil_at,
    perfil_origen,
    lote_id,
    structure_version,
    fuente_segmento,
    fuente_piso_ingreso,
    fuente_estado,
    fuente_corte,
    empleos_vigentes,
    consultas,
    analisis_id,
    analisis_at,
    score,
    recomendacion,
    indicador_riesgo,
    indicador_historial,
    rules_version,
    fallo_tipo,
    veredicto_origen,
    ultima_actividad,
    estado,
    hallazgos_control,
    tiene_bloqueante,
    ejes_ok,
    consulta_util,
    fuentes_ok,
    indicios_ingreso,
    es_sintetico,
    analisis_parcial,
    analisis_sobre_consulta_incompleta
   FROM public.resumen_por_persona;
create view public."calidad_de_las_consultas" with (security_invoker=true) as
 SELECT p.id AS perfil_id,
    c.cedula,
    p.created_at,
    p.origen,
    p.ejes_ok,
    p.fuentes_ok,
    p.fuentes_totales,
        CASE
            WHEN ((p.fuentes_totales IS NULL) OR (p.fuentes_totales = 0)) THEN NULL::numeric
            ELSE round(((100.0 * (p.fuentes_ok)::numeric) / (p.fuentes_totales)::numeric), 1)
        END AS pct_fuentes,
    ( SELECT count(*) AS count
           FROM jsonb_each_text(COALESCE(p.estado_por_fuente, '{}'::jsonb)) f(k, v)
          WHERE (f.v = 'error'::text)) AS fuentes_con_error,
    ( SELECT count(*) AS count
           FROM jsonb_each_text(COALESCE(p.estado_por_fuente, '{}'::jsonb)) f(k, v)
          WHERE (f.v = 'faltante'::text)) AS fuentes_sin_dato,
    ( SELECT count(*) AS count
           FROM jsonb_each_text(COALESCE(p.estado_por_fuente, '{}'::jsonb)) f(k, v)
          WHERE (f.v = 'deshabilitado'::text)) AS fuentes_apagadas
   FROM (public.client_profiles p
     JOIN public.clients c ON ((c.id = p.client_id)))
  WHERE (NOT c.es_sintetico);
create view public."fuentes_de_consulta" with (security_invoker=on) as
 SELECT recurso AS fuente,
    proveedor,
    ruta,
    enabled AS habilitada,
    motivo,
    la_lee_alguien,
    bloque AS bloque_heredado,
    COALESCE(( SELECT array_agg(g.grupo ORDER BY g.grupo) AS array_agg
           FROM public.fuente_grupo g
          WHERE (g.fuente = f.recurso)), '{}'::text[]) AS alimenta_grupos,
    ( SELECT count(*) AS count
           FROM public.fuente_grupo g
          WHERE (g.fuente = f.recurso)) AS cuantos_grupos
   FROM public.proveedor_info_1_resource_config f;
create view public."fuentes_que_despertaron" with (security_invoker=true) as
 SELECT f.recurso AS fuente,
    f.estado_del_recurso AS estado_registrado,
    count(*) FILTER (WHERE ((p.estado_por_fuente ->> f.recurso) = 'ok'::text)) AS veces_con_contenido,
    count(*) FILTER (WHERE ((p.estado_por_fuente ->> f.recurso) = 'ok_vacio'::text)) AS veces_vacia,
    count(*) FILTER (WHERE ((p.estado_por_fuente ->> f.recurso) = 'faltante'::text)) AS veces_sin_dato,
    count(*) FILTER (WHERE ((p.estado_por_fuente ->> f.recurso) = 'error'::text)) AS veces_con_error,
    max(p.created_at) FILTER (WHERE ((p.estado_por_fuente ->> f.recurso) = 'ok'::text)) AS ultima_vez_con_contenido
   FROM (public.proveedor_info_1_resource_config f
     JOIN public.client_profiles p ON ((p.estado_por_fuente ? f.recurso)))
  WHERE ((f.estado_del_recurso = ANY (ARRAY['no_responde'::text, 'sin_contenido'::text])) AND (NOT (EXISTS ( SELECT 1
           FROM public.clients c
          WHERE ((c.id = p.client_id) AND c.es_sintetico)))))
  GROUP BY f.recurso, f.estado_del_recurso;
create view public."incidentes_con_duracion" with (security_invoker=on) as
 SELECT id,
    componente,
    causa,
    inicio,
    fin,
    chequeos_fallidos,
    detalle,
    responsable,
    notificado_at,
    created_at,
    round((EXTRACT(epoch FROM (COALESCE(fin, now()) - inicio)) / 60.0), 1) AS minutos,
    (fin IS NULL) AS abierto
   FROM public.incidentes i;
create view public."llm_costos" with (security_invoker=on) as
 SELECT l.id,
    l.funcion,
    l.modelo,
    l.client_id,
    l.analysis_result_id,
    l.contexto,
    l.exito,
    l.error,
    l.stop_reason,
    l.tokens_entrada,
    l.tokens_salida,
    l.tokens_cache_escritura,
    l.tokens_cache_lectura,
    l.duracion_ms,
    l.request_id,
    l.es_prueba,
    l.actor,
    l.created_at,
    l.razonamiento,
    l.max_tokens,
    l.origen_medicion,
    l.tokens_razonamiento,
    l.fallo_tipo,
    p.usd_entrada,
    p.usd_salida,
    p.usd_cache_escritura,
    p.usd_cache_lectura,
    ((p.modelo IS NULL) AND (l.origen_medicion <> 'sin_datos'::text)) AS precio_faltante,
        CASE
            WHEN (l.origen_medicion = 'sin_datos'::text) THEN NULL::numeric
            ELSE round((((((((l.tokens_entrada)::numeric * COALESCE(p.usd_entrada, (0)::numeric)) + ((l.tokens_salida)::numeric * COALESCE(p.usd_salida, (0)::numeric))) + ((l.tokens_cache_escritura)::numeric * COALESCE(p.usd_cache_escritura, (0)::numeric))) + ((l.tokens_cache_lectura)::numeric * COALESCE(p.usd_cache_lectura, (0)::numeric))) / 1000000.0) *
            CASE
                WHEN (l.tarifa = 'lote'::text) THEN 0.5
                ELSE (1)::numeric
            END), 6)
        END AS costo_usd,
        CASE
            WHEN ((l.funcion = 'analyze-client'::text) AND l.es_prueba) THEN 'prueba'::text
            WHEN (l.funcion = 'analyze-client'::text) THEN 'consulta'::text
            ELSE 'calibracion'::text
        END AS naturaleza,
    public.fecha_ec(l.created_at) AS dia_ec,
    l.tarifa
   FROM (public.llm_llamadas l
     LEFT JOIN LATERAL ( SELECT pr.id,
            pr.modelo,
            pr.vigente_desde,
            pr.usd_entrada,
            pr.usd_salida,
            pr.usd_cache_escritura,
            pr.usd_cache_lectura,
            pr.fuente,
            pr.created_at
           FROM public.llm_precios pr
          WHERE ((pr.modelo = l.modelo) AND (pr.vigente_desde <= public.fecha_ec(l.created_at)))
          ORDER BY pr.vigente_desde DESC
         LIMIT 1) p ON (true));
create view public."lotes_resumen" with (security_invoker=on) as
 SELECT l.id,
    l.nombre,
    l.archivo,
    l.estado,
    l.total_lineas,
    l.total_validas,
    l.total_duplicadas,
    l.total_descartadas,
    l.creado_por,
    l.created_at,
    l.iniciado_at,
    l.terminado_at,
    count(i.id) FILTER (WHERE (i.estado = ANY (ARRAY['pendiente'::text, 'en_curso'::text]))) AS pendientes,
    count(i.id) FILTER (WHERE (i.estado = 'ok'::text)) AS correctas,
    count(i.id) FILTER (WHERE (i.estado = 'reutilizado'::text)) AS reutilizadas,
    count(i.id) FILTER (WHERE (i.estado = 'error'::text)) AS con_error,
    count(i.id) FILTER (WHERE (i.estado = 'descartado'::text)) AS descartadas,
    count(i.id) FILTER (WHERE (i.estado = 'duplicado'::text)) AS duplicadas,
    count(i.id) AS items,
    round((EXTRACT(epoch FROM (COALESCE(l.terminado_at, now()) - l.iniciado_at)) / 60.0), 1) AS minutos
   FROM (public.lotes l
     LEFT JOIN public.lote_items i ON ((i.lote_id = l.id)))
  GROUP BY l.id;
create view public."gasto_del_mes" with (security_invoker=on) as
 SELECT to_char((now() AT TIME ZONE 'America/Guayaquil'::text), 'YYYY-MM'::text) AS mes,
    (COALESCE(sum(costo_usd), (0)::numeric))::numeric(12,6) AS gastado_usd,
    count(*) FILTER (WHERE (costo_usd IS NULL)) AS llamadas_sin_medir,
    count(*) AS llamadas
   FROM public.llm_costos
  WHERE (created_at >= (date_trunc('month'::text, (now() AT TIME ZONE 'America/Guayaquil'::text)) AT TIME ZONE 'America/Guayaquil'::text));

-- ------------------------------------------------------------
-- Filas del producto (scripts/_comun/filas-del-producto.mjs dice cuáles y por qué)
-- ------------------------------------------------------------

insert into public."scoring_rules_versions" ("description", "version", "weights")
select "description", "version", "weights" from jsonb_populate_recordset(null::public."scoring_rules_versions", '[
{"description":"Marco interpretativo draft para scoring por LLM — validar con el negocio","version":"framework-v0","weights":{}},
{"description":"LLM recibe StandardClientProfile procesado en vez de ClientContext casi crudo — reduce tokens de entrada","version":"framework-v1","weights":{}},
{"description":"PEP deja de ser guardrail duro — es dato de compliance/AML, no señal de riesgo crediticio","version":"framework-v2","weights":{}},
{"description":"Orden de importancia de los 14 grupos definido por el negocio (compliance primero, comportamientoInterno último/condicional)","version":"framework-v3","weights":{}},
{"description":"Corrige impedimentoCargosPublicos: no es guardrail, el LLM debe juzgarlo y penalizar fuerte","version":"framework-v4","weights":{}},
{"description":"Separa numeroDenunciasFiscalia por rol del cliente (sospechoso penaliza, victima/denunciante es solo contexto)","version":"framework-v5","weights":{}},
{"description":"Nuevo campo valorColateralVehiculos: maximo de precio por vehiculo, mas cercano a mercado actual que valorAvaluo","version":"framework-v6","weights":{}},
{"description":"Separa riesgoJudicialCivil en riesgoJudicialCrediticio/riesgoJudicialCivil; agrega guardrail de delitos graves de seguridad","version":"framework-v7","weights":{}},
{"description":"Nuevo grupo riesgoSeguridadCiudadana (antes 2 campos en cumplimiento); agrega categorias Delincuencia organizada, Asociacion ilicita, Asesinato/homicidio intencional","version":"marco-v10","weights":{}},
{"description":"Refina criterios cualitativos: patrimonio como colateral, pension alimenticia al dia resta capacidad, nivelEducacion como atenuante leve","version":"marco-v11","weights":{}},
{"description":"Agrega estadoActividadEconomica/antiguedadEmpleoActual/duracionEmpleoMasLargo; corrige bug de parseo de fechas DD/MM/YYYY en tiess (afectaba numeroEmpleadoresUltimos24Meses)","version":"marco-v12","weights":{}},
{"description":"Corrige bug de rol en pensión alimenticia (representanteLegal vs. obligadoPrincipal), afiliadoIessActivo=null cuando el recurso no trae datos, antigüedad laboral que asumía \"activo hoy\" sin evidencia reciente, redondeo de meses, y agrega laboral.tipoUltimoCeseRuc","version":"marco-v13","weights":{}},
{"description":"Agrega recomendación de acción (aprobar/revisar/observar/negar) además del score","version":"marco-v14","weights":{}},
{"description":"Agrega indicadores de lectura rápida (riesgo, historial de pago) y reparte explícitamente qué va en cada sección para que el resumen no repita lo que ya dicen el score y los indicadores","version":"marco-v15","weights":{}},
{"description":"La recomendación incorpora acciones sugeridas (2-4 pasos concretos de qué validar o pedir al cliente), sin condiciones comerciales","version":"marco-v16","weights":{}},
{"description":"Detección de empleo en negocio familiar (determinística) y prohibición de informar ausencias que son la norma (antecedentes penales, listas de control)","version":"marco-v17","weights":{}},
{"description":"Nuevo campo tienePensionAlimenticia: separa \"no tiene\" de \"tiene y está al día\", que antes compartían el mismo valor","version":"marco-v18","weights":{}},
{"description":"Corrige ingresoPromedioUltimos6Meses: suma por mes antes de promediar (empleos simultáneos daban la mitad del ingreso real)","version":"marco-v19","weights":{}},
{"description":"laboral.empleoActual (objeto) pasa a laboral.empleosActuales (lista): el 33% de la cartera tiene mas de un empleo vigente y el perfil nombraba uno solo. Las senales de empleo familiar ahora miran a todos los empleadores.","version":"marco-v20","weights":{}},
{"description":"Entran al perfil las nueve fuentes que se consultaban y nadie leía. Lo más relevante: quién es el empleador (situación legal, tipo de compañía, antigüedad) y el salario más alto registrado, que junto al piso del IESS acota el ingreso real; la cobertura de salud como corroboración independiente del empleo formal; y los títulos registrados, que respaldan o contradicen el nivel de educación declarado.","version":"marco-v21","weights":{}},
{"description":"La cobertura se le declara al modelo por fuente (52) en vez de por eje (9): los ejes exageraban y el modelo creía saber más de lo que sabía -- 9 de 9 ejes equivalía a 14-25 de 52 fuentes. Se agrega además la distinción explícita entre \"la fuente dijo que no hay\" (hecho usable) y \"la fuente no contestó\" (hueco del que no se concluye nada).","version":"marco-v22","weights":{}},
{"description":"El modelo lee el perfil del modelo (una única fuente consolidada, perfil-del-modelo.ts) y el marco explica las fuentes de ingreso con los nombres de la pantalla: ingreso reportado al IESS / Ingreso Mínimo SBU, quién declara (empleador, Empresa propia, Afiliación voluntaria), perfil laboral, indicios de ingreso mayor (única base para suponer más ingreso), estabilidad y tamaño del negocio. \"Empresa propia\" en el SBU sin indicios es neutro. Prohíbe \"piso\" y las generalidades de segmento.","version":"marco-v23","weights":{}},
{"description":"Sonnet como único modelo. El perfil del modelo suma el bloque endeudamiento (deuda propia en todo el sistema, en atraso, garantizada y cuota conocida) y llama numeroPrestamosIessBiess a los préstamos del IESS/BIESS. Lee estructura-v8: buró propio separado de lo garantizado, cartera que no devenga intereses, retail vencido, cuota de cooperativas y pensiones por proceso. Exige español, dice el bloqueo en términos de política de crédito, suma la licencia a las ausencias triviales y ordena positivos y negativos por peso.","version":"marco-v24","weights":{}},
{"description":"El perfil del modelo declara qué temas se consultaron, en palabras del negocio, en lugar de nombrar 52 fuentes. El impedimento para cargos públicos por deuda con el Estado es revisar y verificar la deuda, no negar; por jubilación o indemnización no es un riesgo. Jubilados que dejaron de aportar no pierden su ingreso; militares y policías tienen su ingreso aunque no aporten al IESS. Lee estructura-v9: las denuncias cuentan según el papel de la persona y el bloqueo ya no alcanza a víctimas ni denunciantes.","version":"marco-v25","weights":{}},
{"description":"Las demandas civiles llegan contadas por categoría (familia, laboral, tránsito, investigación penal cerrada sin cargos, trámite, delito contra el patrimonio, otro delito, propiedad, constitucional o administrativa, daños y perjuicios, otras) y no como 615 textos libres con artículos del COIP; las investigaciones cerradas y los trámites no penalizan. Los tipos de cobro llegan legibles. El marco dice cómo leer cada indicio de ingreso mayor. Lee estructura-v11.","version":"marco-v26","weights":{}},
{"description":"Se retira la recomendación \"observar\": toda la zona gris es \"revisar\". Si falta información, missingInfo dice qué dato falta y por qué cambia la decisión, y accionesSugeridas qué pedirle al cliente. Si el modelo igual devuelve \"observar\", se guarda \"revisar\". El perfil del modelo no cambia respecto de v26.","version":"marco-v27","weights":{}},
{"description":"Sólo forma, sin cambiar criterios: voseo parejo, menos mayúsculas, la regla de las ausencias que no se informan en un solo lugar, y la respuesta garantizada por un esquema JSON (antes la pedía el texto). El perfil del modelo deja de mandar comportamientoInterno cuando la persona no es cliente interno.","version":"marco-v28","weights":{}},
{"description":"El perfil del modelo deja de llevar la cédula, el nombre completo, el nombre de cada empleador (cada empleo actual llega con su tipo: Empleador privado, público, etc.) y la institución de una PEP. El marco deja de pedir que se nombren los empleadores. Todo número llega entero (los centavos no cambian una decisión y el modelo los copiaba al resumen). Los atributos protegidos (sexo, estado civil, origen, familia, edad) siguen llegando hasta la decisión del negocio con legal.","version":"marco-v29","weights":{}},
{"description":"Cada empleo actual y cada aporte llegan con esSuPropioPatrono y posibleNegocioFamiliar, calculados con el nombre del empleador antes de borrarlo (el nombre sigue sin llegar, E27). Con v29 sólo había las marcas de la persona entera y, con dos empleos, no se sabía cuál era el del pariente. Un Empleador público nunca es negocio familiar.","version":"marco-v30","weights":{}},
{"description":"Un tema, una fuente: cuando la persona tiene una consulta vigente del buró de la institución (Equifax, de producción, hasta el 17 del mes), el perfil del modelo lleva buroEquifax en lugar del buró de bancos y de cooperativas de Proveedor_Info_1, y el marco su sección en lugar de los grupos 3 y 4. La calificación A1 a E se lee en días de mora; las casas comerciales de Proveedor_Info_1 se suman al sector comercial de Equifax. Sin buró, el perfil es el de v30 y sólo cambia el rótulo «Garantías:» por «Deuda como codeudor o garante». Decisiones del negocio del 2026-10-13 y del 2026-10-16.","version":"marco-v31","weights":{}},
{"description":"Correcciones de la revisión de casos reales del negocio del 2026-10-31: A2 es atraso y A1 la única de la escala sin atraso; la calificación no se traduce a días (en el comercial no sale sólo de ellos); el retail vale a su fecha de corte (llega fechaCorteRetail) y llega saldoPrestamosIessBiess; un tema de una fuente caída se dice con «no se pudo obtener información», y en el mensaje la lista pasa a temasSinRespuesta; el empleador vigente en null no es un negativo; un RUC depurado en relación de dependencia es neutro (estructura-v17); el rótulo «Deuda como codeudor o garante» pasa al texto de todos.","version":"marco-v32","weights":{}},
{"description":"marco-v32 más el buró de la institución, con el armado de marco-v31: cuando la persona tiene una consulta vigente de Equifax, el perfil del modelo lleva buroEquifax en lugar del buró de bancos y de cooperativas de Proveedor_Info_1, y el marco su sección en lugar de los grupos 3 y 4. Sin buró, el texto y el perfil son los de marco-v32. Apagada hasta que el negocio la encienda (CONFIG_LLM.buroDeLaInstitucion).","version":"marco-v33","weights":{}},
{"description":"marco-v32 con el RUC depurado neutro para toda baja por depuración del SRI (estructura-v18, rucDepuradoPorElSri: 169 personas), no sólo con la actividad en relación de dependencia (17): la baja la decidió el SRI, no la persona, y 77 de las 169 traen «SIN ACTIVIDAD ECONOMICA».","version":"marco-v34","weights":{}},
{"description":"marco-v33 con el mismo cambio de marco-v34: el buró de la institución en lugar del de bancos y de cooperativas de Proveedor_Info_1 cuando la persona tiene una consulta vigente de Equifax, y el RUC depurado neutro para todas las depuradas. Encendida el 2026-11-04 (CONFIG_LLM.buroDeLaInstitucion). Sin buró, el texto y el perfil son los de marco-v34.","version":"marco-v35","weights":{}},
{"description":"marco-v35 con estructura-v21 explicada y la redacción aprobada el 2026-11-08: las demandas de cobro con su año, sus años al día del análisis y quién demanda (p5: una de más de 2 años pesa menos); el Comportamiento Interno de una sola operación como referencia cualitativa, que se resalta y se contrasta con el buró, no pesa como él ni se suma a la deuda ni a las cuotas (p3, negocio 2026-11-11); «la persona» y no «el cliente», la primera frase dice la recomendación, la deuda contra el ingreso de un año (p9); el posible homónimo en una demanda penal como verificación de identidad (p1). Una sola versión con buró y sin él.","version":"marco-v36","weights":{}},
{"description":"Las reglas de la institución (el estándar) calculan el nivel de riesgo, la capacidad y la salida entre seis (Aprobación Directa, Aprobar, Cambio de Condiciones, Aprobado con Requisitos, Revisar y Negar); la IA parte de esa salida, se mueve sólo dentro de un margen citando un dato del perfil, y la explica. El score va dentro de la banda del nivel de riesgo. La carga máxima depende del riesgo (60, 50 y 40% en la Base).","version":"marco-v37","weights":{}},
{"description":"Ajuste de terminologia: compliance->cumplimiento, central de riesgos->buro de credito, tieneOperacionJudicializada->tieneOperacionConDemanda, agrega mejorCalificacionRiesgo","version":"marco-v8","weights":{}},
{"description":"Homonimos ya no bloquean (bug), agrega detallePep, saldoEnMoraBuroCredito/saldoEnMora, redefine numeroEmpleadoresUltimos24Meses","version":"marco-v9","weights":{}}
]'::jsonb);

insert into public."criterio_versiones" ("ajustes", "huella", "motivo", "numero")
select "ajustes", "huella", "motivo", "numero" from jsonb_populate_recordset(null::public."criterio_versiones", '[
{"ajustes":[],"huella":"d751713988987e9331980363e24189ce","motivo":"Criterio base, sin ajustes","numero":1}
]'::jsonb);

insert into public."fuentes_ingreso_versiones" ("descripcion", "version", "vigente_desde")
select "descripcion", "version", "vigente_desde" from jsonb_populate_recordset(null::public."fuentes_ingreso_versiones", '[
{"descripcion":"Primera versión: segmento por naturaleza de la fuente principal (dos tercios), estado confirmada/provisional/indeterminada, pisos de ingreso en vez de cifras, vigencia contra el corte del IESS, regla de nómina mayor al aporte propio, y segmento no_clasificado para códigos fuera del catálogo","version":"fuentes-v1","vigente_desde":"2026-09-15T05:41:10.910741+00:00"},
{"descripcion":"Agrega el segmento sin_datos: cuando el bloque que trae los aportes al IESS no contestó, no se puede afirmar que la persona no aporte. Antes esa rama decía \"informal o sin actividad\", que es un juicio sobre la persona y no sobre la consulta.","version":"fuentes-v2","vigente_desde":"2026-09-16T14:01:26.364741+00:00"}
]'::jsonb);

insert into public."llm_precios" ("fuente", "modelo", "usd_cache_escritura", "usd_cache_lectura", "usd_entrada", "usd_salida", "vigente_desde")
select "fuente", "modelo", "usd_cache_escritura", "usd_cache_lectura", "usd_entrada", "usd_salida", "vigente_desde" from jsonb_populate_recordset(null::public."llm_precios", '[
{"fuente":"lista Anthropic — PENDIENTE de confirmar contra la factura","modelo":"claude-haiku-4-5-20251001","usd_cache_escritura":1.25,"usd_cache_lectura":0.1,"usd_entrada":1,"usd_salida":5,"vigente_desde":"2026-09-01"},
{"fuente":"lista Anthropic — PENDIENTE de confirmar contra la factura","modelo":"claude-sonnet-5","usd_cache_escritura":2.5,"usd_cache_lectura":0.2,"usd_entrada":2,"usd_salida":10,"vigente_desde":"2026-09-01"},
{"fuente":"precio de lista al 2026-10-03, igual que claude-sonnet-5","modelo":"claude-sonnet-5-5","usd_cache_escritura":2.5,"usd_cache_lectura":0.2,"usd_entrada":2,"usd_salida":10,"vigente_desde":"2026-10-01"}
]'::jsonb);

insert into public."proveedor_info_1_resource_config" ("bloque", "enabled", "estado_del_recurso", "la_lee_alguien", "proveedor", "recurso")
select "bloque", "enabled", "estado_del_recurso", "la_lee_alguien", "proveedor", "recurso" from jsonb_populate_recordset(null::public."proveedor_info_1_resource_config", '[
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"administraciones"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"afiliacionIess"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"afiliacionIssfacCertMedico"},
{"bloque":"iess","enabled":false,"estado_del_recurso":"no_responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"afiliacionIssfacFuerzaArmada"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"afiliacionIsspol"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"afiliacionSalud"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"afiliacionSiisspol"},
{"bloque":"fiscalia","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"antecedentesPenales"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"basesInternas"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"bienesInmueble"},
{"bloque":"cooperativas","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"buroCreditoCoop"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"buroCreditoDiners"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"buroCreditoSuper"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"contribuyente"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"correo"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"creditoHipotecario"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"creditoQuirografario"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"cumplimientoPatronal"},
{"bloque":"funcion_judicial","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"demandas"},
{"bloque":"funcion_judicial","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"demandasOfendido"},
{"bloque":"fiscalia","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"denuncias"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"deudasAmt"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"deudasAnt"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"deudasEmov"},
{"bloque":"bancos","enabled":false,"estado_del_recurso":"no_responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"deudasFirmes"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"deudores"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"direcciones"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"empleados"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"establecimientoActEconomica"},
{"bloque":"general","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"general"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"hijos"},
{"bloque":"funcion_judicial","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"impedimentoCargosPublicos"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"inversiones"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"jubilados"},
{"bloque":"vehiculos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"licenciaConducir"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"listaNegra"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"listasControl"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"padres"},
{"bloque":"funcion_judicial","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"pensionAlimenticia"},
{"bloque":"funcion_judicial","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"pensionAlimenticiaProveedorInfo1"},
{"bloque":"iess","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"pensionista"},
{"bloque":"vehiculos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"polizas"},
{"bloque":"bancos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"retails"},
{"bloque":"fiscalia","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"sercop"},
{"bloque":"vehiculos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"siniestros"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"sriImpuestoRenta"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"telefonos"},
{"bloque":"sociodemografica","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"titulos"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"trabajoHistoricos"},
{"bloque":"trabajo","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"trabajoHistoricosMecanizado"},
{"bloque":"sociodemografica","enabled":false,"estado_del_recurso":"sin_contenido","la_lee_alguien":false,"proveedor":"proveedor_info_1","recurso":"vacunados"},
{"bloque":"vehiculos","enabled":true,"estado_del_recurso":"responde","la_lee_alguien":true,"proveedor":"proveedor_info_1","recurso":"vehiculos"}
]'::jsonb);

insert into public."fuente_grupo" ("fuente", "grupo")
select "fuente", "grupo" from jsonb_populate_recordset(null::public."fuente_grupo", '[
{"fuente":"administraciones","grupo":"laboral"},
{"fuente":"afiliacionIess","grupo":"seguridadSocial"},
{"fuente":"afiliacionIssfacCertMedico","grupo":"seguridadSocial"},
{"fuente":"afiliacionIsspol","grupo":"seguridadSocial"},
{"fuente":"afiliacionSalud","grupo":"seguridadSocial"},
{"fuente":"afiliacionSiisspol","grupo":"seguridadSocial"},
{"fuente":"antecedentesPenales","grupo":"cumplimiento"},
{"fuente":"antecedentesPenales","grupo":"riesgoPenal"},
{"fuente":"antecedentesPenales","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"basesInternas","grupo":"comportamientoBancario"},
{"fuente":"basesInternas","grupo":"comportamientoInterno"},
{"fuente":"basesInternas","grupo":"cumplimiento"},
{"fuente":"basesInternas","grupo":"fuentesIngreso"},
{"fuente":"basesInternas","grupo":"laboral"},
{"fuente":"basesInternas","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"basesInternas","grupo":"seguridadSocial"},
{"fuente":"bienesInmueble","grupo":"patrimonio"},
{"fuente":"buroCreditoCoop","grupo":"comportamientoCooperativas"},
{"fuente":"buroCreditoDiners","grupo":"comportamientoBancario"},
{"fuente":"buroCreditoSuper","grupo":"comportamientoBancario"},
{"fuente":"contribuyente","grupo":"fuentesIngreso"},
{"fuente":"contribuyente","grupo":"laboral"},
{"fuente":"correo","grupo":"contacto"},
{"fuente":"creditoHipotecario","grupo":"comportamientoBancario"},
{"fuente":"creditoQuirografario","grupo":"comportamientoBancario"},
{"fuente":"cumplimientoPatronal","grupo":"laboral"},
{"fuente":"demandas","grupo":"cumplimiento"},
{"fuente":"demandas","grupo":"riesgoJudicialCivil"},
{"fuente":"demandas","grupo":"riesgoJudicialCrediticio"},
{"fuente":"demandas","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"demandasOfendido","grupo":"riesgoJudicialCivil"},
{"fuente":"demandasOfendido","grupo":"riesgoJudicialCrediticio"},
{"fuente":"denuncias","grupo":"cumplimiento"},
{"fuente":"denuncias","grupo":"riesgoPenal"},
{"fuente":"denuncias","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"deudasAmt","grupo":"transitoVehicular"},
{"fuente":"deudasAnt","grupo":"transitoVehicular"},
{"fuente":"deudasEmov","grupo":"transitoVehicular"},
{"fuente":"deudores","grupo":"comportamientoBancario"},
{"fuente":"direcciones","grupo":"contacto"},
{"fuente":"empleados","grupo":"fuentesIngreso"},
{"fuente":"empleados","grupo":"laboral"},
{"fuente":"establecimientoActEconomica","grupo":"fuentesIngreso"},
{"fuente":"establecimientoActEconomica","grupo":"laboral"},
{"fuente":"general","grupo":"contacto"},
{"fuente":"general","grupo":"cumplimiento"},
{"fuente":"general","grupo":"familia"},
{"fuente":"general","grupo":"identidad"},
{"fuente":"general","grupo":"laboral"},
{"fuente":"general","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"hijos","grupo":"familia"},
{"fuente":"impedimentoCargosPublicos","grupo":"cumplimiento"},
{"fuente":"inversiones","grupo":"patrimonio"},
{"fuente":"jubilados","grupo":"fuentesIngreso"},
{"fuente":"jubilados","grupo":"seguridadSocial"},
{"fuente":"licenciaConducir","grupo":"transitoVehicular"},
{"fuente":"listaNegra","grupo":"cumplimiento"},
{"fuente":"listaNegra","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"listasControl","grupo":"cumplimiento"},
{"fuente":"listasControl","grupo":"riesgoSeguridadCiudadana"},
{"fuente":"padres","grupo":"familia"},
{"fuente":"pensionAlimenticia","grupo":"fuentesIngreso"},
{"fuente":"pensionAlimenticia","grupo":"riesgoJudicialCivil"},
{"fuente":"pensionAlimenticia","grupo":"riesgoJudicialCrediticio"},
{"fuente":"pensionAlimenticiaProveedorInfo1","grupo":"fuentesIngreso"},
{"fuente":"pensionAlimenticiaProveedorInfo1","grupo":"riesgoJudicialCivil"},
{"fuente":"pensionAlimenticiaProveedorInfo1","grupo":"riesgoJudicialCrediticio"},
{"fuente":"pensionista","grupo":"seguridadSocial"},
{"fuente":"polizas","grupo":"transitoVehicular"},
{"fuente":"retails","grupo":"comportamientoBancario"},
{"fuente":"sercop","grupo":"cumplimiento"},
{"fuente":"siniestros","grupo":"transitoVehicular"},
{"fuente":"sriImpuestoRenta","grupo":"fuentesIngreso"},
{"fuente":"sriImpuestoRenta","grupo":"tributario"},
{"fuente":"telefonos","grupo":"contacto"},
{"fuente":"titulos","grupo":"identidad"},
{"fuente":"trabajoHistoricos","grupo":"laboral"},
{"fuente":"trabajoHistoricosMecanizado","grupo":"laboral"},
{"fuente":"vehiculos","grupo":"patrimonio"},
{"fuente":"vehiculos","grupo":"riesgoSeguridadCiudadana"}
]'::jsonb);

insert into public."standard_profile_field_config" ("campo", "enabled", "grupo")
select "campo", "enabled", "grupo" from jsonb_populate_recordset(null::public."standard_profile_field_config", '[
{"campo":"deudaComoGaranteOCodeudor","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"deudaEnAtraso","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"diasMoraCreditoIessBiess","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"diasMoraMaximaRetail","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"figuraEnRegistroDeudores","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"mejorCalificacionRiesgo","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"numeroCreditosFormales","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"numeroDeudasRetail","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"numeroOperacionesBuroCredito","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"numeroOperacionesComoGaranteOCodeudor","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"numeroPrestamosIessBiess","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"operacionesEnAtrasoSinMonto","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"peorCalificacionComoGaranteOCodeudor","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"peorCalificacionRiesgo","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"saldoEnMoraBuroCredito","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"saldoNoDevengaIntereses","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"saldoTotalVigente","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"tieneCreditoIessBiess","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"tieneOperacionCastigada","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"tieneOperacionConDemanda","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"totalDeudaRetail","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"valorVencidoRetail","enabled":true,"grupo":"comportamientoBancario"},
{"campo":"cuotaMensualTotal","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"diasMoraMaxima","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"numeroOperaciones","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"saldoEnMora","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"saldoTotal","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"tieneOperacionCastigada","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"tieneOperacionConDemanda","enabled":true,"grupo":"comportamientoCooperativas"},
{"campo":"esClienteInterno","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"proveedorInfo1DiasMoraMaxima","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"proveedorInfo1DiasMoraVigente","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"proveedorInfo1PerfilInterno","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"proveedorInfo1ResultadoHabitoPago","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"proveedorInfo1SaldoCapitalVigente","enabled":true,"grupo":"comportamientoInterno"},
{"campo":"correoActualizado12M","enabled":true,"grupo":"contacto"},
{"campo":"direccionActualizada12M","enabled":true,"grupo":"contacto"},
{"campo":"numeroCorreos","enabled":true,"grupo":"contacto"},
{"campo":"numeroDirecciones","enabled":true,"grupo":"contacto"},
{"campo":"numeroTelefonos","enabled":true,"grupo":"contacto"},
{"campo":"telefonoActualizado12M","enabled":true,"grupo":"contacto"},
{"campo":"causalImpedimento","enabled":true,"grupo":"cumplimiento"},
{"campo":"detallePep","enabled":true,"grupo":"cumplimiento"},
{"campo":"enListaControl","enabled":true,"grupo":"cumplimiento"},
{"campo":"enListaNegra","enabled":true,"grupo":"cumplimiento"},
{"campo":"esPersonaExpuestaPoliticamente","enabled":true,"grupo":"cumplimiento"},
{"campo":"impedimentoCargosPublicos","enabled":true,"grupo":"cumplimiento"},
{"campo":"registraSercopContraloria","enabled":true,"grupo":"cumplimiento"},
{"campo":"tieneHomonimoEnListaControl","enabled":true,"grupo":"cumplimiento"},
{"campo":"cuotaMensualConocida","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaComoGaranteOCodeudor","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaEnAtrasoTotal","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaPropiaBancos","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaPropiaCooperativas","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaPropiaRetail","enabled":true,"grupo":"endeudamiento"},
{"campo":"deudaPropiaTotal","enabled":true,"grupo":"endeudamiento"},
{"campo":"numeroHijos","enabled":true,"grupo":"familia"},
{"campo":"padresFallecidos","enabled":true,"grupo":"familia"},
{"campo":"tieneHijoMenorEdad","enabled":true,"grupo":"familia"},
{"campo":"tieneHijos","enabled":true,"grupo":"familia"},
{"campo":"aportes","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"condicionesDeLaSegmentacion","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"documentosDeConfirmacion","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"esIngresoMinimoSbu","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"estabilidad","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"estado","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"indiciosIngresoMayor","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"informacionIess","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"ingresoReportadoIess","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"mesesSinAportar","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"otrasFuentesSinMonto","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"perfilLaboral","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"segmento","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"sinInformacionActualEnElIess","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"tamanoDelNegocio","enabled":true,"grupo":"fuentesIngreso"},
{"campo":"añosCasado","enabled":true,"grupo":"identidad"},
{"campo":"cantonNacimiento","enabled":true,"grupo":"identidad"},
{"campo":"edad","enabled":true,"grupo":"identidad"},
{"campo":"edadConyuge","enabled":true,"grupo":"identidad"},
{"campo":"esExtranjero","enabled":true,"grupo":"identidad"},
{"campo":"estadoCivil","enabled":true,"grupo":"identidad"},
{"campo":"fallecido","enabled":true,"grupo":"identidad"},
{"campo":"genero","enabled":true,"grupo":"identidad"},
{"campo":"institucionTituloMasAlto","enabled":true,"grupo":"identidad"},
{"campo":"nivelEducacion","enabled":true,"grupo":"identidad"},
{"campo":"nivelMaximoSegunTitulos","enabled":true,"grupo":"identidad"},
{"campo":"nombreCompleto","enabled":true,"grupo":"identidad"},
{"campo":"paisOrigen","enabled":true,"grupo":"identidad"},
{"campo":"paisOrigenIso","enabled":true,"grupo":"identidad"},
{"campo":"paisOrigenIso3","enabled":true,"grupo":"identidad"},
{"campo":"profesiones","enabled":true,"grupo":"identidad"},
{"campo":"provinciaNacimiento","enabled":true,"grupo":"identidad"},
{"campo":"tieneConyuge","enabled":true,"grupo":"identidad"},
{"campo":"tituloMasAlto","enabled":true,"grupo":"identidad"},
{"campo":"titulosRegistrados","enabled":true,"grupo":"identidad"},
{"campo":"antiguedadEmpleoActualMeses","enabled":true,"grupo":"laboral"},
{"campo":"antiguedadUltimaEtapaActivaMeses","enabled":true,"grupo":"laboral"},
{"campo":"cargoVigente","enabled":true,"grupo":"laboral"},
{"campo":"clienteEsSuPropioEmpleador","enabled":true,"grupo":"laboral"},
{"campo":"duracionEmpleoMasLargoMeses","enabled":true,"grupo":"laboral"},
{"campo":"empleadorConApellidoDelCliente","enabled":true,"grupo":"laboral"},
{"campo":"empleadoresJuridicos","enabled":true,"grupo":"laboral"},
{"campo":"empleadorVigenteAntiguedadAnios","enabled":true,"grupo":"laboral"},
{"campo":"empleadorVigenteSituacionLegal","enabled":true,"grupo":"laboral"},
{"campo":"empleadorVigenteTipoCompania","enabled":true,"grupo":"laboral"},
{"campo":"empleosActuales","enabled":true,"grupo":"laboral"},
{"campo":"esEmpleadorOAdministrador","enabled":true,"grupo":"laboral"},
{"campo":"esIndependiente","enabled":true,"grupo":"laboral"},
{"campo":"estadoActividadEconomica","enabled":true,"grupo":"laboral"},
{"campo":"fechaCeseActividadesRuc","enabled":true,"grupo":"laboral"},
{"campo":"fechaInicioActividadesRuc","enabled":true,"grupo":"laboral"},
{"campo":"fechaReinicioActividadesRuc","enabled":true,"grupo":"laboral"},
{"campo":"historialEmpleosRegistrados","enabled":true,"grupo":"laboral"},
{"campo":"ingresoPromedioUltimos6Meses","enabled":true,"grupo":"laboral"},
{"campo":"mesesInactivoActividadEconomica","enabled":true,"grupo":"laboral"},
{"campo":"numeroEmpleadoresUltimos24Meses","enabled":true,"grupo":"laboral"},
{"campo":"numeroEmpleadosRegistrados","enabled":true,"grupo":"laboral"},
{"campo":"numeroEstablecimientosActivos","enabled":true,"grupo":"laboral"},
{"campo":"numeroEstablecimientosInactivos","enabled":true,"grupo":"laboral"},
{"campo":"obligacionesPatronalesEnMora","enabled":true,"grupo":"laboral"},
{"campo":"salarioMasAltoRegistrado","enabled":true,"grupo":"laboral"},
{"campo":"tieneEstablecimientoActivo","enabled":true,"grupo":"laboral"},
{"campo":"tieneEstablecimientosRegistrados","enabled":true,"grupo":"laboral"},
{"campo":"tieneRucActivo","enabled":true,"grupo":"laboral"},
{"campo":"tipoEmpleador","enabled":true,"grupo":"laboral"},
{"campo":"tipoUltimoCeseRuc","enabled":true,"grupo":"laboral"},
{"campo":"numeroAutos","enabled":true,"grupo":"patrimonio"},
{"campo":"numeroInmuebles","enabled":true,"grupo":"patrimonio"},
{"campo":"numeroInversiones","enabled":true,"grupo":"patrimonio"},
{"campo":"numeroMotos","enabled":true,"grupo":"patrimonio"},
{"campo":"numeroVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"numeroVehiculosPesados","enabled":true,"grupo":"patrimonio"},
{"campo":"tieneVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"valorAvaluoVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"valorColateralVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"valorComercialTotalVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"valorPromedioTotalVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"valorVentaTotalVehiculos","enabled":true,"grupo":"patrimonio"},
{"campo":"demandasPorCategoria","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"deudaPensionAlimenticia","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroDemandasComoDemandado","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroDemandasComoOfendido","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroPensionesAlimenticias","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroPensionesEnMora","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroPensionesVigentes","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"pensionAlimenticiaEnMora","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"tienePensionAlimenticia","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"tiposDemandasComoDemandado","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"valorMensualPensiones","enabled":true,"grupo":"riesgoJudicialCivil"},
{"campo":"numeroDemandasComoDemandado","enabled":true,"grupo":"riesgoJudicialCrediticio"},
{"campo":"tiposDemandasComoDemandado","enabled":true,"grupo":"riesgoJudicialCrediticio"},
{"campo":"descripcionAntecedentes","enabled":true,"grupo":"riesgoPenal"},
{"campo":"numeroDenunciasComoSospechoso","enabled":true,"grupo":"riesgoPenal"},
{"campo":"numeroDenunciasComoVictima","enabled":true,"grupo":"riesgoPenal"},
{"campo":"tieneAntecedentesPenales","enabled":true,"grupo":"riesgoPenal"},
{"campo":"categoriasDelitoSeguridadCiudadana","enabled":true,"grupo":"riesgoSeguridadCiudadana"},
{"campo":"tieneDelitoSeguridadCiudadana","enabled":true,"grupo":"riesgoSeguridadCiudadana"},
{"campo":"afiliadoIessActivo","enabled":true,"grupo":"seguridadSocial"},
{"campo":"afiliadoSeguridadMilitar","enabled":true,"grupo":"seguridadSocial"},
{"campo":"afiliadoSeguridadPolicial","enabled":true,"grupo":"seguridadSocial"},
{"campo":"entidadesSaludConCobertura","enabled":true,"grupo":"seguridadSocial"},
{"campo":"esJubilado","enabled":true,"grupo":"seguridadSocial"},
{"campo":"esPensionista","enabled":true,"grupo":"seguridadSocial"},
{"campo":"estadoAfiliacionIess","enabled":true,"grupo":"seguridadSocial"},
{"campo":"servicioMilitarOPolicial","enabled":true,"grupo":"seguridadSocial"},
{"campo":"tieneCoberturaSalud","enabled":true,"grupo":"seguridadSocial"},
{"campo":"tipoSeguroSalud","enabled":true,"grupo":"seguridadSocial"},
{"campo":"numeroMultas","enabled":true,"grupo":"transitoVehicular"},
{"campo":"numeroPolizas","enabled":true,"grupo":"transitoVehicular"},
{"campo":"numeroSiniestros","enabled":true,"grupo":"transitoVehicular"},
{"campo":"puntosLicencia","enabled":true,"grupo":"transitoVehicular"},
{"campo":"tieneLicenciaVigente","enabled":true,"grupo":"transitoVehicular"},
{"campo":"valorAdeudadoTransito","enabled":true,"grupo":"transitoVehicular"},
{"campo":"esAfiliadoUnipersonal","enabled":true,"grupo":"tributario"},
{"campo":"fechaMasRecienteImpuestoRenta","enabled":true,"grupo":"tributario"},
{"campo":"fechaMasRecienteISD","enabled":true,"grupo":"tributario"},
{"campo":"generaImpuestoRenta","enabled":true,"grupo":"tributario"},
{"campo":"montoMaximoImpuestoRenta","enabled":true,"grupo":"tributario"},
{"campo":"montoMaximoISD","enabled":true,"grupo":"tributario"},
{"campo":"pagaISD","enabled":true,"grupo":"tributario"}
]'::jsonb);

insert into public."standard_profile_segment_config" ("grupo", "modo")
select "grupo", "modo" from jsonb_populate_recordset(null::public."standard_profile_segment_config", '[
{"grupo":"comportamientoBancario","modo":"siempre"},
{"grupo":"comportamientoCooperativas","modo":"siempre"},
{"grupo":"comportamientoInterno","modo":"con_datos"},
{"grupo":"contacto","modo":"con_datos"},
{"grupo":"cumplimiento","modo":"siempre"},
{"grupo":"familia","modo":"con_datos"},
{"grupo":"identidad","modo":"con_datos"},
{"grupo":"laboral","modo":"siempre"},
{"grupo":"metaConsulta","modo":"nunca"},
{"grupo":"patrimonio","modo":"con_datos"},
{"grupo":"riesgoJudicialCivil","modo":"con_datos"},
{"grupo":"riesgoJudicialCrediticio","modo":"siempre"},
{"grupo":"riesgoPenal","modo":"siempre"},
{"grupo":"riesgoSeguridadCiudadana","modo":"siempre"},
{"grupo":"seguridadSocial","modo":"con_datos"},
{"grupo":"transitoVehicular","modo":"con_datos"},
{"grupo":"tributario","modo":"con_datos"}
]'::jsonb);

insert into public."aval_field_config" ("campo", "enabled", "grupo")
select "campo", "enabled", "grupo" from jsonb_populate_recordset(null::public."aval_field_config", '[
{"campo":"acreedorPrincipal","enabled":true,"grupo":"Acreedores"},
{"campo":"nAcreedores","enabled":true,"grupo":"Acreedores"},
{"campo":"participacionAcreedorPrincipal","enabled":true,"grupo":"Acreedores"},
{"campo":"cuotaBancos","enabled":true,"grupo":"Carga financiera"},
{"campo":"cuotaCobranza","enabled":true,"grupo":"Carga financiera"},
{"campo":"cuotaCooperativas","enabled":true,"grupo":"Carga financiera"},
{"campo":"cuotaEmpresas","enabled":true,"grupo":"Carga financiera"},
{"campo":"cuotaMensualEstimada","enabled":true,"grupo":"Carga financiera"},
{"campo":"fechaUltimoVencido","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"maxMontoDeuda36M","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"maySaldoVencidoDirecta36M","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"peorEdadVencidoDirecta36M","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"saldoPromedio36M","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"saldoPromedioTarjetas36M","enabled":true,"grupo":"Comportamiento de pago"},
{"campo":"consultas12m","enabled":true,"grupo":"Consultas al buró"},
{"campo":"entidadesDistintas12m","enabled":true,"grupo":"Consultas al buró"},
{"campo":"ultimaConsulta","enabled":true,"grupo":"Consultas al buró"},
{"campo":"ciudad","enabled":true,"grupo":"Contacto"},
{"campo":"direccion","enabled":true,"grupo":"Contacto"},
{"campo":"numeracion","enabled":true,"grupo":"Contacto"},
{"campo":"sectorContacto","enabled":true,"grupo":"Contacto"},
{"campo":"telefono","enabled":true,"grupo":"Contacto"},
{"campo":"ctaCte_accion","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"ctaCte_fechaCumplimientoSancion","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"ctaCte_fechaInhabilitado","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"ctaCte_motivo","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"ctaCte_tiempoInhabilitado","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"inhabilitadoCtaCte","enabled":true,"grupo":"Cuentas corrientes"},
{"campo":"carteraCastigadaTotal","enabled":true,"grupo":"Deuda actual"},
{"campo":"castigadaTitular","enabled":true,"grupo":"Deuda actual"},
{"campo":"demandaJudicialTitular","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaBancos","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaCobranza","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaComercial","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaCooperativas","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaServicios","enabled":true,"grupo":"Deuda actual"},
{"campo":"deudaTarjetas","enabled":true,"grupo":"Deuda actual"},
{"campo":"porVencerTitular","enabled":true,"grupo":"Deuda actual"},
{"campo":"totalDeuda","enabled":true,"grupo":"Deuda actual"},
{"campo":"valorDemandaJudicialTotal","enabled":true,"grupo":"Deuda actual"},
{"campo":"valorPorVencerTotal","enabled":true,"grupo":"Deuda actual"},
{"campo":"valorVencidoTotal","enabled":true,"grupo":"Deuda actual"},
{"campo":"vencidoTitular","enabled":true,"grupo":"Deuda actual"},
{"campo":"castigadaComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"cuotaComoCodeudorGaranteTotal","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"demandaJudicialComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"deudaComoCodeudorGaranteTotal","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"maxDiasMoraComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"nOperacionesComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"porVencerComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"vencidoComoCodeudorGarante","enabled":true,"grupo":"Deuda contingente (codeudor/garante)"},
{"campo":"fac_mesesSinVencidos","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOpAperturadas3m","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOpConVencidos","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOperacionesActuales","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOperacionesHistoricas","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOpVencidos12m","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOpVencidos24m","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_nOpVencidos6m","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_valorCarteraCastigadaHist","enabled":true,"grupo":"Factores del score"},
{"campo":"fac_valorDemandaJudicialHist","enabled":true,"grupo":"Factores del score"},
{"campo":"nOpComoGaranteCodeudor","enabled":true,"grupo":"Garantías otorgadas a terceros"},
{"campo":"nSegmentosConDatos","enabled":false,"grupo":"Meta"},
{"campo":"tieneHistorialCrediticio","enabled":false,"grupo":"Meta"},
{"campo":"maxDiasMoraVigente","enabled":true,"grupo":"Operaciones"},
{"campo":"nDeudasVigentes","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpBancos","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpCobranza","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpComercial","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpCooperativas","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpHistoricas","enabled":true,"grupo":"Operaciones"},
{"campo":"nOpServicios","enabled":true,"grupo":"Operaciones"},
{"campo":"nTarjetasActivas","enabled":true,"grupo":"Operaciones"},
{"campo":"numTarjetasVigentes","enabled":true,"grupo":"Operaciones"},
{"campo":"esRUC","enabled":true,"grupo":"Relaciones"},
{"campo":"nEmpresasRelacionadas","enabled":true,"grupo":"Relaciones"},
{"campo":"score","enabled":true,"grupo":"Score"},
{"campo":"tasaMalos","enabled":true,"grupo":"Score"},
{"campo":"tipoScore","enabled":true,"grupo":"Score"},
{"campo":"consumoTotalTarjetas","enabled":true,"grupo":"Tarjetas de crédito"},
{"campo":"cupoTotalTarjetas","enabled":true,"grupo":"Tarjetas de crédito"},
{"campo":"saldoTotalTarjetas","enabled":true,"grupo":"Tarjetas de crédito"},
{"campo":"deudaHace12m","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"deudaHace24m","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"deudaPromedioHistorica","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"endeudamientoPromedioPrevio","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"endeudamientoReciente3m","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"maxDeudaHistorica","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"maxVencidoHistorico","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"mesesConHistoriaDeuda","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"mesesConVencido","enabled":true,"grupo":"Tendencia de deuda"},
{"campo":"variacionEndeudamientoReciente","enabled":true,"grupo":"Tendencia de deuda"}
]'::jsonb);

insert into public."proveedores" ("activo", "clave", "es_buro", "nombre", "notas")
select "activo", "clave", "es_buro", "nombre", "notas" from jsonb_populate_recordset(null::public."proveedores", '[
{"activo":false,"clave":"aval","es_buro":false,"nombre":"Aval Buró","notas":"Buró de crédito de Ecuador. Una sola consulta HTTP por persona (no 52 endpoints como Proveedor_Info_1) -- el on/off acá es todo o nada, no por segmento."},
{"activo":false,"clave":"equifax","es_buro":true,"nombre":"Equifax","notas":"Buró de crédito. Una consulta por persona, cada una se cobra; el tope diario lo pone EQUIFAX_TOPE_DIARIO. Nace apagado: se enciende a propósito."},
{"activo":true,"clave":"proveedor_info_1","es_buro":false,"nombre":"Proveedor_Info_1","notas":"Proveedor único hasta hoy. Se accede con credenciales de servicio; las de un usuario solo se usan en el Explorador de Fuentes."}
]'::jsonb);

insert into public."config_operativa" ("clave", "descripcion", "valor")
select "clave", "descripcion", "valor" from jsonb_populate_recordset(null::public."config_operativa", '[
{"clave":"api_tope_pedidos_por_minuto","descripcion":"Cuántos pedidos de cualquier tipo por minuto puede hacer cada credencial de la API, contando las lecturas. Provisorio.","valor":600},
{"clave":"api_tope_por_dia","descripcion":"Cuántas evaluaciones por día puede pedir cada credencial de la API. Provisorio: falta que lo decida el negocio.","valor":2000},
{"clave":"api_tope_por_minuto","descripcion":"Cuántas evaluaciones por minuto puede pedir cada credencial de la API.","valor":60},
{"clave":"avisos_presupuesto_pct","descripcion":"En qué porcentajes del presupuesto avisar. El tope de consumo es el único incidente que se puede anticipar: avisando antes deja de ser una caída y pasa a ser una tarea.","valor":[70,85,100]},
{"clave":"dias_validez_perfil","descripcion":"Cuántos días vale un Perfil del Cliente antes de volver a consultar la fuente. Lo usan las consultas por lote para no repetir a quien ya fue consultado. Es el mismo criterio que aplica la pantalla de Análisis con IA.","valor":7},
{"clave":"presupuesto_llm_mensual_usd","descripcion":"Cuánto se está dispuesto a gastar por mes en el modelo. En cero significa SIN DEFINIR: no se avisa nada. Es el punto 4.6 del temario de puesta en marcha.","valor":0},
{"clave":"tope_consultas_por_usuario","descripcion":"Cuántas personas puede consultar por día una cuenta desde la pantalla, por fuente. Los lotes, los guiones y la API no tienen tope: el vigía avisa.","valor":100}
]'::jsonb);

insert into public."servicio_estado" ("componente", "estado")
select "componente", "estado" from jsonb_populate_recordset(null::public."servicio_estado", '[
{"componente":"canal_aviso","estado":"desconocido"},
{"componente":"fuente_datos","estado":"desconocido"},
{"componente":"llm","estado":"desconocido"}
]'::jsonb);

insert into public."lab_tablas_calificacion" ("categoria", "dias_desde", "dias_hasta", "fuente", "sistema", "version")
select "categoria", "dias_desde", "dias_hasta", "fuente", "sistema", "version" from jsonb_populate_recordset(null::public."lab_tablas_calificacion", '[
{"categoria":"A1","dias_desde":0,"dias_hasta":0,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"A2","dias_desde":1,"dias_hasta":8,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"A3","dias_desde":9,"dias_hasta":15,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"B1","dias_desde":16,"dias_hasta":30,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"B2","dias_desde":31,"dias_hasta":45,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"C1","dias_desde":46,"dias_hasta":70,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"C2","dias_desde":71,"dias_hasta":90,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"D","dias_desde":91,"dias_hasta":120,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"E","dias_desde":121,"dias_hasta":null,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"bancos","version":1},
{"categoria":"A1","dias_desde":0,"dias_hasta":5,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"A2","dias_desde":6,"dias_hasta":20,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"A3","dias_desde":21,"dias_hasta":35,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"B1","dias_desde":36,"dias_hasta":50,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"B2","dias_desde":51,"dias_hasta":65,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"C1","dias_desde":66,"dias_hasta":80,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"C2","dias_desde":81,"dias_hasta":95,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"D","dias_desde":96,"dias_hasta":125,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1},
{"categoria":"E","dias_desde":126,"dias_hasta":null,"fuente":"Superintendencia de Bancos, \"Comportamiento del crédito de consumo del sistema financiero nacional\" (septiembre de 2019), tabla 5: calificación de la cartera de consumo por días de morosidad","sistema":"cooperativas","version":1}
]'::jsonb);

insert into public."lab_catalogo_variables" ("activa", "en_perfil_del_modelo", "grupo", "id", "nombre", "ruta", "tipo", "uso")
select "activa", "en_perfil_del_modelo", "grupo", "id", "nombre", "ruta", "tipo", "uso" from jsonb_populate_recordset(null::public."lab_catalogo_variables", '[
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Seguridad social","id":"afiliado_iess_activo","nombre":"Afiliado activo al IESS","ruta":["seguridadSocial","afiliadoIessActivo"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Tributario","id":"afiliado_unipersonal","nombre":"Afiliado unipersonal","ruta":["tributario","esAfiliadoUnipersonal"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Penal","id":"antecedentes_penales","nombre":"Tiene antecedentes penales","ruta":["riesgoPenal","tieneAntecedentesPenales"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"antiguedad_empleo_meses","nombre":"Antigüedad en el empleo actual (meses)","ruta":["laboral","antiguedadEmpleoActualMeses"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"continuidad_laboral_meses","nombre":"Continuidad laboral (meses)","ruta":["fuentesIngreso","detalle","continuidadLaboral","meses"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"continuidad_laboral_vigente","nombre":"Trabaja hoy (continuidad vigente)","ruta":["fuentesIngreso","detalle","continuidadLaboral","vigente"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Judicial","id":"demandas_civiles","nombre":"Otras demandas en su contra","ruta":["riesgoJudicialCivil","numeroDemandasComoDemandado"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Judicial","id":"demandas_como_ofendido","nombre":"Demandas que presentó","ruta":["riesgoJudicialCivil","numeroDemandasComoOfendido"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Judicial","id":"demandas_de_cobro","nombre":"Demandas de cobro en su contra","ruta":["riesgoJudicialCrediticio","numeroDemandasComoDemandado"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Penal","id":"denuncias_como_sospechoso","nombre":"Denuncias como sospechoso","ruta":["riesgoPenal","numeroDenunciasComoSospechoso"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"deuda_en_atraso","nombre":"Deuda propia en atraso","ruta":["comportamientoBancario","deudaEnAtraso"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Retail","id":"deudas_retail","nombre":"Deudas con casas comerciales","ruta":["comportamientoBancario","numeroDeudasRetail"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cooperativas","id":"dias_mora_cooperativas","nombre":"Días de mora en cooperativas","ruta":["comportamientoCooperativas","diasMoraMaxima"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Proveedor_Info_1","id":"dias_mora_proveedor_info_1","nombre":"Días de mora con Proveedor_Info_1","ruta":["comportamientoInterno","proveedorInfo1DiasMoraMaxima"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Retail","id":"dias_mora_retail","nombre":"Días de mora en casas comerciales","ruta":["comportamientoBancario","diasMoraMaximaRetail"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Identidad","id":"edad","nombre":"Edad","ruta":["identidad","edad"],"tipo":"numero","uso":"protegida"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"empleados_a_cargo","nombre":"Empleados a su cargo","ruta":["laboral","numeroEmpleadosRegistrados"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"empleo_mas_largo_meses","nombre":"Empleo más largo (meses)","ruta":["laboral","duracionEmpleoMasLargoMeses"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"empleos_registrados","nombre":"Empleos registrados en el IESS","ruta":["laboral","historialEmpleosRegistrados"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"estado_ingreso","nombre":"Estado del ingreso","ruta":["fuentesIngreso","estadoSegmento"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"etapa_activa_meses","nombre":"Última etapa con RUC activo (meses)","ruta":["laboral","antiguedadUltimaEtapaActivaMeses"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Identidad","id":"genero","nombre":"Género","ruta":["identidad","genero"],"tipo":"categoria","uso":"protegida"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Proveedor_Info_1","id":"habito_de_pago_proveedor_info_1","nombre":"Hábito de pago con Proveedor_Info_1","ruta":["comportamientoInterno","proveedorInfo1ResultadoHabitoPago"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cumplimiento","id":"impedimento_cargos_publicos","nombre":"Impedimento para cargos públicos","ruta":["cumplimiento","impedimentoCargosPublicos"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Tributario","id":"impuesto_a_la_renta","nombre":"Paga impuesto a la renta","ruta":["tributario","generaImpuestoRenta"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"independiente","nombre":"Es independiente","ruta":["laboral","esIndependiente"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"ingreso_reportado_iess","nombre":"Ingreso reportado al IESS","ruta":["fuentesIngreso","pisoIngresoMensualReportado"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Patrimonio","id":"inmuebles","nombre":"Inmuebles","ruta":["patrimonio","numeroInmuebles"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Seguridad social","id":"jubilado","nombre":"Jubilado","ruta":["seguridadSocial","esJubilado"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"mejor_calificacion","nombre":"Mejor calificación propia","ruta":["comportamientoBancario","mejorCalificacionRiesgo"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"meses_con_aporte_12","nombre":"Meses con aporte en los últimos 12","ruta":["fuentesIngreso","detalle","mesesConAporteUltimos12"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":false,"grupo":"Ingresos","id":"meses_con_aporte_24","nombre":"Meses con aporte en los últimos 24","ruta":["fuentesIngreso","detalle","mesesConAporteUltimos24"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Tránsito","id":"multas_transito","nombre":"Multas de tránsito","ruta":["transitoVehicular","numeroMultas"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Identidad","id":"nivel_educacion","nombre":"Nivel de educación","ruta":["identidad","nivelEducacion"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Contacto","id":"numero_direcciones","nombre":"Direcciones registradas","ruta":["contacto","numeroDirecciones"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Familia","id":"numero_hijos","nombre":"Número de hijos","ruta":["familia","numeroHijos"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Contacto","id":"numero_telefonos","nombre":"Teléfonos registrados","ruta":["contacto","numeroTelefonos"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"obligaciones_patronales_en_mora","nombre":"Obligaciones patronales en mora","ruta":["laboral","obligacionesPatronalesEnMora"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"operacion_castigada","nombre":"Tiene una operación castigada","ruta":["comportamientoBancario","tieneOperacionCastigada"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"operacion_en_demanda","nombre":"Tiene una operación en demanda","ruta":["comportamientoBancario","tieneOperacionConDemanda"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"operaciones_bancos","nombre":"Operaciones en bancos","ruta":["comportamientoBancario","numeroOperacionesBuroCredito"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"operaciones_como_garante","nombre":"Operaciones como garante o codeudor","ruta":["comportamientoBancario","numeroOperacionesComoGaranteOCodeudor"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cooperativas","id":"operaciones_cooperativas","nombre":"Operaciones en cooperativas","ruta":["comportamientoCooperativas","numeroOperaciones"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Judicial","id":"pension_alimenticia","nombre":"Tiene pensión alimenticia a su cargo","ruta":["riesgoJudicialCivil","tienePensionAlimenticia"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Judicial","id":"pension_en_mora","nombre":"Pensión alimenticia en mora","ruta":["riesgoJudicialCivil","pensionAlimenticiaEnMora"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"peor_calificacion","nombre":"Peor calificación propia","ruta":["comportamientoBancario","peorCalificacionRiesgo"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cumplimiento","id":"pep","nombre":"Persona expuesta políticamente","ruta":["cumplimiento","esPersonaExpuestaPoliticamente"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"prestamos_iess_biess","nombre":"Préstamos del IESS/BIESS","ruta":["comportamientoBancario","numeroCreditosFormales"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"registro_de_deudores","nombre":"Figura en el registro de deudores","ruta":["comportamientoBancario","figuraEnRegistroDeudores"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"ruc_activo","nombre":"RUC activo","ruta":["laboral","tieneRucActivo"],"tipo":"booleano","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Laboral","id":"salario_mas_alto","nombre":"Salario más alto registrado","ruta":["laboral","salarioMasAltoRegistrado"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cooperativas","id":"saldo_cooperativas","nombre":"Saldo en cooperativas","ruta":["comportamientoCooperativas","saldoTotal"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"saldo_en_mora_bancos","nombre":"Saldo en mora en bancos","ruta":["comportamientoBancario","saldoEnMoraBuroCredito"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Cooperativas","id":"saldo_en_mora_cooperativas","nombre":"Saldo en mora en cooperativas","ruta":["comportamientoCooperativas","saldoEnMora"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Bancos","id":"saldo_vigente_bancos","nombre":"Saldo por vencer en bancos","ruta":["comportamientoBancario","saldoTotalVigente"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Ingresos","id":"segmento_ingreso","nombre":"Segmento de ingresos","ruta":["fuentesIngreso","segmento"],"tipo":"categoria","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Retail","id":"total_retail","nombre":"Total adeudado a casas comerciales","ruta":["comportamientoBancario","totalDeudaRetail"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Patrimonio","id":"valor_colateral_vehiculos","nombre":"Valor de colateral de vehículos","ruta":["patrimonio","valorColateralVehiculos"],"tipo":"numero","uso":"decision"},
{"activa":true,"en_perfil_del_modelo":true,"grupo":"Patrimonio","id":"vehiculos","nombre":"Vehículos","ruta":["patrimonio","numeroVehiculos"],"tipo":"numero","uso":"decision"}
]'::jsonb);

insert into public."lab_definiciones_default" ("calificacion_peor_que", "calificaciones_impago", "calificaciones_observacion", "created_at", "cuenta_castigo", "cuenta_judicial", "cuenta_reestructuracion", "dias_mora_mas_de", "dias_mora_minimo", "dias_observacion", "nombre", "retail_deuda_mas_de", "retail_monto_minimo", "sistemas", "tabla_calificacion_version")
select "calificacion_peor_que", "calificaciones_impago", "calificaciones_observacion", "created_at", "cuenta_castigo", "cuenta_judicial", "cuenta_reestructuracion", "dias_mora_mas_de", "dias_mora_minimo", "dias_observacion", "nombre", "retail_deuda_mas_de", "retail_monto_minimo", "sistemas", "tabla_calificacion_version" from jsonb_populate_recordset(null::public."lab_definiciones_default", '[
{"calificacion_peor_que":"B2","calificaciones_impago":["C1","C2","D","E"],"calificaciones_observacion":null,"created_at":"2026-10-03T19:35:16.47461+00:00","cuenta_castigo":true,"cuenta_judicial":true,"cuenta_reestructuracion":true,"dias_mora_mas_de":89,"dias_mora_minimo":90,"dias_observacion":null,"nombre":"Negocio 2026-10-03: 90 días de mora o peor que B2","retail_deuda_mas_de":1999.99,"retail_monto_minimo":2000,"sistemas":["bancos","cooperativas","mutualistas","retail_grande"],"tabla_calificacion_version":null},
{"calificacion_peor_que":null,"calificaciones_impago":["D","E"],"calificaciones_observacion":["B1","B2","C1","C2","D","E"],"created_at":"2026-10-07T04:48:19.317303+00:00","cuenta_castigo":true,"cuenta_judicial":true,"cuenta_reestructuracion":true,"dias_mora_mas_de":90,"dias_mora_minimo":91,"dias_observacion":15,"nombre":"Negocio 2026-10-06: más de 90 días (Basilea), bancos D o E, retail con deuda de más de USD 500; observación desde 15 días","retail_deuda_mas_de":500,"retail_monto_minimo":500,"sistemas":["bancos","cooperativas","mutualistas","retail_grande"],"tabla_calificacion_version":1}
]'::jsonb);

select setval('public.criterio_version_numero_seq', 1);

insert into public.esquema_version (version, archivo, aplicada_por) values (168, 'línea base: 001 a 168 (supabase/linea-base/linea-base.sql)', 'linea-base');

-- ------------------------------------------------------------
-- Claves foráneas
-- ------------------------------------------------------------
alter table public."analysis_results" add constraint "analysis_results_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."analysis_results" add constraint "analysis_results_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."analysis_results" add constraint "analysis_results_criterio_version_id_fkey" FOREIGN KEY (criterio_version_id) REFERENCES public.criterio_versiones(id);
alter table public."analysis_results" add constraint "analysis_results_ingestion_run_id_fkey" FOREIGN KEY (ingestion_run_id) REFERENCES public.ingestion_runs(id) ON DELETE CASCADE;
alter table public."analysis_results" add constraint "analysis_results_reutiliza_analisis_id_fkey" FOREIGN KEY (reutiliza_analisis_id) REFERENCES public.analysis_results(id) ON DELETE SET NULL;
alter table public."analysis_results" add constraint "analysis_results_rules_version_fkey" FOREIGN KEY (rules_version) REFERENCES public.scoring_rules_versions(version);
alter table public."api_aserciones" add constraint "api_aserciones_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.api_clientes(client_id) ON DELETE CASCADE;
alter table public."api_avisos" add constraint "api_avisos_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.api_clientes(client_id) ON DELETE CASCADE;
alter table public."api_avisos" add constraint "api_avisos_solicitud_id_fkey" FOREIGN KEY (solicitud_id) REFERENCES public.solicitudes(id) ON DELETE CASCADE;
alter table public."api_clientes" add constraint "api_clientes_cuenta_id_fkey" FOREIGN KEY (cuenta_id) REFERENCES public.profiles(id);
alter table public."api_fichas" add constraint "api_fichas_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.api_clientes(client_id) ON DELETE CASCADE;
alter table public."audit_log" add constraint "audit_log_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."client_profiles" add constraint "client_profiles_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."consultas_aval" add constraint "consultas_aval_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."consultas_equifax" add constraint "consultas_equifax_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."criterio_versiones" add constraint "criterio_versiones_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."equifax_analisis_credito" add constraint "equifax_analisis_credito_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_codeudor_garante" add constraint "equifax_codeudor_garante_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_consultas_recibidas" add constraint "equifax_consultas_recibidas_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_creditos" add constraint "equifax_creditos_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_deuda_por_sistema_y_mes" add constraint "equifax_deuda_por_sistema_y_mes_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_historia_mensual" add constraint "equifax_historia_mensual_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_indicadores_por_periodo" add constraint "equifax_indicadores_por_periodo_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_operaciones" add constraint "equifax_operaciones_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_resumen" add constraint "equifax_resumen_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_scores" add constraint "equifax_scores_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_tarjetas" add constraint "equifax_tarjetas_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."equifax_vencimientos" add constraint "equifax_vencimientos_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE CASCADE;
alter table public."estandares_de_institucion" add constraint "estandares_de_institucion_aplicado_por_fkey" FOREIGN KEY (aplicado_por) REFERENCES public.profiles(id);
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES public.profiles(id);
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_modelo_id_fkey" FOREIGN KEY (modelo_id) REFERENCES public.modelos_de_ingreso(id);
alter table public."estimaciones_de_ingreso" add constraint "estimaciones_de_ingreso_solicitud_id_fkey" FOREIGN KEY (solicitud_id) REFERENCES public.solicitudes(id) ON DELETE SET NULL;
alter table public."fuente_grupo" add constraint "fuente_grupo_fuente_fkey" FOREIGN KEY (fuente) REFERENCES public.proveedor_info_1_resource_config(recurso) ON DELETE CASCADE;
alter table public."ingestion_runs" add constraint "ingestion_runs_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE CASCADE;
alter table public."ingresos_totales_estimados" add constraint "ingresos_totales_estimados_modelo_id_fkey" FOREIGN KEY (modelo_id) REFERENCES public.modelos_de_ingreso(id);
alter table public."lab_cargas" add constraint "lab_cargas_cargada_por_fkey" FOREIGN KEY (cargada_por) REFERENCES auth.users(id);
alter table public."lab_cargas" add constraint "lab_cargas_institucion_id_fkey" FOREIGN KEY (institucion_id) REFERENCES public.lab_instituciones(id) ON DELETE SET NULL;
alter table public."lab_cargas" add constraint "lab_cargas_proyecto_id_fkey" FOREIGN KEY (proyecto_id) REFERENCES public.lab_proyectos(id) ON DELETE SET NULL;
alter table public."lab_corte_operaciones" add constraint "lab_corte_operaciones_corte_id_fkey" FOREIGN KEY (corte_id) REFERENCES public.lab_cortes(id) ON DELETE CASCADE;
alter table public."lab_corte_operaciones" add constraint "lab_corte_operaciones_operacion_id_fkey" FOREIGN KEY (operacion_id) REFERENCES public.lab_operaciones(id) ON DELETE CASCADE;
alter table public."lab_corte_solicitudes" add constraint "lab_corte_solicitudes_corte_id_fkey" FOREIGN KEY (corte_id) REFERENCES public.lab_cortes(id) ON DELETE CASCADE;
alter table public."lab_corte_solicitudes" add constraint "lab_corte_solicitudes_solicitud_id_fkey" FOREIGN KEY (solicitud_id) REFERENCES public.lab_solicitudes(id) ON DELETE CASCADE;
alter table public."lab_cortes" add constraint "lab_cortes_creado_por_fkey" FOREIGN KEY (creado_por) REFERENCES auth.users(id);
alter table public."lab_cortes" add constraint "lab_cortes_definicion_default_id_fkey" FOREIGN KEY (definicion_default_id) REFERENCES public.lab_definiciones_default(id);
alter table public."lab_decisiones_institucion" add constraint "lab_decisiones_institucion_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_definiciones_default" add constraint "lab_definiciones_default_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."lab_eventos" add constraint "lab_eventos_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_eventos" add constraint "lab_eventos_reconsulta_id_fkey" FOREIGN KEY (reconsulta_id) REFERENCES public.lab_reconsultas(id) ON DELETE CASCADE;
alter table public."lab_instituciones" add constraint "lab_instituciones_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."lab_operaciones" add constraint "lab_operaciones_analysis_result_id_fkey" FOREIGN KEY (analysis_result_id) REFERENCES public.analysis_results(id) ON DELETE SET NULL;
alter table public."lab_operaciones" add constraint "lab_operaciones_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_operaciones" add constraint "lab_operaciones_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."lab_operaciones" add constraint "lab_operaciones_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."lab_propuestas" add constraint "lab_propuestas_corte_id_fkey" FOREIGN KEY (corte_id) REFERENCES public.lab_cortes(id) ON DELETE SET NULL;
alter table public."lab_propuestas" add constraint "lab_propuestas_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."lab_propuestas" add constraint "lab_propuestas_revisada_por_fkey" FOREIGN KEY (revisada_por) REFERENCES auth.users(id);
alter table public."lab_proyectos" add constraint "lab_proyectos_creado_por_fkey" FOREIGN KEY (creado_por) REFERENCES auth.users(id);
alter table public."lab_proyectos" add constraint "lab_proyectos_institucion_id_fkey" FOREIGN KEY (institucion_id) REFERENCES public.lab_instituciones(id) ON DELETE RESTRICT;
alter table public."lab_reconsultas" add constraint "lab_reconsultas_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_reconsultas" add constraint "lab_reconsultas_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."lab_reconsultas" add constraint "lab_reconsultas_solicitud_id_fkey" FOREIGN KEY (solicitud_id) REFERENCES public.lab_solicitudes(id) ON DELETE CASCADE;
alter table public."lab_resultados" add constraint "lab_resultados_calculado_por_fkey" FOREIGN KEY (calculado_por) REFERENCES auth.users(id);
alter table public."lab_resultados" add constraint "lab_resultados_corte_id_fkey" FOREIGN KEY (corte_id) REFERENCES public.lab_cortes(id) ON DELETE CASCADE;
alter table public."lab_simulacion_verdad" add constraint "lab_simulacion_verdad_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_simulacion_verdad" add constraint "lab_simulacion_verdad_solicitud_id_fkey" FOREIGN KEY (solicitud_id) REFERENCES public.lab_solicitudes(id) ON DELETE CASCADE;
alter table public."lab_solicitudes" add constraint "lab_solicitudes_analysis_result_id_fkey" FOREIGN KEY (analysis_result_id) REFERENCES public.analysis_results(id) ON DELETE SET NULL;
alter table public."lab_solicitudes" add constraint "lab_solicitudes_carga_id_fkey" FOREIGN KEY (carga_id) REFERENCES public.lab_cargas(id) ON DELETE CASCADE;
alter table public."lab_solicitudes" add constraint "lab_solicitudes_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."lab_solicitudes" add constraint "lab_solicitudes_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."lab_solicitudes" add constraint "lab_solicitudes_operacion_id_fkey" FOREIGN KEY (operacion_id) REFERENCES public.lab_operaciones(id) ON DELETE SET NULL;
alter table public."lab_tablas_calificacion" add constraint "lab_tablas_calificacion_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_corte_id_fkey" FOREIGN KEY (corte_id) REFERENCES public.lab_cortes(id) ON DELETE SET NULL;
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES auth.users(id);
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_propuesta_id_fkey" FOREIGN KEY (propuesta_id) REFERENCES public.lab_propuestas(id) ON DELETE SET NULL;
alter table public."lab_variables_candidatas" add constraint "lab_variables_candidatas_variable_catalogo_fkey" FOREIGN KEY (variable_catalogo) REFERENCES public.lab_catalogo_variables(id);
alter table public."llm_llamadas" add constraint "llm_llamadas_analysis_result_id_fkey" FOREIGN KEY (analysis_result_id) REFERENCES public.analysis_results(id) ON DELETE SET NULL;
alter table public."llm_llamadas" add constraint "llm_llamadas_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."lote_items" add constraint "lote_items_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."lote_items" add constraint "lote_items_lote_id_fkey" FOREIGN KEY (lote_id) REFERENCES public.lotes(id) ON DELETE CASCADE;
alter table public."profiles" add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."proveedor_info_1_resource_config" add constraint "novadata_resource_config_proveedor_fkey" FOREIGN KEY (proveedor) REFERENCES public.proveedores(clave);
alter table public."resumen_por_persona" add constraint "resumen_por_persona_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;
alter table public."resumen_por_persona" add constraint "resumen_por_persona_consulta_buro_id_fkey" FOREIGN KEY (consulta_buro_id) REFERENCES public.consultas_equifax(id) ON DELETE SET NULL;
alter table public."solicitudes" add constraint "solicitudes_analysis_result_id_fkey" FOREIGN KEY (analysis_result_id) REFERENCES public.analysis_results(id) ON DELETE SET NULL;
alter table public."solicitudes" add constraint "solicitudes_api_cliente_fkey" FOREIGN KEY (api_cliente) REFERENCES public.api_clientes(client_id);
alter table public."solicitudes" add constraint "solicitudes_client_id_fkey" FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
alter table public."solicitudes" add constraint "solicitudes_client_profile_id_fkey" FOREIGN KEY (client_profile_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;
alter table public."solicitudes" add constraint "solicitudes_consulta_equifax_id_fkey" FOREIGN KEY (consulta_equifax_id) REFERENCES public.consultas_equifax(id) ON DELETE SET NULL;
alter table public."solicitudes" add constraint "solicitudes_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES public.profiles(id);
alter table public."solicitudes" add constraint "solicitudes_decidida_por_fkey" FOREIGN KEY (decidida_por) REFERENCES public.profiles(id);
alter table public."solicitudes" add constraint "solicitudes_reemplaza_a_fkey" FOREIGN KEY (reemplaza_a) REFERENCES public.solicitudes(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- Índices
-- ------------------------------------------------------------
CREATE INDEX alertas_recientes_idx ON public.alertas USING btree (created_at DESC);
CREATE INDEX analysis_results_client_id_created_at_idx ON public.analysis_results USING btree (client_id, created_at DESC);
CREATE INDEX analysis_results_client_profile_id_idx ON public.analysis_results USING btree (client_profile_id);
CREATE INDEX analysis_results_huella_idx ON public.analysis_results USING btree (client_id, huella_pedido) WHERE (huella_pedido IS NOT NULL);
CREATE INDEX analysis_results_reutiliza_idx ON public.analysis_results USING btree (reutiliza_analisis_id) WHERE (reutiliza_analisis_id IS NOT NULL);
CREATE INDEX api_aserciones_vence_idx ON public.api_aserciones USING btree (vence_el);
CREATE INDEX api_avisos_pendientes_idx ON public.api_avisos USING btree (proximo_intento_el) WHERE (estado = 'pendiente'::text);
CREATE INDEX api_fichas_vence_idx ON public.api_fichas USING btree (vence_el);
CREATE INDEX audit_log_actor_fecha_idx ON public.audit_log USING btree (actor, created_at DESC);
CREATE INDEX audit_log_levantamientos_idx ON public.audit_log USING btree (client_id, created_at DESC) WHERE (action = 'bloqueo.lista_negra_levantado'::text);
CREATE INDEX client_profiles_client_id_created_at_idx ON public.client_profiles USING btree (client_id, created_at DESC);
CREATE INDEX client_profiles_corte_iess ON public.client_profiles USING btree (created_at, fuente_corte, client_id) WHERE (((standard_profile -> 'fuentesIngreso'::text) ->> 'apareceEnUltimoCorte'::text) = 'true'::text);
CREATE INDEX client_profiles_creado ON public.client_profiles USING btree (created_at);
CREATE INDEX client_profiles_ejes_ok_idx ON public.client_profiles USING btree (ejes_ok);
CREATE INDEX client_profiles_fuente_segmento_idx ON public.client_profiles USING btree (fuente_segmento, fuente_estado);
CREATE INDEX client_profiles_fuente_version_idx ON public.client_profiles USING btree (fuente_version);
CREATE INDEX client_profiles_fuentes_ok_idx ON public.client_profiles USING btree (fuentes_ok);
CREATE INDEX client_profiles_indicios_ingreso_idx ON public.client_profiles USING gin (indicios_ingreso);
CREATE INDEX client_profiles_lote_idx ON public.client_profiles USING btree (lote_id) WHERE (lote_id IS NOT NULL);
CREATE INDEX client_profiles_nombre_idx ON public.client_profiles USING gin (to_tsvector('simple'::regconfig, COALESCE(((standard_profile -> 'identidad'::text) ->> 'nombreCompleto'::text), ''::text)));
CREATE INDEX clients_cedula_prefijo_idx ON public.clients USING btree (cedula text_pattern_ops);
CREATE INDEX consultas_aval_client_idx ON public.consultas_aval USING btree (client_id, created_at DESC) WHERE (client_id IS NOT NULL);
CREATE INDEX consultas_aval_identificacion_idx ON public.consultas_aval USING btree (identificacion, created_at DESC);
CREATE INDEX consultas_equifax_client_idx ON public.consultas_equifax USING btree (client_id, created_at DESC) WHERE (client_id IS NOT NULL);
CREATE INDEX consultas_equifax_created_idx ON public.consultas_equifax USING btree (created_at);
CREATE INDEX consultas_equifax_identificacion_idx ON public.consultas_equifax USING btree (identificacion, created_at DESC);
CREATE INDEX criterio_versiones_numero_idx ON public.criterio_versiones USING btree (numero DESC);
CREATE INDEX despliegues_desplegado_idx ON public.despliegues USING btree (desplegado_en DESC);
CREATE INDEX ejecuciones_operativas_iniciada_idx ON public.ejecuciones_operativas USING btree (iniciada_en DESC);
CREATE INDEX estimaciones_de_ingreso_cliente_idx ON public.estimaciones_de_ingreso USING btree (client_id, creada_el DESC);
CREATE INDEX estimaciones_de_ingreso_modelo_idx ON public.estimaciones_de_ingreso USING btree (modelo_id, creada_el DESC);
CREATE INDEX estimaciones_de_ingreso_solicitud_idx ON public.estimaciones_de_ingreso USING btree (solicitud_id) WHERE (solicitud_id IS NOT NULL);
CREATE INDEX incidentes_abiertos_idx ON public.incidentes USING btree (componente, inicio DESC) WHERE (fin IS NULL);
CREATE INDEX incidentes_inicio_idx ON public.incidentes USING btree (inicio DESC);
CREATE INDEX ingresos_totales_estimados_cliente_idx ON public.ingresos_totales_estimados USING btree (client_id);
CREATE INDEX ingresos_totales_estimados_perfil_idx ON public.ingresos_totales_estimados USING btree (client_profile_id, creada_el DESC);
CREATE INDEX lab_decisiones_institucion_carga_idx ON public.lab_decisiones_institucion USING btree (carga_id);
CREATE INDEX lab_eventos_carga_idx ON public.lab_eventos USING btree (carga_id, tipo);
CREATE INDEX lab_eventos_reconsulta_idx ON public.lab_eventos USING btree (reconsulta_id);
CREATE INDEX lab_operaciones_carga_idx ON public.lab_operaciones USING btree (carga_id);
CREATE INDEX lab_operaciones_cedula_idx ON public.lab_operaciones USING btree (cedula);
CREATE INDEX lab_reconsultas_carga_idx ON public.lab_reconsultas USING btree (carga_id);
CREATE INDEX lab_resultados_corte_idx ON public.lab_resultados USING btree (corte_id, tipo, created_at DESC);
CREATE UNIQUE INDEX lab_resultados_huella_idx ON public.lab_resultados USING btree (corte_id, huella);
CREATE INDEX lab_simulacion_verdad_carga_idx ON public.lab_simulacion_verdad USING btree (carga_id);
CREATE INDEX lab_solicitudes_carga_idx ON public.lab_solicitudes USING btree (carga_id);
CREATE INDEX llm_llamadas_created_at_idx ON public.llm_llamadas USING btree (created_at DESC);
CREATE INDEX llm_llamadas_fallo_idx ON public.llm_llamadas USING btree (fallo_tipo, created_at DESC) WHERE (fallo_tipo IS NOT NULL);
CREATE INDEX llm_llamadas_funcion_idx ON public.llm_llamadas USING btree (funcion, created_at DESC);
CREATE INDEX lote_items_lote_idx ON public.lote_items USING btree (lote_id);
CREATE INDEX lote_items_pendientes_idx ON public.lote_items USING btree (lote_id, estado) WHERE (estado = 'pendiente'::text);
CREATE INDEX lotes_recientes_idx ON public.lotes USING btree (created_at DESC);
CREATE UNIQUE INDEX modelos_de_ingreso_un_vigente_por_tipo_y_nivel ON public.modelos_de_ingreso USING btree (tipo, nivel) WHERE (estado = 'vigente'::text);
CREATE UNIQUE INDEX proveedores_un_solo_buro ON public.proveedores USING btree (es_buro) WHERE es_buro;
CREATE INDEX resumen_por_persona_actividad ON public.resumen_por_persona USING btree (es_sintetico, ultima_actividad DESC);
CREATE INDEX resumen_por_persona_cedula ON public.resumen_por_persona USING btree (cedula text_pattern_ops);
CREATE UNIQUE INDEX solicitudes_clave_idempotencia_idx ON public.solicitudes USING btree (clave_idempotencia) WHERE (clave_idempotencia IS NOT NULL);
CREATE INDEX solicitudes_client_idx ON public.solicitudes USING btree (client_id, creada_el DESC) WHERE (client_id IS NOT NULL);
CREATE INDEX solicitudes_cola_idx ON public.solicitudes USING btree (proximo_intento_el NULLS FIRST, creada_el) WHERE ((origen = 'api'::text) AND (estado = 'en_evaluacion'::text));
CREATE INDEX solicitudes_creada_idx ON public.solicitudes USING btree (creada_el DESC);
CREATE INDEX solicitudes_decidida_idx ON public.solicitudes USING btree (decidida_el DESC) WHERE (decidida_el IS NOT NULL);
CREATE INDEX solicitudes_identificacion_idx ON public.solicitudes USING btree (identificacion, creada_el DESC);
CREATE INDEX solicitudes_operador_idx ON public.solicitudes USING btree (operador_id, creada_el DESC) WHERE (operador_id IS NOT NULL);
CREATE INDEX solicitudes_reemplaza_a_idx ON public.solicitudes USING btree (reemplaza_a) WHERE (reemplaza_a IS NOT NULL);
CREATE UNIQUE INDEX solicitudes_referencia_idx ON public.solicitudes USING btree (referencia) WHERE ((referencia IS NOT NULL) AND (reemplaza_a IS NULL));

-- ------------------------------------------------------------
-- Disparadores
-- ------------------------------------------------------------
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
CREATE TRIGGER resumen_tras_actualizar_analisis AFTER UPDATE ON public.analysis_results REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_borrar_analisis AFTER DELETE ON public.analysis_results REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_insertar_analisis AFTER INSERT ON public.analysis_results REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.api_clientes FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('client_id', 'creado_el');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.api_clientes FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('client_id', 'creado_el');
CREATE TRIGGER audit_log_sin_cambios BEFORE DELETE OR UPDATE ON public.audit_log FOR EACH ROW EXECUTE FUNCTION public.audit_log_inalterable();
CREATE TRIGGER audit_log_sin_vaciar BEFORE TRUNCATE ON public.audit_log FOR EACH STATEMENT EXECUTE FUNCTION public.audit_log_inalterable();
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.aval_field_config FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo,campo', 'updated_at');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.aval_field_config FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo,campo', 'updated_at');
CREATE TRIGGER resumen_tras_actualizar_perfil AFTER UPDATE ON public.client_profiles REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_borrar_perfil AFTER DELETE ON public.client_profiles REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_insertar_perfil AFTER INSERT ON public.client_profiles REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_actualizar_persona AFTER UPDATE ON public.clients REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_insertar_persona AFTER INSERT ON public.clients REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.config_operativa FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('clave', 'actualizado_at,actualizado_por,descripcion');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.config_operativa FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('clave', 'actualizado_at,actualizado_por,descripcion');
CREATE TRIGGER consultas_equifax_crudo_inmutable BEFORE UPDATE ON public.consultas_equifax FOR EACH ROW EXECUTE FUNCTION public.consultas_equifax_crudo_inmutable();
CREATE TRIGGER resumen_tras_actualizar_consulta_equifax AFTER UPDATE ON public.consultas_equifax REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_borrar_consulta_equifax AFTER DELETE ON public.consultas_equifax REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER resumen_tras_insertar_consulta_equifax AFTER INSERT ON public.consultas_equifax REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar();
CREATE TRIGGER estandares_sin_cambios BEFORE DELETE OR UPDATE ON public.estandares_de_institucion FOR EACH ROW EXECUTE FUNCTION public.estandares_de_institucion_inalterable();
CREATE TRIGGER estandares_sin_vaciar BEFORE TRUNCATE ON public.estandares_de_institucion FOR EACH STATEMENT EXECUTE FUNCTION public.estandares_de_institucion_inalterable();
CREATE TRIGGER lab_candidata_historial BEFORE UPDATE ON public.lab_variables_candidatas FOR EACH ROW EXECUTE FUNCTION public.lab_candidata_historial();
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.modelos_de_ingreso FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('id', 'metricas,origen,calibracion');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.modelos_de_ingreso FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('id', 'metricas,origen,calibracion');
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('id', 'created_at,updated_at,nombre_corto');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.profiles FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('id', 'created_at,updated_at,nombre_corto');
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.proveedor_info_1_resource_config FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('recurso', 'updated_at');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.proveedor_info_1_resource_config FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('recurso', 'updated_at');
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.proveedores FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('clave', 'created_at');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.proveedores FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('clave', 'created_at');
CREATE TRIGGER resumen_tras_cambiar_el_buro AFTER UPDATE ON public.proveedores REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION public.resumen_por_persona_al_cambiar_el_buro();
CREATE TRIGGER solicitudes_aviso_de_la_api AFTER UPDATE OF estado ON public.solicitudes FOR EACH ROW WHEN (((new.api_cliente IS NOT NULL) AND (old.estado = 'en_evaluacion'::text) AND (new.estado <> 'en_evaluacion'::text))) EXECUTE FUNCTION public.anotar_aviso_de_la_api();
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.standard_profile_field_config FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo,campo', 'updated_at');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.standard_profile_field_config FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo,campo', 'updated_at');
CREATE TRIGGER configuracion_con_historial AFTER INSERT OR DELETE OR UPDATE ON public.standard_profile_segment_config FOR EACH ROW EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo', 'updated_at');
CREATE TRIGGER configuracion_vaciada_con_historial AFTER TRUNCATE ON public.standard_profile_segment_config FOR EACH STATEMENT EXECUTE FUNCTION public.anotar_cambio_de_configuracion('grupo', 'updated_at');

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
alter table public."alertas" enable row level security;
alter table public."analysis_results" enable row level security;
alter table public."api_aserciones" enable row level security;
alter table public."api_avisos" enable row level security;
alter table public."api_clientes" enable row level security;
alter table public."api_consumo" enable row level security;
alter table public."api_fichas" enable row level security;
alter table public."audit_log" enable row level security;
alter table public."aval_field_config" enable row level security;
alter table public."client_profiles" enable row level security;
alter table public."clients" enable row level security;
alter table public."config_operativa" enable row level security;
alter table public."consultas_aval" enable row level security;
alter table public."consultas_equifax" enable row level security;
alter table public."consultas_por_dia" enable row level security;
alter table public."consultas_por_dia_y_fuente" enable row level security;
alter table public."criterio_versiones" enable row level security;
alter table public."despliegues" enable row level security;
alter table public."ejecuciones_operativas" enable row level security;
alter table public."equifax_analisis_credito" enable row level security;
alter table public."equifax_codeudor_garante" enable row level security;
alter table public."equifax_consultas_recibidas" enable row level security;
alter table public."equifax_creditos" enable row level security;
alter table public."equifax_deuda_por_sistema_y_mes" enable row level security;
alter table public."equifax_historia_mensual" enable row level security;
alter table public."equifax_indicadores_por_periodo" enable row level security;
alter table public."equifax_operaciones" enable row level security;
alter table public."equifax_resumen" enable row level security;
alter table public."equifax_scores" enable row level security;
alter table public."equifax_tarjetas" enable row level security;
alter table public."equifax_vencimientos" enable row level security;
alter table public."esquema_version" enable row level security;
alter table public."estandares_de_institucion" enable row level security;
alter table public."estimaciones_de_ingreso" enable row level security;
alter table public."fuente_grupo" enable row level security;
alter table public."fuentes_ingreso_versiones" enable row level security;
alter table public."incidentes" enable row level security;
alter table public."ingestion_runs" enable row level security;
alter table public."ingresos_totales_estimados" enable row level security;
alter table public."lab_cargas" enable row level security;
alter table public."lab_catalogo_variables" enable row level security;
alter table public."lab_corte_operaciones" enable row level security;
alter table public."lab_corte_solicitudes" enable row level security;
alter table public."lab_cortes" enable row level security;
alter table public."lab_decisiones_institucion" enable row level security;
alter table public."lab_definiciones_default" enable row level security;
alter table public."lab_eventos" enable row level security;
alter table public."lab_instituciones" enable row level security;
alter table public."lab_operaciones" enable row level security;
alter table public."lab_propuestas" enable row level security;
alter table public."lab_proyectos" enable row level security;
alter table public."lab_reconsultas" enable row level security;
alter table public."lab_resultados" enable row level security;
alter table public."lab_simulacion_verdad" enable row level security;
alter table public."lab_solicitudes" enable row level security;
alter table public."lab_tablas_calificacion" enable row level security;
alter table public."lab_variables_candidatas" enable row level security;
alter table public."llm_llamadas" enable row level security;
alter table public."llm_precios" enable row level security;
alter table public."lote_items" enable row level security;
alter table public."lotes" enable row level security;
alter table public."modelos_de_ingreso" enable row level security;
alter table public."profiles" enable row level security;
alter table public."proveedor_info_1_resource_config" enable row level security;
alter table public."proveedores" enable row level security;
alter table public."resumen_por_persona" enable row level security;
alter table public."scoring_rules_versions" enable row level security;
alter table public."servicio_estado" enable row level security;
alter table public."solicitudes" enable row level security;
alter table public."standard_profile_field_config" enable row level security;
alter table public."standard_profile_segment_config" enable row level security;

-- ------------------------------------------------------------
-- Políticas
-- ------------------------------------------------------------
create policy "alertas_read_admin" on public.alertas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "analysis_results_read" on public.analysis_results for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "api_avisos_lectura" on public.api_avisos for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "api_clientes_lectura" on public.api_clientes for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "audit_log_read" on public.audit_log for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "aval_field_config_read" on public.aval_field_config for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "aval_field_config_update" on public.aval_field_config for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "client_profiles_read" on public.client_profiles for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "clients_read" on public.clients for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "config_operativa_read_admin" on public.config_operativa for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "config_operativa_write_admin" on public.config_operativa for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "consultas_aval_read" on public.consultas_aval for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "consultas_equifax_lectura" on public.consultas_equifax for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "consultas_por_dia_read" on public.consultas_por_dia for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "consultas_por_dia_y_fuente_read" on public.consultas_por_dia_y_fuente for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "criterio_versiones_read" on public.criterio_versiones for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "despliegues_lectura" on public.despliegues for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.rol = 'admin'::text)))));
create policy "ejecuciones_operativas_lectura" on public.ejecuciones_operativas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.rol = 'admin'::text)))));
create policy "equifax_analisis_credito_lectura" on public.equifax_analisis_credito for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_codeudor_garante_lectura" on public.equifax_codeudor_garante for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_consultas_recibidas_lectura" on public.equifax_consultas_recibidas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_creditos_lectura" on public.equifax_creditos for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_deuda_por_sistema_y_mes_lectura" on public.equifax_deuda_por_sistema_y_mes for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_historia_mensual_lectura" on public.equifax_historia_mensual for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_indicadores_por_periodo_lectura" on public.equifax_indicadores_por_periodo for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_operaciones_lectura" on public.equifax_operaciones for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_resumen_lectura" on public.equifax_resumen for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_scores_lectura" on public.equifax_scores for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_tarjetas_lectura" on public.equifax_tarjetas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "equifax_vencimientos_lectura" on public.equifax_vencimientos for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "esquema_version_lectura" on public.esquema_version for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "estandares_de_institucion_lectura" on public.estandares_de_institucion for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "estimaciones_de_ingreso_lectura" on public.estimaciones_de_ingreso for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "fuente_grupo_lectura" on public.fuente_grupo for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "fuentes_ingreso_versiones_read" on public.fuentes_ingreso_versiones for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "incidentes_read_admin" on public.incidentes for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "ingestion_runs_read" on public.ingestion_runs for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "ingresos_totales_estimados_lectura" on public.ingresos_totales_estimados for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "lab_cargas_admin" on public.lab_cargas for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_catalogo_admin" on public.lab_catalogo_variables for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_corte_operaciones_alta" on public.lab_corte_operaciones for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_corte_operaciones_lectura" on public.lab_corte_operaciones for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_corte_solicitudes_alta" on public.lab_corte_solicitudes for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_corte_solicitudes_lectura" on public.lab_corte_solicitudes for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_cortes_admin" on public.lab_cortes for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_decisiones_institucion_admin" on public.lab_decisiones_institucion for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_definiciones_alta" on public.lab_definiciones_default for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_definiciones_lectura" on public.lab_definiciones_default for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_eventos_admin" on public.lab_eventos for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_instituciones_alta" on public.lab_instituciones for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_instituciones_cambio" on public.lab_instituciones for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_instituciones_lectura" on public.lab_instituciones for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_operaciones_admin" on public.lab_operaciones for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_propuestas_admin" on public.lab_propuestas for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_proyectos_alta" on public.lab_proyectos for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_proyectos_cambio" on public.lab_proyectos for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_proyectos_lectura" on public.lab_proyectos for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_reconsultas_admin" on public.lab_reconsultas for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_resultados_alta" on public.lab_resultados for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_resultados_lectura" on public.lab_resultados for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_simulacion_verdad_admin" on public.lab_simulacion_verdad for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_solicitudes_admin" on public.lab_solicitudes for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_tablas_calificacion_alta" on public.lab_tablas_calificacion for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_tablas_calificacion_lectura" on public.lab_tablas_calificacion for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_candidatas_alta" on public.lab_variables_candidatas for insert to public
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_candidatas_cambio" on public.lab_variables_candidatas for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lab_candidatas_lectura" on public.lab_variables_candidatas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "llm_llamadas_read_admin" on public.llm_llamadas for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "llm_precios_read_admin" on public.llm_precios for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lote_items_admin" on public.lote_items for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "lotes_admin" on public.lotes for all to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "modelos_de_ingreso_lectura" on public.modelos_de_ingreso for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "profiles_read_all" on public.profiles for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "proveedor_info_1_resource_config_read" on public.proveedor_info_1_resource_config for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "proveedor_info_1_resource_config_update" on public.proveedor_info_1_resource_config for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "proveedores_lectura" on public.proveedores for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "proveedores_update" on public.proveedores for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))))
  with check ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "resumen_por_persona_read" on public.resumen_por_persona for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "scoring_rules_versions_read" on public.scoring_rules_versions for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "servicio_estado_read_admin" on public.servicio_estado for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "solicitudes_lectura" on public.solicitudes for select to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = ANY (ARRAY['analista'::text, 'admin'::text]))))));
create policy "standard_profile_field_config_read" on public.standard_profile_field_config for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "standard_profile_field_config_update" on public.standard_profile_field_config for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "standard_profile_segment_config_read" on public.standard_profile_segment_config for select to public
  using ((auth.role() = 'authenticated'::text));
create policy "standard_profile_segment_config_update" on public.standard_profile_segment_config for update to public
  using ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text)))));
create policy "crudo_equifax_migrado_lectura_admin" on storage.objects for select to public
  using (((bucket_id = 'crudo-equifax-migrado'::text) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text))))));
create policy "crudo_proveedor_info_1_lectura_admin" on storage.objects for select to public
  using (((bucket_id = 'crudo-proveedor-info-1'::text) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text))))));
create policy "lab_archivos_alta" on storage.objects for insert to public
  with check (((bucket_id = 'lab-archivos'::text) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text))))));
create policy "lab_archivos_lectura" on storage.objects for select to public
  using (((bucket_id = 'lab-archivos'::text) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.rol = 'admin'::text))))));

-- ------------------------------------------------------------
-- Permisos por rol
-- ------------------------------------------------------------
revoke all on table public."alertas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."alertas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."alertas" to service_role;
revoke all on table public."analysis_results" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."analysis_results" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."analysis_results" to service_role;
revoke all on table public."api_aserciones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."api_aserciones" to service_role;
revoke all on table public."api_avisos" from public, anon, authenticated, service_role;
grant select on table public."api_avisos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."api_avisos" to service_role;
revoke all on table public."api_clientes" from public, anon, authenticated, service_role;
grant select on table public."api_clientes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."api_clientes" to service_role;
revoke all on table public."api_consumo" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."api_consumo" to service_role;
revoke all on table public."api_fichas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."api_fichas" to service_role;
revoke all on table public."audit_log" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."audit_log" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."audit_log" to service_role;
revoke all on table public."aval_field_config" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."aval_field_config" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."aval_field_config" to service_role;
revoke all on table public."client_profiles" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."client_profiles" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."client_profiles" to service_role;
revoke all on table public."clients" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."clients" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."clients" to service_role;
revoke all on table public."config_operativa" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."config_operativa" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."config_operativa" to service_role;
revoke all on table public."consultas_aval" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."consultas_aval" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."consultas_aval" to service_role;
revoke all on table public."consultas_equifax" from public, anon, authenticated, service_role;
grant select on table public."consultas_equifax" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."consultas_equifax" to service_role;
revoke all on table public."consultas_por_dia" from public, anon, authenticated, service_role;
grant select on table public."consultas_por_dia" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."consultas_por_dia" to service_role;
revoke all on table public."consultas_por_dia_y_fuente" from public, anon, authenticated, service_role;
grant select on table public."consultas_por_dia_y_fuente" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."consultas_por_dia_y_fuente" to service_role;
revoke all on table public."criterio_versiones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."criterio_versiones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."criterio_versiones" to service_role;
revoke all on table public."despliegues" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."despliegues" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."despliegues" to service_role;
revoke all on table public."ejecuciones_operativas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."ejecuciones_operativas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."ejecuciones_operativas" to service_role;
revoke all on table public."equifax_analisis_credito" from public, anon, authenticated, service_role;
grant select on table public."equifax_analisis_credito" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_analisis_credito" to service_role;
revoke all on table public."equifax_codeudor_garante" from public, anon, authenticated, service_role;
grant select on table public."equifax_codeudor_garante" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_codeudor_garante" to service_role;
revoke all on table public."equifax_consultas_recibidas" from public, anon, authenticated, service_role;
grant select on table public."equifax_consultas_recibidas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_consultas_recibidas" to service_role;
revoke all on table public."equifax_creditos" from public, anon, authenticated, service_role;
grant select on table public."equifax_creditos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_creditos" to service_role;
revoke all on table public."equifax_deuda_por_sistema_y_mes" from public, anon, authenticated, service_role;
grant select on table public."equifax_deuda_por_sistema_y_mes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_deuda_por_sistema_y_mes" to service_role;
revoke all on table public."equifax_historia_mensual" from public, anon, authenticated, service_role;
grant select on table public."equifax_historia_mensual" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_historia_mensual" to service_role;
revoke all on table public."equifax_indicadores_por_periodo" from public, anon, authenticated, service_role;
grant select on table public."equifax_indicadores_por_periodo" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_indicadores_por_periodo" to service_role;
revoke all on table public."equifax_operaciones" from public, anon, authenticated, service_role;
grant select on table public."equifax_operaciones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_operaciones" to service_role;
revoke all on table public."equifax_resumen" from public, anon, authenticated, service_role;
grant select on table public."equifax_resumen" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_resumen" to service_role;
revoke all on table public."equifax_scores" from public, anon, authenticated, service_role;
grant select on table public."equifax_scores" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_scores" to service_role;
revoke all on table public."equifax_tarjetas" from public, anon, authenticated, service_role;
grant select on table public."equifax_tarjetas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_tarjetas" to service_role;
revoke all on table public."equifax_vencimientos" from public, anon, authenticated, service_role;
grant select on table public."equifax_vencimientos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."equifax_vencimientos" to service_role;
revoke all on table public."esquema_version" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."esquema_version" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."esquema_version" to service_role;
revoke all on table public."estandares_de_institucion" from public, anon, authenticated, service_role;
grant select on table public."estandares_de_institucion" to authenticated;
grant insert, select on table public."estandares_de_institucion" to service_role;
revoke all on table public."estimaciones_de_ingreso" from public, anon, authenticated, service_role;
grant select on table public."estimaciones_de_ingreso" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."estimaciones_de_ingreso" to service_role;
revoke all on table public."fuente_grupo" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuente_grupo" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuente_grupo" to service_role;
revoke all on table public."fuentes_ingreso_versiones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_ingreso_versiones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_ingreso_versiones" to service_role;
revoke all on table public."incidentes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."incidentes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."incidentes" to service_role;
revoke all on table public."ingestion_runs" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."ingestion_runs" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."ingestion_runs" to service_role;
revoke all on table public."ingresos_totales_estimados" from public, anon, authenticated, service_role;
grant select on table public."ingresos_totales_estimados" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."ingresos_totales_estimados" to service_role;
revoke all on table public."lab_cargas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_cargas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_cargas" to service_role;
revoke all on table public."lab_catalogo_variables" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_catalogo_variables" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_catalogo_variables" to service_role;
revoke all on table public."lab_corte_operaciones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_corte_operaciones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_corte_operaciones" to service_role;
revoke all on table public."lab_corte_solicitudes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_corte_solicitudes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_corte_solicitudes" to service_role;
revoke all on table public."lab_cortes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_cortes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_cortes" to service_role;
revoke all on table public."lab_decisiones_institucion" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_decisiones_institucion" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_decisiones_institucion" to service_role;
revoke all on table public."lab_definiciones_default" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_definiciones_default" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_definiciones_default" to service_role;
revoke all on table public."lab_eventos" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_eventos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_eventos" to service_role;
revoke all on table public."lab_instituciones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_instituciones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_instituciones" to service_role;
revoke all on table public."lab_operaciones" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_operaciones" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_operaciones" to service_role;
revoke all on table public."lab_propuestas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_propuestas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_propuestas" to service_role;
revoke all on table public."lab_proyectos" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_proyectos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_proyectos" to service_role;
revoke all on table public."lab_reconsultas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_reconsultas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_reconsultas" to service_role;
revoke all on table public."lab_resultados" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_resultados" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_resultados" to service_role;
revoke all on table public."lab_simulacion_verdad" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_simulacion_verdad" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_simulacion_verdad" to service_role;
revoke all on table public."lab_solicitudes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_solicitudes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_solicitudes" to service_role;
revoke all on table public."lab_tablas_calificacion" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_tablas_calificacion" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_tablas_calificacion" to service_role;
revoke all on table public."lab_variables_candidatas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_variables_candidatas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lab_variables_candidatas" to service_role;
revoke all on table public."llm_llamadas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_llamadas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_llamadas" to service_role;
revoke all on table public."llm_precios" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_precios" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_precios" to service_role;
revoke all on table public."lote_items" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lote_items" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lote_items" to service_role;
revoke all on table public."lotes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lotes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lotes" to service_role;
revoke all on table public."modelos_de_ingreso" from public, anon, authenticated, service_role;
grant select on table public."modelos_de_ingreso" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."modelos_de_ingreso" to service_role;
revoke all on table public."profiles" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."profiles" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."profiles" to service_role;
revoke all on table public."proveedor_info_1_resource_config" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."proveedor_info_1_resource_config" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."proveedor_info_1_resource_config" to service_role;
revoke all on table public."proveedores" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."proveedores" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."proveedores" to service_role;
revoke all on table public."resumen_por_persona" from public, anon, authenticated, service_role;
grant select on table public."resumen_por_persona" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."resumen_por_persona" to service_role;
revoke all on table public."scoring_rules_versions" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."scoring_rules_versions" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."scoring_rules_versions" to service_role;
revoke all on table public."servicio_estado" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."servicio_estado" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."servicio_estado" to service_role;
revoke all on table public."solicitudes" from public, anon, authenticated, service_role;
grant select on table public."solicitudes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."solicitudes" to service_role;
revoke all on table public."standard_profile_field_config" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."standard_profile_field_config" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."standard_profile_field_config" to service_role;
revoke all on table public."standard_profile_segment_config" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."standard_profile_segment_config" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."standard_profile_segment_config" to service_role;
revoke all on table public."bandeja_solicitudes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."bandeja_solicitudes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."bandeja_solicitudes" to service_role;
revoke all on table public."calidad_de_las_consultas" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."calidad_de_las_consultas" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."calidad_de_las_consultas" to service_role;
revoke all on table public."fuentes_de_consulta" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_de_consulta" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_de_consulta" to service_role;
revoke all on table public."fuentes_que_despertaron" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_que_despertaron" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."fuentes_que_despertaron" to service_role;
revoke all on table public."gasto_del_mes" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."gasto_del_mes" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."gasto_del_mes" to service_role;
revoke all on table public."incidentes_con_duracion" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."incidentes_con_duracion" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."incidentes_con_duracion" to service_role;
revoke all on table public."llm_costos" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_costos" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."llm_costos" to service_role;
revoke all on table public."lotes_resumen" from public, anon, authenticated, service_role;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lotes_resumen" to authenticated;
grant delete, insert, maintain, references, select, trigger, truncate, update on table public."lotes_resumen" to service_role;
revoke all on sequence public."criterio_version_numero_seq" from public, anon, authenticated, service_role;
grant select, update, usage on sequence public."criterio_version_numero_seq" to authenticated;
grant select, update, usage on sequence public."criterio_version_numero_seq" to service_role;
revoke all on function public."activar_modelo_de_ingreso"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."activar_modelo_de_ingreso"(uuid) to service_role;
revoke all on function public."agregar_por_campo"(text, text) from public, anon, authenticated, service_role;
grant execute on function public."agregar_por_campo"(text, text) to authenticated;
grant execute on function public."agregar_por_campo"(text, text) to service_role;
revoke all on function public."anotar_aviso_de_la_api"() from public, anon, authenticated, service_role;
grant execute on function public."anotar_aviso_de_la_api"() to service_role;
revoke all on function public."anotar_cambio_de_configuracion"() from public, anon, authenticated, service_role;
grant execute on function public."anotar_cambio_de_configuracion"() to service_role;
revoke all on function public."audit_log_inalterable"() from public, anon, authenticated, service_role;
grant execute on function public."audit_log_inalterable"() to authenticated;
grant execute on function public."audit_log_inalterable"() to service_role;
revoke all on function public."bandeja_conteos"(timestamp with time zone, timestamp with time zone, text, text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public."bandeja_conteos"(timestamp with time zone, timestamp with time zone, text, text, text, text, text) to authenticated;
grant execute on function public."bandeja_conteos"(timestamp with time zone, timestamp with time zone, text, text, text, text, text) to service_role;
revoke all on function public."buro_vigente_de_la_persona"(uuid, timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public."buro_vigente_de_la_persona"(uuid, timestamp with time zone) to service_role;
revoke all on function public."cancelar_lote"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."cancelar_lote"(uuid) to authenticated;
grant execute on function public."cancelar_lote"(uuid) to service_role;
revoke all on function public."cedula_bien_formada"(text) from public, anon, authenticated, service_role;
grant execute on function public."cedula_bien_formada"(text) to authenticated;
grant execute on function public."cedula_bien_formada"(text) to service_role;
revoke all on function public."cliente_de_la_api"(text, text) from public, anon, authenticated, service_role;
grant execute on function public."cliente_de_la_api"(text, text) to service_role;
revoke all on function public."consultas_equifax_crudo_inmutable"() from public, anon, authenticated, service_role;
grant execute on function public."consultas_equifax_crudo_inmutable"() to authenticated;
grant execute on function public."consultas_equifax_crudo_inmutable"() to service_role;
revoke all on function public."consumir_topes_de_la_api"(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public."consumir_topes_de_la_api"(text, jsonb) to service_role;
revoke all on function public."corte_iess_vigente"() from public, anon, authenticated, service_role;
grant execute on function public."corte_iess_vigente"() to authenticated;
grant execute on function public."corte_iess_vigente"() to service_role;
revoke all on function public."corte_vigente_mensual"(timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public."corte_vigente_mensual"(timestamp with time zone) to service_role;
revoke all on function public."crear_lote"(text, text, integer, integer, integer, integer, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public."crear_lote"(text, text, integer, integer, integer, integer, jsonb, text) to authenticated;
grant execute on function public."crear_lote"(text, text, integer, integer, integer, integer, jsonb, text) to service_role;
revoke all on function public."decidir_solicitud"(uuid, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public."decidir_solicitud"(uuid, text, text, uuid) to service_role;
revoke all on function public."elegir_buro"(text) from public, anon, authenticated, service_role;
grant execute on function public."elegir_buro"(text) to authenticated;
grant execute on function public."elegir_buro"(text) to service_role;
revoke all on function public."emitir_ficha_de_la_api"(text, text, timestamp with time zone, text, text[], timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public."emitir_ficha_de_la_api"(text, text, timestamp with time zone, text, text[], timestamp with time zone) to service_role;
revoke all on function public."equifax_reemplazar_tablas"(uuid, jsonb, jsonb, text, text) from public, anon, authenticated, service_role;
grant execute on function public."equifax_reemplazar_tablas"(uuid, jsonb, jsonb, text, text) to service_role;
revoke all on function public."estandar_vigente"() from public, anon, authenticated, service_role;
grant execute on function public."estandar_vigente"() to authenticated;
grant execute on function public."estandar_vigente"() to service_role;
revoke all on function public."estandares_de_institucion_inalterable"() from public, anon, authenticated, service_role;
grant execute on function public."estandares_de_institucion_inalterable"() to authenticated;
grant execute on function public."estandares_de_institucion_inalterable"() to service_role;
revoke all on function public."fecha_ec"(timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public."fecha_ec"(timestamp with time zone) to authenticated;
grant execute on function public."fecha_ec"(timestamp with time zone) to service_role;
revoke all on function public."ficha_de_la_api"(text, text) from public, anon, authenticated, service_role;
grant execute on function public."ficha_de_la_api"(text, text) to service_role;
revoke all on function public."fuentes_de_peso_con_error"(jsonb) from public, anon, authenticated, service_role;
grant execute on function public."fuentes_de_peso_con_error"(jsonb) to authenticated;
grant execute on function public."fuentes_de_peso_con_error"(jsonb) to service_role;
revoke all on function public."fuentes_obligatorias_sin_respuesta"(jsonb) from public, anon, authenticated, service_role;
grant execute on function public."fuentes_obligatorias_sin_respuesta"(jsonb) to authenticated;
grant execute on function public."fuentes_obligatorias_sin_respuesta"(jsonb) to service_role;
revoke all on function public."fuentes_que_no_se_van"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."fuentes_que_no_se_van"(uuid) to authenticated;
grant execute on function public."fuentes_que_no_se_van"(uuid) to service_role;
revoke all on function public."grupo_de_antes"(jsonb) from public, anon, authenticated, service_role;
grant execute on function public."grupo_de_antes"(jsonb) to authenticated;
grant execute on function public."grupo_de_antes"(jsonb) to service_role;
revoke all on function public."handle_new_user"() from public, anon, authenticated, service_role;
grant execute on function public."handle_new_user"() to authenticated;
grant execute on function public."handle_new_user"() to service_role;
revoke all on function public."informar_decision"(uuid, text, timestamp with time zone, text, jsonb, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public."informar_decision"(uuid, text, timestamp with time zone, text, jsonb, text, text, uuid) to service_role;
revoke all on function public."lab_calidad_de_la_carga"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_calidad_de_la_carga"(uuid) to authenticated;
grant execute on function public."lab_calidad_de_la_carga"(uuid) to service_role;
revoke all on function public."lab_candidata_historial"() from public, anon, authenticated, service_role;
grant execute on function public."lab_candidata_historial"() to authenticated;
grant execute on function public."lab_candidata_historial"() to service_role;
revoke all on function public."lab_categorias_desde"(integer, text, integer) from public, anon, authenticated, service_role;
grant execute on function public."lab_categorias_desde"(integer, text, integer) to authenticated;
grant execute on function public."lab_categorias_desde"(integer, text, integer) to service_role;
revoke all on function public."lab_cayo_en_el_anio"(jsonb, public.lab_definiciones_default) from public, anon, authenticated, service_role;
grant execute on function public."lab_cayo_en_el_anio"(jsonb, public.lab_definiciones_default) to authenticated;
grant execute on function public."lab_cayo_en_el_anio"(jsonb, public.lab_definiciones_default) to service_role;
revoke all on function public."lab_centro_de_datos"(integer) from public, anon, authenticated, service_role;
grant execute on function public."lab_centro_de_datos"(integer) to authenticated;
grant execute on function public."lab_centro_de_datos"(integer) to service_role;
revoke all on function public."lab_cerrar_carga"(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public."lab_cerrar_carga"(uuid, integer) to authenticated;
grant execute on function public."lab_cerrar_carga"(uuid, integer) to service_role;
revoke all on function public."lab_cobertura_de_la_estructura"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_cobertura_de_la_estructura"(uuid) to authenticated;
grant execute on function public."lab_cobertura_de_la_estructura"(uuid) to service_role;
revoke all on function public."lab_congelar_corte"(text, uuid[], uuid, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function public."lab_congelar_corte"(text, uuid[], uuid, integer, jsonb) to authenticated;
grant execute on function public."lab_congelar_corte"(text, uuid[], uuid, integer, jsonb) to service_role;
revoke all on function public."lab_congelar_solicitudes"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_congelar_solicitudes"(uuid) to authenticated;
grant execute on function public."lab_congelar_solicitudes"(uuid) to service_role;
revoke all on function public."lab_contar_calificacion"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_contar_calificacion"(uuid) to authenticated;
grant execute on function public."lab_contar_calificacion"(uuid) to service_role;
revoke all on function public."lab_contar_cuadrantes"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_contar_cuadrantes"(uuid) to authenticated;
grant execute on function public."lab_contar_cuadrantes"(uuid) to service_role;
revoke all on function public."lab_contar_matriz"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_contar_matriz"(uuid) to authenticated;
grant execute on function public."lab_contar_matriz"(uuid) to service_role;
revoke all on function public."lab_contar_motivos"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_contar_motivos"(uuid) to authenticated;
grant execute on function public."lab_contar_motivos"(uuid) to service_role;
revoke all on function public."lab_crear_definicion"(text, integer, numeric, integer, integer, boolean, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function public."lab_crear_definicion"(text, integer, numeric, integer, integer, boolean, boolean, boolean) to authenticated;
grant execute on function public."lab_crear_definicion"(text, integer, numeric, integer, integer, boolean, boolean, boolean) to service_role;
revoke all on function public."lab_eventos_del_corte"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_eventos_del_corte"(uuid) to authenticated;
grant execute on function public."lab_eventos_del_corte"(uuid) to service_role;
revoke all on function public."lab_guardar_tabla_calificacion"(jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public."lab_guardar_tabla_calificacion"(jsonb, text) to authenticated;
grant execute on function public."lab_guardar_tabla_calificacion"(jsonb, text) to service_role;
revoke all on function public."lab_motivos_de_cada_malo"(uuid) from public, anon, authenticated, service_role;
grant execute on function public."lab_motivos_de_cada_malo"(uuid) to authenticated;
grant execute on function public."lab_motivos_de_cada_malo"(uuid) to service_role;
revoke all on function public."lab_observacion_en_el_anio"(jsonb, public.lab_definiciones_default) from public, anon, authenticated, service_role;
grant execute on function public."lab_observacion_en_el_anio"(jsonb, public.lab_definiciones_default) to authenticated;
grant execute on function public."lab_observacion_en_el_anio"(jsonb, public.lab_definiciones_default) to service_role;
revoke all on function public."lab_operacion_cuenta"(jsonb, public.lab_definiciones_default) from public, anon, authenticated, service_role;
grant execute on function public."lab_operacion_cuenta"(jsonb, public.lab_definiciones_default) to authenticated;
grant execute on function public."lab_operacion_cuenta"(jsonb, public.lab_definiciones_default) to service_role;
revoke all on function public."lab_operacion_en_default"(jsonb, public.lab_definiciones_default, text) from public, anon, authenticated, service_role;
grant execute on function public."lab_operacion_en_default"(jsonb, public.lab_definiciones_default, text) to authenticated;
grant execute on function public."lab_operacion_en_default"(jsonb, public.lab_definiciones_default, text) to service_role;
revoke all on function public."lab_operacion_en_observacion"(jsonb, public.lab_definiciones_default, text) from public, anon, authenticated, service_role;
grant execute on function public."lab_operacion_en_observacion"(jsonb, public.lab_definiciones_default, text) to authenticated;
grant execute on function public."lab_operacion_en_observacion"(jsonb, public.lab_definiciones_default, text) to service_role;
revoke all on function public."lab_simular_politica"(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public."lab_simular_politica"(uuid, jsonb) to authenticated;
grant execute on function public."lab_simular_politica"(uuid, jsonb) to service_role;
revoke all on function public."lab_volumen_de_analisis"() from public, anon, authenticated, service_role;
grant execute on function public."lab_volumen_de_analisis"() to authenticated;
grant execute on function public."lab_volumen_de_analisis"() to service_role;
revoke all on function public."levantar_bloqueo_de_lista_negra"(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public."levantar_bloqueo_de_lista_negra"(uuid, text) to authenticated;
grant execute on function public."levantar_bloqueo_de_lista_negra"(uuid, text) to service_role;
revoke all on function public."liberar_items_abandonados"(integer) from public, anon, authenticated, service_role;
grant execute on function public."liberar_items_abandonados"(integer) to authenticated;
grant execute on function public."liberar_items_abandonados"(integer) to service_role;
revoke all on function public."marcar_requisito"(uuid, text, boolean, uuid) from public, anon, authenticated, service_role;
grant execute on function public."marcar_requisito"(uuid, text, boolean, uuid) to service_role;
revoke all on function public."metricas_gerenciales"() from public, anon, authenticated, service_role;
grant execute on function public."metricas_gerenciales"() to authenticated;
grant execute on function public."metricas_gerenciales"() to service_role;
revoke all on function public."reclamar_avisos_de_la_api"(integer) from public, anon, authenticated, service_role;
grant execute on function public."reclamar_avisos_de_la_api"(integer) to service_role;
revoke all on function public."reclamar_evaluaciones"(integer, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public."reclamar_evaluaciones"(integer, integer, integer) to service_role;
revoke all on function public."reconstruir_resumen_por_persona"() from public, anon, authenticated, service_role;
grant execute on function public."reconstruir_resumen_por_persona"() to service_role;
revoke all on function public."refrescar_consultas_por_dia"(date) from public, anon, authenticated, service_role;
grant execute on function public."refrescar_consultas_por_dia"(date) to service_role;
revoke all on function public."refrescar_resumen_por_persona"(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public."refrescar_resumen_por_persona"(uuid[]) to service_role;
revoke all on function public."registrar_aviso_de_la_api"(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public."registrar_aviso_de_la_api"(text, text, text) to service_role;
revoke all on function public."registrar_evento"(text, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public."registrar_evento"(text, uuid, jsonb) to authenticated;
grant execute on function public."registrar_evento"(text, uuid, jsonb) to service_role;
revoke all on function public."resumen_fuentes_ingreso"() from public, anon, authenticated, service_role;
grant execute on function public."resumen_fuentes_ingreso"() to authenticated;
grant execute on function public."resumen_fuentes_ingreso"() to service_role;
revoke all on function public."resumen_por_persona_al_cambiar"() from public, anon, authenticated, service_role;
grant execute on function public."resumen_por_persona_al_cambiar"() to authenticated;
grant execute on function public."resumen_por_persona_al_cambiar"() to service_role;
revoke all on function public."resumen_por_persona_al_cambiar_el_buro"() from public, anon, authenticated, service_role;
grant execute on function public."resumen_por_persona_al_cambiar_el_buro"() to service_role;
revoke all on function public."suprimir_titular"(text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public."suprimir_titular"(text, text, uuid) to service_role;
revoke all on function public."valor_de_antes"(jsonb, text, text) from public, anon, authenticated, service_role;
grant execute on function public."valor_de_antes"(jsonb, text, text) to authenticated;
grant execute on function public."valor_de_antes"(jsonb, text, text) to service_role;
revoke all on function public."version_del_esquema"() from public, anon, authenticated, service_role;
grant execute on function public."version_del_esquema"() to service_role;

-- ------------------------------------------------------------
-- Comentarios
-- ------------------------------------------------------------
comment on column public.analysis_results.client_profile_vinculo is 'Cómo se resolvió el vínculo con client_profiles. exacto = lo registró analyze-client al correr el análisis. inferido_anterior = deducido por fecha, el perfil es anterior al análisis (uso razonable). inferido_posterior = deducido por fecha pero el perfil es POSTERIOR: puede contener información que no existía al evaluar, no usar para pruebas retrospectivas. sin_perfil = ese análisis no tiene perfil guardado.';
comment on column public.analysis_results.condiciones_medidas is 'El crédito con que se midió: el pedido o, sin una solicitud, el de referencia de la institución (esDeReferencia).';
comment on column public.analysis_results.criterio_version_id is 'Versión del criterio efectivo (marco base + ajustes vigentes) con la que se produjo este análisis. Null en análisis anteriores a esta migración.';
comment on column public.analysis_results.duracion_ingesta_ms is 'Milisegundos de ingesta a la fuente en ESTE análisis -- null si se reutilizó un client_profiles existente (profileId).';
comment on column public.analysis_results.duracion_llm_ms is 'Milisegundos de la llamada al LLM (scoreWithLlm) -- se registra siempre, se reutilice o no el perfil.';
comment on column public.analysis_results.estandar_huella is 'La huella del estándar de la institución con que se midió: dice exactamente con qué parámetros.';
comment on column public.analysis_results.fallo is 'Detalle técnico del error cuando el análisis no se pudo completar. Si no es null, el score y la recomendación NO son un juicio: son el valor por defecto.';
comment on column public.analysis_results.fallo_tipo is 'Causa clasificada (ver _shared/fallos-llm.ts): tope_de_gasto, credencial, limite_velocidad, proveedor_caido, respuesta_cortada, respuesta_ilegible, sin_conexion, desconocido.';
comment on column public.analysis_results.huella_pedido is 'SHA-256 del pedido entero al modelo (huellaDelPedido, 119). El mismo pedido para la misma persona reutiliza el análisis.';
comment on column public.analysis_results.llm_stop_reason is 'end_turn = completó normal; max_tokens = se cortó a medias (subir max_tokens en llm-scoring.ts si pasa seguido)';
comment on column public.analysis_results.llm_usage is 'Objeto usage completo de la respuesta de Anthropic: input_tokens, output_tokens, output_tokens_details.thinking_tokens, etc.';
comment on column public.analysis_results.motivo_de_la_salida_base is 'El código de la regla que decidió la salida base.';
comment on column public.analysis_results.movimiento_de_la_ia is 'Si la IA quiso moverse de la salida base: a dónde, con qué dato, y por qué no valió si no valió. null si se quedó.';
comment on column public.analysis_results.oferta is 'El monto y el plazo que sí alcanzan, cuando la salida trae una oferta.';
comment on column public.analysis_results.recomendacion is 'Acción sugerida al analista: aprobar, revisar o negar. null en análisis anteriores a marco-v14. observar sólo en análisis de marco-v14 a v26: se retiró en marco-v27 (toda la zona gris es revisar).';
comment on column public.analysis_results.reutiliza_analisis_id is 'Si el resultado se copió de un análisis anterior con la misma huella: cuál (siempre el original). Sin llamada al modelo.';
comment on column public.analysis_results.salida is 'La salida final (marco-v37): la de las reglas o la que movió la IA dentro de su margen. null en un análisis anterior o si el modelo no contestó.';
comment on column public.analysis_results.salida_base is 'La salida que calcularon las reglas antes de la IA.';
comment on column public.analysis_results.score_fuera_de_banda is 'El score que dio el modelo cuando estaba fuera de la banda del riesgo y se recortó.';
comment on column public.analysis_results.veredicto_origen is 'Quién decidió: modelo (el LLM), control_bloqueo (una regla determinística forzó negar; vale aunque el LLM haya fallado), sin_veredicto (el LLM falló y no hubo control que decidiera: NO hay dictamen).';
comment on column public.api_clientes.aviso_url is 'A dónde se avisa que una evaluación terminó (168). La registra registrar_aviso_de_la_api().';
comment on column public.client_profiles.duracion_fuentes_ms is 'Cuánto tardó la clasificación de fuentes de ingreso, aparte de la ingesta (duracion_ms mide el total y lo domina la consulta a la fuente).';
comment on column public.client_profiles.duracion_ms is 'Milisegundos que tardó la ingesta a la fuente + construcción de la Estructura Estandarizada.';
comment on column public.client_profiles.duracion_por_fuente_ms is 'Cuánto tardó cada fuente de Proveedor_Info_1, {fuente: ms} (119). null en los perfiles anteriores y en los reutilizados.';
comment on column public.client_profiles.ejes_ok is 'HISTÓRICO, no se escribe más desde estructura-v3. Cuántos de los nueve bloques contestó la fuente, en los perfiles anteriores al 2026-09-17. Exagera: un bloque figuraba "ok" con una sola de sus catorce fuentes, y los perfiles medidos con las dos reglas dan 9 de 9 contra 14-25 de 52. Para saber si un perfil sirve usar fuentes_ok, cayendo acá sólo cuando es null (ver elPerfilSirve en _shared/calidad-de-la-consulta.ts).';
comment on column public.client_profiles.estado_por_fuente is 'Estado de cada una de las ~52 fuentes en esta consulta: ok, faltante, error o deshabilitado. null en los perfiles anteriores al 2026-09-16, donde solo se guardó el agregado por bloque.';
comment on column public.client_profiles.fuente_segmento is 'Copia consultable de standard_profile->fuentesIngreso->segmento. El JSON sigue siendo la fuente de verdad; esta columna existe para no bajar el perfil entero al agrupar.';
comment on column public.client_profiles.fuentes_ok is 'Cuántas de las 52 fuentes contestaron. Es la medida vigente. null en los perfiles anteriores al 2026-09-17, donde sólo se guardó el agregado por bloque y no hay de dónde reconstruirlo.';
comment on column public.client_profiles.fuentes_totales is 'Cuántas fuentes se intentaron, incluidas las deshabilitadas.';
comment on column public.client_profiles.indicios_ingreso is 'Claves de los indicios de ingreso mayor del perfil (sueldos_a_terceros, obligado_a_contabilidad, impuesto_a_la_renta), calculadas con indiciosDeIngresoMayor() de fuentes-ingreso.ts al guardar el perfil. Arreglo vacío: sin indicios. null: no calculado.';
comment on column public.client_profiles.origen is 'Por qué puerta entró: consulta (un analista lo pidió) o lote (carga masiva). El dato es el mismo; esto permite distinguir un perfil que alguien miró de uno que nadie abrió todavía.';
comment on column public.client_profiles.perfil_laboral is 'Perfil laboral (perfil-laboral.ts): dependiente, dependiente_con_actividad_propia, independiente, independiente_con_empleados, afiliado_voluntario, jubilado, sin_actividad_registrada, sin_datos. Se calcula desde standard_profile; no lo lee el modelo. Ver migración 085.';
comment on column public.client_profiles.requested_by is 'Quién pidió esta consulta. Los perfiles anteriores al 2026-09-16 que se corrieron por guion no lo registraban y se atribuyeron a la cuenta de servicio batch1 (migración 071). Desde entonces, un valor nulo es un defecto.';
comment on column public.clients.es_sintetico is 'Persona inventada para probar un proveedor (las 240 del ambiente de prueba de Aval). No cuenta en los totales de la cartera (118).';
comment on column public.consultas_aval.ambiente is 'De qué ambiente de Aval salió la consulta, derivado del host de AVAL_BASE_URL: prueba (api-test) o produccion. Una fila con ambiente=prueba NO sirve para calificar: el ambiente de prueba devuelve el archivo financiero vacío, y para algunas cédulas devuelve los datos de otra persona (medido el 2026-09-23). Quien consuma esta tabla para decidir sobre una persona tiene que filtrar por ambiente.';
comment on column public.consultas_aval.estructura is 'Estructura estandarizada de Aval (aval-estructura.ts): campos de valor agrupados + deudasPorEntidad. Derivada de respuesta_cruda; el crudo sigue siendo la fuente de verdad.';
comment on column public.consultas_aval.respuesta_cruda is 'El sobre completo tal como lo devolvió Aval (responseCode, message, transactionNumber, time, result). Fuente de verdad.';
comment on column public.consultas_equifax.ambiente is 'prueba o produccion, derivado del host de EQUIFAX_BASE_URL. Una fila de prueba no sirve para calificar a nadie.';
comment on column public.consultas_equifax.crudo_ruta is 'Ruta en el depósito crudo-equifax-migrado cuando el crudo de una consulta migrada de AWS salió de la fila (148). null = el crudo está en respuesta_cruda. Lo lee leerCrudoDeLaConsulta().';
comment on column public.consultas_equifax.estructura is 'La estructura estandarizada, calculada DESDE las tablas equifax_* (equifax-estructura-vN). Sin datos personales.';
comment on column public.consultas_equifax.respuesta_cruda is 'La respuesta de Equifax tal como llegó. Inmutable (disparador). null sólo si crudo_ruta dice dónde está en Storage (148).';
comment on column public.consultas_equifax.tablas_version is 'Versión de la derivación que llenó las tablas equifax_* de esta consulta (equifax-tablas-vN). Null = todavía no se derivaron.';
comment on column public.equifax_analisis_credito.creditos_aprobados_numero is 'RECACreditosAprobados.';
comment on column public.equifax_analisis_credito.creditos_aprobados_valor_usd is 'RECAValCreditosAprobados.';
comment on column public.equifax_analisis_credito.deuda_actual_usd is 'TDeudaActual.';
comment on column public.equifax_analisis_credito.deuda_hace_3_meses_usd is 'TDeudaHace3Meses.';
comment on column public.equifax_analisis_credito.deuda_total_adeudada_usd is 'PCTotalAdeudado.';
comment on column public.equifax_analisis_credito.instituciones_con_deuda_numero is 'PCNumIfisActuales.';
comment on column public.equifax_analisis_credito.mayor_credito_actual_monto_usd is 'CMAMontoOriginal.';
comment on column public.equifax_analisis_credito.mayor_credito_aprobado_monto_usd is 'MCAMontoOriginal. Con fecha de concesión posterior a la consulta no se usa como señal: puede ser el crédito que se pide.';
comment on column public.equifax_analisis_credito.mayor_credito_reciente_monto_usd is 'CMRMontoOriginal.';
comment on column public.equifax_analisis_credito.saldos_vigentes_usd is 'RECAValSaldosVigentes.';
comment on column public.equifax_creditos.titular_usd is 'Sin explicar: en 161 de 253 créditos vienen titular y codeudor a la vez con valor y no suman el valor de la operación. Pregunta a Equifax (docs/equifax-pedido-de-diccionario.md).';
comment on column public.equifax_deuda_por_sistema_y_mes.vencido_24_a_36_meses_usd is 'Es el vencido_24 de Equifax. Se lee "de 24 a 36 meses" porque la composición de la deuda de Equifax trae nueve tramos y éste es el octavo; falta confirmarlo con el diccionario de datos.';
comment on column public.equifax_deuda_por_sistema_y_mes.vencido_mas_de_36_meses_usd is 'Es el vencido_36 de Equifax (ver el comentario del tramo de 24 a 36 meses).';
comment on column public.equifax_operaciones.sistema is 'bancos (SB), cooperativas (SEPS) o comercial (SICOM).';
comment on column public.equifax_tarjetas.antiguedad_meses is 'Se asume en meses (va de 2 a 388 y la mayor nunca pasó los meses desde el primer crédito de la persona, en las 22 respuestas); falta confirmarlo con el diccionario.';
comment on column public.equifax_tarjetas.uso_segun_equifax_porcentaje is 'El porcentaje_uso_tarjeta de Equifax. Es el saldo PROMEDIO de 6 meses sobre el cupo (coincide en 136 de 136 tarjetas), no el saldo actual, y pasa de 100 con cupos chicos. El uso del cupo de hoy se calcula con saldo_actual_usd.';
comment on column public.lab_definiciones_default.calificaciones_impago is 'Categorías de los bancos que cuentan como impago: las que empiezan después de dias_mora_mas_de en la tabla de calificación.';
comment on column public.lab_definiciones_default.dias_mora_mas_de is 'Impago: MÁS de estos días de mora (Basilea: más de 90).';
comment on column public.lab_definiciones_default.dias_observacion is 'Lista de observación: este número de días de mora o más dentro del primer año, aunque después se haya puesto al día. null: la definición no la tiene.';
comment on column public.lab_definiciones_default.retail_deuda_mas_de is 'Retail grande: deuda total con la casa comercial de MÁS de este monto (Proveedor_Info_1 no trae el monto del crédito).';
comment on column public.lab_operaciones.vinculo is 'exacto: análisis anterior al desembolso con su perfil confiable. perfil_inferido: análisis anterior, perfil reconstruido (el más reciente anterior al análisis). solo_perfil: perfil anterior sin análisis (sirve para variables, no para desempeño). consulta_posterior: sólo consultas después del desembolso, fuga de información. fuera_de_ventana: consultas anteriores pero más viejas que la ventana. sin_consulta: nunca pasó por CrediScope.';
comment on column public.llm_llamadas.fallo_tipo is 'Causa clasificada de la falla. Null cuando la llamada fue exitosa.';
comment on column public.llm_llamadas.funcion is 'Qué proceso pidió la llamada: analyze-client, analizar-feedback, proponer-ajustes, correr-backtest, vigia.';
comment on column public.llm_llamadas.origen_medicion is 'De dónde salen los tokens de esta fila. sin_datos significa costo desconocido, nunca cero.';
comment on column public.llm_llamadas.razonamiento is 'Configuración de razonamiento interno del modelo en esa llamada. activo = por defecto del modelo (no se envía nada); desactivado = thinking.type=disabled; adaptativo = thinking.type=adaptive con output_config.effort. null = llamadas anteriores a este registro.';
comment on column public.llm_llamadas.tokens_razonamiento is 'Parte de tokens_salida que el modelo usó para razonar antes de responder. Va incluido en tokens_salida, no se suma aparte.';
comment on column public.lote_items.estado is 'pendiente = por consultar. en_curso = tomada por una corrida. ok = consultada y con perfil nuevo. reutilizado = ya tenía perfil dentro de la ventana de validez, no se consultó. descartado = no es consultable. duplicado = repetida dentro del archivo.';
comment on column public.lotes.base_legal is 'Bajo qué contrato o base legal se consulta a las personas del lote (113). Obligatoria desde el 2026-10-09; los lotes anteriores quedan en null.';
comment on column public.modelos_de_ingreso.tipo is 'ingreso: el ingreso total de quien no lo tiene verificado (ingreso-v1, ingreso-v2). adicional: lo que gana el dependiente con RUC activo aparte del sueldo (adicional-v1 con buró, nivel 2; adicional-v1-sin-buro, nivel 1). Uno vigente por tipo y nivel (156).';
comment on column public.proveedor_info_1_resource_config.bloque is 'Agrupación heredada de la primera integración. En retirada: la relación real entre fuentes y grupos del perfil es muchos a muchos y vive en fuente_grupo. Ver migración 067.';
comment on column public.proveedor_info_1_resource_config.estado_del_recurso is 'Qué se sabe del recurso en sí: responde, no_responde (404 sistemático), sin_contenido (responde y nunca trae nada). Distinto de enabled, que es una decisión nuestra.';
comment on column public.proveedor_info_1_resource_config.la_lee_alguien is 'false = se consulta en cada corrida y ningún código usa la respuesta.';
comment on column public.proveedores.es_buro is 'El buró de la institución (A2 del cuestionario, 2026-10-13: uno solo por IFI). A lo sumo una fila en true, y sólo Aval o Equifax. No prende ni apaga consultas: eso es `activo`.';
comment on column public.resumen_por_persona.analisis_parcial is 'El último análisis se hizo con una consulta a la que le faltaba una obligatoria o tenía una secundaria de peso con error (145): "aprobar" se entrega como "revisar".';
comment on column public.resumen_por_persona.analisis_sobre_consulta_incompleta is 'El último análisis se hizo con una consulta a la que le faltaba una obligatoria (145, decisión 9 de la propuesta de fuentes obligatorias): hay que reconsultar y, si cambió el dato, reanalizar. No se borra.';
comment on column public.resumen_por_persona.consulta_buro_id is 'La consulta vigente del buró de la institución de la que salen calificacion_baja y tiene_mora (132). null: salen del último perfil de Proveedor_Info_1.';
comment on column public.resumen_por_persona.consulta_posterior_incompleta is 'La persona tiene una consulta posterior con más fuentes obligatorias faltantes; el resumen muestra la anterior, más completa (151).';
comment on column public.servicio_estado.componente is 'llm, fuente_datos o canal_aviso. Los tres de los que depende que el servicio funcione y que alguien se entere cuando no.';
comment on column public.solicitudes.api_cliente is 'La credencial que pidió la evaluación (166); null si la pidió una sesión de CrediScope.';
comment on column public.solicitudes.autorizacion_huella is 'SHA-256 del documento o de la constancia de aceptación de la autorización del titular (135). El documento no se guarda.';
comment on column public.solicitudes.decision is 'Lo que decidió la institución (134): la marca el analista. No es la recomendación del modelo (aprobar / revisar / negar).';
comment on column public.solicitudes.decisiones is 'Todas las decisiones informadas, la vigente al final (134).';
comment on column public.solicitudes.identificacion is 'La cédula de quien pide. Va acá porque la persona puede no estar todavía en clients: el primer paso la consulta y la crea.';
comment on column public.solicitudes.origen is 'pantalla = la evalúa un analista paso a paso (evaluar-solicitud); api = la hace avanzar el trabajador procesar-evaluaciones (139).';
comment on column public.solicitudes.proximo_intento_el is 'Un paso que falló por algo pasajero no se vuelve a tomar antes de esta hora (cola-de-evaluaciones.ts).';
comment on column public.solicitudes.reclamada_hasta is 'El trabajador la tiene reclamada hasta esta hora. Si se corta a la mitad, el reclamo vence solo y otro la retoma; el paso que dejó en curso se da por caído a los 3 minutos (modalidades.ts).';
comment on column public.solicitudes.reemplaza_a is 'La solicitud que ésta vuelve a pedir (135). Por ahora sólo se guarda; que reutilice su perfil sin volver a consultar las fuentes es de la puerta de la API (Fase 1).';
comment on column public.solicitudes.referencia is 'La referencia propia de la institución (por ejemplo su número de solicitud), única en la base (135). Hay una base por institución (docs/plan-segundo-cliente.md); si una base sirviera a varias, la unicidad pasa a ser por institución.';
comment on column public.solicitudes.requisitos_recibidos is 'Las marcas de cada requisito, la vigente al final (162). Lo que se pide está en resultado->analisis->requisitos.';
comment on function public.agregar_por_campo(p_campo text, p_tipo text) is 'Agrega un campo cualquiera del Perfil del Cliente sobre el último perfil de cada cliente. Reemplaza a agregarCampo() en el navegador, que obligaba a bajar los 124 campos de las 2.565 personas para mirar uno.';
comment on function public.anotar_cambio_de_configuracion() is 'Disparador: deja en audit_log («configuracion.cambio») qué fila de configuración cambió, el valor anterior, el nuevo y quién (161).';
comment on function public.bandeja_conteos(p_desde timestamp with time zone, p_hasta timestamp with time zone, p_busqueda text, p_recomendacion text, p_segmento text, p_estado text, p_origen text) is 'Los totales de la franja de la bandeja: los mismos filtros que la lista (getBandejaSolicitudes) y sin las personas sintéticas (118, 120). Con consulta incompleta y revisión manual (145).';
comment on function public.cancelar_lote(p_lote uuid) is 'Cancela un lote y descarta lo que quedó pendiente o tomado. Sin esto, los ítems en_curso quedaban trabados y el resumen reportaba pendientes de un lote que nadie iba a procesar.';
comment on function public.cedula_bien_formada(p_cedula text) is 'La misma cuenta que cedulaBienFormada() de identificacion.ts: provincia y dígito verificador, sin mirar el tercer dígito (161).';
comment on function public.corte_iess_vigente() is 'Corte vigente del IESS: el mes más reciente en el que aparecen al menos 20 clientes distintos consultados en los últimos 90 días. Null si ninguno junta 20; quien la llama cae a su valor por defecto (CORTE_IESS_CONOCIDO). Ver migración 083.';
comment on function public.equifax_reemplazar_tablas(p_consulta uuid, p_tablas jsonb, p_estructura jsonb, p_version_tablas text, p_version_estructura text) is 'Rehace de una vez las tablas equifax_* y la estructura de una consulta desde lo que derivó _shared/equifax-tablas.ts. Atómica: o queda todo lo nuevo o todo lo anterior. Sólo la clave de servicio.';
comment on function public.fecha_ec(t timestamp with time zone) is 'El día calendario en Ecuador continental de un instante dado. Usar SIEMPRE esto en vez de ::date, que resuelve en la zona de la sesión (UTC).';
comment on function public.liberar_items_abandonados(minutos integer) is 'Devuelve a pendiente lo que quedó tomado por una corrida que se cortó. La llama el trabajador al arrancar.';
comment on function public.metricas_gerenciales() is 'Los números del Reporte Gerencial, calculados en la base sobre el último perfil y el último análisis de cada cliente. Reemplaza a calcularMetricas() en el navegador, que traía la cartera entera.';
comment on table public.alertas is 'Un aviso por hecho, garantizado por la clave única (tipo, referencia). estado sin_canal = había algo que avisar y no había por dónde.';
comment on table public.api_aserciones is 'Aserciones ya usadas (la huella de su jti), para que ninguna sirva dos veces (166).';
comment on table public.api_avisos is 'Los avisos de evaluación terminada a la institución, con sus reintentos (168). Sin datos de personas.';
comment on table public.api_clientes is 'Las credenciales de la API de la institución: clave pública, alcances e IP (166). Las da de alta scripts/clientes-de-la-api.mjs.';
comment on table public.api_consumo is 'Cuánto usó cada credencial de la API de cada tope, por ventana (167). Se borra a los dos días.';
comment on table public.api_fichas is 'Fichas de acceso emitidas, por su huella (166). Se borran al día de vencer.';
comment on table public.aval_field_config is 'Qué campos de la estructura estandarizada de Aval (aval-estructura.ts) se usan de cara al análisis. Catálogo generado desde ESPEC, no escrito a mano -- ver scratchpad de la sesión que lo creó. Sin policy de insert/delete: el catálogo lo define el código, no la app.';
comment on table public.config_operativa is 'Parámetros de operación editables sin desplegar. Ver docs/puesta-en-marcha-ifi.md.';
comment on table public.consultas_aval is 'Consultas al buró Aval (fuente independiente de Proveedor_Info_1). respuesta_cruda = sobre original de Aval sin tocar; perfil = normalización aval-perfil.ts. Solo se guardan consultas A200.';
comment on table public.consultas_equifax is 'Consultas al buró Equifax (fuente independiente). Cada una se cobra: respuesta_cruda es lo que se pagó y se reutiliza hasta el 17 de cada mes. Sólo se guardan las que Equifax contestó con un JSON.';
comment on table public.consultas_por_dia_y_fuente is 'Por día de Ecuador y por fuente: consultas y cómo contestó la fuente, sin las personas sintéticas. La escribe sólo refrescar_consultas_por_dia() (125).';
comment on table public.despliegues is 'Una fila por despliegue de las Edge Functions con el corredor: qué cambio de git quedó en cada base.';
comment on table public.ejecuciones_operativas is 'Una fila por corrida de un guion que escribe en la base (scripts/_comun/ejecucion.mjs). Sin datos personales.';
comment on table public.equifax_analisis_credito is 'AnalisisCreditoSectorFinanciero de interconnectResponse: una señal para el predictor de ingresos, NO un saldo (su deuda no cuadra con la de reporteCrediticio; nunca se suma con equifax_operaciones). Las ventanas «reciente» y «actual» no son de 12 y 24 meses: sus fechas de concesión tienen mediana de 12 y 38 meses antes de la consulta, y hay créditos con fecha posterior a ella.';
comment on table public.equifax_codeudor_garante is 'Operaciones de OTRAS personas de las que ésta es codeudora o garante: la lista aparte que Equifax llama garantias_personales_codeudores_*, SIN el nombre ni la identificación del titular, que son datos de un tercero. Medido el 2026-10-12: coincide con las operaciones de rol codeudor del detalle actual en 22 de 22 personas (cantidad y monto): es la misma deuda y nunca se suman las dos.';
comment on table public.equifax_consultas_recibidas is 'Qué entidad consultó a la persona en qué mes (entidades_consultados, 12 meses). `mes` es el primer día del mes. NovaCredit va marcada: no cuenta como una entidad que evalúa a la persona.';
comment on table public.equifax_creditos is 'Los créditos que le otorgaron (creditos_otorgados: original, novado, refinanciado, reestructurado) y las operaciones canceladas. Sin el número de operación.';
comment on table public.equifax_deuda_por_sistema_y_mes is 'Los totales de Equifax por sistema: el resumen de hoy (valor_deuda_3_sistemas, sin fecha), la deuda histórica con sus tramos de mora y la evolución mensual de total y vencidos. Es el total de REFERENCIA contra el que se concilia el detalle.';
comment on table public.equifax_historia_mensual is 'La historia de 24 meses por operación (detalle_deuda_historica_sb, _seps y _sicom). Es la tabla grande: del orden de 500 filas por consulta. Sin cuota mensual: la historia no la trae. NO hay forma confiable de seguir UNA operación de un mes a otro: estas listas no traen su número (es dato personal y sólo viene en otras), y institución más apertura no alcanza (788 pares de filas de un mismo mes comparten ambas) ni sumarle el cupo (cambia de un mes a otro en 191 grupos). Por eso nada se cuenta «por operación» a través de los meses: se cuenta por mes.';
comment on table public.equifax_indicadores_por_periodo is 'Series cortas de Equifax en forma larga: acreedores, cuota estimada, endeudamiento y vencidos (actual, hace 6 y hace 12 meses; la cuota también a +6 y +12) y el perfil de riesgo directo. `origen` es la lista de Equifax y distingue financiero de comercial.';
comment on table public.equifax_operaciones is 'La deuda actual por operación (detalle_deuda_actual_sb, _seps y _sicom de reporteCrediticio). El rol está normalizado: Equifax manda TITULAR y Titular. Nunca se suma con interconnectResponse: es la misma deuda en otra forma y no cuadra.';
comment on table public.equifax_resumen is 'Los datos de una sola fila de la respuesta. Los de impagos, morosidades y cuota estimada cuentan TAMBIÉN las operaciones donde la persona es codeudora o garante (se midió: 22 de 22). Los de estado de cartera e ingreso estimado son cálculos de Equifax, no hechos del buró.';
comment on table public.equifax_scores is 'Los scores de Equifax: el vigente, el de inclusión, el de sobreendeudamiento y el histórico (actual, hace 6 y hace 12 meses). «Score» a secas es el de CrediScope: éstos son los de Equifax.';
comment on table public.equifax_tarjetas is 'Tarjetas de crédito vigentes (detalle_tarjetas) y canceladas (tarjetas_canceladas). Sin el número de la tarjeta.';
comment on table public.equifax_vencimientos is 'Cómo vence la deuda según Equifax: por institución y sistema (estructura_vencimiento), la serie mensual de los tramos de mora (detalle_estructura_vencimiento, sin institución ni sistema) y lo por vencer por institución (saldos_por_vencer).';
comment on table public.estandares_de_institucion is 'El estándar de la institución por versión (155; docs/estandar-de-la-institucion.md, 1.1). Se inserta, nunca se modifica ni se borra. La vigente es estandar_vigente(). Sin datos de personas.';
comment on table public.estimaciones_de_ingreso is 'Cada evaluación del predictor de ingresos (141). La escribe sólo la función estimar-ingreso (clave de servicio); la pantalla lee. Sin cédula ni nombre: la persona va por client_id.';
comment on table public.fuente_grupo is 'Qué fuente de consulta alimenta qué grupo del Perfil del Cliente. Muchos a muchos: una fuente sirve a varios grupos y un grupo se llena con varias fuentes. Extraído del código en la migración 067; mantenerlo al día cuando process.ts cambie.';
comment on table public.incidentes is 'Cortes de servicio agrupados por componente y causa. fin null = abierto. notificado_at null en un incidente abierto = nadie fue avisado.';
comment on table public.ingresos_totales_estimados is 'El ingreso total estimado por mes de cada consulta, con su rango y su confianza (160). Informa: no entra en la capacidad de pago. La escriben sólo las funciones; la pantalla lee.';
comment on table public.llm_precios is 'Tarifas por millón de tokens, con vigencia por fecha. Confirmar contra la factura real antes de usar estos números para tarifar.';
comment on table public.lotes is 'Una carga masiva de cédulas. estado preparado = cargado y validado, sin consultar todavía.';
comment on table public.modelos_de_ingreso is 'Los modelos del predictor de ingresos (141; el tipo, 156). Una fila por modelo, un solo vigente por tipo y nivel. La escribe scripts/publicar-modelo-de-ingreso.mjs; el archivo está en el depósito modelos-de-ingreso.';
comment on table public.resumen_por_persona is 'Una fila por persona con lo que leen la bandeja y los tableros de su último perfil y su último análisis. La escribe sólo refrescar_resumen_por_persona() (124).';
comment on table public.scoring_rules_versions is 'Registro histórico de las versiones del marco interpretativo. Cada análisis se ata a la suya para poder auditar por qué obtuvo ese puntaje aunque el marco cambie después. NO dice cuál rige: el marco es código (marco-interpretativo.ts) y la versión vigente es su constante MARCO_VERSION.';
comment on table public.servicio_estado is 'Estado actual de cada componente según el último chequeo del vigía. Una fila por componente, se sobrescribe.';
comment on table public.solicitudes is 'Una solicitud de crédito y su evaluación por pasos (133). La escribe sólo la función evaluar-solicitud (clave de servicio); la pantalla lee.';
comment on view public.bandeja_solicitudes is 'Una fila por persona consultada, con su último Perfil del Cliente y su último Análisis con IA en columnas planas. estado = consulta_fallida cuando la fuente no contestó ninguna fuente; se mide con fuentes_ok y se cae a ejes_ok sólo en los perfiles anteriores al 2026-09-17. indicios_ingreso (089): los indicios de ingreso mayor del último perfil. Alimenta la bandeja (/solicitudes) y la lista de clientes de Fuentes de ingreso.';
comment on view public.calidad_de_las_consultas is 'Compara la medición vieja (ejes_ok, sobre 9 bloques, histórica) con la vigente (fuentes_ok, sobre 52 fuentes). Los perfiles anteriores al 2026-09-17 sólo tienen la vieja. Medido al retirar los bloques: 9 de 9 ejes equivalía a entre 14 y 25 de 52 fuentes.';
comment on view public.fuentes_de_consulta is 'Las fuentes de consulta con su proveedor y los grupos del perfil que alimentan. Reemplaza la lectura por bloque.';
comment on view public.fuentes_que_despertaron is 'Las fuentes descartadas por no traer nunca nada, con lo que pasó desde entonces. Si veces_con_contenido deja de ser 0, esa fuente empezó a traer datos y hay que volver a mirarla.';
comment on view public.gasto_del_mes is 'Consumo registrado del mes corriente en Ecuador. NO es la factura del proveedor: no incluye lo que no se pudo medir ni impuestos o descuentos.';
comment on view public.llm_costos is 'Cada llamada al LLM con su costo. costo_usd null = no se puede calcular (ver origen_medicion). dia_ec es el día en Ecuador, que es con el que hay que agrupar.';
comment on view public.lotes_resumen is 'Un lote con sus recuentos. correctas = perfil nuevo; reutilizadas = ya tenían uno vigente y no se consultó la fuente. Las dos tienen el dato disponible.';

-- ------------------------------------------------------------
-- Depósitos de Storage (vacíos)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('crudo-equifax-migrado', 'crudo-equifax-migrado', false, 10485760, array['application/gzip']);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('crudo-proveedor-info-1', 'crudo-proveedor-info-1', false, 5242880, array['application/gzip']);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('lab-archivos', 'lab-archivos', false, 20971520, null);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('modelos-de-ingreso', 'modelos-de-ingreso', false, 5242880, array['application/gzip']);

-- ------------------------------------------------------------
-- Clave de la agenda en Vault y tareas de pg_cron
-- ------------------------------------------------------------
select vault.create_secret('<<VIGIA_CLAVE>>', 'vigia_clave', 'Clave del vigía y del trabajador de lotes: la manda la agenda (pg_cron) en x-vigia-clave (114).');
select cron.schedule('limpiar-registro-de-cron', '30 5 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''7 days''');
select cron.schedule('procesar-evaluaciones-crediscope', '* * * * *', '
  select net.http_post(
    url := ''<<PROYECTO_URL>>/functions/v1/procesar-evaluaciones'',
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-vigia-clave'', (select decrypted_secret from vault.decrypted_secrets where name = ''vigia_clave'')
    ),
    body := ''{}''::jsonb,
    timeout_milliseconds := 20000
  )
  where exists (
    select 1 from solicitudes
     where origen = ''api''
       and estado = ''en_evaluacion''
       and (reclamada_hasta is null or reclamada_hasta <= now())
       and (proximo_intento_el is null or proximo_intento_el <= now())
       and decision is distinct from ''desistido''
  ) or exists (
    select 1 from api_avisos a join api_clientes c using (client_id)
     where a.estado = ''pendiente''
       and a.proximo_intento_el <= now()
       and (a.reclamado_hasta is null or a.reclamado_hasta <= now())
       and c.activo and c.aviso_url is not null
  );
  ');
select cron.schedule('procesar-lote-crediscope', '* * * * *', '
  select net.http_post(
    url := ''<<PROYECTO_URL>>/functions/v1/procesar-lote'',
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-vigia-clave'', (select decrypted_secret from vault.decrypted_secrets where name = ''vigia_clave'')
    ),
    body := ''{}''::jsonb,
    timeout_milliseconds := 120000
  )
  -- ''en_curso'' también cuenta: un ítem tomado por una corrida que se
  -- cortó a la mitad tiene que poder volver a la cola, y para eso
  -- alguien tiene que estar mirando.
  where exists (
    select 1 from lote_items where estado in (''pendiente'', ''en_curso'')
  );
  ');
select cron.schedule('resumenes-crediscope', '10 5 * * *', 'select reconstruir_resumen_por_persona()');
select cron.schedule('resumenes-crediscope-dias', '20 5 * * *', 'select refrescar_consultas_por_dia(((now() at time zone ''America/Guayaquil'')::date - 40))');
select cron.schedule('vigia-crediscope', '*/15 * * * *', '
  select net.http_post(
    url := ''<<PROYECTO_URL>>/functions/v1/vigia'',
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-vigia-clave'', (select decrypted_secret from vault.decrypted_secrets where name = ''vigia_clave'')
    ),
    body := ''{}''::jsonb,
    timeout_milliseconds := 30000
  );
  ');

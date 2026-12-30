# Funciones, `_shared/` y base

Se carga al trabajar en `supabase/`. Las reglas de migraciones y despliegue
están en el CLAUDE.md de la raíz (reglas duras 1, 3, 5, 6, 8 y 9). Acá va
una línea por módulo y por regla; **el detalle de cada módulo está en
`docs/funciones-y-base.md` y el caso de cada lección en `docs/lecciones.md`:
leer la sección antes de tocar esa área.** Equifax: `docs/equifax.md`.

## Dónde está cada cosa (`supabase/functions/_shared/`)

**Una sola implementación, nunca una copia**: `identificacion.ts` y
`calidad-de-la-consulta.ts` los importan Deno y el navegador.

- `process.ts` → `buildStandardProfile`: el perfil estandarizado.
- `fuentes-ingreso.ts`: de qué vive la persona (`FUENTES_INGRESO_VERSION`).
- `marco-interpretativo.ts`: el prompt (`MARCO_VERSION`). **Cada versión
  nueva necesita su fila en `scoring_rules_versions`.** Una sola versión con
  o sin buró desde v36 (`CONFIG_LLM.buroDeLaInstitucion`).
- `perfil-del-modelo.ts`: lo ÚNICO que lee el modelo. `nombres-ingresos.ts`:
  nombres compartidos con la pantalla.
- `llm-scoring.ts` → `armarPedidoScoring()`, `CONFIG_LLM`, `huellaDelPedido()`
  (misma huella reutiliza el análisis), `puntuarPedido()`. Todo camino nuevo
  al modelo pasa por acá.
- `buro-de-la-institucion.ts`: el análisis lee la última consulta de Equifax,
  vigente o no (`ultimaConsultaDeEquifax()`); cobrar y mostrar usan la
  vigente (`consultaVigenteDeEquifax()`).
- `marco-por-cliente.ts` → `componerMarco()`: APAGADO hasta validarlo.
- `fila-del-analisis.ts` → `filaDelAnalisis()`: la única fila de `analysis_results`.
- `simulador-credito.ts` → `simularCredito()` y `montoMaximoParaCuota()`: la
  única fórmula de la cuota (`PRODUCTO_CONSUMO`); no se copia ni se invierte.
- `capacidad-de-pago.ts` → `datosDeCapacidad()`, `evaluarCapacidad()`
  (`CAPACIDAD_VERSION`): una deuda sin cuota nunca cuenta como cero; el BIESS
  sin buró, como lo informa Equifax; Diners sin buró, como tarjeta (9% del
  saldo).
- `capacidad-vigente.ts` → `capacidadVigente()`: la única manera de armar la
  capacidad (la escalera del ingreso, cada peldaño por separado, con el estándar
  vigente). El Ingreso declarado es un peldaño, no reemplaza al sueldo.
- `riesgo/` y `estandar/salida-base.ts` (`calcularSalidaBase()`): la salida de las reglas de marco-v37, que arma `prepararAnalisisV37()`; con reporte de Equifax la entrada pasa por `conElBuro()`
  (se miden con `medir-riesgo.mjs` y `medir-salida-base.mjs`). Una decisión nueva
  del negocio sobre el estándar o el riesgo es un dato del estándar (forma,
  plantillas, validador) con su prueba.
- `reglas/`: **la ficha de cada regla de negocio** (qué mide, impacto, riesgo, quién la ajusta). Una regla nueva o
  cambiada lleva su ficha, su medida (`medir-impacto-de-las-reglas.mjs`) y el documento vuelto a escribir
  (`escribir-levantamiento-de-reglas.mjs`); `reglas.test.ts` corta si un parámetro del estándar no la tiene.
- `modalidades.ts` y `evaluar-solicitud`: la solicitud en Básico, Pro o Plus,
  UN paso por llamada; el paso se toma con la fila que devolvió la actualización.
- `estado-de-la-persona.ts` → `estadoDeCalificacion()`: calculado, nunca guardado.
- `respuesta-de-la-solicitud.ts`: Estado, Respuesta y Seguimiento de una solicitud, y la vigencia. Qué se puede anotar está
  también en la base (169): si cambia una, cambia la otra (`scripts/probar-respuesta-y-seguimiento.mjs`).
- Estado, vigencia y estado de calificación tienen su copia en SQL para las listas (171, vistas `solicitudes_en_lista` y
  `personas_en_lista`): si cambia una, cambia la otra (`scripts/probar-listas-de-solicitudes-y-personas.mjs`).
- **API para instituciones** (`api-v1`, `procesar-evaluaciones`,
  `pasos-de-evaluacion.ts`, `cola-de-evaluaciones.ts`, sandbox): una evaluación
  es una fila de `solicitudes` con `origen = 'api'` y la avanza sólo el
  trabajador. Una credencial de sandbox, cuando llegue OAuth, acepta SÓLO las
  identificaciones simuladas.
- `variables-de-ingreso.ts`, `predictor-ingresos.ts` y `estimacion-de-ingreso.ts`
  (`estimar-ingreso`): el predictor. La variable de entrenamiento sale de la
  misma función que la sirve; el reloj es la fecha de la consulta.
- **Cada módulo tiene su propia puerta**: función propia y operación propia en
  `api/openapi.yaml`.
- `columnas-del-perfil.ts` → `columnasDelPerfil()`.

## Pruebas

- `npx --yes deno@2.9.6 test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,supabase/migrations,api supabase/functions/`
  (sin `--node-modules-dir=none` falla antes de correr).
- `npx --yes deno@2.9.6 check --no-lock supabase/functions/*/index.ts`
- Una regla nueva en `_shared` lleva su prueba. Una prueba con la hora fija
  (`AHORA`) no mezcla filas con la hora real; `baseFalsa()` copia lo que recibe.

## Lo que costó caro aprender

**Consultas y disponibilidad**
- Cédula: sólo el dígito verificador (la regla del tercer dígito es falsa).
- Una consulta que no contestó ninguna fuente no se guarda.
- **La lista de fuentes es una sola: `FUENTES`**; `decisionDeLaConsulta()`
  dice qué pasa antes del modelo. Falta una obligatoria: no corre el modelo;
  con bloqueo, niega por control; una secundaria de peso: `parcial`, nunca
  «aprobar».
- «La fuente dice que no hay» ≠ «la fuente no contestó» ≠ «la persona tiene
  registros» (`metaConsulta`, `docs/declaracion-de-disponibilidad.md`).
- `ejes_ok` ya no se escribe pero NO se borra. `laboral.empleoActual` y
  `empleosActuales` conviven: leer las dos.
- Cada fuente de Proveedor_Info_1 espera 120 s (`PLAZO_POR_FUENTE_MS`) con
  un solo token compartido; el plazo se ajusta con `duracion_por_fuente_ms`.

**Base y procesos**
- Una tabla nueva de `public` no trae permisos de la plataforma: la 146 da
  lo de siempre a `authenticated` y `service_role`, nunca a `anon`. Lo que
  ninguna política usa se le revoca a `authenticated` al crearla (170).
- Una agenda nueva lee la clave de Vault, nunca `<<VIGIA_CLAVE>>` en la tarea.
- Una cola con un paso que se cobra cuenta el intento al tomarlo.
- Reencolar ítems de un lote `terminado` no lo reabre. pg_net está en `net`;
  una tarea programada se verifica en `cron.job_run_details`.
- Una CTE usada una vez en una subconsulta correlacionada: `as materialized`.
- Leer un campo de `standard_profile` descomprime el perfil entero: elegir
  las filas primero o usar un índice parcial.
- La bandeja, Monitoreo y Fuentes de ingreso leen `resumen_por_persona`, que
  escribe sólo `refrescar_resumen_por_persona()`: una regla nueva de esas
  pantallas va ahí. `buro_vigente_de_la_persona()` es la copia en SQL de
  `consultaVigenteDeEquifax()`, y `fuentes_obligatorias_sin_respuesta()` la de
  `FUENTES`: si cambia una, cambia la otra.
- El centro de datos suma `consultas_por_dia_y_fuente` por día de Ecuador; al
  marcar una sintética o corregir algo viejo:
  `select refrescar_consultas_por_dia(null)`.

**Crudo de Proveedor_Info_1 y de Equifax**
- Una regla que une, elige o descarta registros de la fuente se mide antes
  con un detector sobre el crudo (`scripts/revisar-crudo.mjs`).
- Una fuente que no contestó deja el campo `null` y su grupo lo lista en
  `camposSinDato`; quien lee como antes pasa por `conLosValoresDeAntes()`, y
  en SQL por `valor_de_antes()` / `grupo_de_antes()`. Antes de pasar un grupo
  a «sin dato», buscar a sus lectores también en la base viva (`pg_proc.prosrc`).
- El control de bloqueo sale de los mismos hechos que el perfil
  (`controlesDesdeHechos()`); una fuente caída no desbloquea ni bloquea a nadie.
- El crudo de Proveedor_Info_1 va a Storage sólo por
  `_shared/crudo-proveedor-info-1.ts`; a Storage se suben bytes, no un `Blob`.
- El crudo de Equifax de AWS vive en Storage: se lee SIEMPRE con
  `leerCrudoDeLaConsulta(db, fila)`, nunca `fila.respuesta_cruda`. Vaciar la
  fila no devuelve espacio sin `VACUUM FULL`. Una agenda que corre seguido
  engorda `cron.job_run_details` (la 149 lo limpia).

**IESS, ingresos y fuentes de ingreso**
- El corte del IESS es `corte_iess_vigente()`; su condición se repite en el
  índice `client_profiles_corte_iess`: si cambia una, cambia el otro.
- Empleo actual e ingresos leen el mismo registro y el mismo corte.
- Los meses que Proveedor_Info_1 no publicó no cortan la continuidad; la
  antigüedad sale de `fecIng`.
- Trabajo por cuenta propia: `reglaDeTrabajo()`. Propio patrono: sólo
  `patrono.ts`. RUC activo y depurado: sólo `ruc.ts`. Militar o policía: sólo
  el titular (`fuerzas-armadas-policia.ts`). Segmento ≠ perfil laboral.
- Un campo que sale de una sola fuente se mide contra las demás antes de
  dárselo al modelo. Una regla sobre un dato que el perfil no guarda lleva
  estructura y recálculo, no marco.
- No se especula sobre el ingreso (`indiciosDeIngresoMayor()`). Parámetros
  anuales (`SBU_POR_ANIO`, `FRACCION_BASICA_RENTA`): al agregar un año,
  `calcular-columnas-del-perfil.mjs`.

**Buró, Aval y Función Judicial**
- La cuota de Equifax (anualidad del saldo) es la verdad de la cuota.
- Buró de Proveedor_Info_1: `riesgo` T/G/C; los tramos `saldo0_1..mas_36` son
  dólares vencidos sólo si `mora` viene en cero (`vencido()`); no trae días de mora ni cuota.
- Aval mezcla filas de totales; su ambiente de prueba contesta por otra
  persona; las consultas de NOVACREDIT son nuestro tráfico.
- Denuncias (`denuncias.ts`), delitos (`delitos-seguridad.ts`) y demandas
  (`demandas.ts`): listas únicas. `quienDemanda()`: una marca nueva de entidad
  lleva su caso, su prueba y la medida sobre todos los demandantes. Una
  demanda de otro demandado no cuenta (`atribuirDemandas()`).
- OFAC: el proveedor busca por parecido y no trae la cédula; de quién es el registro lo dice sólo `ofac.ts`.
- Palabras clave como palabras completas (MORAL contiene MORA).

**El modelo**
- Lee SOLO el perfil del modelo; cambiar lo que arma es versión nueva del
  marco. Sin identificadores y con los atributos de la persona (negocio,
  2026-10-20): las listas en `perfil-del-modelo.ts`.
- El nombre de un campo es parte de lo que escribe el modelo. Un número de 10
  dígitos o más en un texto se tapa; los números llegan enteros.
- Una afirmación sobre lo que lee el modelo se mide en
  `analysis_results.mensaje_al_modelo` (`validar-perfil-del-modelo.mjs`).
- El mismo perfil dos veces mueve el score ~40 puntos y cambia 1 de cada 13
  recomendaciones: una diferencia menor no se atribuye a un cambio.
- Muchos análisis: `analizar-en-lote.mjs` (mitad de precio; los movimientos que no valen van a `por-repetir.json`). `max_tokens` es
  también techo de tiempo (Supabase corta a 150 s).

- **Una tabla de configuración nueva** lleva el disparador
  `configuracion_con_historial` (161) y se suma a `auditar-seguridad.mjs`.

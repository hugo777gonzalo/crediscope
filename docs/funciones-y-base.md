# Funciones, `_shared/` y base: el detalle

Hasta el 2026-12-12 esto era `supabase/CLAUDE.md`, que se cargaba en cada
vuelta de una sesión que tocaba `supabase/` (48 KB, ~13.000 tokens). Ahora
`supabase/CLAUDE.md` tiene una línea por módulo y por regla, y el detalle
vive acá: **leer la sección de un módulo antes de tocarlo**. El caso, la
fecha y los números de cada lección siguen en `docs/lecciones.md`. Equifax
tiene su guía: `docs/equifax.md`.

Lo que cambie en un módulo se corrige acá; en `supabase/CLAUDE.md` sólo si
cambia la regla misma.

## Dónde está cada cosa

- `supabase/functions/_shared/` — código compartido entre Deno y el
  navegador. `identificacion.ts` (qué se escribió en el buscador) y
  `calidad-de-la-consulta.ts` (¿sirve lo que contestó la fuente?) los
  importan los dos mundos. **Una sola implementación, nunca una copia**:
  las copias es como aparecen las diferencias silenciosas.
- `process.ts` → `buildStandardProfile` arma el perfil estandarizado
  (~145 campos en 17 grupos).
- `fuentes-ingreso.ts` — clasifica de qué vive la persona. Tiene su
  propia versión (`FUENTES_INGRESO_VERSION`).
- `marco-interpretativo.ts` — el prompt del modelo. `MARCO_VERSION` al
  final. **Cada versión nueva necesita su fila en
  `scoring_rules_versions` o falla la clave foránea.**
- `perfil-del-modelo.ts` — lo ÚNICO que lee el modelo (ver abajo).
  `nombres-ingresos.ts` — los nombres de ingresos que comparten la
  pantalla y el modelo.
- `llm-scoring.ts` → `armarPedidoScoring()` arma el pedido al modelo y
  `CONFIG_LLM` decide el razonamiento y el tope de salida. Lo usan el
  análisis, el lote (`scripts/analizar-en-lote.mjs`) y
  `scripts/comparar-razonamiento.mjs`: un camino nuevo al modelo también.
  Modelo: `claude-sonnet-5-5` desde marco-v28.
  - `huellaDelPedido()` (119): con la misma huella, un análisis terminado
    de esa misma persona se reutiliza en vez de volver a preguntar (E1).
  - La huella no cuenta `cache_control` ni `max_tokens`.
  - `puntuarPedido()` llama al modelo con un pedido ya armado.
  Desde marco-v36 `MARCO_VERSION_CON_BURO` es `MARCO_VERSION`: el texto con
  la sección de Equifax lo enciende `CONFIG_LLM.buroDeLaInstitucion` (desde el
  2026-11-04), pero la versión es una sola, tenga o no la persona una consulta
  de Equifax; lo que leyó cada análisis lo dice su `mensaje_al_modelo`.
  Hasta v35 eran dos (v34 sin buró, v35 con él).
  **El análisis lee la última consulta de la persona, vigente o no** (negocio, 2026-11-09, p4):
  `ultimaConsultaDeEquifax()` (`buro-de-la-institucion.ts`) junta las filas de `consultas_equifax`
  y el índice por cédula de las consultas de AWS en Storage (`crudo-equifax-migrado.ts`), nunca
  una posterior al análisis, y deriva la estructura en memoria si no está guardada
  (`derivarLaConsulta()`, sin escribir). La vigencia del 17 (`consultaVigenteDeEquifax()`) sigue
  para cobrar, reutilizar y lo que la pantalla muestra como vigente. Medido: en la base de prueba,
  244 de 244 personas con buró a la fecha de su análisis (antes 0), mediana de 17 días.
- `marco-por-cliente.ts` → `componerMarco()` — el marco sin las secciones
  de temas que el perfil no trae (toma el número de versión libre al
  encenderse; la v29 fue E27). Corta el marco vigente por marcas,
  sin copiarlo; está APAGADO (`CONFIG_LLM.marcoPorCliente`) hasta validarlo.
- `fila-del-analisis.ts` → `filaDelAnalisis()` — la fila de
  `analysis_results`, la única para `analyze-client` y el lote.
- `simulador-credito.ts` → `simularCredito()` — la cuota de un crédito de
  consumo con el desgravamen, en centavos enteros, y su tabla. La usan la
  pantalla `/simulador`, la función `simular-credito`, la capacidad de pago y
  `evaluar-solicitud`, y la usará la API: no se copia la fórmula. Los parámetros del producto (`PRODUCTO_CONSUMO`: Tasa
  mínima de 0% y Tasa máxima de 15,6%, desgravamen de 0,6% anual, monto de USD
  1.000 a 120.000 y plazo de 6 a 120 meses) son del negocio (2026-10-17; las tasas,
  el monto y el plazo, del 2026-10-19). Sin tasa se evalúa con la máxima; se dice
  «Tasa máxima» y «Tasa mínima», no «tope». Cada error de las condiciones lleva un
  código (`erroresDelPedido()`, `ErrorDeCondiciones` en el contrato). El plan de
  la demo, con lo que falta, en `docs/plan-demo-ifi.md`.
  `montoMaximoParaCuota()` busca el monto con el mismo simulador, no con la
  fórmula invertida (con el seguro y el redondeo, invertirla pasaba el tope).
- `capacidad-de-pago.ts` → `datosDeCapacidad()` y `evaluarCapacidad()` — si la
  cuota entra en el ingreso neto reportado al IESS, sumada a lo que ya paga.
  Una deuda sin cuota se lista aparte, nunca como cero: con saldo entra con una cuota
  estimada con un factor por tramo de saldo (`TRAMOS_FACTOR_CUOTA`, 2,5% a 6,5% del saldo por mes; hipotecario sin plazo, `FACTOR_CUOTA_HIPOTECARIO`; C1, 2026-11-18; capacidad-v5), rotulada
  como estimada igual que el BIESS por anualidad, y sin saldo queda sin contar. **La deuda de Diners sin buró es una tarjeta**: 9% del saldo por mes (`FACTOR_CUOTA_TARJETA`, `comportamientoBancario.deudaEnDiners`, estructura-v37 y capacidad-v8, 2026-12-08); el resto de bancos conserva el factor que tenía. **La operación de cooperativa al día que llega con la cuota en cero** se estima con el mismo factor, cada una con su saldo, y no prueba ingreso (`comportamientoCooperativas.operacionesSinCuota`, estructura-v41 y capacidad-v11, 2026-12-28). **El hipotecario del BIESS sin buró** se estima como lo informa Equifax
  (`cuotaHipotecariaComoEquifax()`, estructura-v33 y capacidad-v6, 2026-11-27; meses de calendario y corte de dos meses atrás desde capacidad-v7): el saldo de la fuente de préstamos llevado a hoy con el plan del contrato y la anualidad al 9,0%
  (`TASA_DE_LA_CUOTA_DE_EQUIFAX`); sólo en la base interna, su cuota estimada tal cual; vencido con saldo, la cuota del contrato sin pasar del saldo. **El quirografario del BIESS sin buró** igual
  (`cuotaQuirografariaComoEquifax()`, capacidad-v7, 2026-11-29): su saldo
  de la fuente de préstamos llevado al corte que Equifax informaría hoy (`REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES`, dos meses) y la anualidad al 11,0% con meses de calendario
  (`TASA_DE_LA_CUOTA_DE_EQUIFAX_QUIROGRAFARIO`); con el fin pasado al corte, la cuota del contrato sin pasar del saldo (como el hipotecario; sin monto o concesión, el factor por tramo); la base interna y el que no trae fecha de fin siguen con la anualidad al 6,5% o el factor por tramo. Una respuesta de Equifax
  sin reporte no es «no debe» (`elBuroTraeDetalle()`): Plus corta al terminar el
  paso del buró, antes de pagar el modelo. La usan la pantalla
  `/capacidad/:cedula`, la función `capacidad-de-pago` y `evaluar-solicitud`.
- **La capacidad es la escalera del ingreso** (`capacidad-v9`, 2026-12-02; paso 1 del plan de marco-v37).
  `capacidad-vigente.ts` → `capacidadVigente()` es la única manera de armarla (perfil, datos, estimación guardada,
  estándar) y la usan la función, la solicitud, la API, el sandbox y la pantalla; el perfil del modelo no la lee
  todavía. `escalera-del-ingreso.ts` (`armarIngresoDelPerfil()`, `docs/escalera-del-ingreso.md`) arma los peldaños
  desde `datosDeCapacidad()` y `evaluarEscalera()` (`capacidad-de-pago.ts`) mide la capacidad con cada uno por
  separado, nunca sumados (sostiene el más fuerte con el que alcanza), con oferta, sensibilidad al 10% y 20% y el
  Ingreso Estimado Máximo, que es un tope informativo y no cambia el veredicto.
  - El **3a lleva margen** (V15 a V18, 2026-12-01): lo que paga al día × (1 + margen) / carga máxima, y crea
    espacio; el margen es de cada plantilla del estándar. Sin buró la cuota estimada de bancos cuenta como pagada
    si no hay atraso (Base y Optimista, con aviso; Conservadora no). «Al día» lo decide `estaAlDia()`.
  - **Quien ya paga por mes más que lo verificado no recibe ese margen** (`capacidad-v10`, 2026-12-24): lo decide `capacidadVigente()` con
    `margenSinSustentoHastaVecesLoVerificado` y lo dice `yaPagaMasQueLoVerificado`. Sin un ingreso verificado, el margen vale.
    `capacidadConElMargen()` es sólo para la salida base.
  - **La carga máxima es la del nivel de riesgo** (`capacidad-v10`; `parametrosSegunElRiesgo()`): `leerElNivelDeRiesgo()` lo calcula del crudo guardado,
    igual que la salida base. La pantalla no puede leer el crudo y le pide sólo el nivel a `capacidad-de-pago` (`soloNivelDeRiesgo`).
  - El **Ingreso declarado** ya no reemplaza al sueldo (D4): es el peldaño 5 y sólo sostiene sin un ingreso
    verificado y si es coherente con las demás evidencias (la coherencia no usa el componente con margen).
  - **V7**: se calcula con lo que se vio aunque una fuente no haya contestado, y el aviso las nombra todas (error
    o faltante). Sin aportes se dice «no se pudo consultar los aportes al IESS», nunca «no hay ingreso».
  - La renta entra al 3 (3b); el mínimo certificado del predictor es el 4 (fracción 0%: no sostiene; si no pasa
    de USD 1.000 baja al 6). Para el dependiente con sueldo verificado y RUC activo el 4 es **compuesto**
    (`esPeldanoCompuesto()`): el sueldo neto del 1 más el mínimo del adicional (`armarEstimacion()` con
    `decidirEstimacion(..., { conAdicional })`, modelos del tipo «adicional», 156), una lectura del total y no una
    suma; la fracción del estándar (`aceptadoDelAdicionalDelDependiente`) se aplica sólo al adicional, y su mínimo
    no lleva el límite de medio SBU (`docs/propuesta-adicional-del-dependiente.md`, 9). La estimación es la última
    fila guardada de `estimaciones_de_ingreso` para ese perfil: nunca se calcula al vuelo.
  - Los textos (avisos, frases, nombres de peldaños) viven en `textos-de-la-capacidad.ts`: la pantalla importa los mismos. Se mide con `node scripts/medir-escalera.mjs`.
  - **La oferta** de quien no alcanza sale del peldaño que da más monto, y la pantalla dice cuál (2026-12-22). Bancos y Diners
    son las dos cuotas estimadas que cuentan como pagadas (`CONCEPTOS_DE_LA_CUOTA_ESTIMADA_DE_BANCOS`); Diners se debe al 9% y prueba con el factor por tramo
    (`montoQuePrueba`, 2026-12-23): con el 9%, 74 de 3.766 mejoraban por deber más.
  - Una solicitud ya evaluada conserva su `capacidad-v7` (sin `ingreso`) y se muestra como se calculó.
- `estandar/` (F14, 2026-11-22) — el estándar de la institución como dato (`docs/estandar-de-la-institucion.md`, 1.1).
  **La capacidad lo lee** (`estandar-vigente.ts` → `leerElEstandarVigente()`): sin una fila cargada rige la
  plantilla Base, y la respuesta dice cuál se usó. El análisis y el perfil del modelo no lo leen.
  `estandar.ts` (forma y listas cerradas), `plantillas.ts` (Base, Conservadora, Optimista), `validar-estandar.ts` (`validarEstandar()` junta todos los errores; lo que pasa queda congelado y registrado, y `exigirEstandarValido()` es lo que piden quienes lo leen), `configurar-estandar.ts` (`configurarEstandar()`: plantilla más cambios en datos; `huellaDelEstandar()`, sha256 del JSON canónico) y `lectura-de-la-escalera.ts`. `evaluarEscalera({ estandar })` toma de ahí carga, margen, aporte, carga extendida y fracciones por peldaño; sin él, las constantes de siempre, y `estandar.test.ts` prueba que dan lo mismo. La tabla es `estandares_de_institucion` (155): una fila por versión, sólo se inserta; la vigente es `estandar_vigente()` (la de mayor `vigente_desde` que ya empezó), no una marca. Un parámetro nuevo va a la forma, a las tres plantillas y al validador, con su prueba.
  **La salida base** (`salida-base.ts` → `calcularSalidaBase()`, 2026-12-23; **no está conectada**): junta los controles, la completitud, el
  riesgo y la capacidad en una de las seis salidas, con su motivo, los requisitos, la oferta y el margen de la IA. La Aprobación Directa va
  apagada (V4) y se enciende por parámetro. Se mide con `node scripts/medir-salida-base.mjs` (sólo lee).
- `riesgo/` (E10, 2026-11-23; **no está conectado**) — el veredicto de riesgo (`docs/estandar-de-la-institucion.md`, 2.6): funciones puras sobre la capa de hechos y el estándar. `entradaDeRiesgoDesdeHechos()` arma la entrada (sin buró la historia mensual y la baja del endeudamiento quedan en null: «no medido»); `moraVigente()` da el tramo por sector (R2: dólares sobre lo vencido a más de 30 días, bancos sin buró por la letra, IESS y BIESS por días en SBS; manda el peor) y `salidaPorLaMora()` lo lleva a nivel y salida (R3); `historialDeLaPersona()` el decaimiento y «superado» (R4); `demandaDeCobro()` los tramos de R1 (la de una persona natural decae con las mismas ventanas que la de una entidad y un nivel menos: `deUnaPersonaNatural` y `deUnaPersonaNaturalMientrasPesaMenos`; tres en 5 años siguen siendo mal comportamiento, la ponga quien la ponga); `evaluarAtenuantes()` y `evaluarAgravantes()` el orden decidido; `puedeSubirLaIA()` y `techoDeLaIA()` el margen; `calcularVeredictoDeRiesgo()` lo junta. Se mide con `node scripts/medir-riesgo.mjs` (sólo lee). Una decisión nueva del negocio sobre el riesgo es un dato del estándar (forma, plantillas y validador) y su prueba.
- `modalidades.ts` y la función `evaluar-solicitud` (133) — la solicitud de
  crédito (tabla `solicitudes`) y su evaluación en Básico, Pro o Plus. Corre UN
  paso por llamada (Proveedor_Info_1 y el modelo juntos pasan los 150 s), con los mismos pasos que el
  trabajador de la API (`correrPasoConPlazo()`, `desde: "pantalla"`: aplica el tope por cuenta y deja la constancia sin `origen`); toma el paso con la
  fila que devolvió la actualización (un paso de Equifax se cobra, y la
  consulta que falta sólo la hace un admin). El modelo y la capacidad van por
  separado (negocio, 2026-10-17). En el contrato son `modalidad` y
  `resultado.capacidadDePago` de `POST /evaluaciones`; lo que el contrato dice y
  esta función todavía no hace está en `docs/pendientes.md`, sección 1. Una tabla nueva con
  datos de la persona: `suprimir_titular()` la borra y está en
  `derechos-del-titular.mjs` y `auditar-seguridad.mjs`.
  El cuerpo de `crear` usa los nombres de `PedidoDeEvaluacion` de la
  especificación: las condiciones y el Ingreso declarado van juntos en
  `solicitudDeCredito`; `autorizacion`, `referencia`, `operador`, `prioridad` y
  `reemplazaA` son opcionales y se guardan (135, `datos-de-la-solicitud.ts`; de la
  autorización, la huella y nunca el documento). Un paso fallido guarda su
  `Fallo.codigo` (`falloDeUnPaso()`). Las condiciones que llegan de afuera pasan
  por `condicionesDelPedidoExterno()`: el tope de la tasa es del producto, nunca
  del cuerpo.
  La **Respuesta** (Aprobada, Aprobada con condiciones o Negada, con motivo) y el **Seguimiento** (qué decide quien pidió el
  crédito) son dos datos (169): acciones `responder`, `seguir` y `reabrir`, con `responder_solicitud()`, `seguir_solicitud()` y
  `reabrir_solicitud()`. Cada una se agrega a `decisiones` o a `seguimientos`; una respuesta no se pisa, se reabre; desistir no la
  borra y, si la evaluación es de la API y sigue corriendo, la cierra (`cancelada`). Las condiciones aprobadas van en
  `decision_condiciones`, sólo las que cambian. `viene_de` enlaza la solicitud que continúa otra ya respondida, y un disparador marca
  a la anterior con `nueva_solicitud`. La acción `decidir` (134) ya no la usa la pantalla: falta la migración que la retira.
  Los requisitos que pidió el análisis se marcan como recibidos con la acción `marcar_requisito` (`marcar_requisito()`, 162;
  `requisitos-de-la-solicitud.ts`): cada marca se agrega a `requisitos_recibidos`, vale la última y ninguna frena la decisión.
- `respuesta-de-la-solicitud.ts` — en qué está una solicitud (`estadoDeLaSolicitud()`, calculado), su Respuesta vigente
  (`respuestaVigente()`: reabrir la deja sin efecto), qué se puede anotar en cada momento (la base lo vuelve a mirar, 169: si cambia
  una, cambia la otra), el aviso de otras solicitudes de la persona (`otrasSolicitudes()`: sin las anuladas ni las vueltas a evaluar
  del mismo pedido) y hasta cuándo vale la calificación (`vigenteHasta()`: los días de `dias_validez_perfil`, que cada evaluación
  guarda en `resultado.perfil.diasDeValidez`, y nunca más allá del corte de Equifax). Lo usan la pantalla, `evaluar-solicitud` y la API.
- `estado-de-la-persona.ts` → `estadoDeCalificacion()` — el estado de calificación de la persona (Sin analizar, En
  análisis, Analizado, Calificado) calculado desde sus solicitudes y sus análisis, nunca guardado a mano. Manda la última
  solicitud abierta y, si no hay, la última respondida; Calificado devuelve además la respuesta. No cuentan una Ingresada
  (`sinEmpezar()`, la `recibida` de la API), una que no se completó ni una cancelada. El tipo de persona (Prospecto,
  Cliente activo, Cliente inactivo) espera a que existan los créditos (`docs/definiciones-estados-y-respuestas.md`).
- **Las listas de la bandeja y de Personas (171)** — se filtran, se ordenan y se paginan en la base, así que la base calcula lo mismo que
  los dos módulos de arriba: `estado_de_la_solicitud()` es la copia de `estadoDeLaSolicitud()`, `calificacion_vigente_hasta()` la de
  `vigenteHasta()`, y `personas_en_lista.estado_de_calificacion` la de `estadoDeCalificacion()`. La prueba
  `probar-listas-de-solicitudes-y-personas.mjs` compara más de 1.500 casos en cada PR.
  `solicitudes_en_lista` da una fila por solicitud, sin las pruebas de la API (identificaciones 00…) ni las que se volvieron a evaluar
  (`reemplaza_a`), y `otras` cuenta las demás de esa cédula en la lista, anuladas incluidas (no es `otrasSolicitudes()`, que las deja afuera). `personas_en_lista` da una fila por persona.
  `solicitudes_por_estado()` y `personas_por_estado()` devuelven los números de arriba, con los mismos filtros. Son vistas de lectura con los
  permisos de quien pregunta. Medido con 24.000 solicitudes y 19.000 personas inventadas: las listas y los números, menos de 0,6 s.
  **Agrupar las solicitudes por cédula en una subconsulta tardaba más de un minuto** (el planificador rehacía el grupo por cada persona):
  por eso va persona por persona, con el índice de la identificación. En producción, el 2026-12-29, la primera página de Personas tardó 0,6 s:
  casi todo es recorrer `resumen_por_persona`, porque ningún índice sigue ese orden.
  **Una consulta con `--read-only` no puede leer estas dos vistas** (`permission denied for function`): las funciones que usan son sólo de
  `authenticated` y `service_role`. Para revisar los datos se corre el SQL de la vista sobre las tablas.
- **La API para instituciones (núcleo, 2026-10-21; desplegado y apagado para terceros).** Una evaluación
  de la API es una fila de `solicitudes` con `origen = 'api'` (139): los mismos pasos y
  módulos que usa la pantalla, y la `modalidad` decide cuáles corren (un flujo nuevo es una
  entrada más en `MODALIDADES`, no un camino aparte). Quien la hace avanzar es el trabajador,
  no la pantalla:
  - `api-v1` (función) valida, guarda y contesta enseguida (202, o 200 con `Prefer: wait=N`);
    `GET /evaluaciones/{id}` lee el estado y el resultado. Hoy exige la sesión de un
    administrador (apagada para terceros hasta tener OAuth y el ambiente de prueba).
  - `procesar-evaluaciones` (función, sin JWT, clave `x-vigia-clave`) reclama con
    `reclamar_evaluaciones()` (`for update skip locked`, tope de 8 en vuelo) y corre UN paso
    por invocación; se despierta desde la agenda cada minuto, desde la puerta y desde sí mismo.
  - Los pasos viven en `pasos-de-evaluacion.ts` y llaman a los módulos directamente
    (`consulta-de-perfil.ts`, `analisis-de-la-persona.ts`, `equifax-persistencia.ts`), no a
    las funciones por HTTP: así el trabajador es la única pieza con el poder de cobrar a
    Equifax y de gastar modelo, sin una puerta más en esas funciones. `structure-client` y
    `analyze-client` son envolturas de esos módulos, y `evaluar-solicitud` (pantalla) corre estos mismos pasos.
  - `cola-de-evaluaciones.ts` decide, con funciones puras, qué se anota después de cada paso:
    un fallo pasajero se reintenta con espera (30 s, 2, 5, 10, 20 min; tope de intentos por paso: perfil 5, buró 3, análisis 5, capacidad 3, contados al TOMAR el paso) y
    uno definitivo (`identificacion_no_encontrada`, `tope_diario_agotado`) cierra la
    evaluación. Para la API `fallida` es final: el trabajador nunca la deja ahí si queda algo
    que reintentar; si el próximo intento caería fuera del plazo (15 min interactiva, 24 h
    diferida) se cierra ya con el código del último fallo.
    **Si lo que no contesta es el modelo, no es una falla** (negocio, 2026-12-29): al plazo, al agotar los intentos o si el
    paso se corta, se entrega `completada` con `sin_veredicto` y la capacidad que falte igual se calcula
    (`sinRecomendacion()`, hasta `MARGEN_PARA_ENTREGAR_MS` después del plazo). No vale si fallaron las fuentes o si niega un control.
    **Se cancela mientras no terminó** (negocio, 2026-12-29): los pasos que faltan no se corren. La consulta que ya salió
    termina y queda guardada; por eso `otraLoEstaHaciendo()` mira también las canceladas, o la siguiente pagaría Equifax otra vez.
    **La diferida con `fuentes_no_disponibles` no se rinde a los 17,5 minutos** (negocio, 2026-10-31):
    reintenta hasta el plazo, con una espera de la mitad de lo transcurrido (30 s a 2 h) y sin gastar el
    tope de intentos (`reintentaHastaElPlazo()`). La interactiva queda igual. Un fallo lleva `temas`
    (en el registro del paso) y la API los entrega como `Fallo.temasNoConsultados`. El id público es `ev_` + el uuid en base32.
  - `pedido-de-evaluacion-api.ts` valida el pedido (campos de más = error; persona,
    autorización, referencia y operador obligatorios; `modalidad` sin decir es `basico`);
    `evaluacion-de-la-api.ts` arma la `Evaluacion`. Con `completitud: parcial` (faltó una
    secundaria de peso; ver `FUENTES`) la recomendación nunca es «aprobar» (D6): la regla es
    de la entrega, el análisis guardado no se toca. El mensaje que leyó el modelo no sale.
  - En Plus, sin consulta de Equifax vigente, la API consulta y se cobra (negocio,
    2026-10-21), con el tope diario de siempre. Pruebas de punta a punta: sólo con el
    sandbox; nunca con personas reales en producción.
  - **Los módulos sueltos** (`modulos-de-la-api.ts`: `/simulaciones`, `/capacidades-de-pago`,
    `/estimaciones-de-ingreso`) llaman a lo mismo que las funciones de la pantalla (`modulo-capacidad.ts`,
    `modulo-estimacion.ts`); cambia la validación (`pedido-de-modulo-api.ts`), que rechaza lo que la pantalla
    ignora. Su prueba compara la puerta con cada esquema de la especificación (`especificacion-de-prueba.ts`).
  - Los errores son `application/problem+json` (`problema.ts`); `cuerpo-invalido` lleva el
    puntero JSON de cada campo. Las funciones que no atiende un navegador usan
    `cabecerasSinCors()`, que sí lleva el sello del despliegue (el corredor lo confirma con
    OPTIONS).
  - **El sandbox** (`sandbox-casos.ts`, `sandbox-simuladores.ts`, `sandbox-pasos.ts`; decisión
    del negocio, 2026-10-30). Las identificaciones `0000000001` a `0000000008` de la
    especificación corren por el trabajador con simuladores de Proveedor_Info_1, Equifax y el modelo:
    `correrPaso()` las desvía antes de todo, y lo demás (perfil, controles, estructura,
    capacidad, «parcial nunca aprueba») es el código real. Cuatro controles: la identificación
    (`esIdentificacionSimulada()`, `00` es una provincia que no existe y
    `clasificarIdentificacion()` la sigue rechazando), el bloqueo en las tres salidas
    (`impedirLaSalidaDeUnaSimulada()`), el interruptor `API_SANDBOX=activo` de `api-v1`
    (apagado por defecto: `identificacion-invalida`) y `sandbox.test.ts`, con una trampa en
    `fetch`. Lo simulado queda sólo en `solicitudes` y `audit_log`: una fila en
    `consultas_equifax` gastaría el tope diario y parecería un cobro, y una en `clients` entra
    a los totales. Un total nuevo sobre `solicitudes` filtra el prefijo `00`.
    Los módulos sueltos contestan por las mismas identificaciones, con Equifax simulado como buró.
  - **Los topes** (`topes-de-la-api.ts`, la 167): por minuto y por día, por credencial, contados en la base; un
    pedido repetido, mal hecho o rechazado no gasta. Si la espera estimada pasa el plazo, 503 `capacidad-agotada`
    antes de consultar. Los valores viven en `config_operativa` (`api_tope_*`).
  - **Los avisos** (`avisos-de-la-api.ts`, la 168): los crea un disparador al terminar la evaluación y los manda
    `procesar-evaluaciones`, firmados con el secreto de Vault. Sin datos de la persona. La dirección la registra sólo
    CrediScope (`clientes-de-la-api.mjs --aviso=`): nunca se lee de un pedido.
  - **Con qué se entra** (`acceso-de-la-api.ts`, la 166): la sesión de un administrador o, con
    `API_CLIENTES=activo`, la ficha de una credencial (`POST /oauth/token`, `private_key_jwt`). El
    algoritmo lo dice la clave registrada, nunca la aserción. La ficha es un número al azar guardado por su
    huella: desactivar la credencial o quitarle un alcance vale en el pedido siguiente. **Una credencial de
    sandbox acepta SÓLO las identificaciones de prueba y ve sólo sus evaluaciones**; una de producción, al
    revés. Las da de alta `scripts/clientes-de-la-api.mjs`. Una operación nueva se suma a
    `alcanceDeLaOperacion()` (la prueba la compara con la especificación).
- `variables-de-ingreso.ts` — el vector de entrada del predictor de ingresos (niveles 1 y 2)
  desde el perfil y, el nivel 2, desde la **respuesta cruda** de Equifax (`vectorDeNivel2`; en producción
  `vectorDeNivel2DeLaConsulta`, que la lee con `leerCrudoDeLaConsulta()`). Una sola implementación: la
  usan también la matriz de entrenamiento y la prueba de paridad. Lo que no coincide con el extracto de
  AWS queda en `pendientes` y en `docs/especificacion-predictor-de-ingresos.md`, sección 9, punto 1;
  se mide con `node scripts/probar-paridad-variables-de-ingreso.mjs` (necesita `research/`).
  Sin RUC es un dato; sin respuesta de la fuente no lo es. **Las operaciones del nivel 2 salen de las
  listas de `interconnectResponse`, no de `equifax_operaciones`** (v2, 12.35): de ahí las armó el
  extracto, y la mora máxima como TEXTO («65» > «259»). Se reproduce, no se corrige: es lo que aprendió
  el modelo. Para la deuda de la persona sigue `reporteCrediticio`: los dos bloques no se suman nunca.
- `predictor-ingresos.ts` — el evaluador del predictor de ingresos: lee el modelo exportado
  (`crediscope-arboles-1`, `scripts/predictor-ingresos/FORMATO.md`), evalúa los doce cuantiles en
  logaritmo y arma la respuesta (`estimarIngreso()`). El Python `evaluador_referencia.py` es la
  definición: ante una duda manda él. La prueba de oro usa el modelo real (fuera de git) sólo si
  existe `PREDICTOR_INGRESOS_MODELOS`; en la integración continua corre un modelo chico inventado.
  Un modelo nuevo no cambia el formato. En Windows la prueba con el modelo real se corre desde
  PowerShell: Git Bash cambia las rutas de `--allow-read`.
- `estimacion-de-ingreso.ts` y la función `estimar-ingreso` (141) — la estimación de una persona desde
  su último perfil: el selector de la especificación, 3.2 (`decidirEstimacion()`), lo verificado (con
  `datosDeCapacidad()`, el mismo descuento que la capacidad), y la respuesta y la fila
  (`armarEstimacion()`). **Sin la identidad, los aportes o el RUC no se estima** (negocio, 2026-11-05):
  `decidirEstimacion()` recibe `estado_por_fuente` y contesta `consulta_incompleta`. Sin edad ni sexo, el
  mínimo cambiaba de lado de USD 1.000 en el 39%; las demás obligatorias no frenan.
  **El reloj es la fecha de la consulta** (`client_profiles.created_at`), no hoy:
  el mismo perfil y el mismo modelo dan lo mismo. La fila no lleva cédula ni nombre, y los cuantiles
  quedan en ella, no en la respuesta. El modelo está en el depósito privado `modelos-de-ingreso` de
  cada base: `crearCargadorDeModelo()` lo baja sólo si cambió la huella de la fila vigente y se niega
  a servir otro archivo. La calibración va en `modelos_de_ingreso.calibracion` (una base por
  institución) y manda; sin ella se aplica la que trae el archivo (`ingreso-v2` viene calibrado con OK
  FACTURAR y condicionado). Hasta el 2026-11-06 el null de la fila tapaba la del archivo. Un modelo
  nuevo lleva versión nueva y `scripts/publicar-modelo-de-ingreso.mjs`.
  **El vigente se lee por tipo y nivel** (156, paso 2 de marco-v37): con el adicional sin buró vigente, el
  nivel 1 tiene dos, y leerlo sólo por nivel contestaba 503. La función pide siempre el adicional del
  dependiente con sueldo y RUC activo, y `queHacerConElAdicional()` lo deja fuera mientras su modelo no
  esté vigente: activarlo es `publicar-modelo-de-ingreso.mjs --vigente`, que se niega si la
  `estimar-ingreso` desplegada en esa base (`despliegues`) no lee por tipo. Con buró lee la última consulta
  de Equifax de la persona, como el análisis, y su crudo (`crudoDeLaConsultaDelBuro()`).
- `ingreso-total.ts`, `variables-del-ingreso-total.ts` e `ingreso-total-guardado.ts` (160) — el ingreso total estimado de
  toda persona, con su rango y su confianza. **Hoy no entra en la capacidad de pago** (va a ser su ingreso: `docs/capacidad-sobre-el-ingreso-estimado.md`): por eso no usa `estimaciones_de_ingreso`.
  Lo guardan la consulta, el lote y el análisis, y nunca lanza: una falla no le cuesta la consulta a nadie. Las variables
  salen del crudo y repiten la cuenta del entrenamiento; los meses sin aporte se cuentan contra el corte del IESS. El
  modelo es de tipo «total» y se exporta con `scripts/predictor-ingresos/exportar_total.py`.
- **Cada módulo tiene su propia puerta** (negocio, 2026-10-17): un módulo nuevo
  es una función propia que se llama sola (`simular-credito`,
  `capacidad-de-pago`) y una operación propia en `api/openapi.yaml`, además de
  lo que use la evaluación entera (`POST /simulaciones` y `POST
  /capacidades-de-pago`, con sus ejemplos calculados con el código). El marco y
  el modelo se tocan al final, cuando lo demás esté pulido.
- `columnas-del-perfil.ts` → `columnasDelPerfil()` — las columnas de
  `client_profiles` que copian algo del perfil (cómo se recalculan, en
  `scripts/CLAUDE.md`).

## Pruebas

- **Pruebas de las funciones**: `supabase/functions/_shared/*.test.ts`. Se
  corren con:
  - `npx --yes deno@2.9.6 test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,supabase/migrations,api supabase/functions/`
    (`api`: `sandbox.test.ts` valida cada respuesta contra `api/openapi.yaml`).

    `--node-modules-dir=none` hace falta desde que una prueba alcanza los tipos de supabase-js
    (`import type`): sin ella, `deno test` busca `npm:@types/node` en el `node_modules` de la
    pantalla y falla antes de correr nada, con o sin esa carpeta. `deno check` no lo ve.
  - `npx --yes deno@2.9.6 check --no-lock supabase/functions/*/index.ts`

  Las corre también la integración continua. Una regla nueva en `_shared`
  lleva su prueba.
- Una prueba con la hora fija (`AHORA`) no mezcla filas con la hora real. La
  base simulada de Equifax compartía una lista entre dos bases: la prueba del
  freno pasó hasta las 14:50 UTC del 2026-10-20 y desde ahí falló en todo PR
  (#73). `baseFalsa()` copia lo que recibe.

## Lo que costó caro aprender

**Consultas y disponibilidad**
- Cédula: sólo se valida el dígito verificador. La regla del tercer
  dígito es falsa (hay personas reales con 6).
- Una consulta que no contestó ninguna fuente no se guarda: sale una
  ficha en blanco igual a la de alguien sin historial.
- **La lista de fuentes es una sola: `FUENTES`** (`calidad-de-la-consulta.ts`,
  negocio, 2026-10-31): 20 obligatorias, 7 secundarias de peso (v2, 2026-12-23) y el resto, cada una
  con su forma de «no hay». `decisionDeLaConsulta()` dice qué pasa antes del modelo,
  y la leen `analizarPersona()`, los pasos de las evaluaciones y «Análisis con IA»;
  el lote usa `elPerfilSePuedeAnalizar()`.
  - Un lote de consulta (`procesar-lote`) cuyo perfil queda incompleto vuelve a la cola hasta 3
    veces (`destinoDeLaConsultaDelLote()`) y después queda en `error` con «Consulta incompleta»;
    no tiene estado propio para no pedir una migración. Un perfil incompleto no se reutiliza.
  - Falta una obligatoria: el modelo no corre (`ConsultaIncompleta`). `faltante` no
    cuenta como respuesta, salvo renta y antecedentes. Una apagada en Configuración (`deshabilitado`)
    tampoco (v3, 2026-12-24): la pantalla no deja apagarla y, si se apaga por otro camino, frena. Los pasos cortan ya en el
    perfil, antes del buró que se cobra, y no reutilizan un perfil incompleto.
  - Falta y hay un bloqueo: niega por control, sin modelo (`resultadoSinModelo()`,
    `llm_model` nulo), y el buró y la capacidad de esa evaluación no corren
    (`seNiegaPorControl()`).
  - La falla no se va (`obligatoriasQueNoSeVan()`: el mismo `faltante` un día antes,
    sin haber contestado en el medio): sin score y a revisión manual, sin un
    administrador que autorice. Un `error` no cuenta: una caída lo repite en todos.
  - Falta una secundaria de peso: se analiza, y la entrega es `parcial` y nunca
    «aprobar» (`recomendacionDeLaEntrega()`: API, solicitud y «Análisis con IA»; el
    análisis guardado no se toca). `esPrueba` sigue, y sólo lo pide un administrador
    (`pidioUnaPrueba()`).
- "La fuente dice que no hay" ≠ "la fuente no contestó".
  `metaConsulta`: `fuentesConDatos` / `fuentesSinDatos` /
  `fuentesNoMedidas`. Ver `docs/declaracion-de-disponibilidad.md`.
- "La fuente trajo datos" ≠ "la persona tiene registros" (antecedentes
  "NO", SERCOP vacío). Al modelo le llega sólo consultado / sin respuesta,
  por tema (`temasConsultados`, `temasSinRespuesta`). El contrato de la API
  sigue diciendo `temasNoConsultados`.
- Los 9 bloques se retiraron (078); quedan 52 fuentes planas. `ejes_ok`
  ya no se escribe pero NO se borra. ¿Sirve el perfil? `elPerfilSirve()`.
- Dos formas conviven: `laboral.empleoActual` (objeto, antes de
  marco-v20) y `empleosActuales` (arreglo). Leer las dos.

- **Cada fuente de Proveedor_Info_1 espera como mucho 120 s**
  (`PLAZO_POR_FUENTE_MS`), y la consulta pide un solo token, compartido.
  Antes eran 52 inicios de sesión simultáneos con el token vencido (E5).
  - Medido el 2026-10-09: en el uso normal una consulta tarda menos de un
    minuto, y la cola cerca del corte de 150 s es de las reconsultas
    masivas.
  - La duración de cada fuente se guarda en
    `client_profiles.duracion_por_fuente_ms` (119): el plazo se ajusta con
    esos números, no a ojo.
  - La cola asincrónica es de la sesión de la API para IFI; su migración
    toma el número libre al aplicarse (regla 1).

**Base y procesos**
- **Una tabla nueva de `public` ya no trae permisos de la plataforma** (desde el
  2026-10-30). La 146 deja `select, insert, update, delete` a `authenticated` y
  `service_role` por defecto (nunca `anon`); la RLS sigue siendo el control. Una tabla más
  estricta revoca lo que sobra justo después de crearse (141). Desde la 170, `authenticated`
  sólo tiene los permisos que sus políticas usan: una tabla que la pantalla sólo lee le revoca
  `insert, update, delete`, y si se olvida, `probar-linea-base.mjs` corta en el PR.
- **Una agenda nueva lee la clave de Vault**
  (`vault.decrypted_secrets`, como en la 114), nunca el marcador `<<VIGIA_CLAVE>>` en la
  tarea: la clave quedaría en `cron.job` y, en cada corrida, en `cron.job_run_details`.
- **Una cola con un paso que se cobra cuenta el intento al tomarlo**, no al fallar, y un
  fallo cobrado y no guardado no se reintenta (`noReintentar`). Dos evaluaciones de la
  misma persona no se ceden a la vez: cede la que empezó después. Una evaluación de la
  API la hace avanzar sólo su trabajador (`evaluar-solicitud` la rechaza con 409).
- Reencolar ítems de un lote `terminado` no lo reabre.
- pg_net está en el esquema `net`. Una tarea programada se verifica en
  `cron.job_run_details`, no en `cron.job`.
- Una CTE usada una sola vez dentro de una subconsulta correlacionada se
  recalcula por cada fila de afuera: `as materialized`. El centro de datos
  del Laboratorio la recalculaba 52 veces, una por fuente (121).
- Leer un campo de `standard_profile` descomprime el perfil entero. En una
  consulta sobre muchos perfiles, se eligen primero las filas sin tocarlo y
  el JSON se lee sólo de las elegidas, o la condición va a un índice
  parcial. Así tardaban 3,5 s el corte del IESS (121) y 5,3 s la primera
  página de la bandeja (123).
- **La bandeja, Monitoreo y Fuentes de ingreso leen `resumen_por_persona`**
  (124): una fila por persona con lo que muestran de su último perfil y su
  último análisis.
  - La escribe sólo `refrescar_resumen_por_persona()`: una regla nueva de
    esas pantallas va ahí, no en la vista ni en la función del tablero.
  - La llaman disparadores por sentencia en `client_profiles`,
    `analysis_results`, `clients` y `consultas_equifax`, y `proveedores` al
    cambiar el buró (132). Al insertar o actualizar, un fallo no frena la
    consulta (queda un aviso); al borrar sí, porque borrar es la supresión de
    un titular.
  - Cada noche la reconstruye `reconstruir_resumen_por_persona()` (pg_cron
    `resumenes-crediscope`, 00:10 de Ecuador), por si un disparador falló.
    También devuelve a Proveedor_Info_1 a quien se le venció la consulta del buró el
    18 a las 00:00: la vigencia vence sin que nada cambie en la base.
  - **Con una consulta vigente del buró de la institución (132), las marcas
    de Monitoreo salen del buró**: `calificacion_baja` es más de 90 días en
    bancos (D empieza a los 91) y `tiene_mora`, el monto en atraso de bancos y
    cooperativas; `consulta_buro_id` dice de qué consulta salieron. La regla
    de la consulta vigente es `buro_vigente_de_la_persona()`, la copia en SQL
    de `consultaVigenteDeEquifax()` (`_shared/buro-de-la-institucion.ts`); si
    cambia una, cambia la otra. La del análisis (la última, vigente o no) no
    tiene copia en SQL: lee el índice de Storage.
    `docs/propuesta-dias-de-mora-con-buro.md`; se mide con
    `node scripts/medir-dias-de-mora-con-buro.mjs`.
  - **El estado de la bandeja juzga las 20 obligatorias en SQL** (145; la 157 sacó la renta; con la 158, una apagada falta):
    `fuentes_obligatorias_sin_respuesta()` y `fuentes_de_peso_con_error()` son
    la copia de `FUENTES` en `calidad-de-la-consulta.ts`, y una prueba de Deno
    lee las migraciones y las compara. Con una obligatoria sin respuesta y sin
    análisis, `consulta_incompleta` (o `revision_manual`, si la falla no se va).
    El análisis hecho sobre una consulta así no se toca: `analisis_sobre_consulta_incompleta`
    se calcula del perfil con que se hizo, y `analisis_parcial` baja «aprobar» a «revisar».
  - Medido el 2026-10-12: la primera página de la bandeja, de 570 ms a 6 ms;
    Monitoreo, de 1,3 s a 126 ms; Fuentes de ingreso, de 1,4 s a 179 ms.
- **El centro de datos suma `consultas_por_dia_y_fuente`** (125), por día de
  Ecuador y por fuente.
  - Los días cerrados los rehace `refrescar_consultas_por_dia()` cada noche
    (pg_cron `resumenes-crediscope-dias`, 00:20 de Ecuador, los últimos 40
    días); lo que todavía no se resumió, normalmente hoy, se cuenta al
    momento.
  - La "última semana" y el "mes anterior" son días de Ecuador, no horas
    corridas.
  - Al marcar o desmarcar una persona sintética, o al corregir algo de hace
    más de 40 días: `select refrescar_consultas_por_dia(null)`.
  - Medido: de 1,3 s a 28 ms para 120 días.
- **Se descartó resumir en la primera consulta del día** (decisión del
  2026-10-12): esa persona espera el cálculo entero, con una cartera grande
  vuelve el corte de 8 s, y lo que entra en el día no aparece hasta mañana.

**Crudo de Proveedor_Info_1**
- **Los aportes del IESS salen del historial mecanizado cuando `basesInternas` falla**
  (`aportes-del-mecanizado.ts`, 2026-12-14): el mecanizado y `tiess` son el mismo dato (151.746 meses iguales en 2.203
  personas). La base reconstruida lleva `origen` y no trae lo de la institución, así que `historial-con-la-institucion`
  queda «sin dato» y el perfil marca `metaConsulta.baseInternaReconstruida`. La base interna real, si contesta, manda.
- **Una regla que une, elige o descarta registros de la fuente se mide con un
  detector sobre el crudo antes de entrar** (`scripts/revisar-crudo.mjs`), nunca
  con el mismo criterio que la regla ni sólo con coincidencias exactas, y se cuenta
  cuántas filas trae cada persona. El perfil guardado ya trae la mezcla y ningún
  control sobre la base la ve: así pasaron el bloqueo por la demanda de otro, el
  BIESS contado dos veces y la primera operación de la institución (2026-11-06,
  `docs/lecciones.md`).
- **Una fuente que no contestó no es una fuente que dice «no hay»**: el campo queda
  `null` y su grupo lo lista en `camposSinDato` (estructura-v25, grupo 1 de la capa de
  hechos). Hasta la v24 el perfil escribía el parcial, o 0, como si fuera el total: 672
  de 3.766 personas. Quien todavía tiene que leer como antes (el modelo, hasta la
  versión mayor del marco, y la capacidad de pago) pasa por `conLosValoresDeAntes()`
  (`_shared/campos-sin-dato.ts`); un grupo nuevo en etapa B se suma a
  `GRUPOS_CON_SIN_DATO` (desde la v27 también los tres judiciales, desde la v28 `riesgoPenal` y
  `cumplimiento`, desde la v29 `comportamientoInterno` (la base interna caída ya no es «no es cliente»), desde la v30
  `laboral` y desde la v31 `fuentesIngreso`, con los campos del `detalle` con nombre con punto). **Una función de SQL que lee un campo de un grupo con
  «sin dato» lo lee con `valor_de_antes(perfil, grupo, campo)` (153)**, la copia en SQL de `conLosValoresDeAntes()`:
  con un null de JSON, `coalesce` no lo ve y `jsonb_array_length` falla. Pasó con `empleosActuales` en
  `refrescar_resumen_por_persona()`. Antes de pasar un grupo a «sin dato», buscar a sus lectores en
  `supabase/migrations` y en la base viva (`pg_proc.prosrc`), no sólo en el código. Para un grupo entero (el resumen copia
  `fuentesIngreso`) está `grupo_de_antes(grupo)` (154).
- **El control de bloqueo sale de los mismos hechos que el perfil** (estructura-v27 para seguridad
  ciudadana, v28 para todo lo demás): `evaluarControlesBloqueo()` toma de `controlesDesdeHechos()`
  (`hechos/controles.ts`) todos sus hallazgos (fallecido, cédula inconsistente, listas de control, lista
  negra, homónimos, listas internas, providencias de certificación, PEP y seguridad ciudadana, en ese orden)
  y ya no lee el crudo. Las reglas viven en `hechos/grupos/cumplimiento.ts` y `riesgo-judicial.ts`. Las
  listas bloquean por TODAS las listas del proveedor (D7, 2026-11-18). **Una fuente caída no desbloquea ni
  bloquea a nadie**: el control lee el parcial (lo que dicen las fuentes que contestaron), igual que con las
  filas que llegaban antes. Un hallazgo con la evidencia en una fuente que contestó sale igual (bloquea si es
  de los que bloquean); uno cuya única evidencia está en la fuente caída no sale, y la persona no queda
  «limpia»: demandas, denuncias, listas de control, lista negra, base interna e identidad son obligatorias, así
  que la consulta queda incompleta y el modelo no corre. `impedimentoCargosPublicos`, `sercop` y
  `antecedentesPenales` dicen «no hay» con `faltante` (FUENTES): sólo un `error` o `deshabilitado` las deja sin
  dato. Si el control necesita un hecho que no se emitió, corta con un error: no lo lee como «no hay». El
  hallazgo sale sin `derivaDe`: lo guarda el análisis y lo lee el modelo.
- El crudo de Proveedor_Info_1 se guarda desde la 090 en el depósito privado
  `crudo-proveedor-info-1` de Storage (gzip, ~8 KB), con la ruta en
  `client_profiles.crudo_ruta` (null = no se guardó). Lo escribe sólo
  `_shared/crudo-proveedor-info-1.ts`, desde las tres puertas que guardan perfiles.
  A Storage con supabase-js se suben bytes, no un `Blob`: con un `Blob`
  ignora `contentType` y el depósito lo rechaza (así no se guardó ningún
  crudo hasta el 2026-10-04).
  Lo que leyó el modelo queda en `analysis_results.mensaje_al_modelo`.
- **El crudo de Equifax migrado de AWS vive en Storage** (148, 2026-11-06; medida TEMPORAL del negocio,
  sólo para esas consultas): depósito privado `crudo-equifax-migrado`, gzip,
  `aws/<id_consulta_equifax>.json.gz` (el `response_json` tal cual) y `aws/respaldo/lote-NNNNNN.jsonl.gz`
  (el resto de cada fila de AWS). La fila guarda la ruta en `consultas_equifax.crudo_ruta` y su
  `respuesta_cruda` queda en null (hay un check: nunca sin crudo en ningún lado; el disparador sólo deja
  pasar el paso «de la fila a Storage»). Las consultas que pagamos nosotros siguen con el crudo en la fila.
  - **Quien necesite el crudo de una consulta lo lee con `leerCrudoDeLaConsulta(db, fila)`**
    (`_shared/crudo-equifax-migrado.ts`), nunca `fila.respuesta_cruda` a secas; lo mismo los guiones.
    `guardarTablasDeLaConsulta` y `ordenarConsultaGuardada` ya lo hacen.
  - Lo escribe sólo `scripts/subir-equifax-migrado-a-storage.mjs` (fases `--seco`, subir, `--verificar`,
    `--enlazar`, `--vaciar --confirmo`). Una migración nueva de AWS (`migrar-equifax-aws.mjs`) vuelve a
    meter el crudo en la fila: después se corre ese guion de nuevo.
  - `suprimir_titular()` devuelve `crudos_equifax` y `derechos-del-titular.mjs` los borra. Un JSON de AWS
    sin fila en la base se encuentra por cédula sólo en el índice `aws/indice/por-cedula.json.gz`
    (fase `--indice` de `subir-equifax-migrado-a-storage.mjs`; 19.819 consultas de 18.080 personas,
    281 KB): la supresión todavía no lo lee. Se rearma después de subir lotes nuevos.
  - Vaciar la fila no devuelve espacio al sistema operativo: Postgres lo reutiliza, y `pg_database_size` baja
    sólo con un `VACUUM FULL` (que bloquea la tabla). Medido el 2026-11-06: tras vaciar las 3.542 la base
    estaba en 534 MB (508 antes: la subida de 20.616 objetos sumó metadatos en `storage.objects`) y bajó a 478 MB con
    `vacuum full consultas_equifax` (58,4 a 5,3 MB). Va por `db query` sin transacción, con `SUPABASE_YES=1`.
  - La 149 limpia a diario `cron.job_run_details` (más de 7 días): con dos tareas por minuto crecía 1,6 MB al día
    y llegó a 82 MB sin que nadie lo mirara. Una agenda nueva que corra seguido suma a esa cuenta.

**IESS, ingresos y fuentes de ingreso**
- El corte del IESS es `corte_iess_vigente()` (083): el mes más reciente
  con ≥20 clientes en 90 días. Quien trae un mes posterior usa el suyo.
  Su condición sobre el perfil se repite en el índice parcial
  `client_profiles_corte_iess` (121): sin él abría el perfil entero de cada
  consulta de 90 días, 3,5 s antes de cada consulta. Si cambia la
  condición, cambia el índice.
- Empleo actual e ingresos leen el mismo registro: el empleo cae a los
  aportes cuando el mecanizado no trae nada. Y miden la vigencia con el mismo
  corte (estructura-v19): un mecanizado anterior a `corteIessUsado` no es empleo
  actual, aunque tenga menos de tres meses (20 personas con cargo o empleo
  vigente habían dejado de aportar).
- Meses que Proveedor_Info_1 no publicó para nadie (2018-02, 2019-09..11,
  2020-01..03, 05, 06, 08, 11) no cortan la continuidad. La antigüedad
  sale de `fecIng`, no del primer aporte (`continuidadLaboral`).
- Aportar por cuenta propia cuenta como trabajo sólo en meses con RUC
  activo; el RISE siempre. La regla es `reglaDeTrabajo()`
  (`fuentes-ingreso.ts`) y la usan la continuidad y, desde estructura-v14,
  la antigüedad en el empleo actual: antes contaba cualquier afiliación y
  salía más larga que la continuidad en 35 personas.
- "Es su propio patrono": sólo `_shared/patrono.ts` (RUC = cédula +
  001/002/003; el nombre sólo sin RUC). El dueño en su propia nómina no
  lo hace empleador.
- Un RUC dado de baja por depuración del SRI es neutro, sea cual sea la
  actividad (negocio, 2026-11-04): `rucDepuradoPorElSri()` (`ruc.ts`,
  estructura-v18; la v17 exigía la actividad en relación de dependencia y
  alcanzaba a 17 de las 169 depuradas). El motivo viene sólo en
  `observ_solicitud_suspension`. Una regla sobre un dato que el perfil no guarda
  no se resuelve con el marco: lleva estructura y recálculo.
- "RUC activo": sólo `_shared/ruc.ts` (cuenta el cese temporal, exige un
  establecimiento abierto). Proveedor_Info_1 manda el estado "ABIERTO" o "ABI":
  `establecimientoAbierto()` es la única comparación (estructura-v13).
  Inactivo sólo con una fecha que lo respalde (negocio, 2026-10-29,
  estructura-v15): sin fecha de inscripción es un RUC; un establecimiento que
  reabrió después de su último cierre está abierto aunque el estado diga
  cerrado, y uno sin estado, salvo una fecha de cierre. Un «ABIERTO» sin la
  fecha de reapertura sigue abierto, y un «CERRADO» sin fechas, cerrado.
- **El historial de empleos y los préstamos del IESS/BIESS se leen de todas sus
  fuentes** (estructura-v16): el salario más alto y los empleadores registrados, de
  `trabajoHistoricos`, el mecanizado y los aportes; el cargo vigente, del empleo
  actual; los datos del empleador, de `trabajoHistoricos` sólo si es el de un empleo
  actual (RUC); los préstamos, de la base interna y de `creditoQuirografario` /
  `creditoHipotecario`, sin contar dos veces una operación. Un campo de un perfil que
  sale de una sola fuente se mide contra las demás antes de dárselo al modelo.
- Segmento ≠ perfil laboral (`_shared/perfil-laboral.ts`, columna
  `client_profiles.perfil_laboral`, fuera de `standard_profile`).
- No se especula sobre el ingreso: un ingreso mayor sólo con
  `indiciosDeIngresoMayor()`. Nunca se muestra "cómo puede fallar".
- ISSFAC/ISSPOL listan familiares: militar o policía es sólo el titular
  (`_shared/fuerzas-armadas-policia.ts`).
- Parámetros anuales en `fuentes-ingreso.ts`: `SBU_POR_ANIO` y
  `FRACCION_BASICA_RENTA`. Un año sin renta no da indicio; al agregarlo,
  correr `calcular-columnas-del-perfil.mjs`.
- **Predictor de ingresos** (`docs/especificacion-predictor-de-ingresos.md`):
  una variable de entrenamiento sale de la misma función que la sirve, o se
  mide su paridad antes de usarla. La actividad y la antigüedad declaradas de
  AWS coincidían con el SRI en el 58% y el 19%; no se usaron
  (`docs/lecciones.md`).

**Buró, Aval y Función Judicial** (Equifax, en `docs/equifax.md`)
- **La cuota de Equifax es una anualidad del saldo al 9,0% con los meses que quedan, y es la verdad de la cuota** (negocio,
  2026-11-27). El hipotecario del BIESS sin buró la reproduce (`cuotaHipotecariaComoEquifax()`): el saldo de la fuente de préstamos
  es de UN corte (`fechaCorte`) y se lleva a hoy con el plan del contrato; sin tomarle la edad, daba 77%, y con ella, 97% (estructura-v33).
  **La de un crédito del BIESS que no es de vivienda es al 11,0%** y Equifax cuenta los meses del calendario: la fecha de fin de Proveedor_Info_1 cae en el día de la
  concesión, no a fin de mes, y contada en días redondeados la regla daba ±10% en el 91%, y en meses de calendario, 99%. Equifax informa con un corte de uno o dos meses
  atrás (dos, en el 71%): sin ese rezago, 90%. **La `fechaCorte` de la fuente de préstamos del quirografario está un año atrás de su saldo** (2025-02-01 contra el
  cierre de febrero de 2026; el del hipotecario sí coincide): `CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES`, con el detector `corte-de-la-fuente-de-prestamos-distinto`.
- Buró de Proveedor_Info_1: `riesgo` T/G/C separa lo propio de lo garantizado;
  el atraso puede estar en `noDevengaInteres`; los tramos
  `saldo0_1..mas_36` son dólares vencidos si `mora` y `saldomora` vienen en cero, y proporciones que suman 1 si no; "AL" es al día; no trae días de mora
  ni cuota (la cuota sólo en cooperativas).
- Aval mezcla filas de totales (`"-"`, `"TOTAL"`,
  `sistemaCrediticio: "TOTAL"`): buscarlas antes de sumar un segmento.
- El ambiente de prueba de Aval contesta por otra persona:
  `consultas_aval.ambiente = 'prueba'` (derivado del host, default
  `prueba`) no sirve para calificar a nadie.
- Aval tarda ~0,9 s por consulta contra ~41 s de Proveedor_Info_1: las cuentas de
  capacidad de Proveedor_Info_1 no aplican.
- Aval: las consultas de NOVACREDIT en su lista son nuestro propio tráfico;
  `consultas12m` y `entidadesDistintas12m` se cuentan sin esa entidad.
- Denuncias: decide el papel de la persona y sólo cuenta con su cédula
  (`_shared/denuncias.ts`). Delitos de seguridad: lista única en
  `_shared/delitos-seguridad.ts`.
- Demandas por categoría (`_shared/demandas.ts`): normalizar tildes
  rotas, espacios y artículos; archivo o trámite no penaliza; si el tipo
  no dice el tema, decide quién demanda (institución financiera = cobro).
  **`quienDemanda()` no lee como persona natural a una entidad** (estructura-v32, 2026-11-24): marcas
  de palabra completa («FONDO», «COMITE», «AGENCIA», «COOP.», la S.A. o la C.A. pegada, el banco
  pegado a otra palabra...), nunca una contenida en un apellido («Fondón», «Banquero», «Cooper»).
  «Representante legal de» y «procurador judicial de» NO son marca: lo es el nombre de a quien
  representan. Una marca nueva lleva su caso medido y su prueba (`demandas-quien-demanda.test.ts`), y
  se mide sobre todos los demandantes de la cartera antes de entrar: en el primer intento «representante
  legal de» convertía en empresa a la madre de un menor.
- **Una demanda cuenta sólo si el demandado no es otra persona** (D2, estructura-v24):
  la fuente las busca por el nombre. `atribuirDemandas()` (`demandas.ts`, con el cotejo de
  v20) saca de las cuentas a las de «otra persona» y a las de apellidos en otro orden (el negocio,
  2026-11-19); sin demandado o sin nombre cuentan y se avisan (`numeroDemandasSinCotejo`),
  nunca como «no es de ella». Los avisos (`numeroDemandasDeOtroDemandado` y `...SinCotejo`, en los dos grupos
  judiciales) no llegan al modelo. Detector: `demanda-de-cobro-o-civil-de-otro-demandado`.
- Palabras clave como palabras completas (MORAL contiene MORA); los
  plurales se agregan a mano, sin S opcional.

**El modelo**
- El modelo lee SOLO el perfil del modelo (`armarPerfilDelModelo()` /
  `mensajeParaElModelo()`). Todo camino nuevo pasa por ahí; cambiar lo
  que arma es versión nueva del marco con su fila en
  `scoring_rules_versions`. De `fuentesIngreso.detalle` va sólo un
  resumen; la renta nunca.
- **El perfil del modelo no lleva identificadores y sí los atributos de la
  persona** (E27, cerrado el 2026-10-20; el detalle está en `auditoria/` y en
  `docs/cumplimiento/ficha-del-modelo.md`, fuera de git).
  - marco-v29 saca la cédula, el nombre y los empleadores (cada empleo llega
    con su tipo). Las listas viven en `perfil-del-modelo.ts`:
    `IDENTIFICADORES_QUE_NO_LLEGAN` (fijos) y `ATRIBUTOS_PROTEGIDOS` (sexo,
    estado civil, origen, familia, edad: `true` = llega). **El negocio decidió
    el 2026-10-20 que llegan** (bloque B): son parte del análisis cualitativo
    y no tienen conflicto legal. El marco los lee como contexto y dice que no
    pesan en el score (grupo 12, desde v11); cambiar eso, o pasar uno a
    `false`, es versión nueva del marco.
  - Desde marco-v30 cada empleo y cada aporte dicen de quién son
    (`esSuPropioPatrono`, `posibleNegocioFamiliar`), calculados con el nombre
    antes de borrarlo con `relacionConEmpleador()` (`patrono.ts`, la misma
    que usa `process.ts`). El modelo no infiere parentescos de nombres: dejó
    de hacerlo solo en v8, por eso se calcula en el código desde v17.
  - Lo que el perfil guarda sólo para el predictor de ingresos no llega
    (`CAMPOS_DEL_PREDICTOR_QUE_NO_LLEGAN`, dentro de `RUTAS_QUE_NO_LLEGAN`).
    El obligado a llevar contabilidad (estructura-v15) ya le llega
    interpretado en `fuentesIngreso` (decisión del negocio del 2026-10-29).
  - **El nombre de un campo es parte de lo que escribe el modelo**: con
    `temasNoConsultados` escribía «no se consultaron» y «nadie miró» de lo que
    se intentó y falló (c-79e1ac23). Se dice «no se pudo obtener información, por
    lo tanto no tenemos los sustentos suficientes», nunca como «la fuente dice que
    no hay» (marco-v32).
  - **A1 es la única de la escala sin atraso**: A2 y A3 casi nunca traen monto
    (2 de 425 operaciones y 0 de 222), así que `deudaEnAtraso` en 0 no los
    desmiente. La calificación no se traduce a días: en el comercial no sale
    sólo de ellos, y el buró de Proveedor_Info_1 no dice el tipo de crédito.
  - **El retail es de su corte** (`fechaCorteRetail`, julio de 2025 en las 490
    personas con retail): ni deuda de hoy ni prueba de que no haya una posterior.
    Sin filas el corte llega `null`, y la advertencia vale igual.
  - Un número de 10 dígitos o más en cualquier texto se tapa: el filtro por
    nombre de campo no ve una cédula escrita en el cargo. Y todo número
    llega entero (v29, decisión del negocio): el modelo copia los números
    tal cual y en crédito los centavos no deciden nada.
  - Los documentos afirman sólo lo medido: sin cédula, nombre ni
    empleadores, y con los atributos de la persona. Antes de v29 siete
    documentos afirmaban una minimización que no existía.
  - Una afirmación sobre lo que lee el modelo se mide en
    `analysis_results.mensaje_al_modelo`, no en el código: lo mide
    `auditar-seguridad.mjs` (el último mensaje) y, sin llamar al modelo,
    `scripts/validar-perfil-del-modelo.mjs` (regla 13, todos los perfiles).
- Escribe Sonnet 5.5 desde marco-v28 (sin cascada con Haiku desde v24).
  El mismo perfil analizado dos veces mueve el score ~40 puntos y cambia 1
  de cada 13 recomendaciones: una diferencia menor que eso no se atribuye
  a un cambio. La respuesta la garantiza un esquema JSON.
- Para analizar muchos clientes: `scripts/analizar-en-lote.mjs` (API de
  lotes, mitad de precio, marco cacheado, `llm_llamadas.tarifa = lote`).
- Lo caro es el razonamiento, no el marco. `max_tokens` es también techo
  de tiempo: Supabase corta a 150 s y Sonnet escribe ~85-90 tokens/s.
  Sin caché del marco (nunca se leyó). Comparar configuraciones:
  `scripts/comparar-razonamiento.mjs`.

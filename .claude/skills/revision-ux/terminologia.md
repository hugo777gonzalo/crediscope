# Terminología de CrediScope

Qué se dice en pantalla, qué ya no se dice y por qué. La fuente de las decisiones
es el negocio (CLAUDE.md, «Cómo se escribe»); acá está lo que hay que tener a mano
al revisar una pantalla. Las reglas que se pueden comprobar con una máquina viven
en `scripts/revisar-textos.mjs` (`--glosario` las lista).

**Regla de oro**: un nombre que eligió el negocio no se cambia por gusto. Un nombre
que no existe todavía, o dos nombres para lo mismo, se resuelven proponiendo 2-3
opciones a la persona dueña del producto, no eligiendo.

## 1. Cómo se escribe

| Tema | Regla | Por qué |
|---|---|---|
| Idioma | Castellano de Ecuador (cédula, IESS, SRI, RUC). Sólo `score` y `colateral` en inglés. | Pedido del negocio, muchas veces: se hizo una ronda entera de renombres (marco-v8). |
| Persona a la que se le habla | Voseo: «ingresá», «podés», «pedísela». Ni «tú» ni «usted». | Está en CLAUDE.md. Hoy sólo hay 5 textos con imperativo: el resto va en tercera persona, lo que ya es neutro. |
| Puntos suspensivos | Tres puntos: `Cargando...` | 67 textos ya lo hacen. El carácter `…` mezcla. |
| Plurales | `plural(n, "persona")` de `formatos.js`. Nunca `persona(s)`. | El «(s)» es no decidir; salía «1 análisis corridos». |
| Mayúsculas | **Nombres comerciales** en Title Case (lista abajo). Todo lo demás, como una oración: sólo la primera palabra. | El negocio capitaliza sus nombres («Información IESS»). El resto no es un nombre. |
| Tildes | Interrogativos con tilde: «Ver **cómo** quedó ese día». | Faltaba y se leía como un error de descuido en la pantalla central. |
| Textos técnicos | Nunca en la tarjeta principal: versiones (`marco-v28`), códigos (`expediente.vista`), identificadores (`canal_aviso`), JSON del proveedor. Van en `title`, en «Detalle técnico» plegado, o no van. | Pedido del negocio sobre la pestaña Fuentes de ingreso (2026-09-26): «los datos de versión no van en la tarjeta principal». |
| Desarrollo en pantalla | Una pantalla no cuenta qué falta construir («eso llega con la solicitud como entidad», «decisión pendiente, porque toca permisos»). Dice **qué** no hay y **qué** hacer. | El analista lee un hecho sobre su caso, no el plan del equipo. Eso va a `docs/pendientes.md`. |

Excepción a «no se explican conceptos»: **Modelo de riesgo** explica cada paso y cada regla (qué mide, qué regula, qué pasa al
moverla), porque la usa quien configura el modelo (negocio, 2026-12-24).

### Nombres comerciales (Title Case, tal cual)

Evaluación Crediticia · Perfil de la Persona · Análisis con IA · Fuentes de Ingreso ·
Monitoreo · Información IESS · Documentos de Confirmación de Ingresos · Condiciones de
la Segmentación · Ingreso Mínimo SBU · Establecimientos Activos (SRI) · Consultas por
lote · Score · Dependiente con Ingresos Adicionales (el tipo de persona `dependiente_con_ingreso_extra` de la
escalera del ingreso; negocio, 2026-12-01) · Ingreso Estimado Máximo (el tope final que ve el analista: el mayor
ingreso que dan los peldaños de la escalera; negocio, 2026-12-01).

El resto de pantallas, pestañas y botones, en oración: «Personas por segmento»,
«Lotes consultados», «Costo por consulta», «Reglas de clasificación».

## 2. Lo que se retiró (antes → ahora)

| Antes | Ahora | Quién y cuándo |
|---|---|---|
| piso / piso de ingreso | **ingreso reportado al IESS**; y **Ingreso Mínimo SBU** si el monto es el SBU del año o está a ±5% (`esIngresoMinimoSbu()`) | Negocio, 2026-09-25: «en Ecuador no se usa el término piso». Tampoco para una tarifa («poner piso a la tarifa» → «fijar el mínimo»). |
| asalariado | **dependiente** (relación de dependencia) | Negocio, 2026-09-25 |
| Comportamiento Interno (Fuente Externa) | **Comportamiento Interno** | Negocio, 2026-11-09 (p3 de la revisión del análisis): la sección reporta una sola operación de la institución, como historia de pago, y nada de ella se suma. |
| Confirmada / Provisional / Indeterminada | **Confirmado por un tercero / Por confirmar / Sin determinar** | Negocio, 2026-09-26. Quedaban «provisionales e indeterminados» en el Panorama y en las Reglas. |
| Reportada por un tercero | Empleador privado · público · diplomático · externo (SÓLO organismos internacionales) · Otros empleadores (doméstico, agrícola, código no reconocido) | Negocio, 2026-09-26 |
| Autodeclarada | Empresa propia (patrono o RUC activo) · Afiliación voluntaria (sin negocio registrado) | Idem |
| Indirecta | Sin monto: consta que existe | Idem |
| Señales de escala | **Tamaño del negocio**: Empleados, Nómina, Establecimientos Activos (SRI), Contabilidad | Idem |
| Nómina que paga | Nómina (sin contar a la propia persona) | Idem |
| Establecimientos registrados | Establecimientos Activos (SRI): sólo abiertos; 0 si el RUC no está activo | Idem |
| Otras fuentes · sin monto | Negocio propio (SRI) | Idem |
| Corte del IESS usado | **Información IESS**, con el mes en palabras: «Ago 2026» (no `2026-08`) | Idem. El corte *del sistema* (parámetro) se sigue llamando «corte vigente». |
| Fuera del último corte | Sin información actual en el IESS | Idem |
| Por qué este segmento | Condiciones de la Segmentación | Idem |
| Qué pedir para confirmar | Documentos de Confirmación de Ingresos | Idem |
| Es su propio empleador | Es su propio patrono | Idem |
| Cómo puede fallar | (se sacó) | Idem: era una generalidad |
| «Fuente de ingreso» como columna o sello que muestra *Independiente / Dependiente privado…* | **Segmento** | 2026-10-10. El negocio había dejado «Segmento» (rechazó «De qué vive»); Solicitudes y Expediente lo llamaban de otro modo en la misma pantalla. |
| Retroalimentación | **Laboratorio** (y «Prueba retrospectiva») | El Laboratorio la reemplazó el 2026-10-03. Quedó en Costos (`consumoLlm.js`) y en un título de la barra. |
| backtest / backtesting | **Prueba retrospectiva** | Anglicismo; así se llama en el Laboratorio. |
| default | **impago** (definición de impago, impago por mes) | Anglicismo; el impago es un parámetro (110). |
| Calibración del criterio (en Costos) | Laboratorio y vigía del servicio | La clave `calibracion` de la vista agrupa TODO lo que no es un análisis de cliente; el rótulo decía otra cosa. |
| LLM | «el modelo», «Análisis con IA» | Sigla de proveedor. |
| Ingesta | consulta a la fuente de datos | Anglicismo. |
| mouse | cursor / puntero | Anglicismo. |
| Puntaje (y «score» suelto) | **Score**, en pantalla, en lo que se exporta y en los documentos. La columna `puntaje` de la plantilla que llenan las instituciones se queda: es un contrato de datos | Negocio, 2026-10-12: «unifiquemos todo a Score». 55 textos |
| Lotes corridos | **Lotes consultados** | Negocio, 2026-10-12 |
| Reportes · Inteligencia de Negocios | **Monitoreo › Panorama** (la ruta sigue siendo `/reportes`) | Negocio, 2026-10-12: «Reportes pasa a Monitoreo». Sacó el choque con «Laboratorio de Inteligencia de Negocio». «Panorama» lo puso quien lo hizo, como Costos y Fuentes de Ingreso |
| Historial por cédula | Se retiró: **la búsqueda abre el Expediente** | Negocio, 2026-10-12. Lo guardado de cada consulta se abre desde la línea de tiempo del Expediente (`/historial` redirige al Inicio) |
| Aval (en el menú) | **Buró**: lleva al buró de la institución, Equifax o Aval (uno solo por IFI) | Negocio, 2026-10-16: el selector de Configuración se llama «Buró»; el menú usa el mismo nombre. La pestaña de la persona dice el nombre del buró (Equifax o Aval) |
| Análisis con IA (en el menú y en las pestañas de la persona) | **Expediente**, en «Solicitudes» y como primera pestaña | Negocio, 2026-12-26: el análisis ya se lee en el Expediente y las dos entradas abrían la misma pantalla. El nombre «Análisis con IA» sigue para el análisis en sí |
| «Garantías» (personas que respaldan la deuda de otra) | **Deuda como codeudor o garante** | Negocio, 2026-10-13: en Ecuador «garantía» es el colateral (auto, casa, pagaré) |
| Explorador de Fuentes | **Explorador de la fuente de datos** | Negocio, 2026-10-12 (respondió «fuentes»: se leyó como aceptar la recomendación; confirmar) |
| «Cliente» para cualquier persona consultada | **Persona**; «cliente» sólo con un crédito (Cliente activo, Cliente inactivo) | Negocio, 2026-10-12, con el árbol de la persona: `docs/modelo-de-la-persona.md`. Clientes por segmento → **Personas por segmento** |
| Lo que dice el modelo (Solicitud) · Qué dijo el modelo (Expediente) | **Recomendación** | Negocio, 2026-12-25. Desde marco-v37 la salida la dan las reglas; la IA sólo puede moverla. |
| (las sugerencias de la IA iban sin título debajo de «Requisitos») | **Se recomienda Revisión Manual** | Negocio, 2026-12-25. Sólo cuando hay requisitos arriba: sin título se leían como obligatorias. |
| (Capacidad de pago no aclaraba un ingreso que sale de lo que la persona ya paga) | **Ingreso sin verificar** | Negocio, 2026-12-25. Igual que en el Análisis. |
| (la recomendación no decía qué regla dio la salida) | **Por qué: …**, con los 25 textos de `TEXTO_DEL_MOTIVO` (`textos-de-la-salida.ts`) | Negocio, 2026-12-25: aprobó 23 como están. Los dos de los atrasos, 2026-12-30: «Con atraso **histórico** y hoy está regularizado.» (sin el monto: sin Equifax sólo consta la letra) y «Hoy tiene un atraso, por un monto **menor**.», no «chico». Cambiar uno necesita su sí. |
| (la tarjeta Estabilidad y trayectoria mostraba un promedio de 6 meses de hace años) | **Trabajó hasta Dic 2023** | Negocio, 2026-12-30. Sólo cuando no hay aportes en los últimos 12 meses y se sabe hasta cuándo trabajó; si no se sabe, un guion. |

Se conservan, con el aviso «(retirado)», los nombres de procesos que tienen historial
en Costos (`analizar-feedback`, `proponer-ajustes`, `correr-backtest`).

### Decididos el 2026-12-29: las etapas 1 y 2, aplicadas, y la 3, construida

Las definiciones de estado, Recomendación, Respuesta y Seguimiento están en `docs/definiciones-estados-y-respuestas.md`
(secciones 1 y 3) y se aplican por etapas (sección 6). El control corta con los nombres viejos que no tienen otro uso.

| Antes | Ahora | Dónde |
|---|---|---|
| Sin decidir · Evaluada | **Por decidir** | Expediente, Nueva solicitud, Cronología |
| En evaluación (una solicitud) | **Ingresada** si el análisis no empezó; **En análisis** si ya corre | Idem |
| Estado de la persona: Prospecto · En proceso · Preaprobado · Aprobado · No aprobado | **Estado de calificación: Sin analizar · En análisis · Analizado · Calificado**; Calificado va siempre con la respuesta («Calificado · Negada») | Expediente, Solicitud |
| (crear una solicitud era analizarla) | **Guardar sin analizar** · **Empezar el análisis** · **Ingresadas sin analizar** | Nueva solicitud, Solicitud |
| Aprobado · Rechazado (lo que contesta la institución) | **Aprobada · Negada** | Expediente, Solicitud, Cronología. Las claves `aprobado` y `rechazado` no cambian |
| Recomendación del modelo | **Recomendación** | Solicitud y sus pasos, modalidad Básico, Laboratorio |
| Aprobación · Revisión · Observación · Negación (análisis viejos) · dictamen | **Aprobar · Revisar · Observar · Negar** · recomendación | Análisis guardado |
| Estado (de una política de crédito) | **Cómo quedó** | Requisitos |
| Estado · Resultado (en la bandeja) | **En qué está** · **Recomendación** | Bandeja de solicitudes. «Estado del análisis» salió con la bandeja por persona |
| Solicitudes › Bandeja, con una fila por persona | **Bandeja de solicitudes** (una fila por solicitud) y **Personas** | Menú y pantallas (negocio, 2026-12-29) |
| Solicitudes › Expediente | **Personas › Expediente** | Menú: el Expediente es de la persona (negocio, 2026-12-29) |
| Estado (del ingreso) | **Respaldo del ingreso** | Personas por segmento |
| Información de Solicitudes | **Información de los Análisis**; el archivo, `CrediScope_Analisis_...` | Descargas |
| Lo que decidió la institución | **Cómo terminó la solicitud** | Laboratorio: tiene una respuesta y tres estados |
| Negado por bloqueo · Buenos rechazados | **Negar, por un control** · **Buenos negados** | Laboratorio |

La etapa 3 (se publica después de la migración 169 y de sus funciones):

| Antes | Ahora | Dónde |
|---|---|---|
| Decisión de la institución · Anotar la decisión | **Respuesta de la institución · Responder** | Expediente, Solicitud, Cronología |
| (sólo la API la aceptaba, y se guardaba como Aprobada) | **Aprobada con condiciones**, con cada una | Idem |
| Cambiar la decisión | **Reabrir**, con motivo | Idem |
| Desistió, como una decisión más | **Seguimiento: En decisión · Acepta · No acepta condiciones · Desiste · Nueva solicitud** | Idem. Sin la palabra «persona» ni «cliente»: se sobreentiende (negocio) |
| (no se avisaba) | **Esta persona ya tiene otra solicitud** | Nueva solicitud, Solicitud; en el Expediente, el selector con la recomendación de cada una |
| (7 días escritos en la pantalla) | **Vigencia de una calificación** | Configuración › Parámetros de la institución |

**Los de las etapas que faltan siguen en pantalla**: no cambiarlos de a uno. Un texto nuevo no usa los que se van:
Aprobación Directa (→ Aprobar Directo) y Aprobado con Requisitos (→ Aprobar con Requisitos).

### Decididos el 2026-10-18 y aplicados ese día (#52)

El control corta con «Perfil del Cliente» en un texto de pantalla; en un comentario del
código no molesta.

| Hoy | Decidido | Quién y cuándo |
|---|---|---|
| Solicitante (segundo estado de la persona; sólo está en los documentos) | **En proceso**, hasta el 2026-12-29 | Negocio, 2026-10-18. Se habían propuesto En evaluación, En trámite, Postulante y Aspirante. `en_proceso` ya es un estado de la *evaluación* en la API: no se usa el mismo código para los dos |
| (no existía: el que fue rechazado o desistió no tenía estado) | **No aprobado**, hasta el 2026-12-29 | Negocio, 2026-10-18 |
| Perfil del Cliente | **Perfil de la Persona** (menú, exportaciones, la hoja del Excel de lotes y unos 25 textos) | Negocio, 2026-10-18. Renombrado ese día (24 textos); el control corta con el nombre viejo |
| (la decisión Aprobado / Rechazado no se puede marcar) | La marca **el analista en la solicitud**: Aprobado, Rechazado o Desistió, con motivo | Negocio, 2026-10-18; construido ese día (134) |
| Operaciones propias en buró de crédito | **Líneas de deuda propias en buró de crédito** | Negocio, 2026-10-31. Proveedor_Info_1 agrupa por entidad, tipo y calificación: cuenta filas, no operaciones. El control corta con el nombre viejo |
| Empleos registrados en total · Empleos en el historial | **Empleadores registrados en el IESS** | Negocio, 2026-10-31. Desde estructura-v16 cuenta empleadores distintos. El control corta con los nombres viejos |
| Corte del retail · Saldo de préstamos IESS/BIESS (provisorios) | Se quedan así | Negocio, 2026-10-31 |
| Sueldo más alto registrado | **Salario más alto registrado** | Negocio, 2026-10-31. El mismo dato se llamaba distinto en Fuentes de Ingreso y en el Perfil de la Persona. El control corta con el nombre viejo |

## 3. Un concepto, un nombre

| Concepto | Nombre | Se evita | Nota |
|---|---|---|---|
| Lo que dice cómo se llama a la API | **especificación de la API** (`api/openapi.yaml`); en el código y los documentos técnicos, «el contrato de la API» | «contrato» a secas en una pantalla o con el negocio | El **contrato** a secas es el comercial entre CrediScope y la institución (la IFI declara que tiene la autorización de cada persona). La especificación técnica no es ese contrato: el negocio los confundió el 2026-10-19 al leer un informe. |
| El número de 1 a 999 | **Score** («Score promedio»; en una frase, «el score») | «Puntaje» | Decidido el 2026-10-12. El score de **Aval** es otro: «Score de Aval» o, dentro de su pantalla, «el score». El de **Equifax**, «Score de Equifax» siempre, también dentro de su pantalla, y sin el medidor del Score de CrediScope (negocio, 2026-10-13: nunca se mezclan). |
| Lo que se recomienda, desde marco-v37 | Las seis **salidas**: **Aprobación Directa · Aprobar · Cambio de Condiciones · Aprobado con Requisitos · Revisar · Negar** (`NOMBRE_DE_LA_SALIDA`, `textos-de-la-salida.ts`) | «Condicionado» (es la clave interna; el control corta), «Rechazar» | Negocio, 2026-11-11 y 2026-11-18. La calculan las reglas de la institución y la IA la mueve sólo dentro de su margen. Van con su nombre, no en sustantivo |
| La recomendación de tres valores | **Aprobar / Revisar / Negar** en Monitoreo, la línea de tiempo del Expediente y los análisis anteriores a marco-v37. **Observar** se retiró en marco-v27 y sólo queda en análisis viejos | usarla donde ya está la salida | Negocio, 2026-12-22 (V14). Desde el 2026-12-29 también la tarjeta grande de un análisis viejo, que decía Aprobación / Revisión / Negación (negocio, 2026-10-12): lo mismo no se nombra de dos formas |
| Lo que acompaña a la salida | **Requisitos** · «Entra con: $X a N meses» (la oferta) · «Medido con el crédito de referencia» o «Crédito pedido» · «Las reglas daban X → el análisis lo cambió» (sólo si el movimiento valió) | mostrar un movimiento descartado | marco-v37 (`DetalleDeLaSalida.jsx`) |
| Los requisitos y las políticas, en su pestaña | **Requisitos** («Recibido» / «Sin recibir») · **Políticas de crédito**, con **Cumple · Para revisar · No cumple · Sin medir** | «Validado», «Verificado» para un requisito (nadie revisó el documento acá) | Propuestos el 2026-12-26: el negocio aprobó la pantalla, falta que confirme los nombres |
| El riesgo según las reglas | **Bajo · Con observaciones · Deteriorado · Mal comportamiento** | los niveles del modelo («moderado», «muy alto»), que quedan sólo en análisis viejos | Negocio, 2026-12-24 |
| La capacidad, dentro del análisis | **Alcanza · Alcanza justo · Con la carga extendida · Con otro monto o plazo · No alcanza · Sin medir** | | Negocio, 2026-12-24. En Capacidad de pago y en la Solicitud el mismo veredicto se dice de otra manera: sección 5 |
| Con qué se prueba el ingreso, dentro del análisis | **Verificado · Sin verificar · Sin evidencia** | «inferido» | Negocio, 2026-12-24 |
| El historial de crédito, dentro del análisis | **Probado · Corto · Sin historial** | «excelente», «malo» (del modelo, en análisis viejos) | Negocio, 2026-12-24 |
| Lo que contesta la institución en una solicitud | **Aprobada / Negada**, en femenino: es de la solicitud | «Rechazado»; confundirlo con la recomendación (Aprobar / Negar, en verbo) | CrediScope aconseja; la institución decide, y lo marca el analista en la solicitud (negocio, 2026-10-18). Son dos columnas, no una (`docs/modelo-de-la-persona.md`, sección 4). La Solicitud muestra por separado lo que dice el modelo y lo que dicen los números (capacidad de pago): no se combinan en una sola cara (negocio, 2026-10-17). |
| La persona evaluada | **persona**. **Cliente** sólo es quien tiene un crédito (Cliente activo y Cliente inactivo). El nombre de producto es «Perfil de la Persona» | «Titular», «sujeto» (sólo en derechos del titular); «cliente» para quien no tiene crédito | Decidido el 2026-10-12 con el árbol de la persona (`docs/modelo-de-la-persona.md`). El control avisa de cada «cliente» suelto. |
| Los dos datos de la persona | **Estado de calificación**: Sin analizar · En análisis · Analizado · Calificado. **Tipo de persona**: Prospecto · Cliente activo · Cliente inactivo (no se muestra hasta que haya un dato de créditos) | llamar «Estado» a secas a dos estados en una pantalla; Preaprobado y No aprobado | El **estado de calificación** no es el **estado del análisis** (Analizado, Sin analizar, No se completó, La consulta falló, Consulta incompleta, Revisión manual) ni el **estado de la evaluación** de la API (`en_proceso`, `completada`...). |
| Lo que cuelga de la persona | **Solicitudes · Direcciones · Empleos · Referencias · Documentos · Scores · Créditos** | «historial» para una de ellas | Los nombres del árbol del negocio; una pantalla nueva usa éstos. |
| La persona cuya consulta no trajo una fuente obligatoria | **Consulta incompleta**; si reconsultar no lo resuelve, **Revisión manual** (avisos de la última consulta en Personas, junto a «La consulta falló», que es cero fuentes). Un análisis ya hecho sobre una consulta así dice «Consulta incompleta» en la línea de abajo; sobre una parcial, «Consulta parcial» | «Datos incompletos», «Falta información», «Sin analizar» (es trabajo de un analista) | Negocio, 2026-10-31 (decisión 13 de `docs/propuesta-fuentes-obligatorias.md`): es lo que ya decía el mensaje del freno. Hasta la 145 esas personas figuraban «Sin analizar» (750 el 2026-11-04) |
| Qué se consulta | **fuente de datos** (Proveedor_Info_1, Aval) | «proveedor» a secas, «servicio» | «Fuentes de ingreso» ≠ «fuentes de datos»: son dos cosas. Sólo la segunda es una fuente que se consulta. |
| Un conjunto de cédulas consultadas de una vez | **lote** (Consultas por lote) | «corrida» para esto | «Corrida» es una acción que dispara muchas llamadas al modelo (Costos). |
| Los resultados de crédito que sube la institución | **carga** (Laboratorio) | «lote» | Un lote consulta; una carga trae resultados. |
| Congelado de una cartera para analizarla | **corte** (Laboratorio) | | No confundir con el «corte del IESS»: son dos cosas. |
| Dato que la fuente no dio | **No medido** / «—» con su motivo | `0`, vacío, «N/D» | CLAUDE.md: los huecos se dicen. |
| Lo que la persona que pide el crédito dice que recibe por mes | **Ingreso declarado** (con «sin verificar» a la vista) | «ingreso según documento», «ingreso estimado», «ingreso real» | Negocio, 2026-10-17 (capacidad de pago). Es una declaración, no una estimación: no choca con «no se especula sobre el ingreso». Desde capacidad-v8 (2026-12-02) no reemplaza al sueldo reportado: sólo sostiene el cálculo si no hay un ingreso verificado y es coherente con las demás evidencias. |
| Las evidencias de ingreso, de la más fuerte a la más débil | Sección **De dónde sale el ingreso**: **Verificado por un tercero · Verificado con documento · Cota por crédito otorgado · Mínimo certificado · Declarado · Referencia del tipo de persona** | «peldaño» o «escalera» en pantalla; sumar dos de ellas | Negocio, 2026-11-18 (I1). Los nombres de lo que hay dentro de cada una (`NOMBRE_DEL_COMPONENTE` en `textos-de-la-capacidad.ts`) están por confirmar. |
| El mayor ingreso que dan las evidencias, también las no verificadas | **Ingreso Estimado Máximo** | «capacidad máxima», «tope» | Negocio, 2026-12-01 (V18). Es informativo: no sostiene el cálculo. Falta decidir cuándo entra en el rótulo del veredicto. |
| Quien tiene sueldo y además un RUC activo | **Dependiente con Ingresos Adicionales** | «dependiente con ingreso extra» | Negocio, 2026-12-01 (V8). |
| En la pestaña Equifax, lo propio y lo ajeno | **Como titular** / **Lo que respalda de otras personas** (filas que separan la tabla de operaciones); «como codeudor», «como garante» en cada fila ajena | mezclar las dos en una sola cuenta («28 operaciones» al lado de «15») | 2026-10-18, revisión de UX: se nombró con las palabras que ya usaba la pestaña, sin decisión nueva del negocio. «Mora más larga **hoy**» (en la tabla) no es «Atraso más largo» (24 meses, en «Cómo pagó»). |
| El nombre de una institución que manda Equifax | **Como lo manda Equifax**, en mayúsculas y abreviado («BCO DE GUAYAQUIL», «COOP. JARDIN AZUAYO») | pasarlo a oración o a un nombre comercial | Negocio, 2026-10-19: se quedan así. Es lo que el analista ve en el reporte de Equifax, y entre los 92 nombres hay siglas y marcas (BIESS, PYCCA, CNT EP) que una conversión rompería. |
| Si la cuota entra en el ingreso | **Capacidad de pago**: «Le alcanza / Le alcanza, pero justo / Le alcanza con la carga extendida (por confirmar) / No le alcanza / No se puede medir» | «capacidad de endeudamiento», «DTI» | 2026-10-17. El tope es la **carga máxima**: desde capacidad-v10 (2026-12-24) sale del nivel de riesgo de la persona y de la plantilla de la institución; 40% si el nivel no se pudo leer. |

## 4. Formatos

| Qué | Cómo | Ejemplo |
|---|---|---|
| Entero | `entero()` | 2.812 (también los de 4 cifras) |
| Decimal | `decimal(n, dec)` | 37,0 |
| Dólares | `moneda(n, dec)` | $1.784 · $12,14 |
| Porcentaje | `porcentaje()` / `porcentajeDe(parte, total)` | 37% · <1% (nunca «0%» si hay casos) |
| Duración corta | `segundos(ms)` | 37,0 s · 900 ms |
| Duración larga | `duracionLarga(min)` | 6 d 6 h |
| Centavos | `centavos(usd)` | 4,3¢ |
| Fecha | `formatearFecha()` | 15/09/2026 |
| Fecha y hora | `formatearFechaHora()` (24 h, Ecuador) | 15/09/2026 17:26 |
| Mes | `mesAnio()` | Ago 2026 |
| Texto guardado en un perfil | `humanizarTexto()` | arregla «el corte 2026-08» y «$1084» al mostrarlo |

`humanizarTexto` existe porque `fuentes-ingreso.ts` guardó esos textos con formato
de JavaScript dentro de miles de perfiles. Cuando se arme bien en origen (próxima
versión de fuentes) se retira.

## 5. Nombres que quedan por decidir

**Siguen por decidir** (son del negocio; las opciones están en el mismo documento y en
`docs/revision-ux.md`):

- el mismo veredicto de capacidad tiene dos juegos de nombres: «Alcanza justo» en el análisis y «Le alcanza,
  pero justo» en Capacidad de pago y la Solicitud (visto el 2026-12-24);
- «Explorador de la fuente de datos»: confirmar que «fuentes» era aceptar la recomendación.

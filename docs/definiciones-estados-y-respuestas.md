# Definiciones: estados, respuestas y demás conceptos

Análisis del 2026-12-28, pedido por el negocio, con lo que respondió ese día y el 2026-12-29. **Las definiciones
de las secciones 1 a 3 son las del negocio. Se aplican por etapas** (sección 6): **están hechas la 1, los nombres en
pantalla, la 2, el estado de calificación de la persona, la 3, Respuesta y Seguimiento, y la 4, la bandeja de solicitudes y Personas** (2026-12-29). Lo de las demás sigue en la aplicación con los
nombres de `terminologia.md` de la habilidad `revision-ux`. Las secciones 4 y 5 describen cómo estaba antes de la etapa 1.

La regla que fijó el negocio:

> **Un estado dice en qué parte del proceso está algo. Una respuesta dice qué se contestó.**
> Aprobado y Negado son respuestas. Una evaluación cancelada es un estado.

## 1. Las definiciones

### La persona tiene dos datos

Con uno solo, un cliente activo que pide otro crédito no podría figurar a la vez como cliente y en análisis.

| Dato | Valores | Quién lo cambia |
|---|---|---|
| **Tipo de persona** | Prospecto · Cliente activo · Cliente inactivo | El crédito: activo si tiene uno vigente, inactivo si los canceló, y vuelve a activo con uno nuevo. Hoy no hay de dónde tomarlo (sección 2) |
| **Estado de calificación** | Sin analizar · En análisis · Analizado · Calificado | El sistema, hasta Analizado. Calificado se marca solo cuando el analista registra la Respuesta |

**Calificado** quiere decir que un analista humano ya revisó a la persona. No dice si es apta: eso lo dice la
Respuesta de cada solicitud, y por eso se muestran juntas: «Calificado · Negada».

### La solicitud tiene cuatro datos

La Respuesta es de la solicitud, no de la persona: la misma persona puede tener aprobados USD 3.000 y aprobados con
condiciones USD 25.000. Los cuatro se guardan por separado, así un desistimiento no borra una aprobación.

| Dato | Qué contesta | Quién lo pone |
|---|---|---|
| **Estado** | En qué parte del proceso está | El sistema |
| **Recomendación** | Qué aconseja CrediScope | Las reglas de la institución, y la IA dentro de su margen |
| **Respuesta** | Qué contestó la institución | Una persona de la institución, con quién, cuándo y por qué |
| **Seguimiento** | Qué decide quien pidió el crédito | Una persona que usa CrediScope, con quién y cuándo |

**Estado**

| Estado | Qué quiere decir | Detalle |
|---|---|---|
| Ingresada | Entró y su análisis todavía no empezó. Es el estado inicial (negocio, 2026-12-29) | En la cola · Guardada sin analizar |
| En análisis | La evaluación corre o no pudo terminar | Consultando fuentes · Analizando · Incompleta (una fuente obligatoria no contestó) |
| Por decidir | Hay Recomendación y falta la Respuesta | Pendiente del analista · Falta un documento · Reabierta |
| Respondida | La institución contestó: si Aprobada y Negada son respuestas, faltaba el nombre de esta parte del proceso. En pantalla se lee la Respuesta, no la palabra «Respondida» | Informada a la persona · Venció |
| Anulada | No sigue y no hubo Respuesta | Duplicada · Evaluación cancelada |

**Recomendación**

| Valor | Qué quiere decir |
|---|---|
| Aprobar Directo | Cumple todo con holgura |
| Aprobar | Cumple |
| Aprobar con Requisitos | Cumple si trae o confirma algo |
| Cambio de Condiciones | Como se pidió no entra, pero sí con otras condiciones |
| Revisar | Falta criterio humano |
| Negar | No cumple |

**Cambio de Condiciones** engloba todo lo que se puede cambiar: monto, plazo, tasa del crédito, tasa del seguro de
desgravamen (si aplica), tasa del seguro vehicular (si aplica) u otra. CrediScope propone monto y plazo, según la
capacidad de pago; lo demás lo pone el analista.

**Respuesta**

| Valor | Qué quiere decir |
|---|---|
| Aprobada | Como se pidió |
| Aprobada con condiciones | Con otro monto, plazo, tasa, garantía o requisito |
| Negada | No se otorga, con su motivo |

Queda una regla fácil: **Aprobar y Negar se recomiendan; Aprobada y Negada se responden.**

**Seguimiento.** No lleva la palabra «cliente» ni «persona»: se sobreentiende.

| Valor | Qué quiere decir |
|---|---|
| En decisión | Ya tiene la Respuesta y todavía no contesta |
| Acepta | Acepta el crédito como se le aprobó |
| Desiste | No sigue, antes o después de la Respuesta |
| No acepta condiciones | Rechaza las condiciones que se le ofrecieron |
| Nueva solicitud | Pide otra, con otras condiciones; las dos quedan enlazadas |

### Las reglas

1. **Reabrir** una solicitud lo hace una persona de la institución (el analista u otra), con motivo obligatorio.
   Vuelve a Por decidir y la Respuesta anterior queda en el historial.
2. **Otra solicitud de la misma persona.** CrediScope avisa, en la pantalla y en lo que devuelve la API, que ya hay
   una: con su fecha, su Recomendación y su Respuesta. No suma las cuotas: si son dos créditos o se elige uno lo
   decide la institución.
3. **Cuánto vale una calificación** lo fija cada institución, en sus parámetros. Hasta que lo haga valen los plazos
   de hoy: 7 días para el perfil y hasta el 17 del mes para Equifax. Una calificación vencida lo dice con su fecha y
   no se borra.
4. **La explicación para quien pidió el crédito** no es obligatoria en CrediScope ni se redacta aparte. La institución
   decide si usa los Puntos positivos, los Puntos negativos y las Observaciones que el análisis ya devuelve; es lo que
   se le recomienda. La norma de datos crediticios (SPDP-SPD-2026-0052-R, artículo 26) pide una explicación
   comprensible: que esto alcance lo tiene que confirmar un abogado.
5. **La bandeja es de solicitudes**: una fila por solicitud, y la misma persona puede aparecer varias veces. Las
   personas van en una pantalla aparte, «Personas».
6. **Volver a evaluar no crea otra solicitud**: una solicitud puede tener varias evaluaciones y vale la última.
7. **Con varias solicitudes a la vez**, el estado de calificación de la persona sale de la última que siga abierta y,
   si no hay ninguna abierta, de la última respondida. Con una negada y otra en análisis, figura En análisis. Una
   Ingresada no cuenta todavía: la persona sigue como estaba hasta que el análisis empiece. Tampoco cuenta una
   evaluación que no se completó o se canceló. Desistir no es una respuesta: no califica a nadie ni borra la que ya había.
   Un análisis hecho sin solicitud (el crédito de referencia o un lote) deja a la persona Analizada.
8. **Quién aprueba y hasta qué monto** lo decide cada institución. Los usuarios y roles para eso son de una etapa
   posterior.

### El recorrido

```mermaid
flowchart LR
  I[Solicitud: Ingresada] --> S[En análisis]
  I -->|se cancela o está duplicada| X([Anulada])
  S --> R[/Recomendación de CrediScope/]
  S -->|se cancela o está duplicada| X
  R --> D[Por decidir]
  D --> RE[/Respuesta de la institución/]
  RE --> SE[/Seguimiento/]
  RE -->|una persona la reabre| D
```

**Ejemplo.** Una persona pide USD 5.000 a 24 meses. CrediScope recomienda Cambio de Condiciones y la institución
aprueba USD 3.000.

| | Hoy | Con estas definiciones |
|---|---|---|
| Al terminar la evaluación | Persona: Preaprobado | Persona: Analizado. Solicitud: Por decidir. Recomendación: Cambio de Condiciones |
| Cuando la institución contesta | Persona: Aprobado | Persona: Calificado. Respuesta: Aprobada con condiciones, por USD 3.000. Seguimiento: En decisión |
| Si no le sirve | La decisión pasa a Desistió y tapa la aprobación | Seguimiento: No acepta condiciones. La Respuesta no cambia |

## 2. Hasta dónde llega CrediScope por ahora

El objetivo es **devolver un análisis crediticio completo y de calidad, con todas las variantes ya definidas**.
CrediScope llega hasta la Respuesta; el desembolso y la administración del crédito son del sistema core de la
institución.

Queda definido pero **no se construye todavía**:

- Que el sistema core devuelva si el crédito se desembolsó, está al día, en mora o cancelado, por API o con un Excel
  a fin de mes. Sin ese dato no se pueden calcular Cliente activo, Cliente inactivo ni «En proceso de desembolso».
- Los usuarios y roles para aprobar por monto.

El primer uso con una institución es por la pantalla. La API es para la que después quiera integrar el servicio con
sus propios sistemas.

## 3. Glosario

### Las entidades: de qué se habla

| Concepto | Definición |
|---|---|
| **Persona** | Quien se consulta o se evalúa. Es la entidad principal: todo lo demás cuelga de ella. |
| **Cliente** | Una persona que ya recibió un crédito. No es otra entidad: es un tipo de persona. |
| **Institución** | La que presta y responde. |
| **Solicitud** | El pedido de un crédito: quién, cuánto, a qué plazo y a qué tasa. Una persona puede tener varias, incluso a la vez. |
| **Consulta** | Preguntarle a una fuente de datos por una persona. Se puede consultar sin que haya una solicitud. |
| **Perfil de la Persona** | Lo que se sabe de la persona después de una consulta, ordenado. |
| **Evaluación** | Todo el trabajo sobre una solicitud, por pasos: perfil, buró, análisis y capacidad de pago. |
| **Análisis** | El paso de la evaluación que da el Score, la Recomendación, los Puntos positivos, los Puntos negativos y las Observaciones. También se puede hacer sin solicitud, con el crédito de referencia. |
| **Crédito** | Lo que se desembolsó. En producción no existe: sólo en el Laboratorio. |

### Los demás estados, que no cambian

| De qué | Estados |
|---|---|
| **Evaluación** (los de la API) | Recibida · En proceso · Completada · No se completó · Evaluación cancelada |
| **Consulta y análisis de una persona** (los de la bandeja de hoy) | Sin consultar · La consulta falló · Consulta incompleta · Revisión manual · Sin analizar · No se completó · Analizado |
| **Lote** | Listo para arrancar · En proceso · Terminado · Cancelado |

«Cancelada» no va sola nunca: en crédito, una operación **cancelada** es la que ya se pagó, y así aparece en
Equifax y en el Laboratorio. Se escribe **«Evaluación cancelada»**, como la nombró el negocio.

### El motivo y el resultado de un cálculo

| Concepto | Definición | Valores |
|---|---|---|
| **Motivo** | Por qué se dio una respuesta o por qué algo no terminó. | 23 textos de la Recomendación, el control que niega, el texto de quien responde, los 7 códigos de fallo de la API |
| **Resultado de un cálculo** | Lo que dio una medición. No es un estado ni una respuesta: alimenta la Recomendación. | |
| · Score | De 1 a 999 | |
| · Riesgo | El nivel según las reglas | Bajo · Con observaciones · Deteriorado · Mal comportamiento |
| · Capacidad de pago | Si la cuota entra en el ingreso | Alcanza · Alcanza justo · Con la carga extendida · Con otro monto o plazo · No alcanza · Sin medir |
| · Evidencia del ingreso | Con qué se prueba | Verificado · Sin verificar · Sin evidencia |
| · Historial de crédito | | Probado · Corto · Sin historial |
| · Política de crédito | Cómo quedó la solicitud en cada una | Cumple · Para revisar · No cumple · Sin medir |
| **Requisito** | Lo que hay que traer para cumplir una Recomendación | Recibido · Sin recibir |

### Cómo se decidió

Los códigos D1 a D9 son los que usan las secciones 4 y 5.

| # | Pregunta | Qué quedó |
|---|---|---|
| D1 | Los estados de la persona | Dos datos: tipo de persona y estado de calificación |
| D2 | «Preaprobado» | Se retira |
| D3 | «Negado» o «Rechazado» | Negada, y es de la solicitud |
| D4 | «Aprobado con condiciones» | Es una Respuesta propia, y las respuestas van separadas de la Recomendación |
| D5 | «Desistió» | No es una respuesta: es un valor de Seguimiento, «Desiste» |
| D6 | «Aprobado con Requisitos» | Aprobar con Requisitos. Por lo mismo, «Aprobación Directa» pasa a Aprobar Directo |
| D7 | La lista «Solicitudes › Bandeja» | La bandeja es de solicitudes; las personas van aparte |
| D8 | Qué es un cliente | Quien ya recibió un crédito: activo o inactivo |
| D9 | Volver a evaluar | Una solicitud, varias evaluaciones |

## 4. Inventario: qué hay hoy

Medido en `main` (`81e8886`), en las ramas de los PR 307 y 318 a 323, y en la base el 2026-12-28, sólo con conteos.

| Concepto | Valores guardados | Dónde | Cómo se ve | Por la API | Qué es |
|---|---|---|---|---|---|
| Estado de la persona | `prospecto`, `con_solicitud`, `preaprobado`, `aprobado`, `no_aprobado`, `cliente_activo`, `cliente_cerrado` | No se guarda: lo calcula `estado-de-la-persona.ts` | Etiqueta en el Expediente y la Solicitud | No sale | **Tres de siete son respuestas** |
| Estado de la solicitud | `en_evaluacion`, `evaluada`, `fallida` (y `cancelada` con el PR 318) | `solicitudes.estado` | En evaluación, Evaluada o Sin decidir, No se completó | `estado`, traducido | Estado |
| Estado de la evaluación | `recibida`, `en_proceso`, `completada`, `persona_no_encontrada`, `fallida`, `cancelada` | Se calcula desde la solicitud (`cola-de-evaluaciones.ts`) | No se ve | `Evaluacion.estado` | Estado. `persona_no_encontrada` es el motivo de no completarse |
| Paso de la evaluación | `pendiente`, `en_curso`, `hecho`, `fallido` | `solicitudes.pasos` | «Cómo se evaluó» | `etapa` | Estado |
| Decisión | `aprobado`, `rechazado`, `desistido` | `solicitudes.decision` y `decisiones` | Aprobado, Rechazado, Desistió | `decision`, con `aprobado_con_condiciones` además | Respuesta, salvo `desistido` |
| Recomendación de seis | `aprobacion_directa`, `aprobar`, `cambio_de_condiciones`, `condicionado`, `revisar`, `negar` | `analysis_results.salida` | Con su nombre, en el Expediente y la Solicitud | Sólo descrita en el análisis premium | Respuesta |
| Recomendación de tres | `aprobar`, `revisar`, `negar` (`observar`, retirada) | `analysis_results.recomendacion` | Bandeja, Monitoreo, Descargas | `recomendacion` | Respuesta |
| Quién dio la recomendación | `modelo`, `control_bloqueo`, `sin_veredicto` | `analysis_results.veredicto_origen` | Una frase | `veredictoOrigen` | Motivo |
| Estado de la bandeja | Los 7 de la sección 3 | `resumen_por_persona.estado` | Filtro «Estado», columna «Resultado» | No sale | Estado |
| Capacidad de pago | `alcanza`, `justo`, `extendida`, `no_alcanza`, `sin_ingreso` | `solicitudes.resultado` | «Le alcanza», «No le alcanza» | `capacidadDePago.veredicto`, `cumple` | Resultado |
| Política de crédito | `cumple`, `revisar`, `no_cumple`, `sin_medir` | No se guarda: `solicitudDeLaPersona.js` | Columna «Estado» de Requisitos | No sale | Resultado |
| Respaldo del ingreso | `confirmada`, `provisional`, `indeterminada` | `fuente_estado` | Filtro «Estado» en Personas por segmento | No sale | Resultado |
| Qué hizo la institución (Laboratorio) | `desembolsada`, `negada`, `desistio`, `en_tramite` | `lab_solicitudes.decision_institucion` | «Lo que decidió la institución» | No sale | **Mezcla**: una respuesta y tres estados |
| Recomendación en el Laboratorio | Las tres y `bloqueado` | `lab_corte_solicitudes` | «Negado por bloqueo» | No sale | `bloqueado` es Negar con su motivo |
| Crédito | `vigente`, `cancelada`, `castigada`, `reestructurada`, `vencida`, `judicial` | `lab_operaciones.estado_operacion` | «Estado al corte» | No sale | Estado |
| Lote y sus filas | `preparado`, `en_proceso`, `terminado`, `cancelado`; y por fila `pendiente`, `en_curso`, `ok`, `reutilizado`, `error`, `descartado`, `duplicado` | `lotes`, `lote_items` | Con nombre propio en pantalla; el Excel lleva el código | No sale | Estado |
| Propuesta y variable (Laboratorio) | `borrador`... `aprobada`, `aplicada`, `rechazada`, `retirada`; y `aceptada`, `rechazada` | `lab_propuestas` y las variables candidatas | «Estado» | No sale | Estado de un trámite interno: se deja |

## 5. Conflictos encontrados

### Respuestas que hoy se llaman estado, o al revés

1. **Preaprobado, Aprobado y No aprobado** son estados de la persona (`estado-de-la-persona.ts`). Es el hallazgo principal (D1, D2).
2. **«Cambio de Condiciones» deja a la persona Preaprobada.** Esa recomendación equivale a Aprobar
   (`analisis-v37.ts`, `RECOMENDACION_DE_LA_SALIDA`) y Aprobar da Preaprobado, aunque el crédito que pidió no
   entre. Todavía no hay ningún análisis guardado con esa recomendación.
3. **Desistió** se guarda como decisión de la institución (D5). Además la solicitud sigue `en_evaluacion` para
   siempre si la persona desistió antes de que terminara: los pasos se detienen, pero el Expediente sigue
   diciendo «La solicitud está en evaluación».
4. **El estado de una solicitud, en el selector del Expediente, es su decisión** cuando la hay
   (`estadoDeLaSolicitud()` en `solicitudDeLaPersona.js`). La respuesta tapa el estado.
5. **Una evaluación que falló deja a la persona En proceso para siempre.** El cálculo mira que exista la
   solicitud, no cómo terminó. Una de las 5 solicitudes reales no se completó.
6. **Manda la última solicitud**, no la que está abierta. Quien tiene un pedido en curso y otro más nuevo ya
   negado figura No aprobado.
7. **El Laboratorio** llama «Lo que decidió la institución» a una lista con una sola decisión (Negó) y tres
   estados (Desembolsó, Desistió, En trámite).
8. **«Estado»** titula dos resultados de cálculo: las políticas de crédito y el respaldo del ingreso.

### Dos palabras para lo mismo

9. **La respuesta negativa tiene cinco nombres**: Negar, Negación, Negado o Negada, Rechazado, No aprobado. En el
   Laboratorio conviven «Negados que pagaron» y «Buenos rechazados».
10. **La recomendación de un análisis viejo** dice Aprobación, Revisión o Negación en una pantalla, y Aprobar,
    Revisar o Negar en las demás.
11. **La evaluación terminada y sin decisión** dice «Evaluada» en Nueva solicitud y «Sin decidir» en el Expediente.
12. **Recomendación, dictamen, veredicto, salida y resultado** nombran lo mismo según el lugar. En pantalla queda
    casi siempre «Recomendación»; «dictamen» sobrevive en dos avisos del análisis.
13. **«Recomendación del modelo»**, «El modelo dio su recomendación» y «El modelo no dio una recomendación»
    siguen en la Solicitud, sus pasos y la modalidad Básico. Desde marco-v37 la dan las reglas y el negocio ya
    había pedido decir sólo «Recomendación» (2026-12-25).
14. **La capacidad de pago** tiene dos juegos de nombres: «Alcanza justo» y «Le alcanza, pero justo». Ya estaba abierto.

### La misma palabra para dos cosas

15. **Solicitud**: la bandeja lista personas (18.775 reales, 3.766 consultadas) y Descargas cuenta análisis (542, y
    sólo 4 salieron de una solicitud). Las solicitudes reales son 5 (D7).
16. **Aprobado con Requisitos** (recomendación), **Aprobado con condiciones** (decisión) y **Cambio de
    Condiciones** (recomendación) se confunden. La clave interna de la primera es `condicionado` (D4, D6). Además
    esa recomendación se ve «Revisar» en la bandeja: 3 análisis.
17. **Cancelada**: la evaluación que se detuvo y el crédito que ya se pagó. El PR 318 muestra «Cancelada» a secas en
    el selector del Expediente.
18. **En proceso**: la persona, la evaluación y el lote. No molesta si se dice de quién se habla.
19. **Evaluación**: el trabajo sobre una solicitud y, en el menú, «Evaluación Crediticia», que agrupa pestañas de
    la persona aunque no haya solicitud.
20. **Revisión manual**: un estado de la bandeja (la consulta no se resuelve sola; 14 personas) y el título de las
    sugerencias, «Se recomienda Revisión Manual». Los dos nombres los eligió el negocio.
21. **Resultado**: la columna de la bandeja (que muestra la recomendación y, si no hay, el estado), lo que devuelve
    la API y, en el Laboratorio, cómo pagó el crédito.

### Lo que está bien y no conviene tocar

- La recomendación y la decisión ya están en columnas distintas y no se combinan.
- Los estados de la evaluación, de la bandeja, de los lotes y de los pasos cumplen la regla.
- El estado de la persona se calcula y no se guarda: cambiarlo no pide corregir datos.
- El PR 318 guarda la palabra exacta que mandó la institución: con D4 no se pierde nada de lo anterior.

## 6. Mapa de ajustes

El riesgo mide qué se puede romper. «Texto» quiere decir que sólo cambia lo que se lee.

| Sección | Qué cambia | Tipo | Riesgo | Etapa |
|---|---|---|---|---|
| **Expediente**, selector de solicitudes | Se lee la Respuesta y, si no hay, el estado: «Negada», «Por decidir». «Sin decidir» → «Por decidir» | Texto y cálculo en pantalla | Bajo | 1 |
| **Nueva solicitud**, recientes | «Evaluada» → «Por decidir»; mismo cálculo que el Expediente | Texto | Bajo | 1 |
| **Expediente** y **Nueva solicitud** | «Ingresada» mientras ningún paso empezó: la regla con que la API dice `recibida` | Cálculo en pantalla | Bajo | 1 |
| **Nueva solicitud**, guardar sin analizar | «Guardar sin analizar» junto a «Evaluar», y la lista «Ingresadas sin analizar». La guardada empieza con «Empezar el análisis»: abrirla ya no consulta ni cobra nada por sí sola | Pantalla | Bajo: la función ya las creaba por separado | 2 |
| **Solicitud** y sus pasos | «Recomendación del modelo» → «Recomendación», en 5 textos (dos los escribe el servicio) | Texto | Bajo | 1 |
| **Requisitos**, tabla de políticas | Columna «Estado» → «Cómo quedó» | Texto | Bajo | 1 |
| **Bandeja** de hoy | Filtro «Estado» → «Estado del análisis»; columna «Resultado» → «Recomendación» | Texto | Bajo | 1 |
| **Personas por segmento** y el Excel de lotes | «Estado» → «Respaldo del ingreso». En el Excel, el estado del lote con su nombre y no con el código; la columna `estado_clasificacion` se queda | Texto | Bajo | 1 |
| **Descargas** | «Información de los Análisis»; el conteo dice análisis; nombre del archivo | Texto | Bajo: avisar a quien use el nombre del archivo | 1 |
| **Análisis guardado** (viejos) | Aprobación, Revisión, Negación → Aprobar, Revisar, Negar; se retira «dictamen» | Texto | Bajo | 1 |
| **Laboratorio** | «Lo que decidió la institución» → «Cómo terminó la solicitud»; «rechazados» → «negados»; «Negado por bloqueo» → «Negar, por un control» | Texto. La plantilla que llenan las instituciones no se toca | Bajo | 1 |
| **Recomendación** | «Aprobar Directo» y «Aprobar con Requisitos», en pantalla, en las reglas y en el texto que lee el modelo | Texto **y versión del marco** | Medio: va con una versión nueva del marco, no sola. Si la pantalla cambia antes, el texto de la IA diría el nombre viejo al lado del nuevo | Con el marco |
| **Estado de la persona** (`estado-de-la-persona.ts`) | Los dos datos de la sección 1; una evaluación que no se completó o se canceló no cuenta. Tipo de persona da Prospecto a todos hasta que haya un dato de créditos: no se calcula ni se muestra mientras tanto | Cálculo, sin datos | Medio: lo usan dos pantallas y sus pruebas | 2 |
| **Solicitud**, tarjeta de la decisión | Pasa a «Respuesta», con las tres y las condiciones aprobadas (monto, plazo, tasa, seguros); «Reabrir», con motivo; y el Seguimiento, aparte | Pantalla | Medio | 3 |
| **Tabla `solicitudes`** | El estado «Respondida», las tres respuestas, el seguimiento con quién y cuándo, la solicitud enlazada y la marca de reabierta; `desistido` deja de ser una decisión | **Datos: migración** | Medio: hay una sola decisión real, un Aprobado, y no cambia | 3 |
| **Funciones** (`decidir_solicitud`, `informar_decision`, `evaluar-solicitud`, la cola) | Los mismos valores; el freno por desistimiento mira el seguimiento | Funciones | Medio: ese freno evita consultas que se cobran | 3 |
| **Otra solicitud de la misma persona** | El aviso con fecha, Recomendación y Respuesta, en la Solicitud y en la respuesta de la API. Hoy ninguna de las dos avisa; sólo se ve en la Cronología del Expediente | Pantalla, función y **especificación** | Bajo | 3 |
| **Parámetros de la institución** | Cuánto vale una calificación. Los 7 días ya eran un parámetro de la base (`dias_validez_perfil`), sin pantalla para cambiarlo; el día de Equifax en `vigencia-mensual.ts` y en su copia de la base | Pantalla, datos y función | Medio: el corte de Equifax decide cuándo se vuelve a pagar. La institución puede acortar la vigencia, pero una consulta de otro mes no se da por vigente | 3 |
| **API** | `rechazado` → la palabra nueva. `desistido` se sigue informando por el mismo camino y adentro se guarda como seguimiento. `persona_no_encontrada` y `veredictoOrigen` se quedan | **Especificación** | Bajo hoy; alto cuando haya una institución conectada | 3 |
| **Personas y solicitudes** | La bandeja de solicitudes, la pantalla «Personas» y el recorrido en Monitoreo | Pantallas y base | Medio | 4 |
| **Varias evaluaciones por solicitud** (D9) | La API deja de crear una solicitud por cada reemplazo | Datos y funciones | Alto: toca la cola y las claves de repetición | 5 |
| **Créditos** | El dato que devuelva el sistema core | Datos | Alto | Sin fecha |
| **Documentos** | `modelo-de-la-persona.md`, `terminologia.md`, `funciones-y-base.md`, `CLAUDE.md` y una regla en `revisar-textos.mjs` por cada nombre retirado | Documento | Bajo | Con cada etapa |

### Orden sugerido

1. **Nombres. Hecha el 2026-12-29.** No tocó datos. El texto del paso «Recomendación» lo escribe el servicio: cambia
   en las evaluaciones que se hagan después de desplegar las funciones.
2. **Estado de calificación y guardar sin analizar. Hecha el 2026-12-29.** Sin migración: el cálculo se rehízo
   (`estadoDeCalificacion()`) y lo muestran el Expediente, ahora también sin solicitudes, y la Solicitud. Personas lo
   tomó en la 4 y Monitoreo, el 2026-12-30.
3. **Respuesta, Seguimiento, el aviso de otra solicitud y la vigencia**, juntos en base, funciones, pantalla y API,
   **antes de abrir la API**. Para no cortar
   nada: primero la base acepta los valores nuevos junto con los viejos (169), después se despliegan las funciones,
   después se publica la pantalla y al final se retiran los viejos. **Publicada el 2026-12-29; falta retirar los viejos.** Lo que se resolvió al construirla:
   - En la base `rechazado` sigue siendo la clave de Negada; por la API sale y entra `negado`.
   - Una respuesta no se pisa: para cambiarla se reabre. Reabrir también deshace un desistimiento anotado por error. Una evaluación
     cancelada no se reabre.
   - Una Respuesta nueva empieza un Seguimiento nuevo; el anterior queda en el historial.
   - El motivo es obligatorio para responder y para reabrir, y opcional en el Seguimiento.
   - De una Negada no se anota nada más que «Nueva solicitud», y ésa la pone el sistema al crearla desde la anterior.
   - Si la persona desiste mientras corre una evaluación de la API, la evaluación se cierra y deja de ocupar lugar en la cola.
   - El aviso de otra solicitud no cuenta las anuladas ni las que se volvieron a evaluar del mismo pedido.
   - La vigencia usa el parámetro que ya existía (`dias_validez_perfil`, 7 días) y va de 1 a 30 días. Lo cambia el administrador y lo lee
     quien analiza. Cada evaluación guarda los días con que se hizo. El corte de Equifax no se edita.
   - «Anular por duplicada» no entró.
4. **La bandeja de solicitudes y la pantalla Personas. Publicada el 2026-12-29** (171 y pantallas). Lo que se resolvió:
   - La bandeja da una fila por solicitud y abre en «Por decidir», con lo que vence antes arriba. Los estados, con su cantidad, son el filtro.
   - Personas muestra al entrar sólo las ya consultadas (decisión del negocio); las demás aparecen al buscarlas o con el filtro «Consulta».
   - El Expediente pasó al menú de Personas y su dirección es `/personas/<cédula>`; las anteriores siguen llegando. «Personas por segmento» se
     queda en Fuentes de Ingreso (decisiones del negocio).
   - De Personas salieron tres filtros que tenía la bandeja vieja: por recomendación (está en la de solicitudes), por lote y por fecha de
     actividad.
   - Monitoreo tiene su tarjeta «Estado de calificación» (2026-12-30): las personas consultadas en cada estado, con la misma cuenta que abre
     en Personas, y qué se les contestó a las calificadas. No dice cuántas pasan de un estado al siguiente: no se guarda cuándo cambió.
5. **Las evaluaciones de una misma solicitud.**

«Aprobar Directo» y «Aprobar con Requisitos» van con una versión nueva del marco: marco-v38 está en el PR 307, sin
fusionar, y es de otra sesión.

## 7. Qué se verificó y qué no

- **Verificado en el código:** valores, nombres y reglas de cada fila del inventario. La relación entre Cambio de
  Condiciones y Preaprobado, el desistimiento que no cierra la evaluación y la falla que deja a la persona En
  proceso se siguieron leyendo el código, no reproduciéndolos.
- **Verificado en la base** (sólo lectura): los conteos de solicitudes, análisis y bandeja. Las 9 solicitudes de la
  API son todas de prueba.
- **Verificado en el navegador** (etapas 1 y 2, 2026-12-29): las pantallas cambiadas, contra una base simulada con personas
  inventadas, no con casos reales.
- **No verificado:** si alguien usa afuera el nombre del archivo de Descargas.
- **Queda para el negocio, sin urgencia:** los dos usos de «Revisión manual» (20), el nombre «Evaluación
  Crediticia» del menú (19) y los dos juegos de nombres de la capacidad de pago (14).

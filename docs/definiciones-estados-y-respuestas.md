# Definiciones: estados, respuestas y demás conceptos

Análisis del 2026-12-28, pedido por el negocio. **Es una propuesta: no se cambió ninguna pantalla, tabla,
función ni la API.** Primero el negocio decide (sección 1) y después se aplica (sección 6). Hasta entonces
siguen vigentes `docs/modelo-de-la-persona.md` y `terminologia.md` de la habilidad `revision-ux`.

La regla que fijó el negocio:

> **Un estado dice en qué parte del proceso está algo. Una respuesta dice qué se contestó.**
> Aprobado y Negado son respuestas. Una evaluación cancelada es un estado.

## 0. Lo que respondió el negocio (2026-12-28)

**Donde difiere de las secciones 1 a 6, manda esta tabla.** Esas secciones quedan como la primera propuesta y se
rehacen cuando se cierre lo abierto. Todavía no se aplica nada.

| # | Respuesta | Queda |
|---|---|---|
| D1 | Estados: Prospección, En Análisis, Analizado, Calificado (lo pone el analista: es la decisión humana), Cliente activo, Cliente cerrado. Aparte, un tipo de persona: Prospecto, Analizado, Calificado, Cliente (Activo o Inactivo) | **Abierto**: qué es Calificado, cuánto dura y cómo se separan los dos datos |
| D2 | De acuerdo | Se retira «Preaprobado» |
| D3 | La respuesta es de la solicitud: una persona puede tener una aprobada y otra aprobada con condiciones | **Abierto**: la palabra, «Negada» o «Rechazada» |
| D4 | Pidió ver el listado completo | **Abierto** |
| D5 | «Cliente desiste» es un subestado de la solicitud, como «En proceso de desembolso» o «En espera de aceptación de condiciones» | Decidido; falta cerrar la lista de subestados |
| D6 | De acuerdo | «Aprobar con Requisitos» |
| D7 | La bandeja es de solicitudes; una persona puede tener varias, incluso a la vez | Cambia la recomendación: la bandeja no pasa a llamarse «Personas» |
| D8 | Cliente es quien ya recibió un crédito: activo si está vigente, inactivo si lo canceló; se reactiva con uno nuevo | Decidido |
| D9 | De acuerdo | Una solicitud, varias evaluaciones |

## 1. Lo que hay que decidir

Lo principal: hoy «Preaprobado», «Aprobado» y «No aprobado» son estados de la persona, y por la regla nueva
son respuestas. Conviene cambiarlo ahora: el 2026-12-28 hay 5 solicitudes reales y una sola con decisión
anotada (otras 9 son pruebas de la API), y la API todavía no está abierta a ninguna institución.

| # | Pregunta | Recomendación | Por qué |
|---|---|---|---|
| **D1** | ¿Qué estados tiene la persona? | Cinco: **Prospecto · En proceso · Proceso cerrado · Cliente activo · Cliente cerrado**. | Dicen en qué parte del recorrido está. Lo que se le contestó se muestra al lado, en su solicitud. «Proceso cerrado» es nuevo: pidió, el proceso terminó y no tiene un crédito (se le negó o desistió). Reemplaza a «No aprobado», que era una respuesta. |
| **D2** | ¿Qué pasa con «Preaprobado»? | Se retira. | Es la recomendación favorable dicha con otra palabra. Además hoy lo recibe quien sale con «Cambio de Condiciones», es decir, alguien a quien el crédito que pidió no le entra. Cambia lo decidido el 2026-10-17 (la preaprobación la da el modelo). |
| **D3** | ¿«Negado» o «Rechazado»? | **Negado**, en todos lados. | Es la palabra que usó el negocio en este pedido y la que ya usan la recomendación (Negar) y el archivo de las instituciones (Negada). Queda una regla fácil: **Aprobar y Negar se recomiendan; Aprobado y Negado se deciden.** Cambia lo decidido el 2026-10-12. |
| **D4** | ¿«Aprobado con condiciones» es una respuesta propia? | Sí: la institución contesta **Aprobado, Aprobado con condiciones o Negado**. | No es lo mismo que un Aprobado: el monto o el plazo pueden ser otros. Hoy la API la acepta y la base la guarda como Aprobado, y el analista no la puede marcar en la pantalla. |
| **D5** | ¿«Desistió» es una respuesta? | No: es un estado de la solicitud, **Desistida**. | La institución no contestó nada; la persona se retiró. Hoy, si alguien aprobado desiste, «Desistió» reemplaza al «Aprobado» y la aprobación queda sólo en el historial. |
| **D6** | ¿Cambia el nombre de la recomendación «Aprobado con Requisitos»? | Sí: **Aprobar con Requisitos**. | Es una recomendación y suena a crédito ya aprobado. También se confunde con la respuesta «Aprobado con condiciones» (D4). El negocio eligió el nombre actual en noviembre. |
| **D7** | ¿Cómo se llama la lista que hoy es «Solicitudes › Bandeja»? | **Personas**. La bandeja de solicitudes se hace aparte. | Muestra 18.775 personas reales, no solicitudes. Pasa igual en Descargas: «Información de Solicitudes» cuenta 542 y son análisis; se llamaría **Información de los Análisis**. |
| **D8** | Un Cliente activo que pide otro crédito, ¿qué es? | Sigue siendo **Cliente activo**, y se ve que tiene una solicitud en curso. | Con la regla de hoy (manda la última solicitud) dejaría de contarse como cliente mientras se lo evalúa. |
| **D9** | Volver a evaluar, ¿es otra solicitud? | No: **una solicitud puede tener varias evaluaciones** y vale la última. | Hoy la API crea una solicitud nueva cada vez que se reemplaza una evaluación, y se contaría dos veces el mismo pedido. Todavía no hay ningún caso. |

Con un «sí a todas las recomendaciones» se puede empezar. D1, D3, D4 y D5 son las que definen el resto.

## 2. El recorrido

```mermaid
flowchart LR
  P([Persona: Prospecto]) -->|pide un crédito| S[Solicitud]
  S --> E{{Evaluación}}
  E -->|termina| R[/Recomendación del sistema/]
  E -->|no se completó o se canceló| X([Sin respuesta])
  R --> D[Solicitud: Por decidir]
  D --> DEC[/Decisión de la institución/]
  DEC -->|Aprobado o Aprobado con condiciones| DES[Se desembolsa el crédito]
  DEC -->|Negado| PC([Persona: Proceso cerrado])
  S -->|la persona se retira| PC
  DES --> CA([Persona: Cliente activo])
  CA -->|ya no debe nada| CC([Persona: Cliente cerrado])
```

Desde que pide hasta que se cierra o se desembolsa, la persona está **En proceso**. Si la evaluación no se
completó o se canceló, vuelve a donde estaba.

**Ejemplo.** Una persona pide USD 5.000 a 24 meses. La evaluación termina y el sistema recomienda Cambio de
Condiciones. La institución aprueba USD 3.000.

| | Hoy | Propuesto |
|---|---|---|
| Al terminar la evaluación | Estado de la persona: Preaprobado | Persona: En proceso. Solicitud: Por decidir. Recomendación: Cambio de Condiciones |
| Cuando la institución decide | Estado de la persona: Aprobado | Persona: En proceso. Solicitud: Decidida. Decisión: Aprobado con condiciones, por USD 3.000 |
| Al desembolsar (cuando existan los créditos) | — | Persona: Cliente activo |

## 3. Glosario propuesto

### Las entidades: de qué se habla

| Concepto | Definición |
|---|---|
| **Persona** | Quien se consulta o se evalúa. Es la entidad principal: todo lo demás cuelga de ella. |
| **Cliente** | Una persona que tiene o tuvo un crédito. No es otra entidad: son dos estados de la persona. |
| **Institución** | La que presta y decide. |
| **Solicitud** | El pedido de un crédito: quién, cuánto, a qué plazo y a qué tasa. |
| **Consulta** | Preguntarle a una fuente de datos por una persona. Se puede consultar sin que haya una solicitud. |
| **Perfil de la Persona** | Lo que se sabe de la persona después de una consulta, ordenado. |
| **Evaluación** | Todo el trabajo sobre una solicitud, por pasos: perfil, buró, análisis y capacidad de pago. |
| **Análisis** | El paso de la evaluación que da el Score y la Recomendación. También se puede hacer sin solicitud, con el crédito de referencia. |
| **Crédito** | Lo que se desembolsó. Todavía no existe en producción: sólo en el Laboratorio. |

### Los estados: en qué parte del proceso está

| De qué | Estados propuestos | Qué quiere decir cada uno |
|---|---|---|
| **Persona** | Prospecto | Todavía no pidió un crédito, o lo pidió y la evaluación no se completó o se canceló. |
| | En proceso | Tiene una solicitud abierta: se está evaluando, está por decidirse o está aprobada sin desembolsar. |
| | Proceso cerrado | Pidió, el proceso terminó y no tiene un crédito. |
| | Cliente activo · Cliente cerrado | Tiene un crédito · Tuvo y ya no debe nada. |
| **Solicitud** | En evaluación | La evaluación corre. |
| | Por decidir | La evaluación terminó y la institución no contestó. |
| | Decidida | La institución contestó. La respuesta va al lado. |
| | Desistida | La persona se retiró. Se puede desde cualquier estado anterior al desembolso. |
| | No se completó · Evaluación cancelada | No hubo evaluación: falló, o se detuvo antes de consultar. |
| | Desembolsada | Cuando existan los créditos. |
| **Evaluación** | Recibida · En proceso · Completada · No se completó · Evaluación cancelada | Los de la API. Las tres últimas son finales. |
| **Análisis de una persona** | Sin consultar · La consulta falló · Consulta incompleta · Revisión manual · Sin analizar · No se completó · Analizado | Los de hoy en la bandeja. Están bien: son estados. |
| **Lote** | Listo para arrancar · En proceso · Terminado · Cancelado | Los de hoy. |

«Cancelada» no va sola nunca: en crédito, una operación **cancelada** es la que ya se pagó, y así aparece en
Equifax y en el Laboratorio. Se escribe **«Evaluación cancelada»**, como la nombró el negocio.

### Las respuestas: qué se contestó y quién

| Respuesta | Quién la da | Valores | Cómo se reconoce |
|---|---|---|---|
| **Recomendación** | El sistema: las reglas de la institución, y la IA dentro de su margen | Aprobación Directa · Aprobar · Cambio de Condiciones · Aprobar con Requisitos (D6) · Revisar · Negar | Aconseja. |
| **Decisión** | La institución: la anota el analista o llega por la API | Aprobado · Aprobado con condiciones · Negado | Compromete. Se puede cambiar: vale la última y quedan todas. |

La recomendación se resume en tres valores (Aprobar, Revisar, Negar) en la bandeja, en Monitoreo y en la API.

### El motivo y el resultado de un cálculo

| Concepto | Definición | Valores |
|---|---|---|
| **Motivo** | Por qué se dio una respuesta o por qué algo no terminó. | 23 textos de la recomendación, el control que niega, el texto de quien decide, los 7 códigos de fallo de la API |
| **Resultado de un cálculo** | Lo que dio una medición. No es un estado ni una respuesta: alimenta la recomendación. | |
| · Score | De 1 a 999 | |
| · Riesgo | El nivel según las reglas | Bajo · Con observaciones · Deteriorado · Mal comportamiento |
| · Capacidad de pago | Si la cuota entra en el ingreso | Alcanza · Alcanza justo · Con la carga extendida · Con otro monto o plazo · No alcanza · Sin medir |
| · Evidencia del ingreso | Con qué se prueba | Verificado · Sin verificar · Sin evidencia |
| · Historial de crédito | | Probado · Corto · Sin historial |
| · Política de crédito | Cómo quedó la solicitud en cada una | Cumple · Para revisar · No cumple · Sin medir |
| **Requisito** | Lo que hay que traer para cumplir una recomendación | Recibido · Sin recibir |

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
- El PR 318 guarda la palabra exacta que mandó la institución: si D4 es sí, no se pierde nada de lo anterior.

## 6. Mapa de ajustes

El riesgo mide qué se puede romper. «Texto» quiere decir que sólo cambia lo que se lee.

| Sección | Qué cambia | Tipo | Riesgo | Etapa |
|---|---|---|---|---|
| **Expediente**, selector de solicitudes | Estado y respuesta por separado: «Decidida · Negado». «Sin decidir» → «Por decidir» | Texto y cálculo en pantalla | Bajo | 1 |
| **Nueva solicitud**, recientes | «Evaluada» → «Por decidir»; mismo cálculo que el Expediente | Texto | Bajo | 1 |
| **Solicitud** y sus pasos | «Recomendación del modelo» → «Recomendación», en 5 textos (dos los escribe el servicio) | Texto | Bajo | 1 |
| **Requisitos**, tabla de políticas | Columna «Estado» → «Cómo quedó» | Texto | Bajo | 1 |
| **Bandeja** | Filtro «Estado» → «Estado del análisis»; columna «Resultado» → «Recomendación». Nombre de la pantalla (D7) | Texto | Bajo | 1 |
| **Personas por segmento** y el Excel de lotes | «Estado» → «Respaldo del ingreso». En el Excel, el estado del lote con su nombre y no con el código; la columna `estado_clasificacion` se queda | Texto | Bajo | 1 |
| **Descargas** | «Información de los Análisis»; el conteo dice análisis; nombre del archivo (D7) | Texto | Bajo: avisar a quien use el nombre del archivo | 1 |
| **Análisis guardado** (viejos) | Aprobación, Revisión, Negación → Aprobar, Revisar, Negar; se retira «dictamen» | Texto | Bajo | 1 |
| **Laboratorio** | «Lo que decidió la institución» → «Cómo terminó la solicitud»; «rechazados» → «negados»; «Negado por bloqueo» → «Negar, por un control» | Texto. La plantilla que llenan las instituciones no se toca | Bajo | 1 |
| **Estado de la persona** (`estado-de-la-persona.ts`) | Los cinco estados; manda la solicitud abierta; una evaluación que no se completó o se canceló no cuenta (D1, D2, D8) | Cálculo, sin datos | Medio: lo usan dos pantallas y sus pruebas | 2 |
| **Solicitud**, tarjeta de la decisión | Tres respuestas, con monto y plazo aprobados en «Aprobado con condiciones»; «La persona desistió» pasa a ser una acción aparte | Pantalla | Medio | 3 |
| **Tabla `solicitudes`** | `decision` acepta `aprobado`, `aprobado_con_condiciones` y `negado`; `estado` suma `desistida` | **Datos: migración** | Medio: hay una sola decisión real, un Aprobado, y no cambia | 3 |
| **Funciones** (`decidir_solicitud`, `informar_decision`, `evaluar-solicitud`, la cola) | Los mismos valores; el freno por desistimiento mira el estado | Funciones | Medio: ese freno evita consultas que se cobran | 3 |
| **API** | `rechazado` → `negado`. `desistido` se sigue informando por el mismo camino y adentro se guarda como estado. Se aclara el texto. `persona_no_encontrada` y `veredictoOrigen` se quedan | **Especificación** | Bajo hoy; alto cuando haya una institución conectada | 3 |
| **Recomendación** «Aprobar con Requisitos» (D6) | El nombre en pantalla, en las reglas y en el texto que lee el modelo | Texto **y versión del marco** | Medio: va con la próxima versión del marco, no sola | 4 |
| **Personas y solicitudes** | La bandeja de solicitudes, el estado de la persona en la lista de Personas y el embudo en Monitoreo | Pantallas y base | Medio | 5 |
| **Varias evaluaciones por solicitud** (D9) | La API deja de crear una solicitud por cada reemplazo | Datos y funciones | Alto: toca la cola y las claves de repetición | 5 |
| **Créditos** | La entidad que falta para Desembolsada, Cliente activo y Cliente cerrado | Datos | Alto | 6 |
| **Documentos** | `modelo-de-la-persona.md`, `terminologia.md`, `funciones-y-base.md`, `CLAUDE.md` y una regla en `revisar-textos.mjs` por cada nombre retirado | Documento | Bajo | Con cada etapa |

### Orden sugerido

1. **Textos.** No toca datos y se ve enseguida. Sólo espera las decisiones de nombre (D3 y D7).
2. **Estado de la persona.** Sin migración: el cálculo se rehace y las pantallas lo toman.
3. **Decisión y Desistida**, juntas en base, funciones, pantalla y API, **después de que entren los PR 318 a 322**
   (tocan los mismos archivos) y **antes de abrir la API**. Para no cortar nada: primero la base acepta los
   valores nuevos junto con los viejos, después se despliegan las funciones y al final se retiran los viejos.
4. **«Aprobar con Requisitos»**, con la próxima versión del marco.
5. **Las pantallas de Personas y de Solicitudes**, y las evaluaciones de una misma solicitud.
6. **Los créditos.** Hasta entonces, un aprobado queda En proceso porque nada dice que se desembolsó.

Los PR 318 a 322 no necesitan esperar estas decisiones. Lo único que conviene ajustar en el 318 es el texto
«Cancelada», que debería decir «Evaluación cancelada».

## 7. Qué se verificó y qué no

- **Verificado en el código:** valores, nombres y reglas de cada fila del inventario. La relación entre Cambio de
  Condiciones y Preaprobado, el desistimiento que no cierra la evaluación y la falla que deja a la persona En
  proceso se siguieron leyendo el código, no reproduciéndolos.
- **Verificado en la base** (sólo lectura): los conteos de solicitudes, análisis y bandeja. Las 9 solicitudes de la
  API son todas de prueba.
- **No verificado:** las pantallas no se abrieron en el navegador; los textos salen del código. No se revisó si
  alguien usa afuera el nombre del archivo de Descargas.
- **Queda para el negocio, sin urgencia:** los dos usos de «Revisión manual» (20), el nombre «Evaluación
  Crediticia» del menú (19) y los dos juegos de nombres de la capacidad de pago (14).

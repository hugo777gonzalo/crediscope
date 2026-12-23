# Modelos de decisión, el score tradicional y la probabilidad de acierto (propuesta)

Propuesta del 2026-11-30. **No hay código, migración ni marco nuevo en este documento.**

El negocio pidió (2026-11-28) evaluar si los modelos de decisión, como Gemini Decision 1 y los de su
familia, sirven en CrediScope para dos cosas:

- decidir qué persona pasa por un modelo más robusto;
- obtener un score probabilístico.

Antes de escribir esto respondió seis preguntas (sección 1).

Cómo leer los valores:

- **Decidido** lo decidió el negocio, con su fecha.
- **Medido** lleva su fecha y su población.
- **Estimado** es una cuenta con precios de lista sobre tokens medidos.
- **Propuesta sin medir** es un valor elegido con un porqué, que la fase que lo nombra confirma o
  cambia.
- **Sin confirmar** es algo que nadie verificó todavía.

---

## 0. Resumen

1. **No usar un modelo de decisión para elegir entre modelos.** No sirve a ninguno de los tres
   objetivos del negocio (sección 4.4).
2. **El score tradicional (alternativa A) se construye ya** con la cartera de Novacredit desde 2021,
   como la tarjeta de puntaje de `docs/tarjeta-de-puntaje.md`.
   - No necesita esperar a la reconsulta del 25/12/2026.
   - No usa ningún modelo de lenguaje ni de decisión.
   - Es la pieza que más mejora la calidad.
3. **La probabilidad de que la recomendación sea certera (alternativa B) es calibrar lo que dice la IA
   contra lo que pasó.**
   - Se arma después de A, sobre una muestra histórica.
   - Ahí un modelo de decisión se prueba como una de las fuentes de la probabilidad, y entra sólo si
     mejora la calibración.
4. **Con A y B calibradas, cada institución fija sus umbrales según su apetito** en las plantillas
   Base, Conservadora y Optimista del estándar. Es lo que pidió el negocio.
5. **Dos usos chicos de un modelo de decisión se pueden probar ya, por menos de USD 5:**
   - la compuerta de calidad del texto del análisis;
   - la revisión de datos de lo que hoy clasifican reglas.
6. **Para empezar falta:**
   - la fase 0: medir la base de AWS y el archivo del comportamiento, sin costo;
   - tres decisiones legales y contractuales (sección 9).

## 1. Lo que respondió el negocio (2026-11-30)

| Pregunta | Respuesta |
|---|---|
| Qué resolver | Costo, tiempo de respuesta y calidad de la recomendación |
| Volumen | 500 evaluaciones por mes en tres instituciones. Las cuentas usan 500 y también 1.500, por si es por institución |
| Score | Las dos alternativas: **A**, un score tradicional, y **B**, la probabilidad de que la recomendación sea certera, para que la institución diseñe estrategias según su apetito de riesgo |
| Otro proveedor con datos | Aceptable según la utilidad que se le encuentre, si los contratos lo permiten |
| Desempeño histórico | Bajar casos desde 2021, con un año de antigüedad como mínimo. De las solicitudes de AWS sólo el 7% terminó en crédito; el negocio tiene ese listado y todo el comportamiento mensual interno |
| Respuesta en menos de un segundo | Ningún caso la necesita |

## 2. Qué son los modelos de decisión (verificado el 2026-11-28)

Un modelo de decisión recibe un contexto y preguntas cerradas (sí o no, elegir una opción, una
rúbrica) y devuelve la probabilidad de cada opción en un solo paso, sin escribir texto.

| | Gemini Decision 1 | Jev (TypeSafe) | Mammoth-1 / Elephant-1 (Base Labs) |
|---|---|---|---|
| Lanzamiento | 11/11/2026, en beta (`v1beta` de AI Studio; Vertex «próximamente») | 15/09/2026 | 21/10/2026, pesos abiertos (licencia MIT), 27.000 y 9.000 millones de parámetros |
| Preguntas | Sí o no; elección de 2 a 255 opciones; rúbrica de 2 a 255 niveles; hasta 1.000 por pedido | Sí o no, elección, rúbrica | Elección entre opciones fijas |
| Entrada | Texto, JSON como texto, imágenes, PDF, audio y video; 262.144 tokens | Texto; 32.000 tokens | Texto |
| Precio | USD 0,10 por millón de tokens de entrada; la salida no se cobra | USD 0,042 por millón | Se alojan en servidores propios o en Baseten |
| Velocidad | 50 a 100 ms de cálculo; 150 a 900 ms de punta a punta | 70 a 500 ms | — |

OpenAI tiene uno en beta desde octubre de 2026 (GPT-6 Luna).

**Claude no tiene un modelo de este tipo.** No figura en la lista de modelos ni en las notas de versión
de Anthropic, y la API no devuelve la probabilidad de cada opción.

- **Lo más parecido es Haiku 5.5:** USD 0,10 por millón de entrada (el mismo precio que Gemini
  Decision 1) y USD 0,50 por millón de salida.
- **Con salida estructurada** contesta una opción de una lista cerrada garantizada, pero no dice qué
  tan seguro está.

**Lo que no está probado de estos modelos:**

- **Que estén calibrados.**
  - Google no publica una medición de calibración en sus páginas oficiales; la cifra que circula
    viene de terceros.
  - Google recomienda fijar los umbrales con casos etiquetados del tráfico propio.
  - «Calibrado» quiere decir que su seguridad coincide con qué tan seguido contesta bien la pregunta
    que se le hizo. **No es la probabilidad de que una persona caiga en impago.**
- **Que den lo mismo con la misma entrada.** No está documentado. En un estudio independiente
  (arXiv 2610.00346), invertir el sí y el no de la pregunta cambió 50,5 de cada 100 respuestas de Jev.
- **Que sean mejores que lo que hay.**
  - En el mismo estudio, un clasificador entrenado con los datos propios ganó en casi todas las
    pruebas con etiquetas.
  - En la prueba del propio fabricante, Jev acierta 67,8% contra 73,1% de Claude Opus 5: gana en
    precio y velocidad, no en criterio.
- **Con números.** La guía de Google recomienda comparar números, fechas y plazos en el código y
  pasarle el resultado: el modelo lee los números como texto.
- **Ante un texto que intenta manipularlos.**
  - Google advierte que un texto del usuario puede argumentar a favor de su propia clasificación.
  - Hay un estudio de ataques por la interfaz (arXiv 2610.14404).

## 3. Lo medido en CrediScope (2026-11-28 y 30, sólo lectura)

| Qué | Medida |
|---|---|
| Llamadas al modelo, todas | 466 (septiembre y octubre), USD 16,41 |
| Costo por análisis en vivo | Mediana de USD 0,066 (13 llamadas de `analyze-client` con Sonnet 5.5) |
| Costo por análisis en lote | Mediana de USD 0,036 |
| Tokens por análisis | Mediana de 3.913 de entrada y 2.478 de salida |
| Tiempo del modelo en vivo | Mediana de 22,1 s y p90 de 25,0 s (las mismas 13 llamadas) |
| Tiempo de la consulta a Proveedor_Info_1 | Unos 41 s de mediana; en uso normal, el p95 diario va de 11 a 57 s (`docs/lecciones.md`) |
| Recomendaciones de personas reales | 105 aprobar, 344 revisar, 14 negar y 15 negar por control de bloqueo: 72% en revisar |
| Score y recomendación | Ya van casi atados: 280 de 287 análisis entre 520 y 745 son revisar, y 99 de 117 sobre 745 son aprobar |
| Equifax | USD 0,40 por consulta (tarifa del negocio, 2026-10-17) |

**No medido:** el tiempo de punta a punta de una evaluación. `analysis_results` no guarda la duración
de la ingesta en ninguno de los 13 análisis en vivo con marco-v28 o v30.

## 4. Los tres objetivos, uno por uno

### 4.1 Costo

Costo por mes, estimado con los tokens medidos y los precios de lista. La calidad de Haiku 5.5 y de
Gemini Decision 1 en este trabajo no está medida.

| Qué | 500 por mes | 1.500 por mes |
|---|---|---|
| Sonnet 5.5 en vivo, como hoy (USD 0,066) | USD 33 | USD 99 |
| Todo con Opus 5.5 (el doble de precio por token) | USD 66 | USD 198 |
| Todo con Haiku 5.5 (unos USD 0,0016) | USD 0,80 | USD 2,40 |
| Gemini Decision 1 como compuerta del texto (~6.000 tokens, USD 0,0006) | USD 0,30 | USD 0,90 |
| Equifax, si todas fueran Plus (USD 0,40) | USD 200 | USD 600 |

- El modelo cuesta la sexta parte que Equifax.
- Un enrutador perfecto entre Sonnet y Haiku ahorraría como mucho USD 33 a 99 por mes.
- Ahorrar en la consulta de Equifax arriesga un crédito de miles de dólares por USD 0,40.

**El costo del modelo no es la palanca.**

### 4.2 Tiempo de respuesta

- **El modelo es un tercio del tiempo y Proveedor_Info_1, dos tercios.** Un modelo de decisión no
  acorta nada: el texto del análisis lo sigue escribiendo un modelo de lenguaje.
- **Las palancas reales, de menor a mayor costo:**
  1. **Mostrar primero lo que calcula el código.** Con el estándar conectado, la salida base sale en
     segundos y el texto de la IA llega después. Es una decisión del flujo, no un modelo.
  2. **Menos esfuerzo de razonamiento.** Se mide con `scripts/comparar-razonamiento.mjs`.
  3. **Opus 5.5 en modo rápido.**
     - Escribe hasta 2,5 veces más rápido.
     - Cuesta USD 8 y 40 por millón: unos USD 0,26 por análisis (estimado).
     - Sólo si una meta de tiempo lo exige.
- **Falta la meta:** cuántos segundos es «rápido» para Básico, Pro y Plus (decisión 7).

### 4.3 Calidad de la recomendación

Las palancas, de más a menos efecto esperado:

1. **El estándar y la capa de hechos** (ya diseñados).
   - El 72% de las recomendaciones es revisar.
   - De 322 casos en revisar, 282 nombran una deuda sin cuota y 195 un ingreso por confirmar: son
     documentos que faltan, no dudas de criterio (`docs/estandar-de-la-institucion.md`, sección 0).
2. **El score tradicional (A).** Hoy el número lo escribe el modelo de lenguaje: el mismo perfil lo
   mueve unos 40 puntos. Una tarjeta da siempre el mismo y se valida contra lo que pasó.
3. **Elegir el modelo que escribe el análisis por calidad medida, no con un enrutador.**
   - Una comparación de Sonnet 5.5, Opus 5.5 y Haiku 5.5 en 30 casos que ya tienen el dictamen del
     jefe de crédito (habilidad `revision-del-analisis`).
   - La cascada que se retiró era con Haiku 4.5; Haiku 5.5 no está medido.
4. **La compuerta de calidad del texto** (sección 8).

### 4.4 El enrutador, descartado

- **Ya se probó y se retiró.** La cascada Haiku → Sonnet, con la banda de 520 a 745, se retiró en
  marco-v24 (`llm-scoring.ts`): los scores coincidían, pero el texto lo escribía Haiku y salió en parte
  en inglés y con nombres de campos.
  - Un modelo de decisión que elige el camino no cambia eso: el texto lo escribe el modelo elegido.
- **No cumple los objetivos.** Ahorra como mucho USD 33 a 99 por mes (4.1) y no acorta el tiempo
  (4.2).
- **No hay con qué entrenarlo.** Para enrutar bien hay que saber en qué casos se equivoca Sonnet, y
  esas etiquetas no existen en cantidad.
- **Si Opus 5.5 resulta mejor en la comparación de 4.3,** usarlo en todos los análisis cuesta entre
  USD 33 y 99 más por mes.

## 5. Alternativa A: el score tradicional (probabilidad de impago)

### 5.1 Qué es

La tarjeta de puntaje de `docs/tarjeta-de-puntaje.md`:

- tramos por variable, con WoE;
- una regresión logística;
- la escala de 1 a 999 y la política aparte.

Da el mismo número siempre, cada punto se explica con una variable y un tramo, y se valida con AUC,
KS, calibración por tramos y PSI. Lo nuevo es de dónde salen los datos: de la cartera de Novacredit en
AWS desde 2021, en vez de esperar a los impagos de la reconsulta del 25/12/2026.

### 5.2 Los datos

- **Población: los requerimientos de Novacredit desde 2021.** Medido el 2026-10-20 en
  `docs/base-aws-originacion.md`, a volver a medir:
  - 389.012 consultas a Equifax con predictor, de 2021-03 a 2026-10, de 278.504 personas;
  - 44.582 requerimientos OK FACTURAR con los datos del crédito.
  - Según el negocio, el 7% de las solicitudes terminó en crédito.
- **El resultado sale del comportamiento mensual interno**, que tiene el negocio.
  - La definición de impago vigente para quien tiene crédito (`docs/laboratorio-guia.md`): más de 90
    días de mora, castigo, reestructuración o demanda judicial.
  - Ventana de 12 meses desde el desembolso.
  - Lista de observación: 15 días o más en el primer año.
- **Variables a t0, lo que existía el día del requerimiento:**
  - Equifax (la consulta se hace al crear el requerimiento, mediana de 0 días);
  - el historial del IESS;
  - el crédito pedido: monto, plazo, cuota, entrada y vehículo;
  - el patrimonio y los egresos declarados;
  - la edad, el género y la geografía, sujetos a la decisión 4.
- **Cortes** (propuesta sin medir):
  - desarrollo con los desembolsos de 2021 a 2023;
  - validación fuera de tiempo con los de 2024 hasta noviembre de 2025, el último mes con 12 meses de
    comportamiento.

### 5.3 Trampas conocidas

- **El ingreso se edita después de la consulta** (`docs/base-aws-originacion.md`, punto 12). El monto
  cambia entre la primera y la última versión en el 25% al 34% de los casos, y en los rechazados se
  baja.
  - El ingreso final lleva la decisión adentro.
  - Hay que usar variables que no dependan de la decisión, o la primera versión (auditable sólo desde
    2026-03-08).
- **Nunca una variable de una consulta posterior.** El buró de hoy ya trae la mora (lección del
  Laboratorio).
- **Equifax cambió de formato.**
  - XML hasta 2025 y JSON desde diciembre de 2025.
  - El historial de cuota y el SRI sólo vienen en el JSON.
  - Sólo sirven las variables que existen en los dos.
- **El predictor de ingresos de Equifax cambió cinco veces en 2026.** No entra como variable sin su
  tramo de fecha.
- **Sesgo de selección.** Sólo el 7% tiene resultado.
  - Para los rechazados, una consulta posterior en AWS (la persona volvió a pedir en otro momento)
    muestra su mora en el sistema.
  - Cuántos la tienen se mide en la fase 0.
- **Producto.** Casi toda la cartera es crédito automotriz con el vehículo detrás (punto 13).
  - Para una institución de consumo sin garantía, la tarjeta no se traslada tal cual: se recalibra con
    sus datos y se vigila con el PSI.
- **«FINALIZADO» no es «facturado»** (negocio, 2026-10-26). El desembolso sale del listado del negocio,
  no de AWS.

### 5.4 Contra qué se compara

- **Lo que Novacredit ya usa:** el score y el predictor de Equifax (`resultado_segmentacion`) y su
  propio `respuesta_modelo`. Si la tarjeta no les gana en la validación fuera de tiempo, no aporta.
- **El score del modelo de lenguaje:** sólo en la muestra de la fase 3 (sección 6.3).

### 5.5 Cómo entra en CrediScope

- **Como una función pura en `_shared/`, con su versión** (por ejemplo `tarjeta-v1`). No llama a ningún
  modelo.
- **Por modalidad:**
  - En Plus, con Equifax, la tarjeta completa.
  - En Básico y Pro falta Equifax, que es buena parte de las variables (decisión 5).
- **Al lado del veredicto de riesgo y de la matriz del estándar.** El nombre en pantalla lo decide el
  negocio (`docs/tarjeta-de-puntaje.md`, sección 6).

### 5.6 El papel de un modelo de decisión en A

Ninguno como estimador:

- la probabilidad de impago se estima y se calibra contra impagos observados;
- con días de mora, saldos y colateral, una regresión sobre los números es más exacta, se repite y se
  explica.

## 6. Alternativa B: la probabilidad de que la recomendación sea certera

### 6.1 Qué quiere decir «certera»

| Recomendación | Es certera si | Se observa |
|---|---|---|
| Aprobar | La persona paga: sin impago en 12 meses | Sí, cuando la institución desembolsó |
| Negar | La persona cae en impago | Sólo si otra entidad le prestó y el buró lo muestra |
| Revisar | No predice un resultado: pide criterio | No aplica |

- **B estima lo mismo que A, con otra información.** Para aprobar, B es la probabilidad de buen pago;
  para negar, la de impago.
  - A estima con variables estructuradas.
  - B, con la lectura del caso completo que hace la IA.
- **La pregunta útil es si la lectura de la IA le agrega algo a A.**

**Otra etiqueta posible es la concordancia** con la decisión de la institución, que está en AWS para
todas las solicitudes. No se recomienda como base, por dos razones:

- **Mide si la IA coincide, no si acierta, y copia las reglas de antes.** Una de ellas es «Zona de
  residencia fuera de políticas internas», con 4.060 rechazos.
- **La decisión guardada no siempre es la que se tomó.** 27 de las 33 solicitudes con «RECHAZAR» en
  `credito-real.json` tienen el crédito en la cartera (`docs/pendientes.md`, 2.20).

Propuesta: el resultado como etiqueta, y la concordancia sólo como indicador.

### 6.2 Por qué no se puede medir con la cartera propia todavía

Con 500 evaluaciones por mes y una conversión como la de Novacredit (7%) salen unos 420 créditos por
año. Con 3% a 8% de impago (sin medir) son 13 a 34 impagos por año: no alcanzan para calibrar en años.
La historia de AWS es el único camino corto.

### 6.3 Cómo se arma con la historia

- **La IA no puede leer la historia como lee hoy.**
  - En producción lee el perfil de Proveedor_Info_1 (52 fuentes), y AWS no guarda esa respuesta a t0.
  - Consultar hoy a una persona de 2021 trae lo que pasó después, y la prueba no vale.
- **Por eso la prueba histórica le da a la IA sólo lo que había a t0:** Equifax, el IESS y la solicitud.
  - Es una variante del marco («marco a t0»), no el de producción.
  - Mide si la lectura de la IA le agrega algo a A con la misma información.
- **Muestra** (propuesta sin medir): unos 3.000 créditos con resultado, todos los impagos y una muestra
  ponderada de los buenos.
- **Las fuentes de la probabilidad, comparadas una contra otra:**
  1. el score de Sonnet 5.5 en una corrida;
  2. la proporción de votos en cinco corridas de Sonnet 5.5;
  3. Haiku 5.5;
  4. Gemini Decision 1, con su probabilidad de aprobar y de negar.
- **Cómo se compara:** cada fuente se calibra igual (isotónica o Platt) con la mitad de la muestra y se
  mide con la otra mitad. Se miran tres cosas:
  - Brier;
  - error de calibración (ECE);
  - cuánto AUC suma sobre A.
- **El calibrador final** es una regresión logística con la probabilidad de A, la recomendación y el
  score de la IA y la celda del estándar.
  - Da siempre lo mismo con los mismos insumos.
  - La fuente que no mejora el Brier fuera de muestra no entra.

### 6.4 Costo de la prueba

Estimado para 3.000 casos de unos 6.000 tokens de entrada.

| Fuente | Costo |
|---|---|
| Sonnet 5.5 en lote, una corrida (USD 0,036, medido) | ~USD 108 |
| Sonnet 5.5 en lote, cinco corridas | ~USD 540 |
| Haiku 5.5 | ~USD 5 |
| Gemini Decision 1 (sólo entrada) | ~USD 2 |

Es el único lugar donde el precio de un modelo de decisión pesa de verdad.

### 6.5 Lo que da en producción

- Cada recomendación sale con su probabilidad calibrada de buen pago.
- Revisar queda sin probabilidad propia: es el caso que pide a una persona.

## 7. Estrategias según el apetito de cada institución

- **Las plantillas del estándar llevan umbrales sobre A y B.** Son Base, Conservadora y Optimista
  (`docs/estandar-de-la-institucion.md`, sección 5). Por ejemplo:
  - desde qué probabilidad de buen pago se otorga la Aprobación Directa;
  - desde cuál se recomienda aprobar;
  - por debajo de cuál se niega.
- **Los umbrales se simulan sobre la historia** con la simulación de política del Laboratorio
  (`lab_simular_politica`). Da, para cada plantilla:
  - la tasa de aprobación;
  - los impagos evitados;
  - los buenos perdidos.
- **La simulación es gratis y se repite:** no llama al modelo.
- **Los umbrales son datos del estándar**, con su versión y su huella. Una institución los cambia sin
  tocar código.

## 8. Dónde entra un modelo de decisión y dónde no

| Uso | Objetivo | Veredicto | Cuándo |
|---|---|---|---|
| Elegir entre modelos (enrutar) | Costo y tiempo | No (4.4) | — |
| Estimar la probabilidad de impago | Calidad | No (5.6) | — |
| Fuente de la probabilidad de B | Calidad | A probar | Fase 3 |
| Compuerta de calidad del texto: ¿usa un atributo protegido como motivo? ¿cita nombres de campos? ¿tiene un positivo que el marco prohíbe? ¿está en otro idioma? | Calidad | A probar contra Haiku 5.5 | Fase 2 |
| Revisión de datos, fuera de producción. Lo que hoy clasifican reglas que crecieron caso por caso: demandas que no son de cobro (`demandas.ts`), rol en una denuncia (`denuncias.ts`), empleador con código 29 (`nombres-ingresos.ts`). Lo que encuentra se vuelve regla, y producción sigue siendo determinística | Calidad de los hechos | A probar | Fase 2 |
| Segunda opinión sobre el margen de la IA (`docs/estandar-de-la-institucion.md`, 4.5): la probabilidad de mantener, bajar o subir. Si no coincide con la IA, el caso va a Revisar | Calidad | Más adelante | Con el estándar conectado |

**Condiciones para sumar un proveedor de modelos de decisión:**

1. Le gana a Haiku 5.5 en la comparación de su fase. Si no, se usa Haiku y no se suma un proveedor.
2. Lo permiten los contratos: con cada institución y, para lo que viene de Proveedor_Info_1, el suyo.
   Le llega el mismo perfil sin identificadores que hoy le llega a Anthropic.
3. Se mide si se repite y cuánto cambia con la redacción:
   - la misma entrada, dos veces;
   - la pregunta con el sí y el no invertidos.
4. Cada pregunta es una versión, como el marco, y entra en la huella del pedido.
5. Nunca el nivel gratuito: en Gemini usa los datos para mejorar sus productos.
6. Se prueba con perfiles que traen delitos y denuncias.
   - Gemini contesta con error cuando el pedido dispara un filtro de seguridad.
   - Con Sonnet 5.5 ya hubo rechazos así («general_harms»).

## 9. Decisiones para el negocio

1. **Base legal de la cartera de Novacredit.** Usarla para construir un score que se va a usar con
   otras instituciones: ¿lo permite su base legal? ¿Alcanza con que salgan sólo los coeficientes?
2. **El contrato con Equifax.** Si permite entrenar un modelo propio con sus respuestas (sin confirmar,
   `docs/base-aws-originacion.md`, sección 5).
3. **La definición de impago y la ventana.** Propuesta: la definición vigente y 12 meses.
4. **Los atributos protegidos.** Si la edad, el género y la zona entran a A y B (E27), y cómo se
   prueba la equidad por grupo.
5. **Básico y Pro, sin Equifax.** Una tarjeta propia con IESS, ingreso y solicitud, o A sólo en Plus.
6. **«Certera».** El resultado (propuesto) o la concordancia con la institución.
7. **La meta de tiempo** de Básico, Pro y Plus.
8. **Los gastos**, cada fase con su propio sí:
   - la fase 2, menos de USD 5, y que los textos sin identificadores salgan a Google para la prueba;
   - la comparación de modelos de 4.3, unos USD 6;
   - la fase 3, según las fuentes elegidas (6.4).

## 10. Fases

| Fase | Qué | Costo | Necesita | Termina con |
|---|---|---|---|---|
| 0 | Medir AWS desde 2021 y el archivo del comportamiento: solicitudes por año, créditos, impagos por cohorte, qué parte tiene Equifax a t0 y cuántos rechazados tienen una consulta posterior | 0 (sólo lectura) | El archivo del negocio y su formato; espacio fuera de la base (el plan Free está cerca de su techo) | Una tabla «¿alcanza?». Propuesta sin medir: 300 impagos para el desarrollo y 100 para la validación fuera de tiempo |
| 1 | Score A fuera de línea, en Python como el predictor de ingresos | 0 en modelos | Decisiones 1 a 5 | Su ficha, AUC, KS, calibración y PSI contra Equifax y Novacredit |
| 2 | Compuerta del texto y revisión de datos: Haiku 5.5 contra Gemini Decision 1 | Menos de USD 5 | Decisión 8 | Qué atrapa cada uno, y si se repite |
| 2b | Comparación de modelos para el análisis: Sonnet 5.5, Opus 5.5 y Haiku 5.5 en 30 casos con dictamen | Unos USD 6 | Decisión 8 | Qué modelo escribe y recomienda mejor |
| 3 | B: muestra histórica, marco a t0, fuentes de probabilidad y calibrador | USD 2 a 540, según las fuentes | Fase 1 hecha y decisión 8 | Qué fuente entra, con su Brier y su ECE |
| 4 | Umbrales por plantilla con la simulación de política | 0 | A y B | Por plantilla: aprobación, impagos evitados y buenos perdidos |
| 5 | Conectar: la tarjeta en `_shared/`, B junto a la recomendación y los umbrales en el estándar | Desarrollo | El estándar conectado | Versiones nuevas de estructura y marco, medidas en seco |

- La fase 0 va primero.
- Las fases 2 y 2b pueden correr en paralelo con la 1.
- Bajar datos de AWS sigue la regla de siempre: cada tanda, con el sí del negocio.
- Lo extraído vive fuera de git, en `research/`.

## 11. Lo que esta propuesta no resuelve

- **El tiempo de Proveedor_Info_1**, que es dos tercios de la espera.
- **El paso a una institución de consumo sin garantía.** La tarjeta de Novacredit se recalibra con sus
  datos.
- **Una probabilidad para revisar.** Revisar no la tiene.
- **Que los modelos de decisión estén calibrados.** No hay una medición propia: la da la fase 3.

## Fuentes

- Google, [codelab de la API de decisiones](https://codelabs.developers.google.com/getting-started-with-gemini-decisions-api)
- HoneyHive, [Gemini Decision: tipos de pregunta, límites y precios](https://www.honeyhive.ai/learn/gemini-decision) (2026-11-12)
- eesel, [comparación de Gemini, OpenAI y Jev](https://www.eesel.ai/blog/gemini-decisions-api) (2026-11-24)
- DataCamp, [Jev: el modelo de TypeSafe](https://www.datacamp.com/blog/system-one-models-jev)
- Baseten, [Mammoth-1 y Elephant-1](https://baseten.co/blog/mammoth-1-and-elephant-1-frontier-decision-models)
- arXiv [2610.00346](https://arxiv.org/abs/2610.00346): modelos de decisión contra clasificadores entrenados
- arXiv [2610.24692](https://arxiv.org/abs/2610.24692): probabilidades nativas en triaje clínico
- arXiv [2610.14404](https://arxiv.org/pdf/2610.14404): ataques por la interfaz a modelos de decisión
- Anthropic, [notas de versión de la API](https://platform.claude.com/docs/en/release-notes/overview)

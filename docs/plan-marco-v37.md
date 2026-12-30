# Plan de la tanda de marco-v37

La versión mayor del marco del modelo con la que se conectan las piezas que la ola 3 dejó en el código sin
conectar. El negocio aprobó armar el plan el 2026-11-30. **Es un plan: no se construyó, migró, desplegó ni
recalculó nada, y no se llamó al modelo.** Cada paso pide su sí: fusionar, migrar, desplegar, recalcular y
gastar en el modelo, nombrando la acción.

**Estado de partida, medido el 2026-12-01** (una consulta de sólo lectura y dos secos):

- Base en la migración **156**. Funciones con el sello **`65f32cf1641b`**, desplegadas el 2026-11-30 sobre
  el esquema 156. En el código, `ESQUEMA_MINIMO` sigue en 154.
- En producción: marco-v36, estructura-v33 y `capacidad-v7`. La escalera, sin conectar, es `capacidad-v8`.
- **Ningún análisis del modelo en noviembre** (`analysis_results` desde el 2026-11-01: 0). El último
  es del 2026-10-31.
- 3.766 personas reales con perfil.

---

**Actualización del 2026-12-22: las decisiones de la sección 3 están contestadas.** El negocio aceptó todas las
recomendadas: V1 a V7, V9 a V14 y los textos. Además:
- **Margen del 3a en la Base:** 20%, y la cuota de bancos estimada cuenta. Si el veredicto depende de ella, la
  salida base (paso 3) pide el estado de cuenta de esa deuda.
- **Oferta cuando no alcanza:** sale del peldaño que da más monto, diciendo cuál.
- **V18:** el Ingreso Estimado Máximo es el mayor ingreso que dan los peldaños; es informativo.
- **Las fechas de este plan ya no valen** (la v37 no salió el 2026-12-23). El orden de los pasos sigue igual; los
  pasos 1 y 2 van en un solo despliegue con el cambio de Diners (#243).

**Avance al 2026-12-23:** pasos 1 y 2, en producción (falta publicar el modelo del adicional). Paso 3, construido y medido: los resultados y
los dos huecos que mostraron los casos de oro están en `docs/estandar-de-la-institucion.md`, 7.7. El negocio los
decidió el 2026-12-23 y están aplicados (7.8): la mora del buró (que después pasó entera al nivel de riesgo, 7.9) y quien ya paga más que lo verificado, que no
toma deuda nueva sin sustento. **Para el paso 5:** la capacidad de la pantalla tiene que decir lo mismo que la salida base en quien ya paga demasiado.

**Paso 4a, primera parte (2026-12-23, sin conectar):** `_shared/perfil-del-modelo-v37.ts` arma el perfil de la v37 con el null y su marca, las
lecturas, P61, V11 y E9-1. Medido sobre las 3.766 con `medir-lecturas.mjs --deposito`: ninguna falla, y el mensaje de la v36 igual en todas. 787
tienen algún campo sin respuesta, y en 32 lo que vio otra fuente llega aparte (`loQueSeVio`): sin eso se perdía una mora del BIESS de 184 días.
**Segunda parte (2026-12-23, sin conectar):** `diasDesdeElReporte` y `_shared/veredictos-del-modelo-v37.ts`: la salida base con su margen, el riesgo con
atenuantes y agravantes, y la capacidad. Sólo códigos y cifras: en 2.995 personas, 949 caracteres de media y ninguna falla
(`medir-salida-base.mjs`).
**El bloque del ingreso (2026-12-24, sin conectar), con el que el 4a queda completo:** `ingreso` lleva lo verificado, el total estimado con el rango del
80% y la diferencia. Informa y no entra en la capacidad. Mientras el predictor nuevo no pase su examen dice `no_calculado`; sin rastros,
`sin_informacion_suficiente` y ningún monto. `ingreso-v1` no va ahí: es un mínimo certificado, no un total.

**Paso 4b (2026-12-23, sin conectar):**
- `_shared/marco-interpretativo-v37.ts`: el texto sale de marco-v36 por cortes marcados, con y sin buró. La v36 no cambia.
- `_shared/analisis-v37.ts`: el pedido, la respuesta y las columnas que se guardarían. La IA contesta una de las seis salidas; el código
  la acepta sólo dentro del margen y con un dato que exista en lo que leyó. Si no, queda la salida base y se guarda qué propuso y por qué no
  valió. La recomendación de tres valores sale de la salida, con la equivalencia de `api/openapi.yaml`.
- Medido sin llamar al modelo (`medir-salida-base.mjs`): 2.995 personas, las tres plantillas y las seis respuestas posibles, ninguna falla.
  El pedido entero baja de 48.660 a 46.189 caracteres de media, con el mensaje más largo y el marco más corto.
- **El texto del bloque del ingreso**, desde el 2026-12-24. **Falta de 4b sólo** la migración, que se escribe al desplegar con el número libre de ese día.
- **Decidido el 2026-12-23:** el nivel de riesgo mira también Equifax (reemplaza a V6), así que la banda del score y la salida base ya
  cuentan esa mora: no hay un Negar con un score alto. Construido y medido en `docs/estandar-de-la-institucion.md`, 7.9.

**Paso 5 (2026-12-24, sin conectar):** el análisis, el historial, el expediente y la solicitud muestran la salida con su nombre, el rango del score,
el crédito con que se midió, la oferta, los requisitos, el motivo si la IA se movió, y el riesgo, la capacidad, el ingreso y el historial según las
reglas. Un análisis anterior se ve igual que antes. Los nombres, en `_shared/textos-de-la-salida.ts`.
- La migración suma dos columnas a las de `columnasDeLaV37()`: `banda_del_score` y `condiciones_medidas` (sin ella se vería una oferta sin decir
  que se midió con el crédito de referencia).
- La bandeja, Monitoreo y la línea de tiempo del expediente siguen con la recomendación de tres valores (V14).
- **La capacidad dice lo mismo que la salida base** en quien ya paga más que su sueldo (`capacidad-v10`, sin desplegar; los números, en
  `docs/estandar-de-la-institucion.md`, 7.8). Cambia lo que ve el analista aunque la v37 no esté conectada.
- **Falta:** verlo con una sesión real.
- **Aprobados por el negocio el 2026-12-24:** los cuatro niveles de riesgo y los nombres nuevos de la capacidad («Alcanza justo», «Con otro monto o plazo»), del ingreso («Sin verificar»,
  «Sin evidencia») y del historial («Probado», «Corto»).

## 0. Resumen

- **Entra:**
  - la escalera del ingreso en la capacidad (el simulador, la solicitud y la API) y en lo que lee el modelo,
    con el peldaño 3a con margen (lo que la persona paga al día como prueba de ingreso; decidido por el
    negocio el 2026-12-01);
  - el adicional del dependiente con RUC activo (peldaño 4 compuesto);
  - el veredicto de riesgo (E10) y la salida base del estándar de la institución, con el margen de la IA y
    las seis salidas;
  - el null con su marca en lo que lee el modelo;
  - las lecturas de E11 en lugar de 23 tramos del marco;
  - lo que `docs/pendientes.md` dejó «para la v37»: P61, el aviso de E9 sobre la institución, F16 y los
    textos (sección 1.2).
- **No entra:** los peldaños 2 y 6, el ingreso adicional por corroborar (C1 a C9), el contrato neutro del
  buró, las etapas B de seguridad social, patrimonio e identidad, la carga según el riesgo sobre el neto
  disponible (C2) y el bloque `analisis` de la API (sección 1.3).
- **La pieza más grande que falta construir** es la que combina los veredictos en la salida base (la
  matriz, las celdas, los límites, la Aprobación Directa y el margen de la IA). Los veredictos y el estándar
  como dato ya están; esa pieza no.
- **Ocho pasos (0 a 7)**, ocho PR además de éste, una migración y dos despliegues:
  - el primer despliegue lleva la escalera y el adicional, sin el modelo;
  - el segundo lleva la v37.
- **Costo estimado del modelo: unos USD 6** (de 4,65 a 6,50 en 109 a 117 llamadas): el banco de casos de oro,
  la muestra del estándar y la llamada que comprueba el despliegue (sección 4). Ningún lote sobre la cartera.
- **Fechas:**
  - la escalera y el adicional, en producción el **2026-12-09**;
  - **la v37, el 2026-12-23**;
  - con una vuelta más del banco o una decisión que se demora, el 2026-12-30 (sección 5).
- **Decisiones que le quedan al negocio:** trece (V1 a V7 y V9 a V14), más los textos de pantalla (sección
  3). V8 y las cuatro del 3a con margen (V15 a V18) quedaron decididas el 2026-12-01; de V18 falta confirmar
  cómo se lee el «Ingreso Estimado Máximo».

---

## 1. Qué entra y qué no

### 1.1 Las piezas que pidió el encargo

| Pieza | Documento | Estado real en `main` (2026-12-01) | Entra |
|---|---|---|---|
| **La escalera del ingreso** (paso 7) | `docs/escalera-del-ingreso.md`, 5 | `evaluarEscalera()` y `armarIngresoDelPerfil()` existen, con `CAPACIDAD_CON_ESCALERA_VERSION = "capacidad-v8"`. **Nada la usa**: `capacidadDeLaSolicitud()` (la solicitud, la API y el sandbox) y la función `capacidad-de-pago` (la pantalla) siguen con `evaluarCapacidad()` y `CAPACIDAD_VERSION = "capacidad-v7"`. Los peldaños 2 (documento) y 6 (referencia) salen vacíos (`documento_sin_construir`, `tabla_de_referencia_sin_construir`). Ver el seco abajo | **Sí**, en dos partes: la capacidad en el paso 1, sin el modelo; lo que lee el modelo, en el paso 4 |
| **El peldaño 3a con margen** (sumado el 2026-12-01) | `docs/propuesta-adicional-del-dependiente.md`, 11.4 y 11.5 (#236, abierto) | Hoy el 3a toma lo que se ve al día dividido por 0,75 y no crea espacio. El negocio aceptó el 2026-12-01 que lo que la persona paga al día cuente como prueba de ingreso, con un margen m: el ingreso que prueba es lo que paga al día por (1 + m) dividido por la carga máxima. Sin construir. Medido en los 715 dependientes con RUC activo (con m = 10%): con buró, alcanzan 50 de 108 (hoy 6); sin buró, 53 si la cuota estimada de bancos no cuenta como pagada y 437 si cuenta. Es una regla para todos, no sólo para ese grupo | **Sí**, en el paso 1 (los mismos archivos que la escalera). V15 a V18, decididas el 2026-12-01 |
| **El peldaño 4 compuesto del adicional del dependiente con RUC** | `docs/propuesta-adicional-del-dependiente.md`, 9 y 11 (#232, #233, #235) | El peldaño compuesto está en la escalera y la fracción en las plantillas (50%, 75% y 100%). La 156 está aplicada y los dos modelos, publicados como **candidatos** el 2026-11-30. `estimar-ingreso` toma el modelo vigente del nivel 1 sin mirar `tipo`, y `ESQUEMA_MINIMO` está en 154. Medido en seco (#235): de 715 dependientes con RUC activo, cambian de veredicto 5, 10 y 13 según la plantilla | **Sí**, en el paso 2 (frente Ingreso), y llega a producción con la escalera |
| **El veredicto de riesgo (E10)** | `docs/estandar-de-la-institucion.md`, 2 y 2.6 (#214, #215, #217, #222) | Funciones puras en `_shared/riesgo/`, con una prueba por decisión de R2 a R4. Sin conectar: «ni el análisis, ni el perfil del modelo, ni la pantalla lo leen». Con buró sólo cambian algunas señales; el resto espera el contrato neutro del buró | **Sí**, sin buró. Con buró, decisión V6 |
| **El estándar de la institución** | `docs/estandar-de-la-institucion.md`, 1 y 4 (#211) | La forma, las tres plantillas, el validador y `lecturaDeLaEscalera()` están en `_shared/estandar/`. La tabla 155 está aplicada y vacía. **Falta el combinador**: la matriz da la salida base, las celdas y los límites la acotan, y se suman la Aprobación Directa, el margen de la IA y los requisitos. Tampoco corrió el seco de la salida base (etapa 1 de 7.1) | **Sí**, en el paso 3 (construirlo y medirlo) y el paso 4 (que el modelo lo lea) |
| **El null con su marca** | `docs/capa-de-hechos.md`, 4.1 y 6.1; `_shared/campos-sin-dato.ts` | Diez grupos traen `camposSinDato`. `conLosValoresDeAntes()` los devuelve a lo de antes en 15 archivos: 11 de `_shared/` (el perfil del modelo, la capacidad, la escalera, el predictor, las columnas del perfil, los nombres de ingresos, el perfil laboral, `fuentes-ingreso.ts`, los eventos entre consultas y el sandbox) y 4 pantallas | **Sí, en el perfil del modelo**. La capacidad, decisión V7. El predictor se queda como está, porque se entrenó con los valores de antes |
| **Las lecturas de E11** | `docs/capa-de-hechos.md`, 11 (#197, #200, #203) | 30 lecturas en `hechos/senales/lecturas.ts`, todas con `llegaAlModelo: false`. `hechos/senales/marco-v37.ts` lista los 23 tramos que la v37 saca: 9.533 caracteres (~4.020 tokens), de los que vuelven 891 de criterio (~380). Estimado con los 20 tramos de E11: unos 2.400 tokens menos por análisis, con las lecturas de cada persona sumadas | **Sí**, en el paso 4 |

**El seco de la escalera, repetido hoy** (`node scripts/medir-escalera.mjs`, 3.766 personas, sin buró, contra
`capacidad-v7`):

- **Cambian de veredicto 152 (4%).** Por qué:
  - 129 porque la renta (3b) da un ingreso que hoy no se mide;
  - 18 porque los aportes no contestaron: hoy se lee el parcial y la escalera dice «sin medir»;
  - 4 por el aporte sobre el Ingreso Mínimo SBU;
  - 1 por el aporte propio que ya no se suma al sueldo (D3).
- **Hacia dónde:** 105 pasan de «sin medir» a «no alcanza», 16 de «no alcanza» a «sin medir», 11 de «no
  alcanza» a «alcanza» y 8 de «sin medir» a «alcanza»; los otros 12, entre «justo» y los demás.
- **El peldaño 4 con fracción 0% no cambia ningún veredicto.**
- Sólo una persona tiene una solicitud con Ingreso declarado: D4 (el declarado ya no reemplaza al sueldo)
  casi no se puede medir en la base.

### 1.2 Lo que `docs/pendientes.md` y los documentos dejaron «para la v37»

| Punto | Dónde | Qué hace la v37 | Entra |
|---|---|---|---|
| Null y marca de los grupos bancario, cooperativas, judiciales, penal, cumplimiento, institución, laboral e ingresos | `pendientes.md` (capa de hechos, etapas B de v25 a v31) | Sacar `conLosValoresDeAntes()` de `armarPerfilDelModelo()`. El marco dice «no se pudo obtener información» y nunca «no tiene» (la regla de marco-v32) | Sí |
| P61: el avalúo de los vehículos | `capa-de-hechos.md`, 4.5 | `valorAvaluoVehiculos` no llega y el marco pierde su oración (264 caracteres); queda «no tener patrimonio no es negativo». Medido: difieren del colateral en 1.464 de 2.196 personas con vehículos | Sí; las tres sumas de precios, decisión V11 |
| E9, punto 1: la operación con la institución ya está en la deuda de bancos | `capa-de-hechos.md`, 10.5 (decidido el 2026-11-22) | El modelo lo lee cuando aparece `dif.inst.posible_en_bancos` (1.606 personas) | Sí |
| F16 / E9, punto 2: «S» como obligado a llevar contabilidad | `pendientes.md`, 18.3; `capa-de-hechos.md`, 10.5 | `fuentes-ingreso.ts` usa `obligadoALlevarContabilidad()` de `ruc.ts` (una sola regla). Es fuentes-v13, con el recálculo de 19 personas | Sí, en un PR chico (paso 4c) |
| p3 y P67: la cartera de la institución es referencia cualitativa | `marco-interpretativo.ts`; `pendientes.md`, 2.20 | El marco deja de decir que el Comportamiento Interno «pesa como el buró o más». Se resalta y se contrasta, sin entrar al riesgo ni a la capacidad | Sí |
| Lo que el #151 dejó para la versión mayor (el borrador está en `cd61f36`) | `marco-interpretativo.ts`, comentario de la v36 | Al perfil del modelo llegan el lugar del ingreso estimado (p7), el tramo de carga, `diasDesdeElReporte` (la antigüedad de la consulta de Equifax) y la capacidad | Sí, como el bloque `ingreso` de la escalera |
| C4: garante y colateral | `estandar-de-la-institucion.md`, 8 | El modelo sólo menciona el patrimonio que podría apalancar | Sí (texto) |
| `antiguedadEmpleoActualMeses` en null | `pendientes.md`, 2.4 | Un texto: también quiere decir «su afiliación vigente no es trabajo» | Sí (texto) |
| Fuentes obligatorias, sesión 5 | `propuesta-fuentes-obligatorias.md`, 10 y 12 | Sacar «si varios temas clave están sin consultar, acercá el score al centro», que es texto muerto. El estado nuevo en `estadoPorFuente()` y la migración de las vistas 118 y 125 no entran | La frase, sí; el resto, decisión V10 |
| P60: la afiliación al IESS | `capa-de-hechos.md`, 4.5 | Sale del marco cuando `seguridadSocial` pase a la etapa B. Sin la etapa B, el modelo lee el mismo valor de hoy | No (va con su etapa B) |

### 1.3 Lo que no entra, y por qué

- **El peldaño 2 (el documento validado; I8, C6).** Pide una tabla nueva y un campo en la solicitud, con su
  migración. Es el paso 8 de la escalera. Mientras tanto la mejora sigue diciendo «con un documento que
  pruebe lo declarado alcanzaría hasta USD X».
- **El peldaño 6 (la referencia del tipo de persona).** Es sólo de pantalla (I10) y no llega al modelo.
- **El ingreso adicional por corroborar (C1 a C9 de `docs/ingreso-adicional-por-corroborar.md`).** Está sin
  construir: `armarIngresoAdicional()` no existe. Su C9 es la versión siguiente del marco.
- **El contrato neutro del buró** (`capa-de-hechos.md`, 7) y las lecturas de la sección del buró. Están sin
  construir, y el bloque `buroEquifax` del modelo sigue como hoy. Pasarlo a nombres neutros es otra versión
  del marco.
- **Las etapas B de seguridad social, patrimonio (inversiones) e identidad, y E9-6** (las edades a la fecha
  de la consulta). Cambian el perfil guardado, cada una con su versión de la estructura y su recálculo (E9-6
  rearma 3.232 perfiles). No hace falta mezclarlas con la versión del marco.
- **La carga según el riesgo sobre el neto disponible (C2).** El neto disponible no se arma: falta de dónde
  sale el gasto del hogar, y `cargaMaximaSegunElRiesgo()` no la lee nadie. La v37 mide con la carga de la
  plantilla sobre el ingreso aceptado, como hoy (decisión V5).
- **No mandar los campos en `false` o 0 (P76).** Con el null y su marca, un campo que falta se confundiría
  con «sin dato».
- **Avisos del control por una fuente caída** (lista negra, listas de control, judiciales). Son obligatorias,
  y con una caída el análisis no corre (el freno de las 21). No cambia nada de lo que lee el modelo.
- **El bloque `analisis` de la API.** El contrato está aprobado y hoy contesta `null`: se llena con la Fase 1
  de la API (`pendientes.md`, 1.2), después de la v37. La capacidad de la API sí cambia en el paso 1.
- **También quedan afuera:**
  - R1 (en pausa);
  - el reintento que pide sólo lo que faltó (D3 b);
  - el marco por institución (apagado);
  - los modelos de decisión (#234);
  - el Laboratorio;
  - un lote del modelo sobre la cartera (sección 4).
- **La comparación de marco-v30, v34 y v35** (`pendientes.md`, 2.1) la reemplaza el banco de casos con la
  v37: se propone cerrarla.

---

## 2. El orden

### 2.1 Los pasos

| Paso | Qué | PR | Migración | Despliegue | Recálculo | Lo prueba | Lo bloquea | Fecha |
|---|---|---|---|---|---|---|---|---|
| 0 | Las decisiones de la sección 3 | Este | — | — | — | — | El negocio | 2026-12-03 |
| 1 | La escalera en la capacidad (`capacidad-v8` pasa a ser la vigente), con el 3a con margen | 1 | Ninguna | D1 | Ninguno de perfiles | `deno test`, `medir-escalera.mjs`, Redocly, textos, UX | V3, V7 y los textos de la escalera | PR 2026-12-08; D1 2026-12-09 |
| 2 | El adicional del dependiente en producción | 1 | Ninguna (la 156 ya está) | D1 | Estimaciones de 715 personas, si la capacidad lee la guardada | `deno test`, `medir-adicional-del-dependiente.mjs` | El paso 1 para que tenga efecto | PR 2026-12-04; D1 2026-12-09 |
| 3 | La salida base del estándar y su seco | 1 | Ninguna | Con la v37 | Ninguno | `deno test` por casilla, seco con las tres plantillas, casos de oro sin modelo | V1 a V4 | PR 2026-12-09; el negocio lo mira el 2026-12-11 |
| 4 | marco-v37: lo que lee y contesta el modelo (4a perfil, 4b marco y respuesta, 4c F16) | 3 | La próxima libre (hoy, la 157) | Con la v37 | F16: 19 personas | `validar-perfil-del-modelo.mjs`, `medir-lecturas.mjs`, el banco en seco | El paso 3 (para 4b), el paso 1, V6 a V13 | PR 4a 2026-12-11; 4b y 4c 2026-12-17 |
| 5 | Las pantallas de las seis salidas | 1 | Ninguna | Con la v37 (es la pantalla) | — | Textos, formatos, UX a 1280, 768 y 414 | V14 y los textos | PR 2026-12-17 |
| 6 | El banco de casos de oro con el modelo, la muestra y la revisión a ciegas | 1 (el banco) | — | — | — | `correr-banco-de-casos.mjs`, la muestra en lote, `revision-del-analisis` | El sí al gasto; V13 | 2026-12-17 a 2026-12-22 |
| 7 | El despliegue de la v37 | — | La del paso 4, con el corredor | D2 | F16 (19) | Una llamada, `auditar-seguridad.mjs`, `revisar-datos.mjs` | Los pasos 3 a 6 en verde y el sí | **2026-12-23** |

Son ocho PR además de éste: uno por cada paso del 1 al 6, y tres en el 4. El paso 7 no lleva PR propio:
anota el estado en `pendientes.md`.

### 2.2 Cada paso

**Paso 1. La escalera en la capacidad (sin el modelo).**

- **Qué:**
  - `capacidadDeLaSolicitud()` y la función `capacidad-de-pago` llaman a `armarIngresoDelPerfil()` y a
    `evaluarEscalera()`;
  - `conIngresoDeclarado()` deja de reemplazar al sueldo (I4);
  - el veredicto, la oferta, el ingreso necesario y la mejora salen de la escalera;
  - `CAPACIDAD_VERSION` pasa a `capacidad-v8` y queda una sola constante.
- **Dos cosas que la sesión resuelve y dice en el PR:**
  - de dónde lee la escalera la estimación del predictor (la última fila de `estimaciones_de_ingreso` de la
    persona, o calculada al vuelo con el modelo vigente);
  - cómo se carga el estándar de la base: la fila de la plantilla elegida en `estandares_de_institucion`
    (V3), que se inserta con su sí porque escribe en producción.
- **La carga** sigue siendo la de la plantilla sobre el ingreso aceptado (V5).
- **El 3a con margen** (`propuesta-adicional-del-dependiente.md`, 11.5; decidido el 2026-12-01, V15 a V18):
  - lo que paga al día por (1 + m), dividido por la carga máxima, pasa a crear espacio;
  - el margen m es un parámetro del estándar: Conservadora 10%, Base 20% y Optimista 30%, con su validador;
  - sin buró, la cuota de bancos estimada sobre el saldo cuenta como pagada si Proveedor_Info_1 no muestra
    atraso, en la Base y la Optimista y con el aviso de que es estimada; en la Conservadora, no (otro
    parámetro de la plantilla);
  - «al día», con buró: ningún día de mora en ninguna operación del titular, ni hoy ni en los últimos 6 meses
    de la historia mensual de Equifax. Sin buró: ninguna deuda en atraso ni una calificación peor que A1;
  - sostiene el peldaño más fuerte con el que alcanza, como hoy: el 3a con margen es uno más.
  - **El Ingreso Estimado Máximo** (nombre del negocio, V18) se muestra siempre al analista como tope final.
    La interpretación, **por confirmar con el negocio**, es el mayor ingreso que dan los peldaños, mostrado como
    máximo. Se parece a la capacidad máxima informativa que la escalera ya calcula (`capacidadMaxima`) y no
    cambia el veredicto.
  - **Lo construye esta sesión, no el frente Ingreso**, porque son los mismos archivos de la escalera: así no
    hay dos escritores en `escalera-del-ingreso.ts`, `capacidad-de-pago.ts` ni `_shared/estandar/`.
  - `medir-escalera.mjs` lo mide en la cartera entera, con cada plantilla. La medición de 11.5 es sólo de los
    715 dependientes con RUC activo.
- **Toca:**
  - de `_shared/`: `capacidad-de-pago.ts`, `capacidad-de-la-solicitud.ts`, `escalera-del-ingreso.ts` (el 3a),
    `estandar/` (el parámetro del margen y el validador), `pasos-de-evaluacion.ts` y `sandbox-pasos.ts`;
  - `functions/capacidad-de-pago/` y `functions/evaluar-solicitud/`;
  - `api/openapi.yaml`, el bloque `ingreso` de `RespuestaDeCapacidad`, que ya está diseñado;
  - `src/pages/CapacidadDePago.jsx`, `src/pages/Solicitud.jsx` y `src/components/credito/`;
  - un archivo nuevo para leer el estándar vigente.
- **Recálculo:** ninguno de perfiles. Las solicitudes ya evaluadas quedan con su `capacidad-v7`.
- **Lo prueba:**
  - `deno test`, con la paridad con la v7 para un dependiente sin declarado;
  - `medir-escalera.mjs`, que tiene que repetir los 152 de 3.766 o explicar la diferencia;
  - Redocly en modo estricto, `revisar-textos.mjs` y `probar-formatos.mjs`;
  - la revisión de UX con capturas.
- **Sesión:** Sonnet.

**Paso 2. El adicional del dependiente en producción (frente Ingreso).**

- **Qué:**
  - `estimar-ingreso` elige el modelo vigente por `tipo` (la columna de la 156);
  - pide el adicional (`conAdicional`) para el dependiente con sueldo verificado y RUC activo;
  - `ESQUEMA_MINIMO` sube a 156;
  - `adicional-v1` y `adicional-v1-sin-buro` pasan a vigentes con `publicar-modelo-de-ingreso.mjs`, que
    escribe en la base y en Storage, con su sí.
- **Toca:** `functions/estimar-ingreso/`, `_shared/estimacion-de-ingreso.ts` y `_shared/version-esquema.ts`.
  El nombre de pantalla, «Dependiente con Ingresos Adicionales», ya lo decidió el negocio el 2026-12-01 (#236).
- **No toca** `escalera-del-ingreso.ts`, `capacidad-de-pago.ts` ni `_shared/estandar/`: el 3a con margen es del
  paso 1.
- **El ingreso de este grupo sale del predictor** (negocio, 2026-12-01): la declaración del SRI no es el camino
  para el dependiente con RUC activo. Sigue como mejora (peldaño 2), no como requisito.
- **Recálculo:** si el paso 1 lee la estimación guardada, `estimar-ingresos-en-lote.mjs` rehace la de los 715
  dependientes con RUC activo. No usa el modelo de lenguaje (los árboles corren en el código) y escribe en
  la base, con su sí.
- **Lo prueba:** `deno test` y `medir-adicional-del-dependiente.mjs` (5, 10 y 13 de 715).
- **Quién:** lo lleva el frente Ingreso (la sesión A14), que espera esta fecha.

**Paso 3. La salida base del estándar (sin el modelo).**

- **Qué:** una función pura en `_shared/estandar/` que recorre la sección 0 del estándar y devuelve la salida
  base con su motivo, los requisitos, la oferta y el margen que le queda a la IA:
  - los controles y la completitud;
  - el nivel de riesgo de `calcularVeredictoDeRiesgo()`;
  - el peldaño y el veredicto de `evaluarEscalera()`;
  - la celda, la matriz y los límites;
  - la Aprobación Directa (V4);
  - el margen: S1 un escalón; R3-9, con mora de hoy, como mucho Revisar; R4-14, para subir cita uno de los
    tres primeros atenuantes.
- **El seco** (`scripts/medir-salida-base.mjs`, sólo lee) cubre las etapas 1 y 2 de 7.1:
  - las 3.766 personas (y las 444 con recomendación) con las tres plantillas y el crédito de referencia;
  - la tabla de la recomendación de hoy contra la salida base, con el motivo de cada salto, y las
    condiciones de 7.3;
  - los 25 casos de oro contra la salida base, sin el modelo (`c-b03f091d` con la Base y la Conservadora:
    V13).
- **Toca:** archivos nuevos en `_shared/estandar/` y `scripts/`. `_shared/riesgo/` y la escalera sólo se
  leen.
- **Sesión:** Opus.

**Paso 4. marco-v37: lo que lee y contesta el modelo.** Va en tres PR que se fusionan juntos.

- **4a, el perfil del modelo** (`perfil-del-modelo.ts`, `hechos/senales/lecturas.ts`,
  `scripts/validar-perfil-del-modelo.mjs` y `scripts/medir-lecturas.mjs`):
  - el null y su marca en los diez grupos;
  - las lecturas que se cumplen o no se pueden medir, con su código y su texto;
  - el bloque `ingreso`: el peldaño que sostiene, el ingreso necesario, la mejora y el peldaño 4 compuesto
    rotulado «estimado» y «sin verificar»;
  - la capacidad de lo pedido o del crédito de referencia;
  - `diasDesdeElReporte`;
  - el veredicto de riesgo con señales, atenuantes y agravantes;
  - la salida base y su margen;
  - P61 y E9-1.
  - Lo que no depende del paso 3 (el null, las lecturas, P61 y E9-1) puede empezar antes.
- **4b, el marco y la respuesta:**
  - `marco-interpretativo.ts`: `MARCO_VERSION` pasa a marco-v37 y salen los 23 tramos de
    `TRAMOS_QUE_SACA_LA_V37`, con su línea de criterio;
  - los textos de la sección 1.2;
  - las marcas de `marco-por-cliente.ts` y la prueba de la v36 pasada a la v37;
  - el esquema de respuesta en `llm-scoring.ts`: la `salida` (seis), la `recomendacion` con la equivalencia
    de S3, la banda del score (S2) y el motivo si la IA se mueve;
  - `fila-del-analisis.ts`.
  - **Migración**, la próxima libre (hoy sería la 157; el número se toma al aplicarla):
    - la fila de marco-v37 en `scoring_rules_versions`;
    - columnas al final de `analysis_results`: la salida, la salida base, la versión y la huella del
      estándar, los tres veredictos y el movimiento de la IA;
    - `ESQUEMA_MINIMO` a ese número.
- **4c, F16** (`fuentes-ingreso.ts`): **construido el 2026-12-23** como fuentes-v13 (la v12 salió antes, con la renta), con el recálculo después de desplegar
  (`recalcular-fuentes-ingreso.mjs`).
- **Lo prueba:**
  - `deno check` y `deno test`;
  - `validar-perfil-del-modelo.mjs` (sin identificadores, 0 fallas);
  - `medir-lecturas.mjs` (el tamaño del mensaje);
  - `correr-banco-de-casos.mjs` en seco: el flujo, el pedido armado y el costo.
- **Sesiones:** 4a Sonnet, 4b Opus, 4c Haiku.

**Paso 5. Las pantallas de las seis salidas.**

- **Qué:** el análisis y la solicitud muestran:
  - la salida con su nombre de pantalla (Aprobación Directa, Aprobar, Cambio de Condiciones, Aprobado con
    Requisitos, Revisar, Negar);
  - el score con su banda;
  - el motivo si la IA se movió;
  - los tres veredictos.
- **Cuánto se extiende:** la bandeja, Monitoreo y el estado de la persona siguen con aprobar, revisar y
  negar por la equivalencia (V14).
- **Toca:** `src/components/RecomendacionBadge.jsx`, `IndicadoresAnalisis.jsx`, la pantalla del análisis y
  `src/pages/Expediente.jsx`. `src/components/credito/` se toca sólo con el paso 1 ya fusionado.
- **Sesión:** Sonnet, con la habilidad `revision-ux`.

**Paso 6. El banco de casos de oro con el modelo.**

**Lo hecho sin costo (2026-12-24):** `node scripts/correr-banco-de-casos.mjs --v37` arma el pedido de la v37 de cada caso y compara la salida
con `salida_version_mayor`; si no coincide, dice si la diferencia es de las reglas o de la IA. En seco: 17 de 25 casos llegan al modelo y una
corrida cuesta unos USD 1,23. La salida base contra la que fijó el negocio, cuando la IA no llega con su margen:
- `c-40d771e1` y `c-659ed9c8`: su última consulta está incompleta; hay que reconsultarlos para que cuenten.
- `c-9f697868` y `c-e464c766`: conocidos (`docs/estandar-de-la-institucion.md`, 7.8).
- `c-d7182582`: Cambio de Condiciones y se esperaba Aprobado con Requisitos. **Por mirar.**
- `sandbox-0000000001` y `0000000007`: sin historial, la matriz da los USD 5.000 a 24 meses y no a 36: Cambio de Condiciones, que
  equivale a aprobar. `0000000002`: faltó una secundaria de peso, y las reglas dan Revisar.
- En `c-96d58626` y `c-b03f091d` el score que pide el caso no entra en la banda de las reglas, aunque la IA puede llegar a la salida.

**La segunda corrida (2026-12-24),** con las dos decisiones (`docs/estandar-de-la-institucion.md`, 7.10): 19 casos, USD 1,61; el paso 6 lleva USD 3,26
de los USD 6 autorizados. Ningún movimiento descartado, ningún «USD» y ninguna mención a «las reglas» en los textos (antes, 2 y 5 casos).
- `c-b9fc9a82` pasa a Negar, por la IA: mora de hoy y ningún atenuante. `c-4c815a74` y `c-9f697868` pasan a Aprobado con Requisitos por las reglas.
  `c-5dfb1e00` queda en Aprobar, que es lo que ahora se espera.
- Cuatro que el negocio fijó en Negar siguen en Revisar (`c-0ec2827c`, `c-40d771e1`, `c-659ed9c8`, `c-b03f091d`): tienen más de 12 meses de
  estabilidad, y la IA lo dice. El negocio decidió ese día que la estabilidad sola no alcanza; repetidos con esa regla (USD 0,38; van USD 3,64),
  **los cuatro salen Negar**, con score de 430 a 450. `c-b03f091d` queda arriba del máximo del caso (350): la banda del deteriorado empieza en 400.
- `c-0ec2827c` debe una pensión y le llegaba «hoy al día»: corregido, y comprobado en esa repetición.
- Cuando un movimiento no vale, se pregunta una vez más con la salida base como única respuesta (`puntuarV37()`), para que el texto la explique.
  Probado sin el modelo: desde la primera corrida no volvió a pasar.

**La muestra (2026-12-24),** `scripts/muestra-v37.mjs`: 60 personas repartidas por salida, riesgo y reporte, por la API de lotes, USD 1,93 (0,032 cada una).
Ningún fallo, ningún movimiento descartado y ningún score fuera de la banda. La IA quedó en la salida de las reglas en 47 y movió 13:
- **12 de Revisar a Negar,** de 16 en Revisar: deteriorado, con un problema de pago de hoy y sin un atenuante que alcance. En 11, como manda la
  instrucción; en `c-0da029c8` contó un atraso de 12 días con la institución. Ahora la instrucción pide más de 30 días, como las reglas.
- **1 de Aprobar a Aprobado con Requisitos** (`c-006b7909`): 13 meses sin aportar y un ingreso que sólo prueba lo que paga.
- No subió a nadie. La condición de 7.1 («no siempre hacia el mismo lado») no se cumple, y es por la instrucción de negar. Desde el
  2026-12-24 la aplica la regla (`salida-base-v5`, 7.10 del estándar): 132 personas con la Base. Con la instrucción nueva, 10
  casos (USD 0,41): la IA quedó en la salida de las reglas en los 10. En `c-298aebb8` explicó mal la causa: la mora es de una deuda que
  garantiza y el pedido no lo decía (`comoGarante`, corregido y sin volver a probar).
- **La revisión a ciegas (2026-12-24):** cuatro revisores con la pauta de `revision-del-analisis` leyeron 15 casos sin ver qué dio la IA ni la regla.
  De los 11 que la regla niega, coinciden en 5 (`c-02fe4a02`, `c-086ac777`, `c-096a4666`, `c-0f476def`, `c-1017a4cd`); en 5 darían Revisar y en
  uno Aprobado con Requisitos (`c-0cadaf13`). De los otros 4, coinciden en `c-0da029c8` y `c-00422c31`; en `c-06707b83` darían Aprobado con
  Requisitos en vez de Revisar, y en `c-006b7909` Negar por capacidad en vez de Aprobar. Las diferencias con la regla que niega:
  - **Pensión alimenticia, 4 de 6:** niegan con USD 9.199 y 6.110 impagos, y no con 998 a 4.654 y lo financiero al día. La regla no mira el monto
    por encima de la tolerancia. Es la causa única en 62 de las 132; 54 están al día en lo financiero y 37 de ésas deben hasta USD 5.000.
  - **Garante, `c-298aebb8`:** la mora es de otra persona. Es así en 8 de las 132.
  - `c-048bf228`: un B2 sin nada vencido y las demás operaciones en A1.
  **Decidido el mismo día:** la pensión de hasta USD 5.000 con lo financiero al día, y la mora como garante, quedan en Revisar (7.10 del estándar). El corte de USD 5.000 sale
  de estos 6 casos: es una propuesta, no una medición de pago.
  Un revisor dijo que la deuda con la institución no se sumaba en `c-006b7909`: es falso, ya figura en la de bancos (`capa-de-hechos.md`, E9).

- **Antes, sin costo**, un PR del banco:
  - casos nuevos:
    - un dependiente con RUC activo al que lo sostiene el 4 compuesto;
    - una consulta con una fuente caída que llega con null y marca;
    - uno por casilla clave de la matriz;
  - `formato.mjs` y `evaluar.mjs` evalúan la `salida` contra `salida_version_mayor`;
  - el seco de la v37 da 0 casos inválidos.
- **Con el modelo**, con el sí a la cifra de la sección 4:
  - la corrida 1;
  - la repetición de los casos dudosos (el ruido es de unos 40 puntos y 1 de cada 13 recomendaciones);
  - la corrida 2, después de corregir;
  - la muestra de la etapa 3 del estándar: unas 60 personas elegidas por celda y por nivel, en lote.
- **La revisión a ciegas** (etapa 4, habilidad `revision-del-analisis`) mira los casos que cambian de salida.
  Corre en Claude Code y no gasta del presupuesto del modelo.
- **Para desplegar:**
  - cada caso pasa, o su diferencia tiene dueño: la matriz, el caso o el marco;
  - la IA mueve una minoría y no siempre hacia el mismo lado;
  - ninguna de «negar» llega a Aprobar sin explicación.

**La primera corrida con el modelo (2026-12-24):** 19 casos, USD 1,65 (USD 0,087 por llamada). `c-40d771e1` y `c-659ed9c8` se
reconsultaron y ya cuentan. Ninguna respuesta falló, ningún score salió de la banda y la IA quedó en la salida de las reglas en los 19:
- **Un error nuestro, corregido:** en `c-9f697868` quiso pasar de Aprobar a Aprobado con Requisitos y citó tres datos reales juntos; se
  buscaron como uno solo y el movimiento se descartó.
- **Por resolver antes del paso 7:** cuando un movimiento no vale, la salida vuelve a la de las reglas pero el texto sigue explicando la otra.
- **Cinco casos que el negocio fijó en Negar quedan en Revisar** (`c-0ec2827c`, `c-40d771e1`, `c-659ed9c8`, `c-b03f091d`, `c-b9fc9a82`):
  las reglas dan Revisar con riesgo Deteriorado y la IA, que puede bajar, no baja. El marco le dice que no se mueva por lo ya contado.
- **Tres que fijó en Aprobado con Requisitos o Revisar por un ingreso sin documentar salen Aprobar** (`c-4c815a74`, `c-5dfb1e00`,
  `c-9f697868`): su ingreso lo prueba sólo lo que pagan al día. En la cartera son 468 de los 560 Aprobar.
- `c-d7182582`: Cambio de Condiciones por USD 170 de diferencia (la oferta es de USD 4.830 sobre 5.000).
- El texto nombra «las reglas» en algunos casos, y mezcla «$» con «USD».

**Paso 7. El despliegue de la v37**, en este orden y con el sí de cada acción:

**Hecho el 2026-12-24: fusionado (PR 281), migrado y desplegado.** Los recálculos, hechos el mismo día. Así se preparó (rama `paso-7-publicar-v37`, que incluye el PR 267 de capacidad-v10): `analizarPersona()` arma la v37 con
`prepararAnalisisV37()` desde el crudo guardado, con el estándar vigente y el crédito de la solicitud (o el de referencia); la migración 159 trae la
fila de marco-v37 y 14 columnas de `analysis_results`; `ESQUEMA_MINIMO` = 159. Comprobado sin escribir y con el modelo simulado: 40 de 40 personas
con la consulta completa recorren el análisis entero (0,9 s sin contar el modelo), y en 16 de 16 con Equifax el pedido es igual al del banco de
casos. No cambia a quién se frena: 769 de 3.766 personas tienen su última consulta incompleta, hoy y después.

1. Fusionar ese PR; el 267 queda contenido y se cierra.
2. Migrar con el corredor (`--seco` y después `--aplicar`), recién fusionado en `main`.
3. Desplegar con `--funciones` desde una copia limpia de `origin/main`.
   **La carga según el riesgo en la capacidad que se muestra** (V5) va en el PR de `capacidad-v10`, que se fusiona con este paso: la pantalla, la
   solicitud, la API y el sandbox miden con el nivel de la persona, leído de su crudo guardado (120 de 120 personas dan el mismo nivel que la salida base;
   1,5 s por persona). Las funciones se despliegan enseguida de fusionar: hasta entonces la pantalla avisa que no pudo leer el nivel y usa 40%.
4. Una llamada para comprobar el despliegue (aceptada sin preguntar).
5. Rehacer las tablas de Equifax (`cargar-tablas-equifax.mjs`) y recalcular F16 en las 19 personas y OFAC en las 9 (`recalcular-grupos.mjs --grupos=cumplimiento --bloqueo`).
6. `auditar-seguridad.mjs` y `revisar-datos.mjs`.

Ningún recálculo con el modelo: los análisis guardados, todos de marco-v30 o anteriores, quedan como
están.

**Después de la tanda** (sin fecha en este plan):

- el bloque `analisis` de la API;
- la revisión del análisis sobre los primeros análisis de la v37;
- el peldaño 2;
- C1 a C9;
- el contrato neutro del buró;
- la etapa B de seguridad social (y con ella P60).

### 2.3 Qué puede ir en paralelo

Como en la ola 3: **como mucho dos sesiones del núcleo a la vez, y una sola en Opus**.

| Tanda | En paralelo | Por qué no se pisan |
|---|---|---|
| Desde el 2026-12-02 | **Paso 1** (Sonnet) y **paso 3** (Opus). El **paso 2** corre en el frente Ingreso, aparte | El 1 toca la capacidad, la escalera (con el 3a con margen), el parámetro del margen en `_shared/estandar/plantillas.ts` y el validador, la solicitud, la API y `src/components/credito/`. El 3 escribe archivos nuevos en `_shared/estandar/` y `scripts/`, y sólo lee la escalera y el riesgo: no toca las plantillas ni el validador. El 2 toca `estimar-ingreso`, `estimacion-de-ingreso.ts` y `version-esquema.ts` |
| Desde el 2026-12-08 | **4a** (Sonnet) y el paso 3 (Opus) hasta que termine. **4c** (Haiku), cuando haya lugar | 4a toca `perfil-del-modelo.ts` y `lecturas.ts`; 4c, sólo `fuentes-ingreso.ts` |
| Desde el 2026-12-10 | **4b** (Opus) y **paso 5** (Sonnet) | 4b toca el marco, `llm-scoring.ts`, `fila-del-analisis.ts` y la migración. El 5, sólo `src/`, fuera de `src/components/credito/` |
| Desde el 2026-12-17 | El 6 y el 7, en serie | Cada uno necesita el anterior |

`version-esquema.ts` lo tocan el paso 2 (a 156) y el 4b (a la de la v37). El 4b se arma sobre `main` con el
2 ya fusionado.

---

## 3. Las decisiones del negocio que faltan

Las 36 de la pestaña «Decisiones pendientes» tienen respuesta desde el 2026-11-18, y R2 a R4, E9, el
«faltante» y P63, desde el 2026-11-23. Las que siguen son las que esta tanda necesita: cuatro quedaron abiertas
ahí, o se respondieron con algo que hay que confirmar, y las demás aparecen al conectar. V15 a V18 se sumaron
el 2026-12-01, con el 3a con margen, y quedaron decididas ese mismo día, igual que V8.

| # | Qué hay que decidir | Opciones | Recomendación | Traba |
|---|---|---|---|---|
| V1 | Cuánto del estándar entra en la v37 | (a) Entero: el modelo lee los tres veredictos y la salida base, se mueve un escalón (S1) y contesta con las seis salidas. (b) El modelo lee los veredictos como información y sigue contestando aprobar, revisar o negar; la salida base se guarda sin mostrarse. (c) Afuera, en una v38 | **(a)**: es lo que baja «revisar» (72,5% hoy) y el contrato del análisis premium ya lo prevé. Con (b) hace falta otra versión mayor y otra corrida del banco | Los pasos 3, 4b y 5 |
| V2 | La etapa 5 del estándar, «en sombra» dos semanas | (a) Saltarla: la reemplazan el seco de las 3.766, los casos de oro, la muestra con la IA y la revisión a ciegas. (b) Hacerla después del despliegue | **(a)**: no hubo ningún análisis desde el 2026-10-31, así que dos semanas en sombra no miden nada | El paso 7 |
| V3 | La plantilla del estándar de la base de producción | Base, Conservadora u Optimista | **Base**. Es la primera fila de `estandares_de_institucion` y escribe en producción (con su sí) | Los pasos 1 y 3 |
| V4 | La Aprobación Directa al lanzar. La plantilla Base la trae habilitada y C3 (2026-11-18) dijo «apagada, activable por institución» | (a) Apagada al lanzar. (b) Encendida angosta (los criterios de 4.4) | **(a)**: 7.3 pide revisar a mano todas las que salgan, y sin análisis nuevos y con el proveedor caído no hay con qué. Se enciende con datos | El paso 3 |
| V5 (**el negocio eligió (a) el 2026-12-24, sobre el ingreso neto; reemplazado el 2026-12-30 por el neto disponible, `docs/capacidad-sobre-el-ingreso-estimado.md`**) | La carga según el riesgo sobre el neto disponible (C2: 60, 50 y 40% en la Base) | (a) Entra con la v37. (b) La v37 mide con la carga de la plantilla sobre el ingreso aceptado, como hoy, y C2 espera | **(b)**: el neto disponible pide el gasto del hogar, que ninguna fuente trae, y cambia todas las capacidades: necesita su propio diseño y su seco | Nada, si es (b) |
| V6 (**reemplazada el 2026-12-23**: el riesgo mira Equifax; estándar, 7.9) | El riesgo de quien tiene buró | (a) Se calcula como sin buró, y el modelo lee además el bloque de Equifax como hoy, hasta el contrato neutro. (b) Esperar al contrato neutro para conectar el riesgo | **(a)**: el contrato neutro no está construido, y con (b) la v37 se corre semanas | Los pasos 3 y 4a |
| V7 | Si la capacidad deja de leer los valores de antes cuando una fuente de deudas no contestó | (a) Calcula con lo que se vio y el aviso nombra toda fuente que no contestó, error o faltante. (b) La capacidad lee el null: con una deuda que no se vio, «alcanza» y «justo» pasan a «sin medir» | **(a)**. Medido el 2026-12-01: 694 personas tienen un dato sin respuesta que la capacidad lee, todas por los aportes al IESS. (a) no cambia veredictos y corrige el aviso de las 694 (a 676 hoy les dice «no hay ingreso»; 74 tienen una deuda faltante que hoy no se nombra). (b) cambia 18, los mismos 18 que ya cambia la escalera por el ingreso; por una deuda sola, 0. Explicación con casos para el negocio: `v7-explicacion-con-casos.md`, en las notas de la coordinación | El paso 1 |
| V8 | Los textos de la escalera (`escalera-del-ingreso.md`, 3.2) | Los de la tabla de abajo, u otros | Los de la tabla. **El nombre del tipo de persona ya está decidido** (2026-12-01, #236): «Dependiente con Ingresos Adicionales» | Los pasos 1 y 5 |
| V9 | R2-5, provisional: más de 90 días (o D o E) con monto chico, como mínimo Revisar | (a) Confirmarla. (b) Otra | **(a)**: con la v37 empieza a decidir | El paso 3 |
| V10 | La sesión 5 de las fuentes obligatorias | (a) Sólo sale la frase «acercá el score al centro». (b) Entera: un estado nuevo en `estadoPorFuente()` y la migración de las vistas 118 y 125 | **(a)**: el null con su marca ya le dice al modelo, campo por campo, qué no se pudo obtener; tocar las vistas suma riesgo (regla 5) | El paso 4b |
| V11 | Las tres sumas de precios de los vehículos (comercial, venta y promedio), junto con el avalúo | (a) Dejan de llegar también. (b) Siguen | **(a)**: ninguna es el valor del patrimonio, y el colateral ya elige entre ellas vehículo por vehículo | El paso 4a |
| V12 | I5, c = 0,75, provisional (pidió una explicación más larga, que está en la pestaña «Explicación de c = 0,75») | (a) Sigue en 0,75. (b) 0,61 | **(a)**: la cota por cuotas no crea espacio, así que no cambia ningún veredicto | Nada |
| V13 | El caso de oro `c-b03f091d` (ver abajo) | (a) Sigue en «negar»: la IA tiene que bajar un escalón desde la salida base. (b) Acepta también Revisar en la Conservadora. (c) Volver a la regla: en la Conservadora, una demanda de cobro de menos de 2 años de una persona natural sigue siendo mal comportamiento | **(a)** | Los pasos 3 y 6 |
| V14 | Dónde se ven las seis salidas | (a) En el análisis y la solicitud; la bandeja, Monitoreo y el estado de la persona siguen con la equivalencia. (b) En todas | **(a)**: esas pantallas se rehacen cuando se rehagan sus procesos (`pendientes.md`, 2.10), y la equivalencia de S3 las mantiene coherentes | El paso 5 |
| V15 | El 3a con margen: el margen por plantilla | — | **Decidida (2026-12-01):** Conservadora 10%, Base 20% y Optimista 30%. Con buró, con 10% pasan a alcanzar 50 de 108 (hoy 6); con 20%, 62; con 30%, 67 | — |
| V16 | Sin buró, ¿la cuota que estimamos sobre el saldo de bancos cuenta como pagada si Proveedor_Info_1 no muestra atraso? | — | **Decidida (2026-12-01):** sí en la Base y la Optimista, con el aviso de que es estimada; no en la Conservadora. Con 10%, alcanzan 437 de 715 si cuenta y 53 si no. Es una estimación: contra la cuota de Equifax de las mismas 103 personas da una mediana de 0,66, y en 30 es mayor | — |
| V17 | Qué es «al día» para el 3a con margen | — | **Decidida (2026-12-01):** con buró, ningún día de mora en ninguna operación del titular, ni hoy ni en los últimos 6 meses de la historia mensual de Equifax; sin buró, ninguna deuda en atraso ni una calificación peor que A1 | — |
| V18 | El tope | — | **Decidida (2026-12-01):** sostiene el peldaño más fuerte con el que alcanza, como hoy. Además, el analista ve siempre un tope final, el **Ingreso Estimado Máximo** (nombre del negocio). **Interpretación por confirmar:** el mayor ingreso que dan los peldaños, mostrado como máximo, como la capacidad máxima informativa. No cambia el veredicto | Confirmar la interpretación antes de cerrar el PR del paso 1 |

**El gasto del modelo no se decide acá**: se pregunta en el paso 6, con su objetivo, su cifra y lo que cambia
(sección 4).

**El caso `c-b03f091d` (V13).** El jefe de crédito dictaminó «negar»:

- tiene en mora las dos operaciones con la institución;
- tiene A2 en dos de sus tres operaciones de bancos;
- tiene una demanda por cheque protestado de 2025;
- el buró muestra tarjetas al tope y un sobreendeudamiento alto.

Desde el #222 (2026-11-25), la demanda de una persona natural pesa un nivel menos. En la Conservadora este
caso **baja de mal comportamiento a deteriorado**, y con eso la salida base deja de ser Negar por la matriz:
con deteriorado, la Conservadora da Revisar salvo que la capacidad no alcance. Es un independiente sin
ingreso verificable, así que lo más probable es que su capacidad quede «sin medir» y la base salga Revisar.
El paso 3 mide su nivel y su salida base con cada plantilla.

Además, la mora con la institución es referencia cualitativa y no entra al riesgo (P67).

El «negar» queda en manos de la IA, que puede bajar un escalón (S1) citando lo que sí se mide: el A2, la
demanda reciente y el sobreendeudamiento del buró. **Recomendamos (a)**, porque este caso es justamente el
que prueba que la IA usa su margen hacia abajo.

- Si en el paso 6 no baja, es un hallazgo del marco y no un error del caso.
- (c) reabriría lo decidido el 2026-11-25 para toda la cartera: en la Conservadora cambiaban 60 personas.
- El paso 3 dice qué salida base da con cada plantilla, con su capacidad medida.

**Los textos de pantalla que necesitan su sí (V8, y los del paso 5).** Ya están decididos:
- los nombres de las seis salidas y de los seis peldaños;
- los rótulos «estimado» y «sin verificar»;
- el nombre del tipo de persona, «Dependiente con Ingresos Adicionales»;
- el nombre del tope final, «Ingreso Estimado Máximo» (V18). Falta confirmar qué cifra muestra.

Faltan:

| Dónde | Texto propuesto | Origen |
|---|---|---|
| Tipo de persona | «Dependiente con Ingresos Adicionales» | **Decidido** el 2026-12-01 (#236) |
| Capacidad, sostiene el 3a con margen | «Alcanza con lo que paga al día (USD 2.000 al mes, con un margen de 20%).» | Nuevo; la cifra es un ejemplo |
| Aviso del 3a sin buró (V16) | «Incluye la cuota de bancos estimada sobre el saldo: la fuente no la informa.» | Nuevo |
| Tope final (V18) | «Ingreso Estimado Máximo: USD 3.400» | El nombre es del negocio; la cifra es un ejemplo |
| Capacidad, sostiene el 1 | «Alcanza con el sueldo reportado al IESS (USD 905 netos).» | `escalera-del-ingreso.md`, 3.2 |
| Capacidad, sostiene el 3 | «Alcanza con el impuesto a la renta de 2025: consta una base de al menos USD 2.100 al mes.» / «Alcanza con el aporte propio al IESS (USD 700).» | 3.2 |
| Capacidad, sostiene el 4 | «Alcanza con el mínimo certificado (USD 1.150, estimado).» En el compuesto: «Alcanza con el sueldo reportado al IESS y un ingreso adicional estimado (sin verificar).» | 3.2; el compuesto es nuevo |
| Capacidad, sostiene el 5 | «Alcanza con el ingreso declarado (USD 1.600; se toma el 70%).» | 3.2 |
| Capacidad, no alcanza | «No alcanza. Para lo pedido hace falta un ingreso neto de USD 1.635. Con un documento que pruebe lo declarado alcanzaría hasta USD 3.100.» | 3.2 |
| Capacidad, sin medir | «Sin ingreso con qué medir. Para lo pedido hace falta un ingreso neto de USD 760.» | 3.2 |
| Pensionista sin monto | «Cobra una pensión del IESS; la fuente no da el monto. Con el comprobante de pensión se calcula.» | 3.2 |
| Los cuatro niveles de riesgo | «Bajo», «Con observaciones», «Deteriorado», «Mal comportamiento» | `estandar-de-la-institucion.md`, 2.2 (son los nombres del diseño; no pasaron por el negocio como nombres de pantalla) |
| Un campo que no se pudo obtener | «Sin dato (la fuente no contestó)» | `capa-de-hechos.md`, 4.5 |
| Requisito de ingreso | «Sustentar un ingreso neto mensual de al menos USD X» | `estandar-de-la-institucion.md`, 4.1 |
| Requisito de deuda sin cuota | «Detalle de la deuda sin cuota (tabla de amortización o estado de cuenta)» | 4.1 |
| Requisito de mora en el tramo Revisar | «Certificado de estar al día» | R3-3 |

---

## 4. El costo del modelo

**Lo medido.**

| Qué | Cuándo | Llamadas | Tokens de entrada y salida (media) | USD por llamada |
|---|---|---|---|---|
| Banco de casos con marco-v36, en tiempo real | 2026-11-17 | 16 | 22.203 / 3.076 | **0,075** (máx. 0,098); total USD 1,20 |
| Análisis en tiempo real con marco-v30 | 2026-10-30 y 31 | 5 | 18.562 a 19.048 / 2.293 a 3.022 | 0,060 a 0,068 |
| Lote con marco-v30 (mitad de precio, marco en caché) | 2026-10-31 | 244 | 3.900 sin caché / 2.131 | **0,016**; total USD 3,95 |

- El precio es el de `llm_precios` para Sonnet 5.5: USD 2 por millón de tokens de entrada y 10 de salida.
- El banco del 2026-11-17 está en `research/banco-de-casos/2026-11-17/`, fuera de git. Los otros dos salen de
  `llm_llamadas`.
- **El seco del banco subestima.** Hoy estima USD 0,83 para los 16 casos que llegarían al modelo, porque
  cuenta 3,2 caracteres por token y una salida de 2.050. La corrida de v36 costó USD 1,20, 45% más. Se usa
  el medido.
- **Un hueco:** el corredor del banco no anota sus llamadas en `llm_llamadas`, así que los USD 1,20 del
  2026-11-17 no figuran en el gasto del mes ni en los avisos del presupuesto.

**La v37 por llamada**, estimada igual que la v36 (USD 0,075, más o menos 10%):

- salen ~4.020 tokens de los 23 tramos y vuelven ~380 de criterio;
- entran ~810 de lecturas por persona (media medida);
- entran unos 1.000 de escalera, riesgo y salida base (sin medir);
- la respuesta suma unos 200 tokens (la salida, la banda y el motivo).

**Lo que hace falta.**

| Corrida | Llamadas | USD por llamada | Costo |
|---|---|---|---|
| Banco con la v37, corrida 1 (16 casos que llegan hoy, hasta 20 con los nuevos) | 16 a 20 | 0,075 | 1,20 a 1,50 |
| Repetición de los dudosos (ruido del modelo) | 16 | 0,075 | 1,20 |
| Banco, corrida 2, después de corregir | 16 a 20 | 0,075 | 1,20 a 1,50 |
| Muestra con la IA, etapa 3 del estándar (60 personas, en lote) | 60 | 0,016 (medido) a 0,037 (lote sin caché) | 0,97 a 2,22 |
| La llamada que comprueba el despliegue | 1 | 0,075 | 0,08 |
| **Total** | **109 a 117** | | **USD 4,65 a 6,50** |

- **El presupuesto** del modelo es de USD 10 por mes (`presupuesto_llm_mensual_usd`).
- Noviembre registró unos USD 0,1, todo del vigía, más los USD 1,20 del banco que no se anotaron.
- La tanda entra en el de diciembre. El límite de la consola de Anthropic es otro y manda: lo mira el
  negocio.
- **No hace falta un lote sobre la cartera** para desplegar.
  - Serían unas 3.000 personas que se pueden analizar (3.766 menos las 769 con la consulta incompleta que
    se midieron el 2026-10-31), a USD 0,016 a 0,037 cada una: **USD 48 a 111**, entre cinco y once meses de
    presupuesto.
  - Los análisis nuevos salen uno por uno cuando un analista consulta, a unos USD 0,075.
- **La revisión a ciegas** del jefe de crédito corre en Claude Code, con Opus, y no gasta del presupuesto
  del modelo. Sí gasta del límite de uso: hasta 15 casos.

---

## 5. Las fechas

Hoy es el 2026-12-01 (martes). Supuestos de todas las fechas:

- **El negocio contesta** las decisiones de la sección 3 hasta el 2026-12-03, y cada sí a fusionar,
  migrar, desplegar o gastar en el día.
- **Las sesiones:** dos del núcleo a la vez y una sola en Opus. Un PR mediano lleva dos o tres días
  hábiles con su revisión; uno grande (3 y 4b), cinco.
- **El 25 de diciembre no se trabaja.** La reconsulta de la cartera del 2026-12-25 (`pendientes.md`, 4.1)
  no comparte archivos con esta tanda.
- **El proveedor caído no frena la tanda**: todo se mide con los perfiles guardados. Sí frena el primer
  análisis real después del despliegue.

| Paso | Empieza | PR listo | Fusiona, migra o despliega | Supuesto propio |
|---|---|---|---|---|
| 0 | 2026-12-01 | — | — | El negocio contesta en dos días hábiles |
| 1 | 2026-12-02 | 2026-12-08 | D1: fusiona el 2026-12-08 y despliega el **2026-12-09** | Cinco días hábiles con el 3a con margen (la regla, dos parámetros en las tres plantillas y el validador), el Ingreso Estimado Máximo y la revisión de UX. Los textos de V8 y la interpretación de V18, decididos hasta el 2026-12-03. El sí a fusionar, el mismo 8. Sin holgura: si la revisión de UX pide otra vuelta, D1 pasa al 2026-12-10 |
| 2 | 2026-12-02 | 2026-12-04 | D1, el 2026-12-09; publica los dos modelos ese día | La sesión del frente Ingreso arranca el 2026-12-02 |
| 3 | 2026-12-02 | 2026-12-09 | Sin despliegue; el negocio mira el seco hasta el 2026-12-11 | Cinco días hábiles (es la pieza nueva más grande) |
| 4a | 2026-12-08 | 2026-12-11 | Con la v37 | Lo que depende del 3 se suma el 2026-12-10 |
| 4b | 2026-12-10 | 2026-12-17 | Con la v37 | Empieza cuando termina el 3 (una sola sesión en Opus) |
| 4c | 2026-12-08 | 2026-12-09 | Con la v37 | Chico |
| 5 | 2026-12-10 | 2026-12-17 | Con la v37 | El esquema de la respuesta sale del contrato aprobado; no espera al 4b |
| 6 | 2026-12-17 | El banco, 2026-12-17 | El sí al gasto, el 2026-12-17; corridas el 18 y el 21; la muestra en lote, del 21 al 22 | Una sola vuelta de corrección; el lote tarda hasta 24 horas |
| 7 | 2026-12-23 | — | Migra, despliega, comprueba y recalcula las 19 el **2026-12-23** | Todo lo anterior en verde |

- **Fecha total: 2026-12-23.**
- **Si hace falta una segunda vuelta del banco**, o una decisión de la sección 3 tarda más de una semana,
  la v37 pasa al **2026-12-30**, después de Navidad.
- **Lo que no se puede fechar desde acá:**
  - el primer análisis real con la v37, que depende de que el proveedor vuelva a contestar;
  - la disponibilidad de Opus para dos sesiones largas (el 3 y el 4b) en el límite de uso;
  - Fable, si el negocio prefiere ese modelo para el 4b.

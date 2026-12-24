# Especificación técnica del predictor de ingresos

Escrita el 2026-10-21 para decidir antes de construir. **Construido para el nivel 1: las variables, el evaluador, las tablas y la función (sección 6). Cuánto de eso está aplicado y desplegado lo dice `docs/pendientes.md`, punto 18.** El análisis que lo sustenta, con todas las mediciones, está en
`docs/investigacion-predictor-de-ingresos.md` (las secciones 12.x); acá se cita el número de cada una. No lleva datos de personas: las extracciones y los guiones de entrenamiento
viven fuera de git (`research/ingresos-aws/` y `C:\datos\ingresos\`).

> **En revisión (2026-12-23).** `docs/propuesta-predictor-de-ingresos-para-todos.md` propone cambiar el objetivo: el ingreso total de toda persona con su rango, en lugar del
> mínimo certificado. Aprobado por el negocio el 2026-12-23 (su sección 8); hasta que se construya, esto describe lo que hay.

## 0. En una página

**Qué hace.** Para una persona cuyo ingreso no lo verifica un tercero (independientes, jubilados y personas sin actividad formal; el ingreso adicional de un dependiente queda como indicio, sin monto, 3.5), devuelve un
**ingreso mínimo certificado** (el monto que el ingreso real supera con 90% o 85% de seguridad), la **probabilidad de cada tramo** y un valor central. El ingreso que sí verifica un tercero
(el salario que reporta el IESS) se muestra aparte, tal cual, y no se estima.

**Para todos, por tipo de persona** (negocio, 2026-11-09; **decidido y todavía no construido**, sección 3.5): el predictor tiene que llegar a una estimación para cada tipo (dependiente con o sin ingreso extra, independiente formal, semiformal y poco formal, rentista, pensionista e informal)
y decir qué tan confiable es en cada uno. **La confiabilidad es el peldaño de la escalera de evidencia del ingreso** (negocio, 2026-11-13; `docs/escalera-del-ingreso.md`, PR 164): seis peldaños, del sueldo reportado al IESS a la referencia del tipo de persona, y **el predictor es el peldaño 4, el mínimo certificado**.
La estimación no decide sola: el ingreso se valida después del análisis. Hoy el código sigue el selector de 3.2, que estima sólo a los independientes, juntos.

**Lo que garantiza y lo que no.** La seguridad del mínimo se midió contra el ingreso calculado de personas que pidieron crédito **automotriz** (AWS: el 96%; solo 68 de 57.061 son de consumo): el real lo supera el 89% de las veces con el mínimo del 90%.
**No hay calibración por producto** (negocio, 2026-10-28): el crédito automotriz y el de consumo son el mismo, y lo comparable es el valor financiado (12.27).
**No garantiza el monto**: acertar el monto dentro de ±10% se logra en el 15% al 19% de los casos y la propia etiqueta no se repite mejor que el 60% al 66% (12.13 y 12.14). Por eso el ±10% se promete
solo donde el ingreso es verificable, y para lo estimado se promete un mínimo.

**Tres niveles según los datos que haya** (decisión del negocio del 2026-10-21): verificado (IESS), estimado con Proveedor_Info_1, y estimado con Proveedor_Info_1 y buró.
Entre los dos estimados se propone **un nivel intermedio sin buró** (deuda y calificación en bancos y cooperativas, vehículos, empleados, establecimientos), para la institución sin buró: no hay con qué entrenarlo hasta que llegue la base del proveedor (3.6).
**No se pide patrimonio, ni gastos, ni entrada** (decisión del 2026-10-22): el patrimonio es de otro análisis, a cargo de un analista, y el crédito de consumo no tiene entrada (4.3). Más dos referencias que no son una estimación de la persona:
la pensión por tipo de afiliación y la distribución nacional de su tipo.

**Qué hay que construir**: un evaluador del modelo en `_shared`, un módulo que arme las variables desde el perfil y Equifax, una función con su operación en la API, dos tablas, la integración con la capacidad de pago y una tarjeta en la pantalla.
**Lo que falta decidir o conseguir** está en la sección 10.

## 1. Decisiones del negocio que lo definen

| Fecha | Decisión |
|---|---|
| 2026-10-17 | Cada módulo tiene su propia puerta: una función y una operación propia en `api/openapi.yaml`. El marco y el modelo de lenguaje se tocan al final. |
| 2026-10-21 | El predictor estima **el ingreso no verificado**; el salario bruto del IESS es la verdad de un dependiente y no se afina; el descuento al empleado se aplica al final. |
| 2026-10-21 | Dos versiones por datos de entrada: Proveedor_Info_1; Proveedor_Info_1 más buró (Equifax o Aval). La tercera, con datos internos, se retiró el 2026-10-22 (fila siguiente). Entrenar con salidas de Equifax no necesita contrato: son datos ya pagados. |
| 2026-10-21 | El negocio autorizó una cuarta extracción de AWS, solo de lectura: el bloque `informacion_sri` de las respuestas JSON de Equifax, sin RUC, nombre ni dirección (12.24). |
| 2026-10-21 | El patrimonio solo se pediría a petición de un analista, como una reestimación (nivel 3). **Reemplazada el 2026-10-22**: ya no se pide. |
| 2026-10-22 | **No se pide patrimonio, ni gastos, ni entrada.** El patrimonio es parte de otro análisis, a cargo de una persona (un analista); los gastos no se piden; la entrada no aplica porque el crédito de consumo no la tiene (es de los créditos hipotecario y automotriz). De Proveedor_Info_1 ya se tiene el valor de todos los vehículos de la persona, que el modelo de score lee como colateral. Se retira el nivel 3. |
| 2026-10-22 | Las rentabilidades por giro, «SD» (sin documentos) y las demás marcas de cómo se armó el ingreso en AWS **no son insumos del modelo**: solo sirven para aclarar los datos con que se entrena el predictor (4.4). |
| 2026-10-22 | El ingreso verificado para entrenar y calibrar es el ingreso validado calculado de AWS (la pantalla «Flujo de efectivo» de la originación), incluido el recuperado de Proveedor_Info_1. |
| 2026-10-26 | **Solo se trabaja crédito de consumo general**: sin crédito automotriz y, por lo tanto, sin entrada. AWS es crédito automotriz (96%) (12.27). |
| 2026-10-28 | **No hay calibración por producto**: «no existe la calibración contra consumo o automotriz, los 2 créditos son lo mismo; lo que nos importa son los datos del predictor de Equifax, que es un predictor general». El valor financiado es el mismo: consumo 20.000; automotriz 20.000 más 5.000 de entrada, un auto de 25.000, con 20.000 financiados. Se retira la propuesta de rotular el mínimo «sin calibrar para consumo» (12.27). |
| 2026-10-28 | **Las variables de la persona del nivel 1** (edad, sexo, estado civil, provincia y cantón): «decidir después de medir contra Proveedor_Info_1». La recomendación de la sesión de entrenamiento queda como candidata, sin aplicar (secciones 8 y 9). |
| 2026-10-28 | **Destilación**: el negocio tiene 400.000 consultas a Equifax con predictor en cinco años y propone destilar un modelo propio. Medido (12.28): no mejora la predicción del ingreso validado; serviría para independizarse del predictor de Equifax. Queda abierto qué quiere lograr el negocio con ella. |
| 2026-10-29 | **El nivel 1 es la edad, el sexo y el SRI de Proveedor_Info_1** (más la fecha de la consulta), sin estado civil, zona ni IESS (12.30). **El «obligado a llevar contabilidad» se queda y va al perfil**: sin él el nivel 1 pierde 0,027 de R² y no certifica «al menos 2.000» a nadie. Completar el lote de paridad queda para después. La destilación se quiere para mejorar la asertividad (lo medido en 12.28 dice que no la mejora). La próxima versión del marco se hará con los resultados del predictor. |
| 2026-10-30 | **Cómo se sirve el nivel 1.** El modelo vive en un depósito privado de cada base, con una fila por modelo. La estimación usa la fecha de la consulta, no la de hoy, y una consulta de más de 90 días se estima igual, con un aviso. Sigue el selector de 3.2: dependientes, sólo lo verificado; jubilados, sin estimación hasta tener la tabla de pensiones. Arranca sin calibrar. El rótulo es «Referencia de solicitantes» hasta un mínimo de USD 1.000 inclusive. |
| 2026-11-06 | **`ingreso-v2` calibra los dos niveles con OK FACTURAR y condicionado** (12.34), aunque en el nivel 1 el «alcanza» por error de la capacidad de pago suba a 1,2%, arriba de la meta propuesta de 1%. Se entrena como hoy, con todas las respuestas y sin pesos. La destilación (alerta con un alumno del predictor de Equifax y etiquetar con él lo que no tiene ingreso validado) se midió y no entra. |
| 2026-11-09 | **Una estimación para todos, por tipo de persona, con su confiabilidad** (3.5). El ingreso del IESS vale como ingreso sólo cuando lo reporta un empleador que es un tercero: la afiliación voluntaria, la empresa unipersonal y el aporte por cuenta propia no lo validan. Un dependiente puede tener ingresos extra: el del IESS no es todo su ingreso. Los tipos: dependiente (con o sin ingreso extra), independiente formal, semiformal y poco formal, rentista, pensionista (jubilados y quien recibe una pensión alimenticia) e informal. La estimación no decide sola: el ingreso se valida después del análisis, sobre todo en los independientes. **Cambia la del 2026-10-30** (dependientes, sólo lo verificado; jubilados, sin estimación). Los tramos de carga máxima por perfil y la aprobación con ingreso validado no son del predictor: van en la capacidad de pago y el marco. |
| 2026-11-11 | **Primero sin buró** (reestructuración del núcleo): se diseña primero para la institución sin buró; los datos de la institución son referencia cualitativa y no entran al ingreso; el lector de documentos queda para después. Para el predictor, lo que más importa es lo que se sirve sin buró (el nivel 1 y el intermedio de 3.6), y mejorarlo depende de la base del proveedor: el lote de paridad sólo sirve para medir. **La destilación del predictor de Equifax queda cerrada**: medida el 2026-11-06 con tres propósitos (12.34), no mejora la asertividad. |
| 2026-11-13 | **La escalera de evidencia del ingreso** (`docs/escalera-del-ingreso.md`): seis peldaños, que no se suman. El predictor es el peldaño 4 (mínimo certificado); un mínimo de USD 1.000 o menos baja al 6 (referencia del tipo de persona). Las cotas que nombró el negocio (la cuota pagada al día y, con buró, el cupo de tarjetas) son del peldaño 3: evidencia, no entradas del predictor (3.5). Reemplaza los cuatro grados de confiabilidad que proponía 3.5. |
| 2026-10-26 | Las rentabilidades por giro que dio el negocio eran aproximadas: son valores genéricos que no nacen de una metodología válida. No son entrada; la garantía aguanta que estén infladas hasta un 30% (12.27). |
| 2026-10-21 | El resultado es un tramo con probabilidad y un valor central con rango. Los tramos del tramo alto: 2.000 a 2.999, 3.000 a 4.999 y 5.000 o más. |
| 2026-10-21 | El predictor de Equifax es solo contraste, no entrada. La cuota financiera de Equifax es la pista principal. No se usan los límites de cuota por institución (se incumplen por excepción). |
| 2026-10-21 | AWS es el piloto y se reentrena con los 3,8 millones del proveedor cuando lleguen. Se entrena con todas las respuestas comerciales y se mide con OK FACTURAR (con condicionado), que cuenta como verdad: lo declarado lo valida el analista con documentos. |
| 2026-10-21 | ±10% del monto solo donde el ingreso es verificable; para lo estimado, **mínimo certificado más rango**, y el monto exacto se confirma con documentos. |
| 2026-10-21 | Se muestra siempre un valor mínimo, **no menor a la mitad del salario básico**: es improbable que quien gana menos pida un crédito. Aval no tiene consultas con ingreso calculado: la versión con buró es solo Equifax. |
| 2026-10-21 | La base de 3,8 millones no trae el monto de la pensión: los jubilados quedan como estimados. |
| 2026-10-21 | Los dos primeros tramos siguen al salario básico del año; los demás son dólares fijos. Se autorizó leer el catálogo CIIU de AWS y se abrirá un PR con la investigación y esta especificación, sin fusionar hasta que lo pida el negocio. |

## 2. Qué devuelve

### 2.1 La respuesta

Una respuesta por persona y por pedido, con la versión del modelo y de las variables. Los montos son mensuales, en dólares, y los nombres siguen los de `api/openapi.yaml` (castellano, sin anglicismos).
Los números del ejemplo son inventados.

```json
{
  "id": "5f2b7c1e-8a34-4d21-9c6f-1b7e0d3a4c55",
  "version": "ingreso-v1",
  "nivel": 2,
  "consultadoEl": "2026-10-16T14:05:33Z",
  "verificado": {
    "origen": "IESS",
    "salarioReportado": 1250.00,
    "aportePersonal": 118.13,
    "ingresoNeto": 1131.87,
    "mes": "2026-08"
  },
  "estimado": {
    "aplica": true,
    "rotulo": "Ingreso estimado, sin verificar",
    "minimoCertificado": { "seguridad": 0.90, "monto": 1180.00, "limiteDeMedioSbuAplicado": false },
    "minimoAlternativo": { "seguridad": 0.85, "monto": 1330.00 },
    "valorCentral": 2310.00,
    "tramos": [
      { "desde": 0, "hasta": 470, "probabilidad": 0.01 },
      { "desde": 470, "hasta": 940, "probabilidad": 0.04 },
      { "desde": 940, "hasta": 2000, "probabilidad": 0.38 },
      { "desde": 2000, "hasta": 3000, "probabilidad": 0.27 },
      { "desde": 3000, "hasta": 5000, "probabilidad": 0.20 },
      { "desde": 5000, "hasta": null, "probabilidad": 0.10 }
    ],
    "certificaAlMenos": [940]
  },
  "referencia": null,
  "calidad": { "variablesUsadas": 41, "variablesSinDato": 6, "avisos": ["Sin historial de tarjetas en el buró."] },
  "modelo": { "poblacion": "solicitantes de crédito (en AWS, el 96% automotriz)", "calibradoPara": null, "entrenadoEl": "2026-10-21" }
}
```

### 2.2 Reglas de lectura

1. **`verificado` y `estimado` son bloques separados** y nunca se suman en el servidor. Un dependiente trae `verificado` y `estimado.aplica: false`; un independiente sin IESS trae solo `estimado`.
   Un independiente que además tiene un salario del IESS trae los dos: el salario es verificado y el modelo estima solo lo no verificado.
2. **El mínimo mostrado es el mayor entre el mínimo del modelo y la mitad del salario básico del año** (`SBU_POR_ANIO` de `fuentes-ingreso.ts`). Con un modelo entrenado con solicitantes ese límite nunca se aplicó (12.19);
   el campo `limiteDeMedioSbuAplicado` dice cuándo sí.
3. **El mínimo no es el ingreso.** En mediana es entre un 45% y un 55% del ingreso calculado entre solicitantes (12.16, 12.17 y 12.19; en la población nacional, un tercio, 12.18); en pantalla y en la API se rotula como mínimo, nunca como ingreso de la persona. El valor central es la mediana del modelo.
4. **Los tramos**: decisión del negocio del 2026-10-21: los dos primeros siguen al salario básico del año (menos de 1 salario, de 1 a menos de 2 salarios) y los demás son fijos: 2 salarios básicos a 1.999, 2.000 a 2.999, 3.000 a 4.999 y 5.000 o más.
   Con el salario de 2026 (482) los cortes son 482 y 964; con el de 2025 eran 470 y 940. Los cortes se aplican al responder, no al entrenar: el modelo entrega cuantiles y la probabilidad de cada tramo sale de la distribución con los cortes del año. Las medidas de este documento usan 470 y 940.
5. **`certificaAlMenos`** lista los umbrales (940, 2.000, 3.000, 5.000) que el mínimo del 90% alcanza. Con buró (nivel 2), certificar «al menos 2.000» acierta el 95,5% de las veces entre quienes se certifica, y el 98,4% si solo se miran los OK FACTURAR (12.24).
6. **Una variable sin dato no corta la estimación**: baja la precisión y se dice en `calidad`. Una persona sin consulta de buró no usa el nivel 2.
7. **La estimación es a la fecha de la consulta** (`consultadoEl`): la edad, `anio_mes`, la antigüedad del RUC y el salario básico de los tramos son de ese día, no de hoy, y el mismo perfil con el mismo modelo da siempre lo mismo. Pasados 90 días la respuesta lo avisa (decisión del 2026-10-30).
8. **Sin estimación, `estimado` trae `aplica: false` y `motivo`** (`ingreso_verificado`, `jubilado`, `dependiente_sin_monto` o `sin_datos`), e `id`, `version` y `modelo` van en `null`: no se evaluó el modelo y no queda fila. `nivel` es 0 con lo verificado y `null` si no hay ni verificado ni estimado.
9. **Decidido el 2026-11-09 y todavía no construido: la respuesta dice el tipo de persona y el peldaño de la escalera del ingreso de lo que entrega** (3.5; `docs/escalera-del-ingreso.md`): lo verificado es el peldaño 1, el mínimo certificado el 4 y las referencias el 6; un mínimo de USD 1.000 o menos baja al 6.
   El dependiente sigue con la regla 1 (`verificado` y `estimado.aplica: false`): un rastro formal de otro ingreso se dice como indicio, sin monto (12.36). Y `motivo: jubilado` deja de existir cuando esté la tabla de pensiones (3.3).

### 2.3 El neto de lo verificado

El ingreso neto de un salario del IESS usa el aporte personal de `PARAMETROS_CAPACIDAD.aportePersonalIess` (9,45%), igual que `capacidad-de-pago.ts`. El ingreso calculado de AWS resta un 10% fijo en el 75,5% de los dependientes (12.12 y 12.13):
**es una diferencia conocida**, y por eso el predictor no se entrena con el neto de un dependiente.

## 3. Niveles y selector

### 3.1 Qué se mide en cada nivel

Independientes de AWS de 2026 que traen el bloque del SRI de Equifax (21.260), ingreso no verificado, validación cruzada por persona; entre paréntesis, solo OK FACTURAR y condicionado (3.538) (12.24 y 12.26; `scripts/predictor-ingresos/`, que reproduce estas tablas número a número con los guiones de la investigación).
**Solo con variables que CrediScope puede armar igual que en el entrenamiento**: el SRI de Proveedor_Info_1 en el nivel 1 y el de Equifax en el 2, sin la actividad ni la antigüedad que trae AWS (declaradas, no coinciden con las del SRI, 4.1).
Sin el SRI y con todo AWS (57.061 independientes) eran 0,087 y 0,341 (12.23). La paridad de los datos de la persona (edad, sexo, estado civil, provincia y cantón) entre AWS y Proveedor_Info_1 **se midió con 542 independientes de 2023 a 2025, sin el SRI de Equifax** (12.29, sección 8): la edad y el sexo coinciden en el 99,6%, y con eso **el nivel 1 es la edad, el sexo y el SRI de Proveedor_Info_1** (decisión del negocio del 2026-10-29; 12.30). Lo que pesa es el SRI, cuya paridad con el de Equifax sigue como en 12.24 (87 personas).

| Nivel | Entradas | R² | Tramo exacto | El real supera el mínimo del 90% | Mediana del mínimo del 90% | Certifica «al menos 2.000» (% del total, precisión) |
|---|---|---|---|---|---|---|
| 0 Verificado | Salario del IESS (Proveedor_Info_1) | — | — | — | — | — |
| 1 Proveedor_Info_1 | Edad, sexo, la fecha de la consulta y, del RUC, si tiene, estado, antigüedad, suspensión y obligado a contabilidad | 0,157 (0,074) | 36,2% (33,8%) | 89,1% (95,6%) | 995 (1.157) | 3,0%, 94,5% (6,7%, 97,5%) |
| 2 Proveedor_Info_1 y buró | Edad, sexo, estado civil, zona y IESS del extracto de AWS, el SRI, deuda, crédito y cuota de Equifax, y la clase y el CIIU del SRI | 0,355 (0,460) | 46,2% (53,2%) | 88,2% (94,0%) | 1.093 (1.516) | 17,0%, 95,5% (34,6%, 98,4%) |

**El nivel 1 distingue poco a una persona, aunque con el SRI ya algo** (R² de 0,157; sin el SRI, con las variables del nivel anterior, 0,091): su mínimo sigue siendo en la práctica el límite inferior de la población de solicitantes, unos USD 1.000, salvo para una minoría (el 3,0% certifica «al menos 2.000»).
Se muestra con la etiqueta «Referencia de solicitantes», no como estimación de la persona, mientras el mínimo no pase de USD 1.000 (corte exacto, decidido el 2026-10-30; con una mediana de 995, rige para cerca de la mitad de las personas). **El salto sigue estando en el buró**: de 0,157 a 0,355.
Los datos internos (patrimonio, gastos, entrada) se midieron y no entran: sumaban entre 0,000 y 0,019 de R², según el bloque (4.3).

**Con intervalos y hacia adelante** (12.26 y 12.30; intervalo del 95% por remuestreo de personas). R² del nivel 1: 0,157 (0,143 a 0,172); del nivel 2: 0,355 (0,325 a 0,383). Entrenado hasta junio y probado de julio a octubre (8.656 casos), el real supera el mínimo del 90% el **89,1%** de las veces en el nivel 1 (88,5 a 89,8; el del 85%, 84,8%)
y el **87,4%** en el 2 (86,6 a 88,0; 87,5% con el SRI de Proveedor_Info_1 sin la clase y el CIIU). Quienes no tienen RUC cubren menos: 87,4% y 83,1% (786 casos; intervalo ancho). Con el nivel anterior, sin el SRI el R² bajaba 0,095 y, servido sin él, era negativo: **el nivel 1 depende de que Proveedor_Info_1 dé el mismo SRI que se usó para entrenar**.
**Las variables del nivel 1** (decisión del 2026-10-29; 12.26, 12.29 y 12.30): la edad, el sexo, la fecha de la consulta y el SRI de Proveedor_Info_1 (8 variables). **Sin la provincia ni el cantón** (Proveedor_Info_1 trae el domicilio en el 37% y coincide con AWS en el 86% y el 71%; no trae el lugar de trabajo), **sin el estado civil** (92,4%, y no sumaba sobre la edad y el sexo)
y **sin el IESS** (el aporte coincide en el 84%, los empleos en el 67% y los meses con aporte en ninguno de 99 casos, y el 55% de las personas sin aporte en AWS sí tienen IESS en Proveedor_Info_1: no es la misma población). Contra el nivel anterior (16 variables) pierde 0,015 de R² (0,011 a 0,020) y 0,012 hacia adelante, y cubre mejor: 89,1% contra 88,1% hacia adelante.
La fecha de la consulta sale del reloj del servidor y se queda (sección 7). **El «obligado a llevar contabilidad» no se puede sacar**: sin él el R² baja 0,027 (0,040 hacia adelante) y el modelo no certifica «al menos 2.000» a nadie; el perfil todavía no lo guarda y el negocio decidió sumarlo (sección 10).
**Prueba en sombra con las entradas de producción** (12.30): 532 independientes de AWS de 2023 a 2025, armados desde el perfil que guardó CrediScope con `variables-de-ingreso.ts` y evaluados con `predictor-ingresos.ts`, cubren **89,1%** con el mínimo del 90% (86,5 a 91,7) y 85,0% con el del 85%, lo mismo que hacia adelante en AWS. No mide la paridad del SRI de Proveedor_Info_1 con el de Equifax.
La edad es la del día de la consulta, como `edad_a_la_consulta` de AWS: el predictor se sirve con una consulta vigente. Servidas con el perfil y el reloj de hoy contra un ingreso de uno a tres años antes, esas personas cubren dos puntos menos (87,2%).

### 3.2 Cuándo se usa cada uno

El selector corre en este orden y toma el primero que aplica. Los segmentos son los de `fuentes-ingreso.ts` (`Segmento`). **Es lo que hace el código hoy; la decisión del 2026-11-09 lo reemplaza por el de 3.5 cuando se construya.**

1. **Nivel 0, verificado**: los segmentos `publico`, `diplomatico`, `dependiente_privado` y `empleo_domestico` con ingreso del IESS. Se muestra el salario y su neto; el ingreso adicional no verificado **no se estima** (no se puede predecir:
   AUC de 0,72 para saber si lo tiene y R² de 0,11 para el monto, 12.14) y se dice «puede tener ingresos que no constan».
2. **Pensión por tipo de afiliación**: los segmentos `jubilado` y `jubilado_con_ingreso_adicional`. Se entrega la referencia de la sección 3.3, rotulada como referencia. **Todavía no está construida**: hoy la respuesta trae `estimado.aplica: false`, `motivo: jubilado` y un aviso.
3. **Nivel 2**, si la institución tiene a Equifax como buró y la persona tiene una consulta vigente; **nivel 1**, en los demás casos: los segmentos `independiente`, `ingresos_mixtos`, `agricola`, `trabajo_hogar` e `informal_o_sin_actividad`.
   El nivel 2 todavía no se sirve: hasta entonces, quien tiene Equifax usa el nivel 1.
   No hay nivel 3: el patrimonio no se pide (decisión del negocio del 2026-10-22).
4. **`sin_datos` y `no_clasificado`: no se estima.** Es la ausencia de la consulta, no un juicio sobre la persona.
5. **Referencia nacional**, solo si la institución lo pide para una población que no es de solicitantes (microcrédito o inclusión): distribución del ingreso de su tipo en el país (3.4).

Con Aval como buró de la institución se usa el nivel 1: no hay datos de Aval con ingreso calculado para entrenar (decisión del 2026-10-21).

### 3.3 Pensión por tipo de afiliación (ENIGHUR 2024-2025; 12.18)

Tabla por afiliación, sexo, edad y zona, con respaldo jerárquico cuando la celda tiene menos de 40 personas. R² de 0,438; el real supera el mínimo del 90% el 87,4% de las veces; mínimo en mediana de 220; certifica «al menos 200» al 52,2% con 96,2% de precisión.
Mediana de la pensión: aporta al IESS 470 (P10 215, P90 1.100), otro seguro 870, seguro campesino 119 (casi fija), sin afiliación 400.
**Los códigos de afiliación de la ENIGHUR se confirmaron el 2026-10-26 con el formulario oficial** (F1, p. 8: 1 IESS general, 2 IESS voluntario, 3 campesino, 4 ISSFA, 5 ISSPOL, 6 y 7 seguro privado, 8 IESS como trabajador no remunerado del hogar, 9 ninguno) y **el guion los agrupaba mal**: ponía el 8 (IESS) y el 6 y 7 (privados) en «otro seguro».
Con el mapeo oficial «otro seguro» queda como ISSFA o ISSPOL (407 personas de la muestra, mediana 900) y «certifica al menos 200» baja a 51,9%; los seguros privados tienen 14 jubilados en la muestra y no forman celda (12.27).
El archivo vigente es `resultados/ref_2_pensiones_celdas.csv` (mapeo anterior) y el corregido, `resultados/r5b_pensiones_celdas.csv`; en CrediScope sería una tabla de referencia versionada con el mapeo oficial.

### 3.4 Referencia nacional (ENIGHUR y ENEMDU; 12.18)

Para independientes sin información de crédito en el país el mínimo del 90% es en mediana USD 80 (un tercio del ingreso real) y el 75% gana menos de 470. El modelo distingue más que una tabla de celdas (R² de 0,375 contra 0,10 a 0,14), pero el mínimo certificable sigue siendo
bajo: sirve para decir qué es lo normal en su tipo y para decidir cuándo pedir documentos, no para estimar a la persona.
`resultados/ref_2_independientes_celdas.csv` (115 celdas) y el modelo E0 de `scripts/ref_1_enighur.py`.

### 3.5 Por tipo de persona (decisión del negocio del 2026-11-09; todavía no construido)

El negocio pidió una estimación para todos, por tipo de persona, y que cada una diga qué tan confiable es. **Nada de esta sección está en el código**: es lo que se construye, en el orden del final. Lo que hoy no se puede medir o estimar está dicho como tal.

**Lo que ya se cumple.** El ingreso del IESS vale sólo si lo reporta un tercero: `ingresoVerificado()` toma sólo los sueldos, y el aporte voluntario, el unipersonal y el de quien es su propio patrono van como cuenta propia y esa persona se estima (`naturalezaDelAporte()`, `patrono.ts`).
**Un hueco, sin medir**: al propio patrono se lo reconoce por el RUC de persona natural o por el nombre. Quien cobra por la nómina de una compañía suya, con otro RUC, hoy pasa como dependiente verificado; la fuente `administraciones` (con dato en 32 personas de la cartera) es por donde se mediría.

**Lo que choca con lo medido.** El ingreso extra de un dependiente no se puede predecir con estos datos (12.14): AUC de 0,72 para saber si lo tiene, R² de 0,11 para el monto (error mediano de 47%), y sumarlo sólo sube el acierto del tramo de 85,7% a 86,1%.
En AWS lo declara el 24,7% de los dependientes; en el país tiene algún ingreso adicional el 6,9% (ENIGHUR), con medianas chicas (un arriendo, 150; otra ocupación, 64).
**Medido otra vez el 2026-11-10, ahora con el SRI** (12.36): AUC de 0,62 en quienes tienen RUC activo y R² de 0,01 para el monto; el modelo de independientes aplicado a ese extra cubre entre 16% y 23% (da un mínimo del doble).
Por eso el extra **no se estima, ni aun con rastro formal**: el rastro se dice como indicio, sin monto, y el extra lo prueban la renta causada (peldaño 3 de la escalera) o un documento (peldaño 2).

**Los tipos, qué recibe cada uno y en qué peldaño.** La cartera se midió el 2026-11-09: 3.766 personas con perfil, sin las sintéticas (`resumen_por_persona`, por `fuente_segmento`). La cobertura es la del mínimo en OK FACTURAR y condicionado, nivel 1 / nivel 2, hacia adelante y con `ingreso-v2` (12.36), medida con la clase del contribuyente de Equifax.

| Tipo | Cómo se reconoce | En cartera | Qué recibe | Peldaño y confiabilidad |
|---|---|---|---|---|
| Dependiente | Segmentos `publico`, `diplomatico`, `dependiente_privado` y `empleo_domestico`: un tercero reporta el sueldo | 1.339 | El salario del IESS y su neto, como hoy | Peldaño 1, verificado por un tercero |
| Dependiente con ingreso extra | El anterior con rastro formal de otra actividad: RUC activo con un establecimiento abierto, o un indicio de `indiciosDeIngresoMayor()` (nómina que paga, obligado a llevar contabilidad o impuesto a la renta que el sueldo no explica) | 100 con algún indicio; con RUC activo, sin contar | Lo verificado y el indicio, **sin monto**: «con indicios de otro ingreso; se valida con documentos» (o «sin indicios») | Peldaño 1 para el sueldo. El extra no tiene peldaño 4: no se puede estimar (12.36) |
| Independiente formal | RUC activo y obligado a llevar contabilidad | 1.941 los tres, sin separar | Mínimo certificado, tramos y valor central, nivel 1 o 2 | Peldaño 4 (6 con un mínimo de USD 1.000 o menos). 89,1% / 98,3%; el nivel 2 lo subestima (niega de más 37%) |
| Independiente semiformal | Sólo con buró: RUC activo, no obligado y régimen general. Sin buró no se separa del poco formal: «RUC activo no obligado» | | Lo mismo | Peldaño 4 o 6. 91,0% / 90,0% |
| Independiente poco formal | Sólo con buró: RUC activo en RIMPE | | Lo mismo | Peldaño 4 o 6. 88,7% / 92,5%. El RUC no activo y el sin RUC, que por ahora van acá, no se pueden medir: 26 casos OK de 1.363 |
| Rentista | No existe como segmento. 12.36 lo definió por la composición del ingreso validado (arriendos la mitad o más), que en producción no se ve. Propuesta: RUC con actividad de arriendo | No se distingue | Como el semiformal | Peldaño 4 o 6. Medido junto con el semiformal: 91,0% / 90,1% (84 rentistas) |
| Pensionista | Segmentos `jubilado` y `jubilado_con_ingreso_adicional` (IESS, ISSFA, ISSPOL). Quien recibe una pensión alimenticia no se reconoce: la fuente se lee del lado de quien la debe | 262 | La pensión por tipo de afiliación (3.3) | Peldaño 1 sin monto (la fuente no da la pensión) y peldaño 6: lo normal en su tipo, no una estimación de la persona |
| Informal | Segmento `informal_o_sin_actividad` | 80 | La referencia nacional de su tipo (3.4), con «requiere validación en campo» | Peldaño 6. El modelo no está probado sin RUC ni aporte, y AWS casi no tiene ingresos bajos (sección 8) |

Quedan 104 personas `sin_datos` o `no_clasificado`, que no se estiman: es la ausencia de la consulta. Y 40 que hoy se estiman como independientes (24 `ingresos_mixtos`, 13 `agricola` y 3 `trabajo_hogar`): a qué tipo va cada segmento se decide con la medición del paso 1.
«Con dato» en las tablas de esta sección quiere decir que la fuente trajo algo en el último perfil de la persona (`estado_por_fuente` en `ok`).

**La confiabilidad es el peldaño de la escalera** (negocio, 2026-11-13; `docs/escalera-del-ingreso.md`, que dice la fuente, la regla y el monto de cada uno). Reemplaza los cuatro grados que proponía esta sección. Del más fuerte al más débil:
1. **verificado por un tercero** (el sueldo reportado al IESS por un empleador, neto del aporte personal);
2. **verificado con documento**;
3. **cota por crédito otorgado** (lo que la persona ya demostró pagando);
4. **mínimo certificado**: el de este predictor, en el nivel que se haya usado, con la cobertura medida de su tipo;
5. **declarado**;
6. **referencia del tipo de persona**: la pensión por afiliación (3.3), la distribución nacional (3.4) o el mínimo del predictor cuando no pasa de USD 1.000.

Los peldaños no se suman: cada uno es otra lectura del mismo ingreso. El predictor entrega el 4 (o el 6) y nada más; con qué peldaño alcanza la capacidad lo decide la escalera.

**Las cotas del negocio son peldaño 3, no entradas del predictor.** La cuota pagada al día sobre una carga de 0,75 (cubre el 94,5% de 28.906 ingresos validados de la originación, aprobados ya filtrados) y, sólo con buró, el cupo de tarjetas sobre 19 (de apoyo) prueban un mínimo del ingreso y sirven de evidencia contra lo declarado.
No entran al modelo como variables ni corrigen su mínimo: el nivel 2 ya lee las cuotas de Equifax, y la cota es otra lectura del mismo dato que la escalera combina por máximo con las demás. **La cuota más el gasto básico del hogar no entra**, ni como cota: su mejora viene del monto fijo y funciona sólo porque la población medida ya pasó un filtro de ingreso.

**Las reglas de los tres independientes, con lo que trae Proveedor_Info_1.** La clase del contribuyente (régimen general o RIMPE) **sólo llega por Equifax**, así que sin buró las reglas son:
- **formal**: RUC activo y obligado a llevar contabilidad. El obligado de Proveedor_Info_1 coincide con el de Equifax en 56 de 56 (medido el 2026-11-13);
- **RUC activo no obligado**: semiformal y poco formal juntos. La mejor regla con datos de Proveedor_Info_1 para separarlos (el RUC con inicio antes de 2022) acierta el 66% contra un 48% de base, con 56 casos: **no alcanza**;
- **RUC no activo** y **sin RUC**, aparte.

Con la consulta de Equifax se separan por la clase, como en 12.36. La regla anterior de esta sección (obligado, o nómina que paga, ISD o más de un establecimiento) no se pudo medir: AWS no trae esos datos. Falta verificar si `contribuyente` de Proveedor_Info_1 trae el régimen.

**Qué datos faltan en cada tipo y si existen en alguna fuente.**

| Tipo | Lo que hay hoy | Lo que falta | Dónde está |
|---|---|---|---|
| Dependiente, ingreso extra | RUC, establecimientos, nómina que paga, impuesto a la renta e ISD, vehículos | Ventas del negocio, movimientos de cuentas, remesas | En ninguna fuente: sólo con documentos |
| Independiente formal y semiformal | RUC, obligado a llevar contabilidad, nómina, renta, ISD, establecimientos | IVA o ventas; la clase del contribuyente (RIMPE u otra) y el CIIU | El IVA, en ninguna. La clase y el CIIU, sólo en Equifax (`informacion_sri`); Proveedor_Info_1 trae la actividad como texto (4.1) |
| Independiente poco formal | RUC, aporte como RISE o artesanal | La clase, la calificación artesanal y la facturación | La clase, sólo en Equifax; lo demás, en ninguna |
| Rentista | Inmuebles (con dato en 43 personas de la cartera) e inversiones (537; el perfil guarda cuántas, no el monto) | El monto del arriendo o del rendimiento | En ninguna |
| Pensionista | Que es jubilado y de qué seguro | El monto de la pensión; la pensión alimenticia que recibe | El monto, en ninguna (decisión del 2026-10-21). La alimenticia recibida, sin medir |
| Informal | Vehículos, y deudas si tiene crédito | Todo lo demás | En ninguna: visita, cuentas o el Ingreso declarado, que la capacidad de pago ya admite como «sin verificar» |

**Orden de trabajo.**
1. ~~Medir la confiabilidad por tipo con los datos locales~~: **hecho el 2026-11-10** (12.36). Ninguna agrupación mejora el predictor y `ingreso-v2` queda como está; las coberturas por tipo están en la tabla de arriba; el extra del dependiente no se estima.
2. Construir la tabla de pensiones (3.3) con el mapeo oficial.
3. Llevar el tipo y el peldaño a la respuesta (2.2, regla 9) y reemplazar el selector de 3.2, junto con la escalera (pasos 1 y 5 de `docs/escalera-del-ingreso.md`).
4. Después, la capacidad de pago y la pantalla, por la escalera.
5. El nivel intermedio sin buró (3.6), cuando llegue la base del proveedor.

La base del IESS del proveedor (12.33) sigue siendo la que trae a la población general: sin ella, el informal y los ingresos bajos quedan en referencia.

### 3.6 Nivel intermedio sin buró (propuesta; sin datos para entrenarlo)

Entre el nivel 1 (edad, sexo y SRI) y el 2 (con Equifax) cabe un nivel con lo que Proveedor_Info_1 ya trae y el nivel 1 no usa, para la institución sin buró, que es la que se diseña primero (decisión del 2026-11-11):
- la deuda y la calificación en bancos y cooperativas;
- la cuota de las cooperativas (`comportamientoCooperativas.cuotaMensualTotal`; de los bancos la fuente no trae la cuota, sólo el saldo);
- el valor de los vehículos (4.1);
- los empleados (la nómina que paga);
- los establecimientos.

El estado civil y las cargas familiares quedan **abiertos a medición**: el negocio lo confirmó el 2026-11-11 tras consultar a Legal: se pueden usar en el predictor de ingresos sin restricción, si mejoran la precisión. Salieron del nivel 1 el 2026-10-29 porque no sumaban sobre la edad y el sexo (4.1).

**Corregido el 2026-12-23: sí hay con qué entrenarlo.** El lote de paridad no es el único cruce: 3.548 personas tienen la respuesta cruda completa de
Proveedor_Info_1 y un ingreso validado en AWS (2.368 son de la cartera), y no hace falta esperar la base del proveedor (`docs/propuesta-predictor-de-ingresos-para-todos.md`).
Lo que sigue es lo que se creía hasta entonces.

**El freno: no hay con qué entrenarlo.** AWS no guarda la respuesta de Proveedor_Info_1, y el único cruce es el lote de paridad (12.29), que **sólo sirve para medir**: es todo de independientes y su crudo es posterior al ingreso validado, así que la deuda o los establecimientos de hoy pueden ser consecuencia del ingreso que se quiere predecir.
El nivel se entrena cuando llegue la base del proveedor (unos 3,8 millones de personas, con el historial de deudas por operación; pedido listo, 12.33). Hasta entonces, lo que se sirve sin buró es el nivel 1.

**Lo medido el 2026-11-13 sobre el lote de paridad** (ola 1 de la reestructuración; para decidir qué pedir, no para servir):
- Una escala de formalidad ordena el ingreso, pero su percentil 10 queda cerca de USD 900 salvo con nómina (USD 1.200): no sube el mínimo.
- El buró de bancos y los establecimientos suben el R² de 0,15 a 0,34, con **contaminación probable**: los datos del proveedor son posteriores al ingreso.
- Los vehículos, el IESS, los hijos y el cónyuge no alcanzan. El estado civil y las cargas familiares suman +0,02 de R², con un intervalo que toca el cero.

## 4. Variables y de dónde salen en CrediScope

El modelo se entrenó con variables del extracto de AWS; en CrediScope hay que armarlas desde el perfil y desde Equifax. La paridad se comprobó donde se pudo (sección 9).

### 4.1 Nivel 1: Proveedor_Info_1

Desde el 2026-10-29 el nivel 1 lleva solo la edad, el sexo, la fecha de la consulta y el SRI de Proveedor_Info_1 (12.30). El estado civil, la zona y el IESS quedan solo en el nivel 2, con el extracto de AWS con que se entrenó, hasta reentrenarlo (sección 9, punto 8).

| Variable del modelo | Qué es | Fuente en CrediScope |
|---|---|---|
| `edad`, `genero` | Datos de la persona | Perfil, grupo de identidad (Registro Civil vía Proveedor_Info_1). El sexo de Proveedor_Info_1 tiene las mismas dos categorías que AWS (`sexoParaIngreso`; coinciden en 540 de 542, 12.29) |
| `estado_civil` (solo nivel 2) | Estado civil | Perfil, grupo de identidad; sin mapeo a las categorías de AWS |
| `prov_dom`, `cant_dom`, `prov_trab`, `cant_trab` (solo nivel 2) | Provincia y cantón de domicilio y de trabajo | Perfil, direcciones y empleo actual |
| `aporte`, `meses_aporte`, `n_empleos` (solo nivel 2) | Aporte al IESS del último mes, meses con aporte, número de empleos | Perfil, IESS y continuidad laboral (`ContinuidadLaboral`, `VinculoIess`) |
| `anio_mes` | Fecha de la consulta, en años con fracción | Reloj del servidor |
| `sri_ruc`, `sri_estado`, `sri_antig`, `sri_susp`, `sri_obligado` | Tiene RUC; estado del RUC (activo o suspendido); años desde el inicio de actividades; años desde la suspensión definitiva; obligado a llevar contabilidad | Perfil, RUC de Proveedor_Info_1 (`datosContribuyente`: fechas de inicio, cese, reinicio y suspensión definitiva, y `obligado`; `estadoActividadEconomica`). El `obligado` está en el perfil desde estructura-v15 (`laboral.obligadoALlevarContabilidadRuc`; «SI» y «S» son sí, «NO» y «N» son no) |

**El SRI entra; la actividad y la antigüedad de AWS no.** En AWS salen del flujo de ingreso (declaradas o escritas por el analista), no del SRI: cotejadas con lo que trae Equifax del SRI, la **sección coincide en el 58%** de 1.368 casos y la **fecha de inicio es idéntica en el 19%** (12.23).
Se extrajo el SRI de las respuestas de Equifax guardadas en AWS (12.24) y **suma el doble de lo previsto**: con lo que Proveedor_Info_1 da, el R² del nivel 1 pasa de 0,091 a 0,172 en 21.260 independientes de 2026, y se sostiene entrenando hasta junio y midiendo de julio a octubre (de 0,097 a 0,187).
Es más que la actividad y la antigüedad declaradas de AWS (0,146 sobre los mismos casos). El SRI **solo existe en las respuestas JSON de Equifax** (desde diciembre de 2025): el modelo con SRI se entrena con 2026 hasta que lleguen los 3,8 millones.

**Qué da Proveedor_Info_1 del SRI y qué no.** `datosContribuyente` trae el RUC, la fecha de inicio, el cese, el reinicio, la suspensión definitiva y `obligado`; los establecimientos traen la actividad como texto (`act_economica`). **No trae el CIIU ni la clase del contribuyente** (RIMPE u otros),
que solo vienen de Equifax. Sumarlos al nivel 1 daría 0,020 más de R² y al nivel 2 apenas 0,003, así que el nivel 1 no los usa. Falta medir si el texto de la actividad de los establecimientos de Proveedor_Info_1 se puede llevar a un CIIU (sección 10).

**Paridad medida en CrediScope**, en las 87 personas que tienen el SRI de Equifax y el perfil de Proveedor_Info_1: tiene RUC coincide en 87 de 87; la fecha de inicio es idéntica en 83 de 83; el estado activo coincide en 74 de 76 y el suspendido en 7 de 7.
El estado de Proveedor_Info_1 se lleva a «activo» si es `activa_*` y a «suspendido» si es `inactiva_*` (Proveedor_Info_1 lo resuelve por las fechas de cese y reinicio, `ruc.ts`; Equifax trae el estado). Es una muestra chica: se vuelve a medir con más personas (sección 9). El `obligado` de Proveedor_Info_1, que el perfil guarda desde estructura-v15 (`laboral.obligadoALlevarContabilidadRuc`), coincide en las 83 con RUC (medido el 2026-10-29).

**Sin RUC es un dato; sin respuesta no lo es.** `sri_ruc` vale 0 solo si la fuente contestó y la persona no tiene RUC. Si el contribuyente no contestó (`fuentesSinDatos`), todas las variables del SRI van nulas. En el entrenamiento se descartaron las 4.140 respuestas en que Equifax no traía el bloque.
El 87,3% de los independientes de AWS tiene RUC: quien no lo tiene es la minoría que igual pidió crédito. Para quien no tiene RUC ni aporte al IESS el modelo no está probado (sección 8).

**Variable posible, sin entrenar: el valor de los vehículos de la persona.** Proveedor_Info_1 lo trae (el modelo de score lo lee como colateral) y podría decir algo del ingreso. No hay dato de entrenamiento: AWS no guarda la respuesta de Proveedor_Info_1, y lo que guarda de vehículos es el vehículo que se financia.
Probarla exige reconsultar a Proveedor_Info_1 una muestra de personas de AWS: la de 12.29 dejó 542 con respuesta completa (de 2023 a 2025). Medida el 2026-11-13 sobre ese lote, no alcanza (3.6).

### 4.2 Nivel 2: buró de Equifax

Las diez variables de `AnalisisCreditoSectorFinanciero` son **campos de la respuesta cruda** de Equifax, con igualdad exacta en 4.499 de 4.499 respuestas (12.22). **Hoy `derivarTablas` no las extrae**: toma de `interconnectResponse` solo dos cálculos de Equifax,
porque la deuda de ese bloque no cuadra con la de `reporteCrediticio` (`docs/equifax.md`). Para el modelo se usan como **señal**, no como saldo, y hay que extraerlas a una tabla nueva (`equifax_analisis_credito`) con una versión nueva de las tablas (`EQUIFAX_TABLAS_VERSION`) y reconstruir las consultas guardadas con `cargar-tablas-equifax.mjs`, sin volver a pagar.

| Variable del modelo | Campo de Equifax | Qué es |
|---|---|---|
| `cred_mayor` | `MCAMontoOriginal` | Monto original del mayor crédito aprobado (la fecha, `MCAFecConcesion`, tiene mediana de 25 meses antes de la consulta) |
| `cred_12m`, `cred_24m` | `CMRMontoOriginal`, `CMAMontoOriginal` | Mayor crédito «reciente» (mediana de 12 meses) y «actual» (mediana de 38 meses) |
| `deuda_total`, `n_inst` | `PCTotalAdeudado`, `PCNumIfisActuales` | Total adeudado y número de instituciones con deuda |
| `n_creditos`, `valor_creditos`, `saldos_vig` | `RECACreditosAprobados`, `RECAValCreditosAprobados`, `RECAValSaldosVigentes` | Créditos aprobados, su valor y los saldos vigentes |
| `deuda_actual`, `deuda_3m` | `TDeudaActual`, `TDeudaHace3Meses` | Deuda actual y de hace 3 meses |

Un crédito con fecha de concesión **posterior a la consulta** no se usa como señal (en el entrenamiento se anula): puede ser el crédito que se está pidiendo.

Las demás variables del nivel 2 salen de las tablas que ya existen (`docs/equifax.md`):

| Variable del modelo | Fuente en CrediScope |
|---|---|
| `cuota_fin` | `equifax_resumen.impacto_economico_cuota_financiera_usd` (igual a `cuota_estimada_mensual_usd` en las 5.001 respuestas medidas) |
| `h12`, `h6`, `hact`, `g6`, `g12` | `equifax_indicadores_por_periodo` (origen `historico_cuota_estimada`, retroactivo de −12, −6 y 0 meses) y sus cocientes; **el historial existe solo en el JSON** (desde diciembre de 2025) y falta en el 69% de las consultas del entrenamiento |
| `c_consumo`, `c_tarjeta`, `c_micro`, `c_vivienda`, `c_comercial`, `c_educativo`, `s_*`, `n_*` | Las listas `DetalleDeudaActualReportada*` de `interconnectResponse` (desde `variables-de-ingreso-v2`, 12.35; hasta v1, `equifax_operaciones`), solo rol titular, sumando `Cuota_Mensual` y `Saldo_Deuda` por `Tipo_Credito` |
| `c_codeudor` | Las mismas listas, con rol codeudor o garante |
| `max_dias_t`, `max_mora` | El máximo de `Dias_Venc` **comparado como texto**, como lo calculó el extracto de AWS («65» le gana a «259»): `max_mora`, de todas las filas; `max_dias_t`, del titular, como texto dentro de cada sistema y tipo de crédito y como número entre ellos |
| `saldo`, `n_oper` | Saldo total y número de filas de las tres listas, todos los roles |
| `sri_ruc`, `sri_estado`, `sri_antig`, `sri_susp`, `sri_obligado` | `equifax_resumen`: `sri_tiene_ruc`, `sri_estado_contribuyente`, `sri_fecha_inicio_actividades`, `sri_fecha_suspension_definitiva`, `sri_obligado_a_contabilidad`. **Ya se extraen hoy** (`equifax-tablas.ts`); en el nivel 2 se toman de acá, igual que en el entrenamiento, no del RUC de Proveedor_Info_1 |
| `sri_clase`, `sri_ciiu_secc`, `sri_ciiu_div` | `equifax_resumen.sri_clase_contribuyente` y `sri_codigo_ciiu` (sección: la primera letra; división: la letra y los dos dígitos siguientes). Solo en el nivel 2: Proveedor_Info_1 no los trae |

### 4.3 Datos internos: no entran (decisión del negocio del 2026-10-22)

El extracto de AWS trae, además, datos que la persona o el analista declaran en la solicitud. Se midieron (12.24) y **ninguno entra al modelo ni se pide**: el patrimonio es parte de otro análisis, a cargo de una persona (un analista), los gastos no se piden y la entrada no aplica,
porque el crédito de consumo no la tiene (es de los créditos hipotecario y automotriz). Lo medido, sobre el nivel 2 y en todo AWS:
- **Patrimonio propio** (vivienda, terreno, vehículo, muebles y enseres, inventario, maquinaria y otros; `activo_*` de `persona_patrimonio`): +0,005 de R².
- **La entrada del crédito** (`activo_entrada`), que AWS guarda como un rubro de patrimonio pero es una condición de la operación pedida (créditos automotriz e hipotecario): +0,010. No aplica al producto.
- **Los egresos declarados** (gasto familiar, arriendo, hipotecario, pensión alimenticia y otros): +0,003, solo en 2026 y sobre todo en lo declarado (parece consistencia entre dos declaraciones de la misma persona, no evidencia aparte).
  `egreso_gasto_financiero` tampoco cuenta: es la cuota de Equifax del titular (igual en el 94,5% de los casos).
- **Los pasivos del buró** (`pasivo_*`: SBS, SEPS, INFOCOM e hipotecario) y **la conducta con la propia institución** (`incumplimiento_*`): +0,000. Los primeros ya los trae el nivel 2.
- **No entra** `persona_ingreso_declarado`: es la propia etiqueta.

Lo que sí tiene CrediScope del patrimonio es el valor de todos los vehículos de la persona (Proveedor_Info_1), que el modelo de score lee como colateral; para el predictor es una variable posible y sin entrenar (4.1).

### 4.4 Lo que no es entrada

El predictor de Equifax (`IncomePredictor` y el ingreso del indicador de impacto económico), las salidas de la segmentación de Equifax (capacidad de pago, cuota del monto aprobado) y todo lo que el analista veía y fijaba después (decisión, respuesta comercial, perfil final).
La respuesta comercial y la marca de cómo se armó el ingreso solo se usan para medir.
Tampoco son entrada, por decisión del negocio del 2026-10-22, las rentabilidades por giro (las fija crédito, según el giro del negocio, sobre un flujo real de ingresos armado con estados de cuenta y declaraciones de IVA)
ni «SD» (sin documentos: el analista decide no pedir respaldo de ingresos, patrimonio ni estabilidad): solo sirven para aclarar los datos con que se entrena.

## 5. El modelo

**Algoritmo.** Regresión de cuantiles con árboles de gradiente (LightGBM), un modelo por cuantil: 0,05; 0,10; 0,15; 0,20; 0,30; 0,40; 0,50; 0,60; 0,70; 0,80; 0,90 y 0,95, de 170 árboles y 15 hojas, sobre el **logaritmo** del ingreso. Un modelo por nivel.
Las variables de texto (provincia, cantón, actividad, sexo, estado civil) entran como categorías. Los cuantiles se ordenan para que no se crucen.

**Objetivo.** Ingreso no verificado: el total calculado menos lo recuperado de Proveedor_Info_1 (el salario del IESS). Independientes con ingreso no verificado mayor que cero.

**Población y etiqueta.** Solicitantes de crédito de AWS (el 96% automotriz; solo 68 de 57.061 son de consumo, y para el negocio son el mismo producto, 12.27; una solicitud por persona, la más reciente), todas las respuestas comerciales; medido con OK FACTURAR y condicionado. Se mantiene este entrenamiento (12.21: sin los «sin respuesta» casi no cambia).

**De los cuantiles a la respuesta.**
- Mínimo certificado: cuantil 0,10 (seguridad del 90%) y cuantil 0,15 (85%).
- Valor central: cuantil 0,50.
- Probabilidad de cada tramo: se interpola la función de distribución entre los cuantiles (`cdf`) y se resta; se ajustan los extremos para que sumen uno.
- Límite de medio salario básico: `max(mínimo, SBU del año / 2)`.

**Calibración por institución.** Por producto no se calibra: automotriz y consumo son lo mismo para el negocio (12.27). Pero una institución con otra clientela, como una de microcrédito o una cooperativa, tiene otros ingresos (12.19). Con al menos 500 casos de esa institución con ingreso verificado se desplaza el mínimo con el método de la calibración conforme de cuantiles
(Romano, Patterson y Candès, 2019): se calcula, para esos casos, `cuantil0,10 − ingreso real`, y al mínimo se le resta el cuantil `(1 − 0,10)(1 + 1/n)` de esas diferencias. Sin esos casos, el campo `calibradoPara` queda vacío y la respuesta lo dice.

**Calibración medida** (12.26, `scripts/predictor-ingresos/calibrar.py`; entrenado hasta junio, probado de julio a octubre). El método de arriba, con los casos de calibración en logaritmo (el desvío es `log(cuantil) − log(ingreso real)` y el mínimo se multiplica por `exp(−corrimiento)`; en dólares da casi lo mismo, 89,8% contra 89,9%, pero en logaritmo baja el mínimo en proporción y no puede dejarlo negativo).
Los casos de calibración son las **predicciones fuera de muestra** (validación cruzada de cinco particiones) de los mismos casos con que se entrena, y el modelo que se sirve es el entrenado con todos: no se aparta ningún caso. Resultado: el real supera el mínimo del 90% el **90,4%** de las veces en el nivel 1 (89,8 a 91,1; el nivel de la decisión del 2026-10-29, 12.30) y el **89,6%** en el 2 (88,9 a 90,2),
contra 89,1% y 87,4% sin calibrar; el del 85% pasa a 85,8% y 84,7%. **Cuesta mínimo**: la mediana del mínimo del 90% baja 3,9% en el nivel 1 (de 1.021 a 981) y 6,4% en el 2 (de 1.138 a 1.065), y «al menos 2.000» se certifica en el 18,3% del total en el nivel 2 en vez del 20,4%, con 95,8% de precisión en vez de 94,8%. Los corrimientos medidos son 0,040 y 0,066 (el nivel 1 anterior pedía 0,056).
Calibrando solo con los dos últimos meses (mayo y junio) la cobertura queda en 89,3% en el nivel 1 (sin corrimiento) y 88,9% en el 2: lo que no corrige del todo es la deriva en el tiempo. **Con pocos casos hay dispersión**: en el nivel 2, con 500 casos la cobertura va de 87,3% a 91,3% según cuáles toquen (entre el 5% y el 95% de los sorteos), con 1.000 de 87,7% a 90,3% y con 2.000 de 88,3% a 89,7% (en el nivel 1, de 87,8% a 91,7%, de 88,3% a 90,8% y de 88,6% a 90,0%); el mínimo de 500 casos por institución basta para el promedio, no para estrechar el margen.
El modelo exportado no está calibrado (`calibradoPara` queda vacío): el corrimiento se aplica cuando el negocio lo decida y se vuelve a medir con el modelo final. Arranca sin calibrar (decisión del 2026-10-30).
**Desde `ingreso-v2` los dos niveles se calibran con OK FACTURAR y condicionado** (decisión del negocio del 2026-11-06, 12.34): con todas las respuestas el mínimo cubre de más justo donde la etiqueta es más confiable (95,7% y 93,3% en OK). Calibrado así cubre ahí 90,2% y 90,5%, con un mínimo mediano de 1.462 y 1.690 en vez de 1.158 y 1.521. En el nivel 1 el «alcanza» por error de la capacidad de pago sube a 1,2%, y el negocio lo aceptó. **Esa calibración viaja dentro del archivo del modelo** (`calibracion`, FORMATO.md; 12.35: corrimiento de −0,227 y −0,117 con el modelo de todo 2026). La de una institución con sus casos va en la fila de `modelos_de_ingreso` y manda sobre la del archivo: hay una base por institución, así que esa fila ya es la de la institución, y encenderla no pide desplegar. Un modelo calibrado se informa con la cobertura medida después de calibrar y su intervalo, no con la nominal.

**Reproducibilidad.** Semilla fija, versiones de las bibliotecas y la huella del archivo de entrenamiento quedan en la fila del modelo (sección 6.4). Los datos de entrenamiento no entran al repositorio.

## 6. Cómo se construye en CrediScope

El orden respeta la regla de que un módulo nuevo tiene su propia puerta y que el marco y el modelo de lenguaje se tocan al final.

1. **Variables** (`_shared/variables-de-ingreso.ts`): arma el vector de entrada de cada nivel desde el perfil y desde Equifax, con la regla del crédito posterior a la consulta. Una sola implementación; se prueba con respuestas inventadas (`equifax-respuesta-de-prueba.ts`).
2. **Evaluador** (`_shared/predictor-ingresos.ts`): lee el modelo exportado de LightGBM (`dump_model` en JSON), con divisiones numéricas, categóricas (conjunto de categorías) y valores faltantes con su dirección por defecto. Devuelve los doce cuantiles.
   **Prueba de oro**: 200 casos fijos con la salida del modelo en Python, que el evaluador reproduce con una diferencia menor que 0,001 en el logaritmo.
   **Tamaño medido**: cada nivel son 12 modelos y 2.040 árboles (28.560 divisiones); el `dump_model` pesa unos 13 MB sin comprimir y 2,2 MB comprimido. Las divisiones son de dos tipos: numéricas (`<=`) y por categoría (`==`, con la lista de categorías separada por `||`),
   y cada una con su regla para el valor faltante (hacia la izquierda o la derecha). Conviene exportar a un formato compacto propio en vez de cargar el JSON entero. Los cantones tienen unas 215 categorías (y la provincia 24); la actividad no entra por ahora (4.1).
3. **Extraer `AnalisisCreditoSectorFinanciero`** en `equifax-tablas.ts` (tabla nueva, versión nueva, migración); reconstruir con `cargar-tablas-equifax.mjs --seco` primero.
4. **Base**: `modelos_de_ingreso` (versión, nivel, estado, huella, fecha, población, métricas, ruta del archivo en Storage privado) y `estimaciones_de_ingreso` (persona, solicitud, nivel, versión, variables usadas sin identificadores, salidas, calibración, fecha). RLS por rol y privilegios por defecto sin rol anónimo.
   La tabla nueva con datos de la persona se suma a `suprimir_titular()`, a `scripts/derechos-del-titular.mjs` y a `scripts/auditar-seguridad.mjs`. Cada versión nueva del modelo necesita su fila. La migración toma el número libre al aplicarse, con el corredor.
5. **Puerta propia**: función `estimar-ingreso` (con `exigirRol()` antes de leer el cuerpo y el límite de la sesión) y la operación `POST /estimaciones-de-ingreso` en `api/openapi.yaml`, con ejemplos calculados con el propio código y sin nada con forma de JWT; se valida con `redocly lint`. El pedido no recibe patrimonio, gastos ni entrada: no son entradas del predictor (4.3).
   **Construido para el nivel 1** (migración 141): `_shared/estimacion-de-ingreso.ts` decide y arma, y la función sólo lee, guarda y contesta. El modelo vive en el depósito privado `modelos-de-ingreso` de cada base, con su fila, y lo publica `scripts/publicar-modelo-de-ingreso.mjs`. La función lee la fila en cada pedido y baja el archivo sólo si cambió la huella; medido en una PC, no en Supabase: 41 ms la primera carga y 0,19 ms por estimación. El «límite de la sesión» no se construyó: ninguna función lo tiene, y esta no llama a ninguna fuente ni al modelo de lenguaje. La especificación de la API recibe `evaluacion` y la función `solicitudId`: los traduce `api-v1` cuando conecte esta puerta.
6. **Capacidad de pago** (`capacidad-de-pago.ts`): un tipo de ingreso nuevo `estimado` junto a `sueldo`, `aporte_propio` y `declarado`. Se mide con el **mínimo certificado**, nunca con el valor central, y el resultado se rotula «ingreso estimado, sin verificar», como el Ingreso declarado.
7. **Pantalla**: una tarjeta de ingreso con tres líneas posibles (verificado, estimado, referencia), con las etiquetas propias de CrediScope y sin explicar conceptos de crédito (pantallas para personal capacitado). **Los nombres los decide el negocio**; propuesta, a decidir: «Ingreso verificado», «Ingreso mínimo estimado» y «Referencia de su tipo».
8. **Entrenamiento** (`scripts/predictor-ingresos/`, en Python, sin datos): reproduce las medidas de esta especificación y exporta el modelo. Hoy los guiones viven en `C:\datos\ingresos\scripts`.

Un paso por PR, de abajo hacia arriba: 1 y 3 (variables y tabla de Equifax), 2 (evaluador con su prueba de oro), 4 (base), 5 (puerta), 6 (capacidad) y 7 (pantalla).

## 7. Vigilancia y reentrenamiento

Lo que se mide cada mes, con los casos en que después aparece un ingreso verificado (un empleo en el IESS, documentos, una solicitud decidida con ingreso validado):

| Medida | Objetivo | Se revisa si |
|---|---|---|
| El real supera el mínimo del 90% | de 88% a 95% | baja de 85% o sube de 97% dos meses seguidos |
| Tramo exacto, y tramo o vecino | los de la sección 3.1 | caen más de 5 puntos |
| Cambio de la distribución de cada variable de entrada (índice de estabilidad de la población) | menor que 0,10 | mayor que 0,25 en una variable |
| Personas con variables sin dato | las del entrenamiento | sube más de 10 puntos |
| Cobertura por institución y por producto | igual que la general | difiere en más de 8 puntos |

**Disparadores de reentrenamiento**: cada trimestre; al llegar los 3,8 millones del proveedor; al cambiar el salario básico (cada año: la fecha entra como variable y los tramos de 470 y 940 se mueven); al cambiar una institución o un producto; o ante cualquiera de las alertas de arriba.
**Un modelo nuevo no pasa a vigente sin compararlo con el vigente sobre los mismos casos** y sin su fila. Cualquier cambio en la respuesta de Equifax (una versión nueva de `EQUIFAX_TABLAS_VERSION`) vuelve a correr la prueba de paridad de la sección 9. La fecha como variable hace que el modelo no
extrapole: más allá del último mes entrenado se comporta como en ese mes.

## 8. Límites que el producto debe decir

1. **Es una estimación sin verificar.** El mínimo certificado es en mediana la mitad del ingreso calculado; no es el ingreso.
2. **Está calibrado con solicitantes de AWS**, que en su 96% piden crédito automotriz (54.906 de 57.061 independientes; 68 son de consumo). Para el negocio el automotriz y el de consumo son lo mismo (12.27), así que no se rotula por producto; para una institución de microcrédito o cooperativa, sin calibrar, la cobertura no está medida.
3. **La etiqueta no es verdad absoluta**: el ingreso calculado se hizo después de ver el predictor de Equifax, se edita (en el 75% de los OK FACTURAR) y en los rechazos baja (razón de 0,46). El mismo cálculo repetido cae en el mismo tramo el 88% de las veces.
4. **Con Proveedor_Info_1 solo la persona se distingue poco de la población** (R² de 0,157 con la edad, el sexo y su SRI; sin el SRI, con el nivel anterior, 0,091). Sin el «obligado a llevar contabilidad», que el perfil todavía no guarda, no certifica «al menos 2.000» a nadie (12.30).
5. **No estima el ingreso adicional de un dependiente, ni aun con rastro formal**, ni el de un jubilado más allá de la referencia por afiliación. Medido con el SRI (12.36): AUC de 0,62 con RUC activo y R² de 0,01 para el monto (antes, 12.14: 0,72 y 0,11). El rastro se dice como indicio, sin monto, y el extra lo prueban la renta causada o un documento (peldaños 3 y 2 de la escalera).
6. **Los ingresos bajos no se pueden certificar** con este modelo: AWS casi no los tiene. El 0,56% de los solicitantes ganan menos de medio salario básico. Por eso al informal se le entrega una referencia de su tipo y no una estimación (3.5).
7. Aval, sin consultas con ingreso calculado, usa el nivel 1.
8. **El SRI solo existe en las respuestas JSON de Equifax (desde diciembre de 2025)**: el modelo con SRI se entrena con 2026 (21.260 independientes) y no se probó con quien no tiene RUC ni aporte al IESS (el 87% de los independientes de AWS tiene RUC).
   Hacia adelante (entrenar hasta junio, medir de julio a octubre) el real supera el mínimo del 90% el 87,4% de las veces en el nivel 2 y el 89,1% en el 1 (93% y 96% en OK FACTURAR): entre 0,9 y 2,6 puntos por debajo del 90% nominal hasta que se calibre (sección 5, que mide cuánto lo corrige). Quien no tiene RUC cubre 87,4% y 83,1% (12.26 y 12.30).
9. **La paridad de los datos de la persona entre el extracto de AWS y Proveedor_Info_1 se midió con 542 independientes de 2023 a 2025, sin el SRI de Equifax** (12.29): la edad y el sexo coinciden en el 99,6%, el estado civil en el 92,4%, el domicilio en el 86% (provincia) y el 71% (cantón), y Proveedor_Info_1 lo trae solo en el 37%; no trae el lugar de trabajo. El aporte al IESS coincide en el 84%, los empleos en el 67% y los meses con aporte en ninguno de 99 casos. **La del SRI de Proveedor_Info_1 contra el de Equifax sigue como en 12.24 (87 personas)** y la mitad con el SRI de Equifax (consultas de 2026) no se alcanzó (sección 10). Proveedor_Info_1 sí da RUC para 512 de las 542 (12.30).
   Contra la respuesta cruda de Equifax (17.354 consultas, sin cruzar identificaciones): la edad coincide (fecha de nacimiento idéntica en el 88,8% y a un año en el 99,9%) y la zona no (provincia de domicilio 88,5%, cantón 75,2%; de trabajo, 80,0% y 70,0%); el sexo y el estado civil no se pudieron medir contra Equifax (solo trae 563 de 20.000 y ninguna está en el extracto), y AWS los tiene completos (12.27).
   Con la medida (12.29) el negocio decidió el 2026-10-29 el nivel 1 con la edad, el sexo y el SRI, sin estado civil, zona ni IESS; el modelo exportado ya es ese (12.30). La prueba en sombra con el perfil de CrediScope de 532 de esas personas cubre lo mismo que la prueba hacia adelante en AWS (89,1%).
10. **No está medido con el ingreso verificado de otra institución** (12.27). Por producto no hace falta medir: automotriz y consumo son lo mismo para el negocio.
11. **La confiabilidad por tipo de persona se midió con la clase del contribuyente de Equifax** (12.36): sin buró, el semiformal y el poco formal no se separan; el RUC no activo y el sin RUC no se pueden medir (26 casos OK de 1.363); y el rentista se definió por la composición del ingreso validado, que en producción no se ve. Tampoco hay datos, en ninguna fuente, del IVA o las ventas, del monto de un arriendo ni del de una pensión.
12. **Sin buró, el predictor no mejora con lo que hay.** El nivel intermedio (3.6) no tiene con qué entrenarse hasta que llegue la base del proveedor: el lote de paridad es posterior al ingreso validado y sólo sirve para medir.

## 9. Pruebas de aceptación

1. **Paridad de las variables de Equifax** (medida el 2026-10-22 con `scripts/probar-paridad-variables-de-ingreso.mjs`): las 5.001 respuestas crudas (`muestra_respuestas_equifax.jsonl`) pasan por `derivarTablas` y por `variables-de-ingreso.ts`, y lo que sale se compara con el extracto de AWS con el que se entrenó el modelo.
   Corre igual en Node y en Deno (salidas idénticas) y sale con 1 si una paridad baja de su umbral; se repite al cambiar una regla de `equifax-tablas.ts` o de `variables-de-ingreso.ts`, o la respuesta de Equifax (sección 7).
   - **Coincide**: las diez variables de `AnalisisCreditoSectorFinanciero` (4.499 de 4.499; en las otras 502 la respuesta trae el bloque vacío y la tabla guarda una fila de nulos) y la fecha de concesión del mayor crédito; la cuota estimada y `cuota_fin`, el historial (`h12`, `h6`, `hact` y las proyecciones a +6 y +12) y los cocientes `g6` y `g12`, 5.001 de 5.001 (los cocientes, hasta el redondeo a centavos de las cuotas: diferencia máxima de 0,003);
     el SRI de la respuesta (RUC, estado, clase, obligado, CIIU y las dos fechas), 5.001 de 5.001.
   - **No coincide: las cuotas, los saldos y los conteos de las operaciones.** El extracto de AWS no salió de `reporteCrediticio.detalle_deuda_actual_*` (de donde sale `equifax_operaciones`, como decía 4.2) sino de las listas `DetalleDeudaActualReportadaRFRSBS`, `...SICOMSBS` y `...SBSSBS_Educativo` de `interconnectResponse`. Medido por consulta (de 5.001; los totales, de las 4.783 que los tienen):

     | Variable | Desde `equifax_operaciones` | Desde las listas de `interconnectResponse` (medido, no construido) |
     |---|---|---|
     | `c_consumo`, `c_tarjeta` | 48,7%, 50,4% | 74,5%, 80,2% |
     | `c_micro`, `c_vivienda`, `c_comercial`, `c_educativo` | 88,2%, 91,9%, 98,3%, 100% | 94,2%, 97,3%, 99,6%, 100% |
     | `s_consumo`, `s_tarjeta`, `s_micro`, `s_vivienda` | 78,6%, 94,7%, 98,9%, 99,5% | 75,7%, 80,2%, 94,8%, 97,5% |
     | `n_consumo`, `n_tarjeta`, `n_micro`, `n_vivienda` | 65,1%, 94,1%, 98,8%, 99,5% | 78,0%, 80,2%, 95,1%, 97,5% |
     | `c_codeudor`, `max_dias_t` | 92,9%, 87,6% | 97,1%, 89,0% |
     | `n_oper`, `saldo`, `max_mora` | 65,6%, 84,4%, 88,8% | 85,9%, 93,5%, 91,4% |

     Tampoco las listas de `interconnectResponse` reproducen el extracto: en 610 consultas traen más filas que AWS (en 63, menos); en 503 la diferencia es de una sola fila y en 410 esa fila es de ceros del sector comercial (un titular, tipo consumo, saldo 0), pero descartar todas las filas de saldo 0 de ese sector baja los conteos iguales de 4.110 a 2.960 de 4.783: no se encontró la regla.
     **Medida nueva, 2026-11-06** (`scripts/predictor-ingresos/matriz-desde-crudo.mjs`, 3.935 consultas de septiembre y octubre que están en la tabla de entrenamiento; `docs/pendientes.md`, punto 18.10): desde `equifax_operaciones` las 19 coinciden con el extracto entre 25,3% y 100% (`c_tarjeta`: la cantidad de operaciones y el saldo casi coinciden y la cuota es otra); desde las listas de `interconnectResponse`, al 100% en 16 y 99,6% (`max_dias_t`) y 98,7% (`max_mora`) en las otras. Con consultas recientes la regla «no encontrada» se cumple casi entera; no se midió en las anteriores a septiembre.
     **Resuelto el 2026-11-06 (`variables-de-ingreso-v2`, 12.35).** El nivel 2 se arma desde la respuesta cruda (`vectorDeNivel2`; en producción, `vectorDeNivel2DeLaConsulta` con `leerCrudoDeLaConsulta()`) y las 19 salen de las listas de `interconnectResponse`, con la mora máxima comparada como texto, como el extracto. Con la misma función que sirve, la matriz de las 3.935 que cruzan coincide con el extracto en las 44 variables de Equifax al 100% (`matriz-desde-crudo.mjs`, que sale con 1 si una baja). En las 5.001 de todo el año (`probar-paridad-variables-de-ingreso.mjs`), las 19 coinciden al 100% en cada mes desde febrero de 2026; en diciembre de 2025 y enero de 2026 sólo en 13,5% y 32,9% de las respuestas: AWS las armó de otra manera, y esas consultas se miden aparte al entrenar (12.35). No hay una tabla nueva: las listas se leen del crudo, que ya se guarda.
   - **Correcciones a esta especificación**:
     `max_mora` es el máximo de `dias_morosidad` de todas las operaciones, no `factores_maximo_dias_vencido` (coincide en 4.086 de 4.602 contra 1.508);
     en 4.1, «no contestó» es `fuentesNoMedidas` (o no figurar), no `fuentesSinDatos`: esa lista es «contestó y no había nada» (`process.ts`), o sea sin RUC;
     `meses_aporte` y `n_empleos` del extracto cuentan todo el historial del IESS (hasta 93 meses y 18 empleos) y el perfil sólo guarda 24 meses de detalle, así que el módulo los arma de las filas mensuales de `trabajoHistoricosMecanizado` que le pase quien lo llame, con una definición sin confirmar contra AWS;
     el perfil no trae provincia ni cantón de domicilio y de trabajo ni el «obligado a llevar contabilidad» de Proveedor_Info_1, y las categorías de AWS (sexo, estado civil, provincia y cantón) no se cotejaron con las de Proveedor_Info_1: el mapeo es una interfaz (`MapeoDeCategorias`). Desde el 2026-10-29 `MAPEO_DE_PROVEEDOR_INFO_1` lleva el sexo, medido (las mismas dos categorías, 540 de 542; 12.29), y deja sin dato el estado civil, la provincia y el cantón, que solo usa el nivel 2.
   - **Corrección a 12.22**: la «concesión posterior a la consulta» no existe. Con las fechas leídas como vienen (dd/mm/yyyy) hay 0 de 4.499 en los tres créditos mayores; el −8,7 meses salía de leerlas como mes/día. Y en el entrenamiento la regla del crédito posterior nunca corrió: `try_cast` de DuckDB dio nulas las 116.673 fechas.
     `variables-de-ingreso.ts` la aplica a los tres créditos (hoy no cambia ningún valor), y sirve el modelo igual que se entrenó, que fue sin anular nada.
2. **Prueba de oro del evaluador**: 200 casos, diferencia menor que 0,001 en el logaritmo de cada cuantil.
3. **Cobertura**: sobre OK FACTURAR y condicionado, con la validación por fecha, el real supera el mínimo del 90% entre el 88% y el 95%. Hoy se entrena hasta junio de 2026 y se prueba de julio a octubre, porque el SRI solo existe desde diciembre de 2025:
   95,7% en el nivel 1 y 94,3% en el 2 (1.613 casos). Sobre todos los casos baja a 89,1% y 87,5% (12.24 y 12.30). Con las entradas de producción (la prueba en sombra, 82 casos de OK FACTURAR), 93,9% en el nivel 1.
   **`ingreso-v2`, calibrado con OK FACTURAR y condicionado (12.35)**: 90,2% (88,7 a 91,6) y 91,5% (90,1 a 92,9) en esos 1.613; en todos los casos, 80,3% y 84,3%. Con el nivel 2 armado desde el crudo, como en producción, 91,5% en los 775 de septiembre y octubre.
4. **Sin regresión**: un modelo nuevo no baja el R² ni la cobertura del vigente en los mismos casos.
5. **Privacidad**: la respuesta y las tablas no llevan identificaciones; el control `auditar-seguridad.mjs` y `derechos-del-titular.mjs` cubren la tabla nueva.
6. **Lenguaje**: `scripts/revisar-textos.mjs` sin términos retirados (no se dice «piso» en ingresos).
7. **Paridad del SRI de Proveedor_Info_1 con el de Equifax**: en las personas que tienen las dos fuentes, el RUC, la fecha de inicio y el estado que arma el módulo de variables desde Proveedor_Info_1 coinciden con `equifax_resumen`. Hoy: tiene RUC, 87 de 87; fecha de inicio, 83 de 83; estado, 81 de 83; obligado a llevar contabilidad (estructura-v15), 83 de 83 (60 no y 23 sí; ninguna con la «S» abreviada de Proveedor_Info_1, que sigue sin cotejar).
   Se repite al crecer las consultas de Equifax en la base y no puede bajar de eso.
8. **Paridad de los datos de la persona**: edad, sexo, estado civil, provincia y cantón de domicilio y de trabajo, y aporte, meses con aporte y empleos del IESS, que arma el módulo desde Proveedor_Info_1, coinciden con los del extracto de AWS en las personas que están en las dos fuentes.
   Medida el 2026-10-28 con 542 independientes de 2023 a 2025 (12.29, sección 8): edad 99,6%, sexo 99,6%, estado civil 92,4%, provincia de domicilio 86%, cantón 71%, aporte 84%, empleos 67% y meses con aporte 0%; el lugar de trabajo no se puede armar. Con eso el negocio decidió el 2026-10-29 el nivel 1 con la edad, el sexo y el SRI, reentrenado sin las demás (12.30).
   El nivel 2 todavía las tiene (del extracto de AWS) y se decide al reentrenarlo desde las respuestas crudas de Equifax. Se repite con el lote completo (1.620 de las 2.162 sin respuesta buena).
9. **Prueba en sombra del nivel 1** (12.30; `node scripts/sombra-predictor-ingresos.mjs` y `scripts/predictor-ingresos/medir_sombra.py`): las personas de AWS reconsultadas en Proveedor_Info_1, con las variables armadas desde su perfil de CrediScope y evaluadas con `predictor-ingresos.ts`, contra su ingreso validado.
   Medida el 2026-10-29 con 532: el real supera el mínimo del 90% el 89,1% (86,5 a 91,7) y el del 85%, el 85,0%; hacia adelante en AWS, 89,1% y 84,8%. Se repite al completar el lote y con cada modelo nuevo del nivel 1, y no debería quedar más de dos puntos por debajo de la prueba hacia adelante.
10. **De punta a punta** (`_shared/estimacion-de-ingreso.test.ts`): ocho perfiles inventados pasan por el selector, las variables y el modelo. Las variables se comparan con las calculadas aparte en Python desde estas definiciones (`scripts/predictor-ingresos/casos_de_estimacion.py`), y los cuantiles y montos, con el evaluador de referencia, sólo donde esté el modelo real.
11. **Por tipo de persona** (3.5; medido el 2026-11-10 con la clase de Equifax, 12.36): cada tipo que recibe una estimación tiene medida, hacia adelante, la cobertura de su mínimo y el tramo exacto o vecino, con su intervalo, y un tipo con menos de 300 casos se dice junto con el más cercano.
    Una referencia (pensionista, informal) se rotula como peldaño 6 y nunca como estimación de la persona. Un dependiente no recibe monto del extra, tenga o no rastro de otro ingreso.

## 10. Lo que falta decidir o conseguir

| Qué | De quién | Por qué importa |
|---|---|---|
| Sumar el «obligado a llevar contabilidad» al perfil (decidido el 2026-10-29): estructura nueva (estructura-v15), recalcular los perfiles guardados y una versión nueva del marco, porque el modelo de lenguaje lee `laboral` entero; y medir su paridad con el de Equifax | Claude, con el sí del negocio para recalcular y para el marco | Sin él el nivel 1 pierde 0,027 de R² y no certifica «al menos 2.000» a nadie (12.30); hoy lo tiene que pasar quien llama |
| Completar la reconsulta a Proveedor_Info_1 (1.620 de las 2.162 sin respuesta buena: 986 sin consultar y 634 con error o sin datos), con menos hilos y primero la mitad con el SRI de Equifax (consultas de 2026); después, entrenar con los datos tal como los arma CrediScope. Queda para después (decisión del 2026-10-29) | Negocio: autoriza y decide el ritmo (la base legal del lote ya se declaró, 12.29) | Mide el SRI de Proveedor_Info_1 contra el de Equifax con más personas (el nivel 1 depende de él) y permite probar el valor de los vehículos (4.1). A 20 hilos Proveedor_Info_1 falló en la mitad de los perfiles de ese rango (12.29); AWS no guarda la respuesta de Proveedor_Info_1 |
| Cotejar el SRI de Proveedor_Info_1 con el de Equifax en más de 87 personas, incluido el `obligado`, y ver si el texto de la actividad de los establecimientos de Proveedor_Info_1 (`act_economica`) se lleva a un CIIU | Claude, con la base de CrediScope (crecen con cada consulta de Equifax) | El nivel 1 depende de que Proveedor_Info_1 dé el mismo SRI que se usó para entrenar; con la clase y el CIIU ganaría +0,020 de R² (4.1) |
| Casos con ingreso validado de otra institución | Cada institución | Calibración por institución (sección 5), no por producto: el negocio dijo el 2026-10-28 que automotriz y consumo son lo mismo (12.27). El ingreso verificado es el validado de AWS (2026-10-22) |
| El nivel intermedio sin buró (3.6; primero sin buró, decisión del 2026-11-11): entrenarlo con la base del proveedor, y medir en ella el estado civil y las cargas familiares | Claude, cuando llegue la base | Es lo que mejoraría el ingreso de la institución sin buró. En el lote de paridad el buró de bancos y los establecimientos suben el R² de 0,15 a 0,34 con contaminación probable, y el estado civil y las cargas suman +0,02 con un intervalo que toca el cero |
| La base de 3,8 millones (la muestra de 10.000 llegó el 8 y 9/12/2026 y está medida; se propone no pedir la completa por ahora) | Proveedor (en proceso, 2026-10-22; pedido listo, 12.33) | Reentrenar con una población menos sesgada hacia quien pide crédito, y entrenar el nivel intermedio (3.6) |
| Confirmar `p42` (categoría de ocupación) y `nnivins` (instrucción) de la ENEMDU | INEC (el formulario o los tabulados con códigos; no están en los archivos revisados) | Los de la ENIGHUR y `p05a` de la ENEMDU se confirmaron el 2026-10-26; la selección de independientes de la ENEMDU coincide con la ruta del cuestionario, así que la cifra no cambia (12.27) |
| Los nombres de pantalla (propuesta en 6.7) | Negocio | Los nombres los decide el negocio |
| Los tipos de persona (3.5): confirmar las reglas sin buró (formal por el obligado de Proveedor_Info_1; semiformal y poco formal juntos como «RUC activo no obligado») y la regla del rentista; verificar si `contribuyente` de Proveedor_Info_1 trae el régimen | Negocio las reglas; Claude el régimen | La clase del contribuyente sólo llega por Equifax, y la mejor regla con Proveedor_Info_1 acierta 66% contra 48% de base (56 casos). Los nombres de los peldaños son los de la escalera (`docs/escalera-del-ingreso.md`, decisión D1) |
| Medir a quien cobra por la nómina de su propia compañía (`administraciones`) y si la fuente de pensiones alimenticias dice quién la recibe. La confiabilidad por tipo y el extra del dependiente ya se midieron (12.36) | Claude, con la base, sin costo | El dueño de una compañía pasa como dependiente verificado |
| Construir la tabla de pensiones por afiliación (3.3) con el mapeo oficial | Claude | Es lo que recibe el pensionista: hoy la respuesta le dice `motivo: jubilado` |
| La tabla de rentabilidades por giro de AWS (comercio y servicios generales 0,30; fabricación, agricultura, construcción, transporte y telecomunicaciones 0,40; servicios profesionales 0,70; arriendos 1,00): el negocio dice que son valores genéricos que no nacen de una metodología válida | Negocio | Escalan el ingreso calculado de cuentas e IVA, el 32% de lo que se mide: la garantía aguanta que estén infladas hasta un 30%; si lo estuvieran más, la cobertura baja (12.27) |

## 11. Revisión del alcance (2026-12-23)

El negocio pidió revisar el predictor entero contra lo que quiere de él para la aplicación y el proceso principal. Lo que hay hoy, medido:

| Qué | Hoy |
|---|---|
| Está en el proceso | **No.** `estimar-ingreso` está desplegada con `ingreso-v1` vigente, pero ningún paso la pide: `estimaciones_de_ingreso` tiene 0 filas. La capacidad la leería si existiera |
| Si se conectara, ¿cambia un veredicto? | **Al independiente, no**: las tres plantillas aceptan 0% del mínimo certificado, y el validador obliga a que sea 0 sin buró. Sólo movería la coherencia de lo declarado y el Ingreso Estimado Máximo, que es informativo |
| A cuántos estima (lote del 2026-12-23, sin guardar) | 1.492 de 3.766. No estima a 1.305 con sueldo verificado, 261 jubilados, 668 con la consulta incompleta y 40 sin monto o sin datos |
| Qué dice | Valor central mediano USD 2.791 y mínimo al 90% USD 1.161. En 1.056 el mínimo llega a USD 1.000. Contra Equifax (60 personas), 0,75 de lo que estima |
| Qué tan bien separa | Sin buró, R² de 0,157: con la edad, el sexo y el SRI distingue poco a una persona de otra (sección 8) |
| El dependiente con RUC activo | El modelo del adicional está publicado como candidato, no vigente. Cambiaría 5, 10 o 13 veredictos de 715 según la plantilla |

**Los ingresos que hoy conviven, y para qué sirve cada uno:** el sueldo del IESS neto (peldaño 1, lo «verificado»); lo que prueban las cuotas al día y
la renta (3); el mínimo del predictor (4); lo declarado (5); y el Ingreso Estimado Máximo, el mayor de ellos, informativo (V18).

**La contradicción a resolver.** El 2026-12-01 se decidió que el ingreso del dependiente con RUC activo sale del predictor, sin esperar la declaración;
y el 2026-12-23, que quien paga más que lo verificado sustente su ingreso. Para ese grupo las dos reglas se cruzan.

**Lo que hay que decidir:**
1. Para qué se usa: sostener la capacidad, sólo contrastar lo declarado, o informar al analista.
2. Si el mínimo del independiente puede sostener capacidad, qué fracción y con qué tope. Hoy es 0%.
3. Si una estimación alcanza como sustento de quien ya paga más que su sueldo, o si hace falta un documento.
4. En qué paso del proceso se calcula, y si se guarda siempre.

### 11.1 Lo que decidió el negocio (2026-12-23)

1. **El predictor es para toda la población**, dependientes e independientes: el ingreso se infiere con lo que se tiene de la persona (edad,
   profesión, cuota financiera real o calculada, ingresos del IESS, RUC y lo demás).
2. **La estimación es de CrediScope; cómo se valida el ingreso lo decide la institución.** CrediScope recomienda con los datos que tiene y con su
   estimación, y no exige un documento. Reemplaza, en quien ya paga más que su sueldo, el pedido de sustento decidido ese mismo día.
3. **El dependiente con RUC activo**: el RUC dice que hay otra actividad. Se le calcula un ingreso máximo estimado: el sueldo más el adicional.
4. **Se calcula en cada consulta completa y se guarda siempre.**
5. **Sin buró, sirve para contrastar lo declarado e informar al analista.** Si además cuenta para la capacidad quedó fuera de este frente (11.3).

### 11.2 A quién alcanza hoy (`scripts/medir-alcance-del-predictor.mjs`, 3.766 personas, sin buró, sin guardar)

| Tipo de persona | Personas | El predictor | Máximo estimado, mediana (USD) | Sin ningún monto, antes y después |
|---|---|---|---|---|
| Sin sueldo de un tercero (independiente, informal) | 1.492 | sí | 3.831 | 243 → 0 |
| Dependiente con RUC activo | 722 | sí, el adicional (candidato) | 4.747 | 0 → 0 |
| Dependiente sin RUC activo | 583 | no: manda el sueldo y lo que paga | 3.881 | 0 → 0 |
| Jubilado | 261 | no | 4.190 | 33 → 33 |
| Consulta incompleta | 668 | no | (5 personas) | 663 → 663 |
| Sin datos o sin monto | 40 | no | 4.391 | 1 → 1 |

- **La cuota ya manda.** En 1.935 personas el máximo sale de lo que pagan al día con el margen, no del predictor (860) ni del sueldo (160). La
  mayoría de esas cuotas son estimadas, y suponen que quien paga al día puede con lo que paga.
- **El modelo de hoy no usa la cuota sin buró, ni la profesión, ni el cargo.** Sin buró entran la edad, el sexo, la fecha y el SRI. La cuota sólo entra
  en el modelo con Equifax.
- **La profesión nunca se midió.** En la cartera hay 279 textos distintos; el más común es «ESTUDIANTE» (441), que suele ser el dato de la cédula de
  hace años. El cargo del IESS y el nivel de educación parecen mejores candidatos; hay que medirlos los tres.
- **El freno sigue siendo la muestra**: hace falta el ingreso validado y esos datos de la misma persona. El extracto de AWS que se usa trae el ingreso y
  no esos datos; Proveedor_Info_1 los tiene. El lote de paridad (542 independientes) no era el único cruce: son 3.548 personas y
  alcanzan para entrenar una primera versión (3.6).

### 11.3 Si la estimación cuenta para la capacidad (fuera de este frente: no se construye)

**2026-12-23: el predictor se mide y se construye aparte de la capacidad de pago; dónde se usa se decide después.** Lo que sigue queda como
antecedente, no como plan.

Los 1.492 sin sueldo, con el crédito de referencia (USD 5.000 a 36 meses), según qué parte del mínimo al 90% se acepta:

| Parte aceptada | Alcanza | Justo | No alcanza | Sin medir |
|---|---|---|---|---|
| 0% (hoy) | 118 | 597 | 515 | 262 |
| 50% | 136 | 601 | 658 | 97 |
| 75% | 156 | 603 | 636 | 97 |
| 100% | 169 | 607 | 619 | 97 |

Propuesta: 75% del mínimo en la Base, como el adicional; el máximo estimado sigue informativo. El mínimo se calibró para que 9 de cada 10 personas
ganen al menos eso. Pide cambiar la plantilla y la regla de `validar-estandar.ts` que obliga a 0% sin buró.

### 11.4 Qué se construye, en orden

**Reemplazado por el orden de la sección 7 de `docs/propuesta-predictor-de-ingresos-para-todos.md`, aprobada el 2026-12-23.**

1. Calcular y guardar la estimación en cada consulta completa, y publicar el adicional como vigente (con su sí).
2. La salida base deja de pedir sustento a quien ya paga más que su sueldo: muestra lo verificado, lo estimado y la diferencia. **Hecho el
   2026-12-24, sin conectar.**
3. El bloque `ingreso` de la v37 (4a) con las dos cifras y de dónde sale cada una. **Hecho el 2026-12-24, sin conectar.**
4. Medir profesión, cargo, nivel de educación y cuota sin buró sobre el lote de paridad; si suman, armar la muestra para entrenar.
5. Pensionistas, rentistas e informales (sección 10).

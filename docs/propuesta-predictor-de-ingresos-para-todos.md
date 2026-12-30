# Propuesta: un predictor de ingresos para todas las personas

2026-12-23. **Aprobada por el negocio con los cambios de la sección 8; todavía no se construyó, publicó ni conectó nada.** Todo se midió en local y leyendo la base, sin pagar consultas a Equifax
ni usar el modelo de lenguaje. No lleva datos de personas. Las reglas de medición se escribieron antes de medir; los guiones y los archivos por persona
están fuera de git, en `C:\datos\ingresos\scripts\definitivo\` y `C:\datos\ingresos\resultados\definitivo\`.

## 1. La respuesta

**No íbamos del todo en el sentido correcto.** El trabajo hecho sirve, pero apuntaba a otra cosa: un ingreso mínimo seguro, sólo para independientes y
pensado para la capacidad de pago. Lo que el negocio pide es la mejor estimación del ingreso de todos, con su margen de error.

**Lo que cambia el rumbo.** Se daba por hecho que faltaban datos para entrenar con la información de Proveedor_Info_1 y que había que esperar la base de
3,8 millones. No es así: **ya tenemos 3.548 personas con la respuesta completa de Proveedor_Info_1 y un ingreso validado por un analista** en la base de
originación; 2.869 sirven para medir. Con ellas:

| Las mismas 2.859 personas | Error mediano | Acierta a ±25% | Cuánto explica (R²) |
|---|---|---|---|
| Lo que está desplegado hoy (edad, sexo, RUC) | 42,8% | 29,9% | 0,23 |
| Cifra de ingreso de Equifax | 34,4% | 41,0% | 0,13 |
| **Propuesta sin Equifax** | **29,4%** | **43,9%** | **0,54** |
| **Propuesta con Equifax** | **26,7%** | **47,7%** | **0,57** |

*Error mediano: la mitad de las personas queda por debajo de ese error. R²: 0 es decirles a todos lo mismo; 1 es acertar siempre.
Más abajo, «pérdida» es la medida única del error de la estimación: que baje es que mejora.*

La cifra de Equifax sale favorecida en esa tabla: 458 de esos ingresos «validados» son esa misma cifra, copiada. Sin ellos acierta el 29,7%, contra 43,7% y 47,3%
de la propuesta.

**La solución propuesta:** un solo estimador del **ingreso total mensual**, para todos, que entrega siempre un valor central y un rango; que elige el
camino por los datos que se ven de la persona; y que tiene dos versiones, sin Equifax y con Equifax.

**Hasta dónde se puede llegar.** Cuando dos analistas calculan a la misma persona independiente en fechas distintas, coinciden a ±25% sólo en el 63% de
los casos (68% en los créditos aprobados). Ese es el techo real; prometer más sería falso. En dependientes es el 82%.

## 2. Qué hay hecho y qué se hace con cada cosa

| Pieza | Estado | Qué se hace |
|---|---|---|
| Tabla, depósito de modelos, función `estimar-ingreso` y evaluador | Desplegados; 0 estimaciones guardadas y nadie los llama | **Sirven**: se adaptan a la respuesta nueva |
| Modelo sin Equifax (`ingreso-v1`): edad, sexo, fecha y RUC | Vigente, sin uso | **Se reemplaza**: apenas distingue a una persona de otra |
| Modelo con Equifax (`ingreso-v2`, nivel 2) | Candidato, sin activar | **Se rehace** sumando Proveedor_Info_1: la pérdida baja 6,7% |
| Armado de las variables de Equifax, igual en el entrenamiento y en producción | Comprobado al 100% | **Sirve** tal cual |
| Adicional del dependiente (`adicional-v1`) | Candidato | **Se descarta como suma aparte**: se estima el total (sección 5) |
| Mínimo certificado | Salida principal de hoy | **Pasa a segundo plano**: el límite bajo del rango cumple esa función |
| Referencias del INEC (pensión y tipo de persona) | Calculadas, sin construir | **Sólo como contraste interno**: no se muestran a la institución (decisión 5) |
| Imitar la cifra de Equifax y agrupar personas parecidas | Medidos: no mejoran | **Descartados** |
| Esperar la base de 3,8 millones para avanzar | Era el freno del plan | **Descartado como condición** (sección 4) |
| Contar el 75% del mínimo en la capacidad (especificación, 11.3) | Propuesta anterior | **Fuera de este frente: no se construye** |

**Qué cubre hoy**, si se conectara, sobre 3.766 personas de la cartera: estima a 1.492 sin sueldo de un tercero. No estima a 1.305 dependientes (722 con RUC
activo), 261 jubilados, 668 con la consulta incompleta ni 40 sin datos. Los rentistas y los informales no se distinguen. Con Equifax no se sirve a nadie.

## 3. Contra qué comparar

| Referencia | Qué da | Su límite |
|---|---|---|
| **Ingreso validado de la base de originación** (AWS) | La única medida del ingreso **total**, y para independientes la única que hay. Es la vara principal | Son personas que pidieron un crédito, casi todas para un auto: ganan más que el país. Una parte copia la cifra de Equifax. El analista tampoco se repite: 63% a ±25% en independientes |
| **Sueldo del IESS** (muestra de 10.000) | Muy limpio para el **sueldo** | No dice nada del ingreso de un independiente ni del adicional. El 30% está en el Ingreso Mínimo SBU, y puede haber sueldos reportados por menos |
| **Cifra de Equifax** | Contraste en cientos de miles de consultas | Es otra estimación, no la verdad. En independientes dice 0,73 del ingreso validado (mediana). Sigue sin entrar como variable (decisión del negocio) |
| **Encuestas del INEC** | Población general, informales y pensiones | No se cruzan persona por persona: sirven para comparar distribuciones |

**Regla:** se entrena y se mide contra el ingreso validado; el resultado se da siempre también sin los casos copiados de Equifax; las otras tres son contraste.

## 4. La muestra de 10.000 personas (llegó el 8 y 9 de diciembre)

**Calidad: buena.** Cédulas válidas y sin repetir, todas las tablas calzan, y el último salario coincide con la suma del mes en todos los casos. Hay 5.210
personas con RUC (2.571 activos), 6.510 con alguna deuda y 3.480 con vehículo. Lo que falta: la cuota viene sólo en cooperativas; bancos, Diners y casas
comerciales traen el saldo, sin cuota ni número de operación; la tasa y el cupo vienen vacíos.

**Qué variables aportan para acertar un sueldo** (5.541 personas; deuda siempre anterior al sueldo):

| Se usa | Error mediano | A ±25% | R² |
|---|---|---|---|
| Lo de hoy (edad, sexo, RUC) | 26,7% | 47,5% | 0,10 |
| + instrucción, estado civil, provincia y régimen del RUC | 21,6% | 56,1% | 0,28 |
| + vehículos | 21,2% | 56,8% | 0,31 |
| + deuda | 19,1% | 59,6% | 0,41 |
| Lo mismo, conociendo su sueldo de hace un año | 4,4% | 84,4% | 0,76 |

La historia de sueldos es, por lejos, lo que más dice; y Proveedor_Info_1 ya la trae mes a mes. Esos aciertos parecen mejores de lo que son: el 30% en el
Ingreso Mínimo SBU es fácil de acertar.

**El problema central: ¿se puede pasar de dependientes a independientes? No.** Se probó de tres maneras. La regla para aceptarlo era una razón entre
estimado y real de 0,90 a 1,10:

| Prueba | Estimado / real (mediana) | R² trasladado | R² con independientes propios |
|---|---|---|---|
| De la muestra a independientes con ingreso validado | 0,29 | −2,29 | 0,47 |
| Dentro de la base de originación | 0,69 | 0,17 | 0,48 |
| Dentro de la encuesta del INEC | 1,36 | 0,13 | 0,34 |

El error cambia de tamaño **y de signo** según la población, así que no hay factor que lo corrija. Tampoco ayuda usar el modelo de la muestra como pista.

**Qué exige la base de 3,8 millones, y qué no.** La precisión con la muestra crece cada vez menos (error de 23,7% con 250 personas a 18,5% con 4.041).
Más dependientes no resuelven a los independientes. La base completa serviría para sueldos por cargo y empleador, detectar sueldos reportados por
menos y conocer a la población general. **No es condición para avanzar.**

## 5. El diseño

### 5.1 Qué devuelve
Para toda persona: **ingreso total estimado al mes, rango donde cae el 80% de los casos, camino usado y con qué datos se calculó.** Si tiene sueldo se
muestra aparte: «sueldo reportado al IESS» y «otros ingresos estimados» (la diferencia). Es una estimación; no decide nada en la capacidad de pago.

### 5.2 Los dos escenarios
- **Sin Equifax:** edad, historia de sueldos, RUC (estado, antigüedad, establecimientos), impuesto a la renta, empleados, compañías, vehículos,
  inmuebles, instrucción y títulos, préstamos del BIESS, y saldos en bancos y cooperativas.
- **Con Equifax:** lo mismo más cuota, cupos, mora y tipos de crédito.

**Equifax agrega poco al ingreso una vez que se usa bien Proveedor_Info_1**: la pérdida baja 4,0% (entre 2,6% y 5,5%). Se aprovecha cuando la consulta ya
existe; **no se justifica pagarla sólo para estimar el ingreso.**

**El historial de 24 meses** (cuánto pagaba antes, su mayor endeudamiento) se midió en 18.568 personas: en dependientes baja la pérdida 4,0%; en
independientes, nada distinguible (0,3%). Entra sólo donde ayuda.

### 5.3 Un camino por tipo, según lo que se ve
La clasificación del analista no se conoce al consultar, y además cambia en 1 de cada 6 personas de un cálculo a otro. El camino sale de los datos:

| Camino | Cómo se estima | Personas medidas | A ±25% sin / con Equifax | Rango del 80%, sin Equifax |
|---|---|---|---|---|
| Dependiente (sueldo, sin RUC activo) | Cerca de su sueldo neto, con ajuste | 563 | 67% / 66% | 0,73 a 1,67 veces |
| **Dependiente con RUC activo** | El total de una vez | 816 | 39% / 46% | 0,53 a 2,07 |
| Independiente (RUC activo, sin sueldo) | Modelo | 1.192 | 37% / 42% | 0,51 a 2,09 |
| Independiente obligado a llevar contabilidad | Modelo, con aviso | 99 | 33% / 35% | 0,31 a 2,21 |
| Sin sueldo ni RUC activo | Modelo si hay deuda o sueldos anteriores; si no, «sin información suficiente» | 199 | 47% / 45% | 0,54 a 1,94 |
| Jubilado (total, con la marca de la fuente) | Modelo propio de pensión más sus otros ingresos | 260 | 42% / 40% | 0,53 a 1,95 |
| Rentista | Falta medir: hay 2.157 personas con monto de arriendo validado | — | sin medir | sin medir |
| Informal sin ningún rastro | No se estima: «sin información suficiente para estimar el ingreso» | — | no se puede medir | — |

*El rango se lee así: si la estimación es USD 2.000 y dice 0,51 a 2,09, el ingreso está entre 1.020 y 4.180 en 8 de cada 10 casos. Las 260 personas con
marca de jubilado también están contadas en su camino por sueldo o RUC.*

- **Dependiente con RUC activo.** El sueldo solo engaña: es apenas 0,37 del ingreso total (mediana) y acierta el 23%. Antes se había medido que el sueldo
  bastaba, porque se miraba sólo a quienes el analista llamó dependientes; en este grupo llama independiente al 59%. Cumple la decisión de «sueldo más
  adicional», pero estimando el total y restando el sueldo.
- **Jubilado.** Los documentos decían que ninguna fuente trae el monto de la pensión. La base de originación lo tiene en 4.575 personas. Predecirlo
  es difícil: 34% a ±25% con edad y sexo, y 39% con Equifax. Lo prometedor es su sueldo anterior a jubilarse, pero sólo hay 72 casos cruzados.
- **Informal.** Los de originación pidieron un crédito y ganan mucho más que el informal promedio. Decirle a alguien sin rastro un monto aprendido ahí lo
  sobreestimaría: el independiente mediano gana USD 2.500 en esa base y USD 300 en la encuesta del INEC.
- **Consulta incompleta.** Se estima con lo que haya, se dice qué faltó y el rango se ensancha. Falta medir cuánto.

### 5.4 Sexo, estado civil e hijos: no hacen falta
Sacarlos no cambia la precisión (diferencia de 0,1%, entre −0,4% y 0,6%). **No se usan**: nadie tendría que explicar por qué dos personas iguales
reciben un ingreso distinto por ser mujer o estar casadas.

El negocio dudó del estado civil y los hijos, y se volvió a medir aparte: la pérdida baja 0,1% (entre −0,4% y 0,5%), y 0,2% (−0,4% a 0,9%) en OK FACTURAR.
Entre los 30 y los 55 años los casados y quienes tienen hijos ganan **más** (independientes: mediana de USD 4.551 contra 3.500), pero eso ya lo dicen la edad, los
vehículos y la deuda. **Su lugar es el gasto de la persona y de su núcleo familiar**, que se estima aparte.

### 5.5 La página de cobertura de salud
Se miró una vez, sin consultar a nadie. Pide cédula y fecha y dice si la persona tiene cobertura del IESS, ISSFA o ISSPOL. **No da montos**: serviría para
reconocer militares, policías y jubilados, no para mejorar la cifra. No publica condiciones de uso ni un servicio para sistemas: no lo prohíbe ni lo autoriza.
El negocio decidió que no hace falta pedir autorización, por ser de acceso público (decisión 6).
Proveedor_Info_1 ya tiene un campo equivalente (`afiliacionSalud`), aunque con detalle en pocas personas. El predictor no depende de ella.

## 6. Meta y regla, fijadas ahora

**El examen.** Las 2.869 personas ya se miraron muchas veces, así que no sirven como examen final. El modelo se congela y se mide **una sola vez** con personas
nuevas (sección 8, decisión 2). Se activa por camino: el que no pasa no muestra ninguna estimación (reemplazado el 2026-12-25: sección 12).

| Camino | A ±25%, sin Equifax | A ±25%, con Equifax |
|---|---|---|
| Dependiente sin RUC activo | 65% o más | 65% o más |
| Dependiente con RUC activo | 38% o más | 44% o más |
| Independiente con RUC, sin sueldo | 36% o más | 41% o más |
| Sin sueldo ni RUC activo | 42% o más | 42% o más |
| Jubilado, rentista y obligado a contabilidad | Se fija al tener al menos 300 casos de cada uno, antes de su examen | Igual |

Además, en todos: la razón mediana entre estimado y real va de 0,93 a 1,07; el rango del 80% cubre entre 76% y 84%; y le gana a la cifra de Equifax en los
ingresos que no la copian. Son metas de primera versión, puestas cerca de lo ya medido. El horizonte en independientes es acercarse al 63%.

## 7. Orden de trabajo, si se aprueba

1. Juntar en una tabla de entrenamiento las personas cruzadas, con el mismo código que arma las variables en producción.
2. Comprobar que los saldos de Proveedor_Info_1 equivalen a los de Equifax (ver límites). Es lo primero que puede cambiar los números.
3. Consultar la tanda nueva de personas (decisión 2) y separar el examen sin mirarlo.
4. Entrenar las dos versiones, pensión y arriendos; congelar y tomar el examen.
5. Con los resultados a la vista y tu sí: publicar, conectar a cada consulta completa y guardar siempre.
6. Recalibrar cada trimestre con los ingresos que validen las instituciones.

## 8. Decisiones del negocio (2026-12-23)

| # | Decisión | Respuesta |
|---|---|---|
| 1 | El objetivo pasa a ser el ingreso total con su rango, para todos, en lugar del mínimo certificado | **Sí** |
| 2 | Consultar en Proveedor_Info_1 a unas 2.500 personas más de la base de originación | **Sí, de a poco**, sin saturar; si una fuente se estanca, se para y se avisa |
| 3 | Pedir la base de 3,8 millones | **No por ahora.** Sí se puede ampliar la muestra de 10.000 |
| 4 | Sacar sexo, estado civil e hijos | **Sí, del ingreso.** El estado civil y los hijos quedan para estimar el gasto del núcleo familiar |
| 5 | Mostrar la referencia del INEC al informal sin rastro | **No.** ~~Sin información suficiente no se muestra ningún monto~~: desde el 2026-12-25, toda persona lleva un ingreso estimado (sección 12) |
| 6 | Pedir autorización para la página de cobertura de salud | **No hace falta**: es de acceso público |
| 7 | Que las instituciones devuelvan el ingreso que validaron | **Sí, anotado como mejora.** Mientras tanto, la referencia es la base de originación |

**Orden de confianza del ingreso validado en la base de originación** (negocio): primero OK FACTURAR y OK FACTURAR CONDICIONADO; después los
aprobados; al final los pendientes y el resto. Lo calcularon analistas con cuentas, actividad económica y declaraciones de IVA, a veces para el titular y su
cónyuge: el predictor usa sólo el del titular. Medido sobre las 2.869: en las 1.981 de OK FACTURAR la propuesta sin Equifax acierta el 47,9% a ±25%, contra 43,9%
en los aprobados y 35,1% en el resto. Dar más peso al entrenar a los más confiables no mejora de forma distinguible (0,6%, entre −0,2% y 1,3%):
**se entrena con todos y se examina sólo con OK FACTURAR y condicionado.**

**La cifra de Equifax** ya pagada se puede usar con autorización completa (negocio). Sigue como contraste y no como variable: esa regla no se cambió.

**La tanda de 2.500**: sólo OK FACTURAR y condicionado, elegida por grupos y con la mitad separada como examen antes de consultar. De a dos personas a la
vez, con freno automático; el crudo queda en disco, fuera de git, y en la base sólo la auditoría.

## 9. Límites de estas mediciones

- **Los saldos del escenario sin Equifax son un sustituto.** La deuda que hoy trae Proveedor_Info_1 es posterior al cálculo del ingreso y puede incluir el propio
  crédito. Para no hacer trampa se usaron saldos, número de operaciones y mora de Equifax a la fecha. Si los de Proveedor_Info_1 resultan peores, el
  acierto baja; **sin ninguna deuda es 38,9% a ±25% y R² 0,42**, todavía muy por encima de lo de hoy.
- El resto de los datos de Proveedor_Info_1 también se tomó después del cálculo (mediana de 137 días en la cartera; de uno a tres años en el otro
  lote). Sueldos, RUC, renta, empleados y vehículos se cortaron a la fecha del cálculo; establecimientos, inmuebles y compañías no traen con qué
  cortarlos, y pueden estar adelantados.
- El impuesto a la renta está sin servicio en Proveedor_Info_1. No frena la propuesta: sin esa variable la precisión es la misma (44,3% a ±25%, R² 0,54).
- Se midió con personas que el modelo no vio al entrenar, pero no hacia adelante en el tiempo, y se probaron muchas variantes: es exploratorio.
- La mayoría son créditos aprobados de la cartera. Con rechazados o con otra institución puede cambiar.
- Los grupos chicos (99 obligados a contabilidad, 199 sin sueldo ni RUC) tienen un margen de 7 a 10 puntos.
- Con más personas cruzadas mejora, cada vez menos: el error pasó de 32,8% con 250 a 28,7% con 2.069.

## 10. El examen (2026-12-24)

El modelo `total-v1` se entrenó con 4.126 personas (las ya miradas y la mitad «entrenamiento» de la tanda), se congeló con sus metas y se examinó **una sola
vez** con 1.254 personas nuevas, todas OK FACTURAR o condicionado. No está publicado ni conectado. Fuera de git: `C:\datos\ingresos\modelos\total-v1\`
(`CONGELADO.json`, `EXAMEN.json`) y los guiones `p1` a `p6` de `scripts\definitivo\`.

| Camino | Personas | A ±25% sin / con Equifax | Meta | Estimado / real | Rango (76 a 84%) | Veredicto sin / con |
|---|---|---|---|---|---|---|
| Dependiente | 233 | 68,2% / 70,4% | 65 / 65 | 0,99 / 1,00 | 79% / 78% | Pasa / Pasa |
| Dependiente con RUC activo | 234 | 40,6% / 48,7% | 38 / 44 | **1,20 / 1,16** | 81% / 81% | No / No: estima de más |
| Independiente | 440 | 37,7% / 44,1% | 36 / 41 | 1,04 / 1,02 | 80% / 79% | Pasa / Pasa |
| Sin sueldo ni RUC activo | 262 | 52,7% / 55,3% | 42 / 42 | 1,04 / 1,05 | **84,4% / 87,0%** | No / No: rango más ancho de lo debido |
| Jubilado (marca, repite personas) | 328 | 45,4% / 48,2% | 40 / 44 | **1,08** / 1,06 | 78% / 83% | No por poco / Pasa |
| Obligado a contabilidad | 85 | 30,6% / 32,9% | sin meta | 1,10 / 1,08 | 73% / 77% | Pocos casos |
| Rentista | 68 | 44,1% / 47,1% | sin meta | 0,96 / 0,95 | 88% / 78% | Pocos casos |

- En total: 46,6% sin Equifax y 51,4% con. La cifra de Equifax da 52,6%, pero parte de esos ingresos son esa misma cifra copiada: sin las copias da 36,4%, contra
  49,0% y 53,3%.
- **La versión sin Equifax se examinó con el saldo de Equifax a la fecha.** En producción leerá el de Proveedor_Info_1. Con ese saldo, capturado hasta tres años
  después, acierta 43,6% en total: el dependiente queda en 65,2% pero su rango baja a 74,2% (no pasa) y el independiente en 36,1% (pasa justo). En las 266 personas
  con menos de 120 días entre las dos fechas, 42,5% contra 48,5%.
- La meta del jubilado se fijó al congelar, antes del examen. Las demás son las aprobadas en la sección 6.
- El impuesto a la renta quedó afuera: la fuente falla en cerca del 90% de las consultas.
- **Este examen ya se usó.** Corregir el dependiente con RUC activo mirándolo pide otras personas para volver a examinar.

## 11. El segundo examen (2026-12-24)

`total-v2` aprendió de 5.380 personas, con la tanda de diciembre pesando el triple; la versión sin Equifax lee el saldo de Proveedor_Info_1, como en
producción. Se congeló con las mismas metas antes de tener las respuestas, y se examinó **una sola vez** con 600 personas nuevas. No está publicado ni
conectado. Fuera de git: `C:\datos\ingresos\modelos\total-v2\` y los guiones `q1` a `q3`.

| Camino | Personas | A ±25% sin / con Equifax | Meta | Estimado / real | Rango (76 a 84%) | Veredicto sin / con |
|---|---|---|---|---|---|---|
| Dependiente | 92 | 77,2% / 88,0% | 65 / 65 | 1,02 / 0,96 | **87,0% / 88,0%** | No / No: rango |
| Dependiente con RUC activo | 147 | 51,7% / 61,2% | 38 / 44 | 1,01 / 1,00 | 81,6% / **85,0%** | Pasa / No: rango |
| Independiente | 287 | 46,0% / 50,2% | 36 / 41 | 0,98 / 0,97 | **85,7%** / 83,6% | No: rango / Pasa |
| Sin sueldo ni RUC activo | 70 | 45,7% / 58,6% | 42 / 42 | **0,87** / 0,98 | **84,3%** / 82,9% | No: estima de menos y rango / Pasa |
| Jubilado (marca, repite personas) | 103 | 51,5% / 65,0% | 40 / 44 | 0,97 / 0,98 | **86,4% / 89,3%** | No / No: rango |

- En total, 52,0% sin Equifax (entre 48 y 56%) y 59,5% con (entre 56 y 63%). La cifra de Equifax da 54,2%, y 34,5% sin las copias.
- **El acierto supera la meta en los diez casos. Con la vara escrita pasan tres.** Seis fallan sólo porque el rango cubre de más: es ancho, no engañoso.
- Con 70 a 147 personas por camino, un rango del 85% no se distingue bien de uno del 84%.
- La mejora contra el primer examen no se puede atribuir toda al modelo: son otras personas.
- **Por decidir (negocio):** aceptar un rango que cubre de más. Sería cambiar la vara después de ver el resultado, y por eso queda dicho acá.
- **Este examen ya se usó.** Angostar los rangos con él pide otras personas para volver a examinar.

## 12. Toda persona lleva un ingreso estimado (negocio, 2026-12-25)

Reemplaza la decisión 5 y la regla de no mostrar el camino que no pasa. La recomendación de dejar sin monto a quien no tiene sueldo ni RUC activo, sin
Equifax, se apoyaba en 70 personas. Con más casos no se sostiene:

| Sin Equifax, OK FACTURAR y condicionado | Personas | A ±25% | A ±50% | Estimado / real |
|---|---|---|---|---|
| Con sueldo, RUC activo o pensión | 4.224 | 45,6% | 74,9% | 1,01 |
| Sin eso, con deuda o bienes | 258 | 45,0% | 72,1% | 1,06 |
| Sin ningún rastro | 5 | muy pocas para medir | | |
| El camino «sin sueldo ni RUC activo» completo | 661 | 45,7% | 74,4% | 1,05 |

- Es validación cruzada: exploratoria, no un examen. En el segundo examen ese camino dio 0,87, con un margen de 0,78 a 1,07: no se distingue de 1.
- **Quien no deja ningún rastro es 2 de 2.566 en la cartera.** Se le puede estimar, pero casi no hay con quién comprobarlo, y el modelo aprendió de
  personas que pidieron un crédito, casi todas para un auto: puede dar de más.
- **Propuesta:** siempre un monto y su rango, con un nivel de confianza que diga de qué sale. Alta: dependiente. Media: los demás con sueldo, RUC, pensión,
  deuda o bienes. Baja: sin ningún rastro. **Aprobado por el negocio el 2026-12-25.**
- Sin la edad (la consulta básica no contestó) no se estima: falta reconsultar, no es una persona sin ingreso.

## 13. La conexión con la aplicación (2026-12-25, en producción)

- **Qué hace:** cada consulta, cada persona de un lote y cada análisis calculan y guardan el ingreso total estimado, su rango y su confianza
  (`_shared/ingreso-total.ts`, tabla `ingresos_totales_estimados`, migración 160). Con una consulta de Equifax de la persona usa la versión con Equifax.
- **Hoy no entra en la capacidad de pago** (cambia: el negocio definió el 2026-12-30 que el ingreso de la capacidad es éste, `docs/capacidad-sobre-el-ingreso-estimado.md`): por eso vive en otra tabla que `estimaciones_de_ingreso`, que sí la alimenta.
- **La IA** recibe el total y el rango en el bloque `ingreso` de marco-v37, que ya los esperaba. La confianza no se le manda: el marco no la explica y
  sumarla es una versión nueva. **La pantalla** lo muestra en la pestaña Ingresos.
- **Si algo falla, la consulta sigue:** el hueco se ve en la pantalla. Sin los modelos publicados no se calcula nada: publicarlos es lo que lo enciende.

**Comprobado contra el modelo congelado**, con las 600 personas del segundo examen: las 34 variables y el camino, iguales en las 600; la salida, igual en
528. En las otras 72 el total queda en el sueldo vigente: la corrección lo bajaba hasta 6% por debajo de lo que ya le pagan, y eso no se muestra. No se
volvió a tomar el examen.

**Una diferencia entre entrenar y servir, corregida:** el modelo aprendió con el aporte del mes anterior ya informado; en una consulta del día el IESS
llega hasta dos meses atrás, y a los 90 dependientes de la muestra les «faltaba» un mes. Los meses se cuentan contra el corte del IESS.

**La cartera, en seco** (`scripts/estimar-ingreso-total-en-la-cartera.mjs`, 3.766 personas):

| | Personas | Estimado, mediana (USD) | Rango, medianas (USD) |
|---|---|---|---|
| Confianza alta | 618 | 2.038 | 1.545 a 2.934 |
| Confianza media | 2.467 | 3.090 | 1.691 a 6.576 |
| Confianza baja | 8 | 1.333 | 793 a 2.588 |
| **Consulta incompleta: hay que reconsultar** | **673** | | |

- Las 673 son consultas en que faltó la edad, los aportes o el RUC. En la muestra de 500 fueron 84, todas de octubre, con el proveedor caído.
- Contra el ingreso real conocido de 398 personas de la muestra: estimado sobre real 1,03, y 80% dentro del rango. Casi todas estuvieron en el
  entrenamiento, así que comprueba que la conexión está bien y no cuánto acierta; para eso está el examen (sección 11).
- La confianza baja son 8 y no las 2 de la sección 12: cuenta también a quien sólo tiene una deuda de menos de USD 500, un RUC cerrado o un sueldo viejo.

**Para publicarlo, en orden:** fusionar, aplicar la 160, publicar los dos modelos con `publicar-modelo-de-ingreso.mjs --vigente`, desplegar las funciones
y completar la cartera con `--aplicar`. Hecho en ese orden el 2026-12-25 (salvo los modelos, publicados antes que las funciones para que ninguna consulta
quedara sin estimar). **Un análisis de prueba** (`c-5837b8d9`, una llamada): el modelo de lenguaje citó el total como estimación, con su rango, la
comparó con las cuotas que paga y pidió confirmar el ingreso; la salida no cambió. Es un solo caso: no mide cómo lo usa en general.

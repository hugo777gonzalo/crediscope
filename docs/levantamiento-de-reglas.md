# Levantamiento de las reglas de negocio

<!-- Lo escribe scripts/escribir-levantamiento-de-reglas.mjs desde supabase/functions/_shared/reglas/. No se edita a mano. -->

Todas las reglas que pueden cambiar la salida, el score, el monto o los requisitos de una persona, en el orden en que se aplican.

Son **138 reglas** en 9 pasos. 92 las puede ajustar la institución, 34 sólo CrediScope y 12 son fijas. 13 tienen un parámetro que hoy no hace nada.

## Cómo se lee

- **Impacto**: a cuántas personas les cambia la salida al mover la regla un paso, medido el 2026-12-29 sobre 3.580 personas analizables de 3.766. Alto desde el 5%, Medio desde el 1%, Bajo por debajo. Es la salida de las reglas, antes de la IA, con la plantilla Base.
- **Riesgo**: qué pasa si se configura mal. Alto: aprueba a quien no debía o incumple una norma. Medio: niega o frena a buenos pagadores. Bajo: sólo cambia un requisito o la explicación.
- **Un impacto Bajo no quiere decir que sobre**: un bloqueo toca a pocas personas y es de riesgo Alto.
- «Un paso» es el valor de otra plantilla o uno vecino. Los límites de monto se miden con USD 20.000 a 60 meses, la Aprobación Directa con una solicitud de USD 5.000 a 36 meses y lo demás con ese mismo crédito como referencia.
- Entre Aprobar y Cambio de Condiciones no hay mejor ni peor: cuentan como un cambio de salida.

## Cómo se agrega una regla

1. Escribir su ficha en `supabase/functions/_shared/reglas/`, en el archivo de su paso.
2. Medir: `node scripts/medir-impacto-de-las-reglas.mjs --escribir`. La primera vez, o para actualizar la cartera, antes con `--depositar`. No tiene costo.
3. Escribir este documento: `node scripts/escribir-levantamiento-de-reglas.mjs`.

`reglas.test.ts` corta si un parámetro del estándar, un control, una lectura de la IA o un nivel de fuente no tiene ficha, si una ficha nombra algo que ya no existe o si un tope no se cumple. Una regla escrita sólo como un número en el código no la detecta nadie: por eso las nuevas van al estándar.

## Las reglas que más mueven

| Regla | Paso | Impacto | Riesgo | Quién la ajusta |
|---|---|---|---|---|
| Con riesgo Bajo | Decisión | Alto (34,8%) | Alto | La institución, con topes |
| Una cuota estimada prueba que paga | Ingreso | Alto (22,6%) | Medio | La institución, con topes |
| Lo que ya paga prueba un ingreso | Ingreso | Alto (20,6%) | Alto | La institución, con topes |
| Si el producto pide colateral | Límites | Alto (17,4%) | Medio | La institución, libre |
| Margen sobre lo que ya paga | Ingreso | Alto (16%) | Alto | La institución, con topes |
| Ingreso sin verificar, historial probado | Límites | Alto (14,7%) | Alto | La institución, con topes |
| Si pide más de lo que se presta sin colateral | Límites | Alto (10,5%) | Bajo | La institución, libre |
| Ingreso verificado, historial probado | Límites | Alto (7,7%) | Alto | La institución, con topes |
| Fuentes obligatorias | Información completa | Medio (4,9%) | Alto | CrediScope |
| Sin evidencia de ingreso, con historial | Límites | Medio (4,8%) | Alto | La institución, con topes |
| Ya paga más que su sueldo | Ingreso | Medio (3,4%) | Alto | La institución, con topes |
| Un problema de pago de hoy que nada compensa | Riesgo de pago | Medio (2,6%) | Alto | La institución, con topes |
| Demanda con la situación superada | Riesgo de pago | Medio (2,4%) | Medio | La institución, con topes |
| Atenuantes con riesgo Deteriorado | Margen de la IA | Medio (2,4%) | Alto | CrediScope |
| Pensión alimenticia en mora | Riesgo de pago | Medio (2,2%) | Alto | La institución, con topes |
| Impedimento para cargos públicos | Riesgo de pago | Medio (2,1%) | Medio | La institución, con topes |
| Cuánto dura un atraso pasado | Riesgo de pago | Medio (1,7%) | Alto | La institución, con topes |
| Carga máxima según el riesgo | Capacidad de pago | Medio (1,7%) | Alto | La institución, con topes |
| Qué pesa un atraso corto | Riesgo de pago | Medio (1,6%) | Medio | La institución, con topes |
| El resultado depende de una cuota estimada | Capacidad de pago | Medio (1,6%) | Medio | CrediScope |
| Sin evidencia de ingreso ni historial | Límites | Medio (1,4%) | Alto | La institución, con topes |
| Cuándo alcanza justo | Capacidad de pago | Medio (1,3%) | Medio | La institución, con topes |
| Calificación en bancos | Riesgo de pago | Medio (1,2%) | Alto | La institución, con topes |
| Persona expuesta políticamente | Controles | Medio (1,1%) | Alto | La institución, con topes |
| Las casas comerciales son historial | Riesgo de pago | Medio (1,1%) | Medio | CrediScope |
| Con riesgo Con observaciones | Decisión | Medio (1%) | Alto | La institución, con topes |

## Parámetros que hoy no hacen nada

Se muestran y no se dejan mover. Falta decidir, uno por uno, si se conectan o se quitan.

| Regla | Por qué |
|---|---|
| La institución tiene buró | Sólo lo lee el validador, para dejar o no usar el mínimo del predictor. |
| Providencia de retención | Bloquea por las listas de control, sin leer este valor: cambiarlo no hace nada. |
| Mora como garante (parámetro repetido) | El código lee la otra perilla. |
| Revisión anual de los montos | Existe la función que dice si toca revisar, y nadie la llama. |
| Días de atraso en casas comerciales | Desde que las casas comerciales son historial, el código no lo lee. |
| Quién cuenta como entidad | El código trata como entidad a todo lo que no es una persona, sin leer esta lista. |
| Multas de tránsito | El monto de las multas todavía no llega a la regla. |
| Cuota de una deuda que no la informa | La regla rige con estos mismos números escritos en el código: moverlos en el estándar no cambia nada. |
| Crédito de referencia | Por ahora lo usan las mediciones, no la aplicación. |
| Montos, plazos y tasa del producto | Rigen los mismos números, escritos en el simulador: moverlos en el estándar todavía no cambia nada. |
| Score mínimo | Ninguna parte del código lo compara todavía. |
| Definiciones de los atenuantes | La cuenta usa estas mismas definiciones, escritas en el código. |
| Score cuando la IA sube | Ninguna parte del código lo lee. |

## 1. Información completa

**¿Contestaron las fuentes que hacen falta?** Antes de juzgar a nadie, se mira si la información está completa y es reciente. Si falta algo indispensable, no hay análisis.

### Fuentes que tienen que contestar

#### Fuentes obligatorias

Si una fuente obligatoria no contestó, no hay análisis: la consulta queda incompleta y se vuelve a intentar.

- **Qué mide**: Si cada fuente obligatoria respondió. Que responda «no hay registros» cuenta como respuesta.
- **Para qué**: No decidir sobre una persona sin saber si tiene un bloqueo, una mora o un empleo. Una fuente caída no es una persona limpia.
- **A tener en cuenta**: Un bloqueo encontrado por otra fuente niega igual, aunque la consulta esté incompleta. Una obligatoria no se puede apagar desde Configuración. Si se apagara por otro camino, cuenta como que falta y nadie se analiza hasta encenderla.
- **De dónde sale**: la identidad, la lista negra, las demandas, las listas de control, las denuncias, los antecedentes penales, los aportes al IESS, el RUC, la jubilación, el seguro social militar, el seguro social policial, los establecimientos del RUC, los empleados a su cargo, el buró de bancos, los préstamos del BIESS, las cooperativas, las tarjetas Diners, las casas comerciales, las pensiones alimenticias
- **Impacto**: Medio: a 186 personas (4,9%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Sin una obligatoria se puede aprobar a una persona con un bloqueo o una mora que no se vio.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `inf.fuentes_obligatorias` · `calidad-de-la-consulta.ts`

#### Fuentes de peso

Si falla una fuente de peso, la consulta es parcial y la salida no pasa de Revisar.

- **Qué mide**: Si alguna de las fuentes de peso dio error.
- **Para qué**: Analizar igual, sin aprobar a ciegas: falta algo importante, pero no indispensable.
- **Si se endurece**: Con Negar, una falla técnica de la fuente le cuesta el crédito a la persona.
- **Si se afloja**: Con Aprobado con Requisitos o Aprobar, se decide sin el empleo o sin el patrimonio de la persona.
- **A tener en cuenta**: Volver a consultar suele resolverlo: conviene reintentar antes de aflojar la regla.
- **De dónde sale**: el historial mensual de aportes, los empleos registrados en el IESS, los vehículos, las demandas que presentó, las inversiones, el cumplimiento patronal, los inmuebles
- **Impacto**: Bajo: a 35 personas (1%) les cambia la salida al moverla un paso. A otras 6 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba con información incompleta.
- **Quién la ajusta**: La institución, con topes. Nunca llega a la Aprobación Directa.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `inf.fuentes_de_peso` · `calidad-de-la-consulta.ts`, `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Revisar | Revisar | Revisar |

#### Fuentes secundarias

Si una fuente secundaria no contesta, el análisis sigue igual y el dato queda como no medido.

- **Qué mide**: Nada: sólo se informa que faltó.
- **Para qué**: No frenar un crédito por un dato que completa, como un teléfono o una licencia.
- **A tener en cuenta**: El impedimento para cargos públicos y el impuesto a la renta salen de fuentes secundarias: si faltan, esas dos reglas no actúan.
- **De dónde sale**: las demás fuentes de Proveedor_Info_1
- **Impacto**: Sin medir. No mueve la salida: que falte una secundaria no cambia nada.
- **Riesgo**: Bajo. Sólo cambia cuánto se sabe de la persona.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `inf.fuentes_secundarias` · `calidad-de-la-consulta.ts`

### Antigüedad de la información

#### Cuánto vale un reporte de buró

Un reporte de Equifax de seis meses o más no se usa para el riesgo: se vuelve a lo que informa Proveedor_Info_1.

- **Qué mide**: Los meses entre el reporte y la consulta de la persona.
- **Para qué**: No juzgar la mora de hoy con una foto vieja.
- **A tener en cuenta**: Usa el primer corte de la tabla de decaimiento del historial: si ese corte se alarga, también se aceptan reportes más viejos.
- **De dónde sale**: Equifax
- **Impacto**: Sin medir. Se mueve junto con el decaimiento del historial y se mide en esa ficha.
- **Riesgo**: Medio. Un reporte viejo puede mostrar una mora ya pagada o esconder una nueva.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Sólo con buró. Igual para todos los productos. En producción.
- **En el código**: `inf.validez_del_reporte_de_buro` · `riesgo/con-el-buro.ts`

### Cuando dos fuentes hablan de lo mismo

#### Qué fuente manda en la deuda

Con reporte de Equifax, en cada sistema (bancos, cooperativas, BIESS) manda la fuente con el corte más reciente; en un empate, Equifax. No se suman las dos.

- **Qué mide**: La fecha de corte de cada fuente, por sistema.
- **Para qué**: Contar cada deuda una sola vez, con el dato más nuevo.
- **A tener en cuenta**: Una mora que Equifax mostraba en un corte anterior no se pierde: pasa al historial. Las casas comerciales de las dos fuentes sí se suman.
- **De dónde sale**: Equifax, el buró de bancos, las cooperativas, las tarjetas Diners, los préstamos del BIESS
- **Impacto**: Sin medir. Es una definición: no tiene un valor que correr.
- **Riesgo**: Alto. Elegir mal duplica una deuda o esconde una mora.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Sólo con buró. Igual para todos los productos. En producción.
- **En el código**: `inf.quien_manda_entre_fuentes` · `riesgo/con-el-buro.ts`

#### La institución tiene buró

Declara que la institución trabaja con un buró de crédito propio.

- **Hoy moverla no hace nada**: Sólo lo lee el validador, para dejar o no usar el mínimo del predictor.
- **Qué mide**: Un sí o un no de la institución, no de la persona.
- **Para qué**: Habilitar lo que sólo se puede medir con buró, como usar el mínimo del predictor para sostener la capacidad.
- **A tener en cuenta**: El flujo lo decide la modalidad del análisis (Plus usa buró), y el sistema detecta solo si la persona tiene reporte.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. No cambia ninguna cuenta por sí solo.
- **Riesgo**: Medio. Encenderlo sin buró dejaría usar una estimación débil como ingreso.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Sólo con buró. Igual para todos los productos. En producción.
- **En el código**: `inf.buro_de_la_institucion` · `estandar/validar-estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| con buró de la institución | no | no | no |

## 2. Controles

**¿Hay algo que impide prestarle?** Identidad, listas de control y delitos graves. Un bloqueo niega sin mirar nada más; los demás controles ponen un límite a la salida.

### Los que niegan

#### Persona fallecida

Si el registro civil la da por fallecida, se niega con score 1.

- **Qué mide**: La marca de fallecimiento.
- **Para qué**: Frenar una suplantación de identidad.
- **A tener en cuenta**: Un error del registro se corrige en el registro civil, no en CrediScope.
- **De dónde sale**: la identidad
- **Impacto**: Bajo: a 2 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 3 les cambia sólo el score, los requisitos, la oferta o el margen de la IA. Niega por sí sola.
- **Riesgo**: Alto. Sin ella se le presta a quien usa la identidad de otro.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.fallecido` · `hechos/controles.ts`

#### Listas de control

Si la persona está en una lista de control (OFAC, CONSEP o una providencia de retención), se niega con score 1.

- **Qué mide**: Los registros de las listas del proveedor y de las internas. De OFAC, sólo los que coinciden en el nombre completo y en la fecha de nacimiento.
- **Para qué**: Cumplir las normas de prevención de lavado de activos.
- **A tener en cuenta**: OFAC no informa la cédula y el proveedor busca por parecido: hasta el 2026-12-24 bloqueaba a 10 personas y en 9 el registro llevaba otro apellido. Si no se puede leer el nombre de la persona, una coincidencia de OFAC bloquea. Un homónimo con otra cédula no bloquea: tiene su propia regla.
- **De dónde sale**: las listas de control
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. Niega por sí sola.
- **Riesgo**: Alto. Aprobar a alguien de estas listas incumple una norma.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.listas_de_control` · `hechos/controles.ts`

#### Lista negra del proveedor

Si aparece en la lista negra de Proveedor_Info_1, se niega con score 1.

- **Qué mide**: Si existe un registro en esa lista.
- **Para qué**: Frenar el fraude documental y a quien ya está en gestión de cobro.
- **A tener en cuenta**: La lista mezcla dos cosas: fraude documental, que tiene que bloquear siempre, y mal pagador, que el negocio decidió tratar como mala experiencia de pago. Hoy bloquean las dos. Aun sin el bloqueo la persona sigue en Negar por mal comportamiento; lo que cambia es que la IA podría pesar sus atenuantes. Si la persona ya había aparecido y la consulta nueva viene vacía, el bloqueo se mantiene y se avisa que hay que verificarlo: en diciembre de 2026 la lista dejó de traer registros sin dar error. Ese bloqueo mantenido lo puede levantar un administrador, con motivo, cuando Proveedor_Info_1 confirma que la persona salió de la lista. Si vuelve a aparecer, se bloquea de nuevo. Una lista vacía no protege a quien se consulta por primera vez.
- **De dónde sale**: la lista negra
- **Impacto**: Bajo: a 1 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 42 les cambia sólo el score, los requisitos, la oferta o el margen de la IA. Niega por sí sola.
- **Riesgo**: Alto. Sin ella pasa un fraude documental.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.lista_negra` · `hechos/controles.ts`, `bloqueo-de-lista-negra.ts`

#### Delito de seguridad ciudadana

Si está acusada con su cédula, o demandada con el nombre cotejado, por un delito grave (narcotráfico, asesinato, robo y otros de una lista cerrada), se niega con score 1.

- **Qué mide**: Las denuncias y los procesos penales de la persona, por tipo de delito.
- **Para qué**: Proteger a la institución de un riesgo legal y de reputación. Decisión del negocio.
- **A tener en cuenta**: Un proceso que puede ser de un homónimo no bloquea: pide verificar la identidad. La lista de delitos es una sola para todo CrediScope.
- **De dónde sale**: las denuncias, las demandas, los antecedentes penales
- **Impacto**: Bajo: a 20 personas (0,6%) les cambia la salida al moverla un paso. A otras 10 les cambia sólo el score, los requisitos, la oferta o el margen de la IA. Niega por sí sola.
- **Riesgo**: Alto. Aflojarla aprueba a quien no debía; ampliarla niega por acusaciones menores.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.delito_de_seguridad` · `delitos-seguridad.ts`, `hechos/controles.ts`

#### Qué hace un bloqueo

Los controles que bloquean son siempre los mismos, y un bloqueo es siempre Negar con score 1, sin margen para la IA.

- **Qué mide**: No mide a la persona: define la consecuencia.
- **Para qué**: Que nadie pueda aflojar un bloqueo por configuración.
- **A tener en cuenta**: Los veredictos de riesgo y capacidad se guardan igual, para poder medir cuánto pesa cada bloqueo.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Se mide en cada control que bloquea. Niega por sí sola.
- **Riesgo**: Alto. Quitar un bloqueo aprueba a quien no debía.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.que_hace_un_bloqueo` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| fijos | fallecido; fraude documental; delito de seguridad ciudadana; lista de control con identificación | fallecido; fraude documental; delito de seguridad ciudadana; lista de control con identificación | fallecido; fraude documental; delito de seguridad ciudadana; lista de control con identificación |
| salida | Negar | Negar | Negar |
| score | 1 | 1 | 1 |

### Los que limitan hasta dónde se llega

#### Qué puede hacer un control que no niega

Verificar la identidad deja llegar hasta Aprobado con Requisitos; advertir, hasta Aprobar con debida diligencia; limitar, hasta Revisar; informar no cambia nada.

- **Qué mide**: No mide a la persona: define la consecuencia de cada tipo de control.
- **Para qué**: Que cada alerta tenga una respuesta conocida y no dependa de quién la lea.
- **Si se endurece**: Las personas con una alerta bajan un escalón más.
- **Si se afloja**: Llegan más alto con la alerta sin resolver.
- **A tener en cuenta**: Cambiar un efecto cambia todos los controles que lo usan. Para uno solo, cambiar el efecto que tiene asignado ese control.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 22 personas (0,6%) les cambia la salida al moverla un paso. A otras 22 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojar un efecto afloja varios controles a la vez.
- **Quién la ajusta**: La institución, con topes. Un control nunca otorga la Aprobación Directa y los requisitos salen del catálogo.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.efectos` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |
| requisito | Verificar la identidad | Verificar la identidad | Verificar la identidad |
| salida máxima | Aprobar | Aprobar | Aprobar |
| requisito | Debida diligencia reforzada | Debida diligencia reforzada | Debida diligencia reforzada |
| salida máxima | Revisar | Revisar | Revisar |

#### La cédula no coincide

Si la cédula que devuelve la fuente no es la consultada, hay que verificar la identidad antes de aprobar.

- **Qué mide**: La cédula del registro civil contra la que se consultó.
- **Para qué**: No analizar los datos de otra persona.
- **Si se endurece**: Con Revisar o bloqueo, un error de la fuente frena a una persona correcta.
- **Si se afloja**: Se aprueba sin confirmar de quién son los datos.
- **A tener en cuenta**: Es rara: cuando aparece casi siempre es un error de la fuente.
- **De dónde sale**: la identidad
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Se puede aprobar con los datos de otra persona.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.cedula_inconsistente` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cédula inconsistente | verificar identidad | verificar identidad | verificar identidad |

#### Posible homónimo en una demanda penal

Si hay una demanda por un delito grave a su nombre y no se puede confirmar que sea ella, hay que verificar la identidad.

- **Qué mide**: Las demandas penales cuyo demandado no se pudo cotejar con la persona.
- **Para qué**: No negar por un proceso de otro, ni pasarlo por alto.
- **Si se endurece**: Se frena a personas con un nombre común.
- **Si se afloja**: Se puede aprobar a alguien con un proceso grave propio.
- **A tener en cuenta**: Se resuelve pidiendo el documento del proceso o cotejando la cédula.
- **De dónde sale**: las demandas, la identidad
- **Impacto**: Bajo: a 9 personas (0,3%) les cambia la salida al moverla un paso. A otras 6 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Es un delito grave sin confirmar.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.posible_homonimo_penal` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| posible homónimo en demanda penal | verificar identidad | verificar identidad | verificar identidad |

#### Providencia de certificación

Si un juez o un fiscal pidió información sobre la persona, la salida no pasa de Revisar.

- **Qué mide**: Los pedidos de certificación. No son retenciones de fondos.
- **Para qué**: Que una persona mire el caso: puede haber una investigación en curso.
- **Si se endurece**: Con bloqueo se niega por un pedido de información.
- **Si se afloja**: Se aprueba sin mirar por qué la justicia preguntó.
- **A tener en cuenta**: El límite de Revisar también está escrito en el control mismo: aflojar el parámetro solo no alcanza.
- **De dónde sale**: las listas de control
- **Impacto**: Bajo: a 3 personas (menos de 0,1%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Puede haber una investigación en curso.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.providencia_de_certificacion` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| providencia de certificación | limita a revisar | limita a revisar | limita a revisar |

#### Persona expuesta políticamente

Puede aprobarse, sin Aprobación Directa y con debida diligencia reforzada.

- **Qué mide**: Si ocupa u ocupó un cargo público relevante.
- **Para qué**: Cumplir la norma sin castigar a la persona por su cargo.
- **Si se endurece**: Se frena a personas por su cargo, que no dice nada de cómo pagan.
- **Si se afloja**: Se saltea la debida diligencia que pide la norma.
- **A tener en cuenta**: No baja el score ni el nivel de riesgo.
- **De dónde sale**: las listas de control
- **Impacto**: Medio: a 41 personas (1,1%) les cambia la salida al moverla un paso. A otras 41 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Omitir la debida diligencia incumple una norma.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.pep` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| PEP | advertencia | advertencia | advertencia |

#### Homónimo en una lista de control

Si alguien con el mismo nombre y otra cédula está en una lista, o alguien con un nombre parecido está en OFAC, se informa y no cambia la salida.

- **Qué mide**: Los registros con su nombre y una cédula distinta, y los de OFAC con algún nombre o apellido distinto.
- **Para qué**: Dejar constancia de que se miró y se descartó.
- **Si se endurece**: Se frena a quien comparte un nombre.
- **Si se afloja**: Ya es el efecto más suave.
- **A tener en cuenta**: La cédula o el apellido distintos ya muestran que es otra persona. En OFAC se tolera una letra de diferencia, y con la misma fecha de nacimiento no se descarta: pide verificar la identidad.
- **De dónde sale**: las listas de control
- **Impacto**: Bajo: a 7 personas (0,2%) les cambia la salida al moverla un paso. A otras 49 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla frena a buenos pagadores por su nombre.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.homonimo_en_lista` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| homónimo en lista | informa | informa | informa |

#### OFAC sin confirmar

Si un registro de OFAC lleva su nombre completo y nada confirma que sea la persona, se pide verificar la identidad y la salida no pasa de Aprobado con Requisitos.

- **Qué mide**: Los registros de OFAC con el mismo nombre y sin una fecha de nacimiento igual, o con la misma fecha y un apellido distinto.
- **Para qué**: No negar a una persona por llamarse como alguien de la lista.
- **Si se endurece**: Niega a quien se llama como alguien de la lista.
- **Si se afloja**: Se aprueba sin confirmar que no es la persona de la lista.
- **A tener en cuenta**: OFAC no informa la cédula: la identidad se compara con la fecha y el lugar de nacimiento del registro. Con el nombre y la fecha iguales no se verifica: bloquea. En la última medida no había nadie en este caso.
- **De dónde sale**: las listas de control
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Aprobar a alguien de OFAC incumple una norma.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.ofac_sin_identificacion` · `ofac.ts`, `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| OFAC sin identificación | verificar identidad | verificar identidad | verificar identidad |

#### Providencia de retención

Si un juez ordenó retener los fondos de la persona, se niega.

- **Hoy moverla no hace nada**: Bloquea por las listas de control, sin leer este valor: cambiarlo no hace nada.
- **Qué mide**: Las órdenes de retención a su nombre.
- **Para qué**: No desembolsar un dinero que la justicia puede retener.
- **Si se endurece**: Ya es el efecto más duro.
- **Si se afloja**: Se desembolsa con una orden de retención vigente.
- **A tener en cuenta**: Hoy bloquea dentro de las listas de control.
- **De dónde sale**: las listas de control
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Desembolsar contra una orden judicial incumple una norma.
- **Quién la ajusta**: La institución, con topes. Los seis efectos de la lista de controles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.providencia_de_retencion` · `hechos/controles.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| providencia de retención | bloquea | bloquea | bloquea |

#### El mal pagador no es un control

Estar en la lista de mal pagador es un dato de comportamiento de pago, no un control: lo pesa el riesgo.

- **Qué mide**: No mide: define en qué paso se usa el dato.
- **Para qué**: Que una mala experiencia de pago se juzgue con sus atenuantes, como cualquier otra.
- **A tener en cuenta**: Mientras la lista negra bloquee entera, esta definición no llega a notarse.
- **De dónde sale**: la lista negra
- **Impacto**: Sin medir. Es una definición. Su efecto se mide en «Lista de mal pagador», en el riesgo.
- **Riesgo**: Medio. Como control, negaría sin mirar si ya pagó.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `con.mal_pagador_no_es_control` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| lista de mal pagador | dato de comportamiento | dato de comportamiento | dato de comportamiento |

## 3. Riesgo de pago

**¿Cómo paga?** La mora de hoy, los atrasos pasados, los juicios y otras señales dan uno de cuatro niveles. Manda la peor señal, y el nivel fija la banda del score.

### El score y los niveles

#### Qué score lleva cada nivel de riesgo

Bajo va de 750 a 999; Con observaciones, de 600 a 749; Deteriorado, de 400 a 599; Mal comportamiento, de 1 a 399. Manda la peor señal de la persona, y la IA pone el score dentro de su banda.

- **Qué mide**: El nivel que resulta de todas las señales de este paso.
- **Para qué**: Que el score y la salida digan siempre lo mismo.
- **Si se endurece**: Subir el inicio de una banda baja el score de las personas del borde, sin cambiar su salida.
- **Si se afloja**: Bajarlo lo sube, también sin cambiar la salida.
- **A tener en cuenta**: La salida sale del nivel de riesgo y no del score: mover las bandas cambia el número, no la decisión. El score mínimo de la Aprobación Directa se mueve junto con el inicio del riesgo Bajo. El score tiene que significar lo mismo en todos los productos; si cambia, deja de compararse con el del mes anterior.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 2.869 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Rompe la comparación con los análisis anteriores y con quien use el score para cortar.
- **Quién la ajusta**: La institución, con topes. Cuatro bandas seguidas, de 1 a 999, de 150 puntos o más cada una.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.bandas_del_score` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| bajo | de 750 a 999 | de 750 a 999 | de 750 a 999 |
| con observaciones | de 600 a 749 | de 600 a 749 | de 600 a 749 |
| deteriorado | de 400 a 599 | de 400 a 599 | de 400 a 599 |
| mal comportamiento | de 1 a 399 | de 1 a 399 | de 1 a 399 |

#### Score máximo sin historial de crédito

Quien nunca tuvo un crédito puede llegar a riesgo Bajo, con un score de hasta 799.

- **Qué mide**: Si tiene alguna operación de crédito en cualquier fuente.
- **Para qué**: No castigar a quien empieza, ni tratarlo como a quien ya demostró que paga.
- **Si se endurece**: Baja el score de quienes piden su primer crédito.
- **Si se afloja**: Su score se confunde con el de un buen pagador probado.
- **A tener en cuenta**: No cambia la salida: eso lo hacen los límites por ingreso e historial.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 78 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Bajo. Sólo cambia el score que se muestra.
- **Quién la ajusta**: La institución, con topes. Entre el inicio de la banda de riesgo Bajo y 999.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.score_sin_historial` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| score máximo sin historial | 799 | 799 | 799 |

### Mora de hoy

#### Desde cuántos días un atraso es mora

Un atraso de más de 30 días es mora y se mide en dólares. Uno más corto sólo deja a la persona Con observaciones.

- **Qué mide**: Los días de atraso de cada operación vigente.
- **Para qué**: Separar un olvido de un problema de pago.
- **Si se endurece**: Con menos días, un pago que se atrasó dos semanas empieza a contar como mora.
- **Si se afloja**: Con más días, un problema real tarda más en verse.
- **A tener en cuenta**: En bancos sin buró no hay días: manda la calificación. También define qué atrasos pasados entran al historial.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 27 personas (0,8%) les cambia la salida al moverla un paso. A otras 17 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Con muchos días se aprueba a quien ya dejó de pagar.
- **Quién la ajusta**: La institución, con topes. De 1 a 90 días.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.mora_desde_cuantos_dias` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| más de días | 30 | 30 | 30 |

#### Qué pesa un atraso corto

Un atraso de 1 a 30 días deja a la persona Con observaciones.

- **Qué mide**: Si hoy tiene algún atraso corto en cooperativas, IESS, BIESS o, con buró, en bancos.
- **Para qué**: Que se vea sin pesar como una mora.
- **Si se endurece**: Con Deteriorado, atrasarse unos días pide un certificado o manda a Revisar.
- **Si se afloja**: Con Bajo, el atraso corto deja de contar.
- **A tener en cuenta**: Un atraso de pocos días a fin de mes es común en buenos pagadores.
- **De dónde sale**: las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Medio: a 57 personas (1,6%) les cambia la salida al moverla un paso. A otras 65 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla frena a buenos pagadores.
- **Quién la ajusta**: La institución, con topes. Bajo, Con observaciones o Deteriorado.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.atraso_corto` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| atraso corto nivel | con observaciones | con observaciones | con observaciones |

#### Cuánto vencido se tolera

Con más de 30 días de atraso, el monto vencido decide: poco se acepta, algo más manda a Revisar y por encima se niega. En bancos, 30 y 150 dólares; en cooperativas, 30 y 200; en casas comerciales, 100 y 300.

- **Qué mide**: Los dólares vencidos de las operaciones con más de 30 días, sumados por sector.
- **Para qué**: No negar por unos centavos olvidados, ni dejar pasar una deuda impaga.
- **Si se endurece**: Más personas con saldos vencidos chicos pasan a Revisar o Negar.
- **Si se afloja**: Se aprueba con más deuda vencida.
- **Ejemplo**: Debe 120 dólares vencidos hace 45 días en un banco: supera 30 y no llega a 150, así que va a Revisar.
- **A tener en cuenta**: Los montos se revisan cada enero. En las deudas comerciales de Equifax se suma lo castigado, y las de menos de 50 dólares no cuentan. En bancos sin buró no hay monto por operación: manda la calificación. Las casas comerciales de Proveedor_Info_1 van al historial, no acá: ese umbral actúa sobre todo con buró.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 10 personas (0,3%) les cambia la salida al moverla un paso. A otras 8 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Montos altos aprueban a quien hoy no paga.
- **Quién la ajusta**: La institución, con topes. De 0 a 100.000 dólares; el de aceptar nunca mayor que el de Revisar.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.mora_en_dolares` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| bancos (SBS): aceptar hasta | USD 30 | USD 0 | USD 50 |
| bancos (SBS): revisar hasta | USD 150 | USD 100 | USD 250 |
| cooperativas (SEPS): aceptar hasta | USD 30 | USD 0 | USD 50 |
| cooperativas (SEPS): revisar hasta | USD 200 | USD 150 | USD 300 |
| comercial: aceptar hasta | USD 100 | USD 50 | USD 150 |
| comercial: revisar hasta | USD 300 | USD 200 | USD 500 |

#### Qué monto se compara

Se compara sólo lo vencido de las operaciones con más de 30 días, no todo el saldo de esas deudas.

- **Qué mide**: La cuota impaga, contra la opción de contar también lo que no devenga, lo demandado y lo castigado.
- **Para qué**: Medir lo que la persona dejó de pagar, no lo que debe.
- **Si se endurece**: Con todo el saldo en atraso, casi toda mora supera la tolerancia y niega.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: Si se cambia, hay que volver a pensar los montos tolerados: están hechos para lo vencido.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 1 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Con el saldo entero se niega por deudas casi al día.
- **Quién la ajusta**: La institución, con topes. Dos opciones.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.que_monto_se_compara` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| monto que se compara | vencido de las operaciones con más de días | vencido de las operaciones con más de días | vencido de las operaciones con más de días |

#### Mora larga con un monto chico

Con más de 90 días de atraso, aunque el monto sea tolerable, va a Revisar.

- **Qué mide**: Los días de atraso, o una calificación D o E, de una deuda con poco vencido.
- **Para qué**: Una deuda chica olvidada tres meses también dice algo.
- **Si se endurece**: Con Negar, una deuda de 20 dólares olvidada cuesta el crédito.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: Los 90 días se definen en «Qué es un atraso largo».
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 1 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 1 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Con Negar se pierde a buenos pagadores por montos chicos.
- **Quién la ajusta**: La institución, con topes. Revisar o Negar.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.mora_larga_y_chica` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| más de noventa días con monto tolerable | Revisar | Negar | Revisar |

#### Mora media cuando le alcanza

Si la mora cae en el tramo de Revisar y la capacidad alcanza, puede llegar a Aprobado con Requisitos: se pone al día y presenta el certificado.

- **Qué mide**: El tramo de la mora junto con el resultado de la capacidad de pago.
- **Para qué**: Darle una salida a quien tiene cómo pagar y debe poco.
- **Si se endurece**: Con Revisar, todos esos casos los mira una persona.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: El certificado se pide antes de aprobar, no después.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 7 personas (0,2%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Endurecerla carga de casos a los analistas.
- **Quién la ajusta**: La institución, con topes. Aprobado con Requisitos o Revisar.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.mora_media_con_capacidad` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| tramo revisar con capacidad que alcanza | Aprobado con Requisitos | Revisar | Aprobado con Requisitos |

#### Mora en varios sectores

Si debe en bancos y en cooperativas, manda el peor de los dos; los montos no se suman.

- **Qué mide**: El tramo de cada sector.
- **Para qué**: No agravar dos deudas chicas; tener mora en más de un sector ya cuenta como agravante para la IA.
- **Si se endurece**: Sumando, dos deudas chicas pueden pasar la tolerancia.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: Con suma, se compara contra el umbral más bajo de los tres sectores.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Sumar frena a más personas de las que se espera.
- **Quién la ajusta**: La institución, con topes. Dos opciones.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.varios_sectores` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| varios sectores | manda el peor | manda el peor | manda el peor |

#### Calificación en bancos

A2 y A3 dejan Con observaciones; de B1 a C2, Deteriorado; D y E, Mal comportamiento. A1 es estar al día.

- **Qué mide**: La peor calificación de las deudas propias en bancos y tarjetas.
- **Para qué**: Leer la mora de bancos cuando no hay buró: la fuente da la calificación, no los días ni el monto por operación.
- **Si se endurece**: Pasar C1 o C2 a Mal comportamiento niega por atrasos de dos a tres meses.
- **Si se afloja**: Pasar B1 y B2 a Con observaciones deja aprobar con más de un mes de atraso.
- **A tener en cuenta**: La calificación manda aunque la fuente no informe un monto en atraso. Con buró pesan los días y los dólares.
- **De dónde sale**: el buró de bancos, las tarjetas Diners
- **Impacto**: Medio: a 42 personas (1,2%) les cambia la salida al moverla un paso. A otras 23 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba a quien está en mora en un banco.
- **Quién la ajusta**: La institución, con topes. Todas las letras tienen nivel, en orden, y la E es siempre Mal comportamiento.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.calificacion_en_bancos` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| con observaciones | A2; A3 | A2; A3 | A2; A3; B1; B2 |
| deteriorado | B1; B2; C1; C2 | B1; B2; C1; C2 | C1; C2 |
| mal comportamiento | D; E | D; E | D; E |

#### Bancos sin días de atraso

Si una deuda de banco llega sin días de atraso, se lee por su calificación.

- **Qué mide**: Si la fuente informó los días.
- **Para qué**: Tener siempre una lectura de la mora en bancos, con o sin buró.
- **Si se endurece**: Ya es la opción más estricta.
- **Si se afloja**: Con «por los dólares», una operación sin días ni monto queda sin medir.
- **A tener en cuenta**: Equifax informa días y monto: la opción casi no actúa.
- **De dónde sale**: el buró de bancos, Equifax
- **Impacto**: Bajo: a 3 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 11 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Dejar una mora sin medir puede esconderla.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.bancos_sin_dias` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| bancos sin buró | por la letra | por la letra | por la letra |

#### Mora en el IESS y el BIESS

Hasta 30 días deja Con observaciones; de 31 a 90, Deteriorado; desde 91, Mal comportamiento.

- **Qué mide**: Los días de atraso de quirografarios e hipotecarios.
- **Para qué**: Leer esa mora por días: Proveedor_Info_1 no informa el monto vencido.
- **Si se endurece**: Con 60 días ya se niega.
- **Si se afloja**: Con más días se aprueba con atrasos largos.
- **A tener en cuenta**: Muchos pagos los descuenta el empleador: un atraso puede ser suyo y no de la persona. Con Equifax esa deuda se lee en dólares, como la de un banco.
- **De dónde sale**: los préstamos del BIESS
- **Impacto**: Bajo: a 1 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 2 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla castiga atrasos del empleador.
- **Quién la ajusta**: La institución, con topes. Tres tramos seguidos que empiezan en el día 1; el último, desde el día 1.001 como máximo.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.mora_iess_biess` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| con observaciones | de 1 a 30 | de 1 a 30 | de 1 a 30 |
| deteriorado | de 31 a 90 | de 31 a 60 | de 31 a 90 |
| mal comportamiento desde | 91 | 61 | 91 |

#### Deuda castigada o en cobro judicial

Una deuda castigada o en cobro judicial en un banco o una cooperativa es Mal comportamiento.

- **Qué mide**: El saldo castigado o en demanda judicial de cada deuda.
- **Para qué**: La institución que le prestó ya la dio por perdida.
- **Si se endurece**: Ya es el nivel más grave.
- **Si se afloja**: Se puede aprobar a quien le quedó debiendo a otra institución.
- **A tener en cuenta**: Sin días de mora vigentes se lee como algo pasado, y la IA puede pesar los atenuantes.
- **De dónde sale**: el buró de bancos, las cooperativas, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 3 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Es la señal más clara de pérdida.
- **Quién la ajusta**: La institución, con topes. Uno de los cuatro niveles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.castigo_o_cobro_judicial` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| operación castigada o en cobro judicial | mal comportamiento | mal comportamiento | mal comportamiento |

#### Lista de mal pagador

Estar en la lista de mal pagador es Mal comportamiento.

- **Qué mide**: Si está en la lista negra de Proveedor_Info_1.
- **Para qué**: Contar una mala experiencia con otra empresa.
- **Si se endurece**: Ya es el nivel más grave.
- **Si se afloja**: No se nota mientras la lista bloquee entera.
- **A tener en cuenta**: Los pagos registrados no la sacan de la lista: van como atenuante.
- **De dónde sale**: la lista negra
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 11 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba a quien está en cobro.
- **Quién la ajusta**: La institución, con topes. Uno de los cuatro niveles.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.lista_de_mal_pagador` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| lista de mal pagador | mal comportamiento | mal comportamiento | mal comportamiento |

#### Mora como garante

Si garantiza una deuda en mora de otra persona, pesa un escalón menos que si fuera propia.

- **Qué mide**: Las deudas en atraso donde figura como garante. Como codeudor pesan igual que las propias.
- **Para qué**: El atraso es de otro, pero la obligación también es suya si ese otro no paga.
- **Si se endurece**: Pesa igual que una mora propia.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: Cualquier garantía en atraso quita la Aprobación Directa.
- **De dónde sale**: el buró de bancos, las cooperativas, Equifax
- **Impacto**: Bajo: a 26 personas (0,7%) les cambia la salida al moverla un paso. A otras 15 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla castiga por una deuda ajena.
- **Quién la ajusta**: La institución, con topes. Sí o no.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.garante` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| como garante baja un tramo | sí | sí | sí |

#### Mora como garante (parámetro repetido)

Dice lo mismo que «Mora como garante», con un nombre anterior.

- **Hoy moverla no hace nada**: El código lee la otra perilla.
- **Qué mide**: Lo mismo.
- **Para qué**: Ninguno: quedó de una versión anterior.
- **Si se endurece**: Nada.
- **Si se afloja**: Nada.
- **A tener en cuenta**: Conviene quitarlo para que no haya dos perillas de la misma regla.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Bajo. No hace nada.
- **Quién la ajusta**: La institución, con topes. Sí o no.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.garante_repetido` · `estandar/estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| como garante baja un nivel | sí | sí | sí |

#### Revisión anual de los montos

Los montos de mora en dólares se revisan cada enero.

- **Hoy moverla no hace nada**: Existe la función que dice si toca revisar, y nadie la llama.
- **Qué mide**: La fecha de la próxima revisión.
- **Para qué**: Que la tolerancia no quede vieja con los años.
- **A tener en cuenta**: La próxima es en enero de 2027. Hoy nadie avisa: el módulo debería mostrarlo.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Es un recordatorio: no toca a ninguna persona.
- **Riesgo**: Bajo. Es un recordatorio.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.revision_de_los_montos` · `estandar/validar-estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cada año en | enero | enero | enero |
| próxima revisión | 2027-01-31 | 2027-01-31 | 2027-01-31 |

### Atrasos pasados

#### Cuánto dura un atraso pasado

Un atraso pesa menos con el tiempo, con cortes a los 6, 12 y 24 meses. Si ya se superó, a los 6 meses pasa a pesar poco y a los 24 deja de mencionarse; si no, tarda un corte más.

- **Qué mide**: Los meses desde cada atraso de más de 30 días, y si ya se superó.
- **Para qué**: Que un problema viejo y resuelto no persiga a la persona para siempre.
- **Si se endurece**: Con 12, 24 y 48 meses, un atraso de hace dos años todavía pesa.
- **Si se afloja**: Con cortes más cortos, un atraso de hace pocos meses deja de verse.
- **Ejemplo**: Un atraso de 40 días hace 9 meses, ya superado: pesa como Con observaciones. El mismo sin superar: Revisar.
- **A tener en cuenta**: Sin buró casi no hay historia: sólo lo de casas comerciales a su corte. El primer corte también decide hasta cuándo vale un reporte de buró. Un mes informado con 0 dólares vencidos cuenta como monto desconocido: mientras es reciente lleva a Revisar.
- **De dónde sale**: Equifax, las casas comerciales
- **Impacto**: Medio: a 62 personas (1,7%) les cambia la salida al moverla un paso. A otras 31 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Con cortes cortos se aprueba a quien salió de mora hace poco.
- **Quién la ajusta**: La institución, con topes. De 1 a 120 meses, en orden creciente.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.decaimiento` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| decaimiento en meses | 6; 12; 24 | 12; 24; 48 | 6; 12; 24 |

#### Cuándo un atraso está superado

Está superado si hoy está al día en todo y además paga al día una deuda formal de 500 dólares o más. Con buró, también 6 meses sin mora.

- **Qué mide**: La situación de hoy en todas las deudas y los meses desde el último atraso.
- **Para qué**: Exigir una prueba de que volvió a pagar, no sólo que pasó el tiempo.
- **Si se endurece**: Con un monto mayor o más meses, menos personas quedan como superadas.
- **Si se afloja**: Una deuda muy chica alcanza para dar por superado un atraso.
- **A tener en cuenta**: Si una fuente de crédito no contestó, no se da por superado.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 12 personas (0,3%) les cambia la salida al moverla un paso. A otras 6 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Mal puesta, perdona de más o no perdona nunca.
- **Quién la ajusta**: La institución, con topes. De 1 a 1.000.000 de dólares; de 1 a 36 meses.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.superado` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| deuda formal al día desde | USD 500 | USD 500 | USD 500 |
| meses sin mora con buró | 6 | 6 | 6 |

#### Qué es un atraso largo

Un atraso de más de 90 días es largo: tarda un corte más en perder peso y nunca se acepta por ser de monto chico.

- **Qué mide**: El máximo de días de cada atraso, de hoy o pasado.
- **Para qué**: Distinguir un mal mes de un trimestre sin pagar.
- **Si se endurece**: Con 60 días, más atrasos pesan como largos.
- **Si se afloja**: Con 120, un trimestre impago cuenta como uno corto.
- **A tener en cuenta**: Noventa días es el corte habitual de incumplimiento en el sistema financiero.
- **De dónde sale**: Equifax, las casas comerciales, las cooperativas
- **Impacto**: Bajo: a 9 personas (0,3%) les cambia la salida al moverla un paso. A otras 8 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Cambia cuánto dura un atraso.
- **Quién la ajusta**: La institución, con topes. De 31 a 365 días.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.atraso_largo` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| atraso largo desde días | 90 | 90 | 90 |

#### Atrasos repetidos

Con 2 meses o más de atrasos de más de 30 días en los últimos 24, el riesgo es como mínimo Con observaciones, aunque hoy esté al día.

- **Qué mide**: Los meses distintos con más de 30 días de atraso que trae el reporte de Equifax.
- **Para qué**: Que quien se atrasó más de una vez no quede igual que quien nunca se atrasó.
- **Si se endurece**: Con 1 mes, un solo atraso ya saca del riesgo Bajo.
- **Si se afloja**: Con más meses, sólo cuenta quien se atrasó casi siempre.
- **Ejemplo**: Está al día y tuvo atrasos de 52 días en abril y en junio de 2025: el score no pasa de 749 y la carga máxima baja de 60% a 50%.
- **A tener en cuenta**: Un mes informado con 0 dólares vencidos cuenta: no es un monto chico. O el monto no vino, o la deuda está castigada o en juicio. Los montos chicos que la institución ya acepta siguen sin contar. Es un criterio de prudencia: no se midió si estas personas pagan peor. Sin un reporte de Equifax no se puede medir y no actúa.
- **De dónde sale**: Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 8 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Con 1 mes frena a buenos pagadores que tuvieron un solo mal mes.
- **Quién la ajusta**: La institución, con topes. De 1 a 12 meses con atraso, en una ventana de 6 a 24 meses.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.atrasos_repetidos` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| meses con atraso | 2 | 2 | 2 |
| en los últimos meses | 24 | 24 | 24 |

#### Muchos meses de atraso

Con 6 meses o más de atrasos serios en los últimos 24, y uno de más de 180 días, el riesgo es Mal comportamiento, salvo que ya se haya regularizado: ahí es Deteriorado y va a Revisar. Es serio el de un banco o una cooperativa, o una deuda castigada de 500 dólares o más con cualquier otra empresa.

- **Qué mide**: Los meses distintos con más de 30 días de atraso, los días y lo castigado, por sector, en el reporte de Equifax.
- **Para qué**: Que el nivel mire toda la historia y no sólo el atraso más reciente.
- **Si se endurece**: Con 4 meses, más personas pasan a Negar por un problema que ya resolvieron.
- **Si se afloja**: Con 12 meses, sólo cuenta quien casi no pagó en todo un año.
- **Ejemplo**: Tuvo 13 meses con atrasos, llegó a 451 días y la deuda está castigada: la regla da Negar. Si ya la puso al día y nunca estuvo castigada ni en demanda, Revisar.
- **A tener en cuenta**: Una cuenta de teléfono o de un almacén no cuenta, aunque se informe todos los meses. La deuda que un banco vendió a una empresa de cobranza llega como castigada: por eso cuenta desde 500 dólares. Con un atenuante de peso, como una deuda al día en un banco, la IA puede subirla hasta donde le alcance la capacidad de pago. Es un criterio de prudencia: no se midió si estas personas pagan peor. Sin un reporte de Equifax no se puede medir y no actúa.
- **De dónde sale**: Equifax
- **Impacto**: Bajo: a 2 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 3 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Decide quién va a Negar por su historia y no por lo que debe hoy.
- **Quién la ajusta**: La institución, con topes. De 3 a 24 meses con atraso, dentro de la ventana de los atrasos repetidos; de 90 a 365 días; y de 100 a 5.000 dólares castigados.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.atrasos_prolongados` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| meses con atraso | 6 | 6 | 6 |
| más de días | 180 | 180 | 180 |
| castigo comercial desde | USD 500 | USD 500 | USD 500 |

#### Un atraso que ya se regularizó

Quien tuvo un atraso serio y hoy está al día va a Revisar y no a Negar, y la institución decide. Una deuda castigada, en demanda judicial o con una demanda de cobro sigue negando.

- **Qué mide**: Con el reporte de Equifax: que hoy no haya ningún atraso (hasta 30 días con 0 dólares vencidos cuenta como estar al día) y que ninguna deuda haya estado castigada ni en demanda en los últimos 24 meses. Sin reporte: que la deuda de banco con letra de atraso no tenga nada vencido hoy.
- **Para qué**: No tratar como mora de hoy un problema que la persona ya resolvió.
- **Si se endurece**: Con Negar, un atraso ya regularizado pesa como si fuera de hoy.
- **Si se afloja**: Revisar es lo más flexible: la regla no aprueba a quien antes negaba.
- **Ejemplo**: Un banco la califica B1 y no tiene nada vencido: Revisar, si no hay otro problema. La misma letra con 200 dólares vencidos es mora de hoy.
- **A tener en cuenta**: Sin Equifax no se sabe cuándo fue el atraso ni cuánto duró: la letra sólo dice que lo hubo. Vale igual para una deuda propia, como codeudor o como garante. Quien antes negaba por ese atraso no pasa de Revisar, tampoco con la IA. Si además no le alcanza la capacidad de pago, o tiene otro problema de hoy, puede salir Negar por ese otro motivo. Una deuda refinanciada figura como regularizada: por eso la mira la institución. La mora en casas comerciales que informa Proveedor_Info_1 no entra: esa fuente no dice si después se pagó.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, Equifax
- **Impacto**: Bajo: a 13 personas (0,4%) les cambia la salida al moverla un paso. A otras 14 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Decide si un atraso que ya pasó llega a un analista o niega solo.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. Lista, falta publicarla.
- **En el código**: `rie.atraso_regularizado` · `riesgo/mora-vigente.ts`, `riesgo/historial.ts`, `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| atraso regularizado | Revisar | Revisar | Revisar |

#### Las casas comerciales son historial

La mora en casas comerciales que informa Proveedor_Info_1 cuenta como un atraso pasado, a la fecha de su corte, y no como mora de hoy.

- **Qué mide**: La fecha del corte de esa fuente, que es de julio de 2025.
- **Para qué**: No negar hoy por un dato que ya tiene más de un año.
- **Si se endurece**: Como mora de hoy, niega por deudas que quizá ya se pagaron.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: Si el proveedor actualiza la fuente, hay que volver a mirar esta regla.
- **De dónde sale**: las casas comerciales
- **Impacto**: Medio: a 38 personas (1,1%) les cambia la salida al moverla un paso. A otras 40 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Con un dato viejo se niega a quien ya pagó.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.casas_comerciales` · `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| retail del proveedor | historial | historial | historial |

#### Deuda mínima en casas comerciales

Una deuda atrasada de menos de 50 dólares en una casa comercial, una telefónica u otra empresa no cuenta, la informe Proveedor_Info_1 o Equifax.

- **Qué mide**: Los dólares vencidos de cada deuda comercial; en Equifax, también los castigados.
- **Para qué**: No juzgar a alguien por un saldo olvidado en un almacén.
- **Si se endurece**: Con 0, cualquier centavo cuenta.
- **Si se afloja**: Con más, se dejan de ver deudas de verdad.
- **A tener en cuenta**: Si la fuente no informa el monto, el atraso cuenta.
- **De dónde sale**: las casas comerciales, Equifax
- **Impacto**: Bajo: a 17 personas (0,5%) les cambia la salida al moverla un paso. A otras 12 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Bajo. Son montos chicos.
- **Quién la ajusta**: La institución, con topes. De 0 a 10.000 dólares.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.casas_comerciales_minimo` · `riesgo/historial.ts`, `riesgo/mora-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| valor vencido mínimo | USD 50 | USD 50 | USD 50 |

#### Días de atraso en casas comerciales

Definía Deteriorado desde 31 días y Mal comportamiento desde 91.

- **Hoy moverla no hace nada**: Desde que las casas comerciales son historial, el código no lo lee.
- **Qué mide**: Los días de atraso al corte.
- **Para qué**: Lo reemplazó la tabla de atrasos pasados.
- **Si se endurece**: Nada.
- **Si se afloja**: Nada.
- **A tener en cuenta**: Conviene quitarlo: hoy decide el decaimiento.
- **De dónde sale**: las casas comerciales
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Bajo. No hace nada.
- **Quién la ajusta**: La institución, con topes. De 1 a 366 días.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.casas_comerciales_dias` · `estandar/estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| deteriorado desde días | 31 | 31 | 31 |
| mal comportamiento desde días | 91 | 91 | 91 |

### Demandas de cobro

#### Demanda de cobro de una entidad

Una demanda de un banco o una empresa es Mal comportamiento hasta los 2 años, Deteriorado hasta los 5, y después sólo se menciona.

- **Qué mide**: Los años desde la demanda donde es demandada.
- **Para qué**: Que alguien haya tenido que ir a juicio para cobrarle pesa mucho, y pesa menos con el tiempo.
- **Si se endurece**: Con 3 y 7 años, una demanda de hace seis todavía pide papeles.
- **Si se afloja**: Con menos años, una demanda reciente deja de negar.
- **Ejemplo**: Una cooperativa la demandó en 2023 y hoy es 2026: pasaron 3 años, así que es Deteriorado y se le pide el certificado del juicio.
- **A tener en cuenta**: La fuente trae sólo el año: «2 años» puede ser casi 3. Una demanda sin fecha se cuenta como reciente.
- **De dónde sale**: las demandas
- **Impacto**: Bajo: a 24 personas (0,7%) les cambia la salida al moverla un paso. A otras 5 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Un plazo corto aprueba a quien fue demandado hace poco.
- **Quién la ajusta**: La institución, con topes. De 1 a 10 años; el segundo plazo, mayor que el primero.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.demanda_ventana` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| ventana años | 2 | 3 | 2 |
| pesa menos hasta años | 5 | 7 | 3 |
| nivel mientras pesa menos | deteriorado | deteriorado | deteriorado |

#### Demanda de cobro de una persona

Si quien demanda es una persona y no una entidad, pesa un nivel menos: Deteriorado hasta los 2 años y Con observaciones hasta los 5.

- **Qué mide**: Quién demanda, por su nombre, y hace cuánto.
- **Para qué**: Puede ser un conflicto entre particulares y no una deuda impaga.
- **Si se endurece**: Pesa igual que la de un banco.
- **Si se afloja**: Un juicio reciente de un particular deja de pedir documentos.
- **A tener en cuenta**: Quién es persona o entidad lo decide el nombre del demandante: puede equivocarse con un nombre raro.
- **De dónde sale**: las demandas
- **Impacto**: Bajo: a 15 personas (0,4%) les cambia la salida al moverla un paso. A otras 18 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla niega por pleitos personales.
- **Quién la ajusta**: La institución, con topes. Nunca pesa más que la de una entidad, ni más con los años.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.demanda_de_una_persona` · `riesgo/historial.ts`, `demandas.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| de una persona natural | deteriorado | deteriorado | con observaciones |
| de una persona natural mientras pesa menos | con observaciones | con observaciones | bajo |

#### Demandas reiteradas

Tres o más demandas de cobro en 5 años son Mal comportamiento, demande quien demande.

- **Qué mide**: Cuántas demandas de cobro tuvo en ese plazo.
- **Para qué**: Una puede ser un pleito; tres son una costumbre.
- **Si se endurece**: Con dos ya se niega.
- **Si se afloja**: Con cinco, se necesitan muchas para notarlo.
- **A tener en cuenta**: No baja aunque la persona esté al día hoy.
- **De dónde sale**: las demandas
- **Impacto**: Bajo: a 25 personas (0,7%) les cambia la salida al moverla un paso. A otras 2 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba a quien no paga por costumbre.
- **Quién la ajusta**: La institución, con topes. De 2 a 20 demandas, en 1 a 10 años.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.demandas_reiteradas` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cantidad | 3 | 3 | 3 |
| en años | 5 | 5 | 5 |

#### Demanda con la situación superada

Si hoy está al día y paga una deuda formal, la demanda pesa un nivel menos.

- **Qué mide**: Lo mismo que «Cuándo un atraso está superado».
- **Para qué**: Reconocer a quien tuvo un juicio y volvió a pagar.
- **Si se endurece**: Apagada, la demanda pesa igual aunque hoy pague todo.
- **Si se afloja**: Ya es la opción más suave.
- **A tener en cuenta**: No vale con demandas reiteradas.
- **De dónde sale**: las demandas, el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Medio: a 86 personas (2,4%) les cambia la salida al moverla un paso. A otras 24 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Apagarla niega a quien ya se recuperó.
- **Quién la ajusta**: La institución, con topes. Sí o no.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.demanda_superada` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| demanda de cobro superado baja un tramo | sí | sí | sí |

#### Quién cuenta como entidad

Las instituciones financieras y las empresas cuentan como entidad.

- **Hoy moverla no hace nada**: El código trata como entidad a todo lo que no es una persona, sin leer esta lista.
- **Qué mide**: El tipo de demandante.
- **Para qué**: Definir a quién se aplica la regla más dura.
- **Si se endurece**: Nada.
- **Si se afloja**: Nada.
- **A tener en cuenta**: La separación entre entidad y persona ya está escrita en el código.
- **De dónde sale**: las demandas
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Bajo. No hace nada.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.quien_cuenta_como_entidad` · `riesgo/historial.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cuenta si demanda | institución financiera; empresa | institución financiera; empresa | institución financiera; empresa |

### Otras señales

#### Pensión alimenticia en mora

Si debe más de 300 dólares de pensión alimenticia, la salida no pasa de Revisar.

- **Qué mide**: La deuda de pensiones registrada en la Función Judicial.
- **Para qué**: Es una obligación legal que se cobra antes que cualquier crédito y puede terminar en apremio.
- **Si se endurece**: Con 0 dólares o con Negar, un mes de atraso cuesta el crédito.
- **Si se afloja**: Se aprueba con varios meses adeudados.
- **A tener en cuenta**: Por debajo de la tolerancia cuenta como agravante para la IA. La pensión al día es un gasto y se descuenta de la capacidad.
- **De dónde sale**: las pensiones alimenticias
- **Impacto**: Medio: a 79 personas (2,2%) les cambia la salida al moverla un paso. A otras 55 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba a quien puede ser demandado por alimentos.
- **Quién la ajusta**: La institución, con topes. De 0 a 10.000 dólares; Revisar o Negar.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.pension_alimenticia` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| tolerancia | USD 300 | USD 0 | USD 300 |
| por encima | Revisar | Negar | Revisar |

#### Impedimento para cargos públicos

Tener un impedimento para ejercer cargos públicos deja a la persona Con observaciones.

- **Qué mide**: Si el Ministerio del Trabajo registra el impedimento.
- **Para qué**: Suele venir de una deuda con el Estado: conviene saberlo, no negar por eso.
- **Si se endurece**: Con Deteriorado, pide un certificado o manda a Revisar.
- **Si se afloja**: Con Bajo, no cuenta.
- **A tener en cuenta**: No distingue la causa: la IA sí la lee.
- **De dónde sale**: el impedimento para cargos públicos
- **Impacto**: Medio: a 75 personas (2,1%) les cambia la salida al moverla un paso. A otras 57 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Endurecerla frena por causas que no son de pago.
- **Quién la ajusta**: La institución, con topes. Bajo, Con observaciones o Deteriorado.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.impedimento_publico` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| impedimento para cargos públicos | con observaciones | con observaciones | con observaciones |

### Problema de pago de hoy

#### Un problema de pago de hoy que nada compensa

Con riesgo Deteriorado y un problema de pago de hoy, lo que iba a quedar en Revisar, o había subido a Aprobado con Requisitos por una cuota estimada, pasa a Negar, salvo que la persona hoy esté al día, su deuda baje o su ingreso suba.

- **Qué mide**: Mora propia de más de 30 días, también con la institución; pensión alimenticia impaga; demanda de cobro de este año o del anterior.
- **Para qué**: Que un caso así se decida siempre igual, sin depender de cómo lo lea la IA.
- **Si se endurece**: Con más años, una demanda vieja cuenta como un problema de hoy.
- **Si se afloja**: Con Revisar, cada caso lo mira un analista.
- **Ejemplo**: Debe 6.100 dólares de pensión alimenticia, trabaja hace tres años y su deuda no baja: Negar. Con 1.100 y sus créditos al día: Revisar.
- **A tener en cuenta**: Una pensión impaga de hasta 5.000 dólares, con todos sus créditos al día, queda en Revisar. El monto sale de seis casos leídos a ciegas: es una propuesta. La mora de una deuda ajena que garantiza no alcanza para negar, y la de un monto chico, tampoco. Un atenuante que no se pudo medir no compensa. No toca a quien le alcanza y sale Aprobado con Requisitos por su riesgo: a ése se le pide el certificado de estar al día. La IA puede volver a Revisar si cita un hecho que la regla no pesó.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, las pensiones alimenticias, Equifax
- **Impacto**: Medio: a 93 personas (2,6%) les cambia la salida al moverla un paso. A otras 49 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Decide entre Negar y dar una oportunidad con un problema de pago vigente.
- **Quién la ajusta**: La institución, con topes. Revisar o Negar; demandas de 0 a 5 años; pensión de 0 a 10.000 dólares; la mora como garante cuenta o no.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `rie.problema_de_pago_de_hoy` · `estandar/salida-base.ts`, `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| sin atenuante | Negar | Negar | Negar |
| demanda de cobro hasta años | 1 | 1 | 1 |
| pension sola hasta | USD 5.000 | USD 5.000 | USD 5.000 |
| cuenta la mora como garante | no | no | no |

#### Un atraso de hoy por un monto chico

Un atraso de hoy por un monto chico no niega por sí solo: va como mucho a Revisar. Es chico hasta 150 dólares en bancos, IESS y BIESS, 200 en cooperativas y 300 en casas comerciales y otras empresas. Una deuda castigada o en demanda no cuenta como chica.

- **Qué mide**: Lo vencido más lo que no devenga intereses de las deudas propias que causan el atraso, sumado por sector.
- **Para qué**: Que la institución mire un atraso de pocos dólares en lugar de negar por él.
- **Si se endurece**: Contándolo, quien debe pocos dólares y no llega con su capacidad de pago pasa a Negar.
- **Si se afloja**: Revisar es lo más flexible: la regla no aprueba a quien antes negaba.
- **Ejemplo**: Tiene 55 días de atraso en un banco, con 57 dólares vencidos y 24 que no devengan intereses, y la cuota no le alcanza: Revisar. Con 200 dólares, Negar.
- **A tener en cuenta**: Suma lo que no devenga intereses porque, con pocos dólares vencidos, puede haber un crédito entero parado. Como codeudor cuenta como una deuda propia. Si no se sabe cuánto debe, no se toma como chico. Pasa con préstamos del IESS y el BIESS que figuran con días de atraso y 0 dólares vencidos. Las cooperativas, el IESS y el BIESS no informan lo que no devenga intereses: ahí se mira sólo lo vencido. No baja a quien le alcanza la capacidad de pago: sigue en Aprobado con Requisitos, con el certificado de estar al día. Una letra D o E sin el reporte de Equifax sigue siendo Mal comportamiento, aunque el monto sea chico. Si además tiene otro problema de pago, como una pensión alimenticia o una demanda de cobro, niega por ése.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, Equifax
- **Impacto**: Bajo: a 8 personas (0,2%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Lleva a un analista a quien hoy tiene un atraso y no llega con su capacidad de pago.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. Lista, falta publicarla.
- **En el código**: `rie.atraso_de_monto_chico` · `riesgo/mora-vigente.ts`, `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cuenta la mora de monto chico | no | no | no |

### Otras señales

#### Multas de tránsito

Más de un Salario Básico Unificado en multas impagas dejaría a la persona Con observaciones.

- **Hoy moverla no hace nada**: El monto de las multas todavía no llega a la regla.
- **Qué mide**: La suma de multas pendientes con la ANT, la AMT y la EMOV.
- **Para qué**: Una deuda pública acumulada dice algo del orden de los pagos.
- **Si se endurece**: Con medio salario, pocas multas ya cuentan.
- **Si se afloja**: Con más salarios, casi nunca actúa.
- **A tener en cuenta**: Falta sumar los montos de las tres fuentes. Hasta entonces queda como no medido.
- **De dónde sale**: las multas de la ANT, las multas de la AMT, las multas de la EMOV
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Endurecerla frena por infracciones que no son de crédito.
- **Quién la ajusta**: La institución, con topes. De 0,5 a 20 salarios básicos.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. Sin construir.
- **En el código**: `rie.multas_de_transito` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| con observaciones desde salarios básicos | 1 | 1 | 1 |

## 4. Ingreso

**¿Cuánto gana y qué tan seguro es ese dato?** Cada evidencia del ingreso vale distinto: lo que informa un tercero se acepta entero; lo que sólo se declara, en parte o nada.

### Cuánto se acepta de cada evidencia

#### Sueldo o pensión verificados

El sueldo que un empleador reporta al IESS se acepta entero. También el ingreso probado con un documento.

- **Qué mide**: El sueldo del último mes informado, de un empleador que no es la propia persona.
- **Para qué**: Es la mejor evidencia: la informa un tercero.
- **Si se endurece**: Aceptar menos del documento baja el monto de quien trajo papeles.
- **Si se afloja**: Ya se acepta entero.
- **A tener en cuenta**: El del tercero es fijo; sólo se puede bajar el del documento. Un aporte propio no entra acá: la persona elige sobre qué monto aporta.
- **De dónde sale**: los aportes al IESS, el historial mensual de aportes, la jubilación, el documento que trae la persona
- **Impacto**: Sin medir. El sueldo reportado es fijo y la cartera no tiene documentos cargados.
- **Riesgo**: Medio. Bajarlo niega a quien demostró su ingreso.
- **Quién la ajusta**: La institución, con topes. El del tercero, siempre 100%. El del documento, de 0% a 100%.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.verificado` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| verificado por un tercero | 100% | 100% | 100% |
| verificado con documento | 100% | 100% | 100% |

#### Aporte personal al IESS

Al sueldo reportado se le resta el 9,45% que se descuenta para el IESS.

- **Qué mide**: El sueldo bruto reportado.
- **Para qué**: Medir con lo que la persona recibe, no con el sueldo bruto.
- **A tener en cuenta**: Es el aporte del régimen general. Lo cambia la ley, no la institución.
- **De dónde sale**: los aportes al IESS
- **Impacto**: Sin medir. La fija la ley.
- **Riesgo**: Medio. Mal puesto, cambia la capacidad de todos los dependientes.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.aporte_al_iess` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| aporte personal IESS | 9,45% | 9,45% | 9,45% |

#### Ingreso declarado que se sostiene

Lo que la persona declara se acepta al 70% si no pasa de 1,5 veces lo que muestran las fuentes.

- **Qué mide**: Lo declarado contra la mejor evidencia que haya.
- **Para qué**: Usar lo que dice la persona cuando tiene sentido, con un descuento por no estar verificado.
- **Si se endurece**: Con 50% y 1,25 veces, el independiente recibe menos.
- **Si se afloja**: Con 85% y 2 veces, se presta más sobre lo que nadie verificó.
- **Ejemplo**: Las fuentes muestran 800 dólares y declara 1.000: está dentro de 1.200, así que se aceptan 700. Si declara 1.500, no se acepta nada sin un documento.
- **A tener en cuenta**: Nunca vale más que el mismo ingreso verificado. La cartera se consultó sin ingreso declarado: su impacto no se puede medir hasta tener solicitudes.
- **De dónde sale**: lo que declara la persona, los aportes al IESS, el impuesto a la renta
- **Impacto**: Sin medir. La cartera no tiene ingresos declarados: hace falta tener solicitudes.
- **Riesgo**: Alto. Se presta sobre un ingreso que puede no existir.
- **Quién la ajusta**: La institución, con topes. De 0% a 100%, y de 1 a 3 veces.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.declarado` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| declarado coherente | 70% | 50% | 85% |
| declarado coherente hasta veces | 1,5 | 1,25 | 2 |

#### Ingreso declarado sin respaldo

Lo que la persona declara sin nada con qué compararlo no cuenta para la capacidad. Se muestra y se pide sustentarlo.

- **Qué mide**: Si alguna fuente respalda lo declarado.
- **Para qué**: No prestar sobre la palabra.
- **Si se endurece**: Ya no se acepta nada.
- **Si se afloja**: Cualquier porcentaje presta sobre un dato sin ninguna prueba.
- **A tener en cuenta**: Subirlo es la forma más directa de aprobar a quien no puede pagar.
- **De dónde sale**: lo que declara la persona
- **Impacto**: Sin medir. La cartera no tiene ingresos declarados: hace falta tener solicitudes.
- **Riesgo**: Alto. Aprueba sin ninguna prueba de ingreso.
- **Quién la ajusta**: La institución, con topes. De 0% a 100%, sin pasar al declarado que se sostiene.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.declarado_sin_respaldo` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| declarado sin respaldo | 0% | 0% | 0% |

#### Mínimo del predictor de ingresos

Lo que estima el predictor se muestra y no cuenta para la capacidad sin buró.

- **Qué mide**: El ingreso mínimo que el modelo estadístico estima con 90% de confianza.
- **Para qué**: Orientar al analista sin prestar sobre una estimación.
- **Si se endurece**: Ya no se acepta nada.
- **Si se afloja**: Con buró se podría aceptar una parte; falta medirlo.
- **A tener en cuenta**: Sin buró el predictor es débil: por eso está en cero y no se puede subir.
- **De dónde sale**: el predictor de ingresos
- **Impacto**: Sin medir. Sin buró no se puede subir, y con buró falta medir el predictor.
- **Riesgo**: Alto. Presta sobre una estimación.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.minimo_certificado` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| mínimo certificado | 0% | 0% | 0% |

#### Ingreso adicional del dependiente

A quien tiene sueldo y un RUC activo se le acepta el 75% del ingreso adicional que se le estima.

- **Qué mide**: La estimación del adicional que hace el predictor.
- **Para qué**: Reconocer que además del sueldo tiene un negocio.
- **Si se endurece**: Con 50%, menos personas sobrestimadas y menos monto.
- **Si se afloja**: Con 100%, casi una de cada tres queda sobrestimada en más de 20%.
- **A tener en cuenta**: Con 75%, el 17,8% queda sobrestimado en más de 20% (medido el 2026-11-29).
- **De dónde sale**: el predictor de ingresos, el RUC
- **Impacto**: Sin medir. La medición de la cartera corre sin la estimación guardada del predictor.
- **Riesgo**: Alto. Cuenta como ingreso algo estimado.
- **Quién la ajusta**: La institución, con topes. De 0% a 100%.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.adicional_del_dependiente` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| aceptado del adicional del dependiente | 75% | 50% | 100% |

### El ingreso que prueba lo que ya paga

#### Lo que ya paga prueba un ingreso

Si paga sus cuotas al día, gana al menos esas cuotas divididas para 0,75. Ese ingreso se acepta entero.

- **Qué mide**: La suma de las cuotas al día, sin atrasos en los últimos 6 meses.
- **Para qué**: Quien paga 600 dólares al mes todos los meses no gana 460, aunque eso diga el IESS.
- **Si se endurece**: Aceptar menos deja afuera a independientes que pagan bien.
- **Si se afloja**: Dividir para menos supone un ingreso mayor.
- **Ejemplo**: Paga 300 dólares al mes al día: 300 / 0,75 = 400 dólares de ingreso demostrado.
- **A tener en cuenta**: Cubre el 94,5% de los ingresos validados: casi nunca exagera. Demuestra el ingreso que ya usa, y no deja lugar para otra cuota: eso lo hace el margen de la regla siguiente.
- **De dónde sale**: el buró de bancos, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Alto: a 737 personas (20,6%) les cambia la salida al moverla un paso. A otras 646 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Un divisor bajo inventa ingreso.
- **Quién la ajusta**: La institución, con topes. Divisor de 10% a 100%; aceptado de 0% a 100%.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.cota_por_cuotas` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cota por crédito otorgado | 100% | 100% | 100% |
| carga para la cota por cuotas | 75% | 75% | 75% |

#### Margen sobre lo que ya paga

A quien paga al día se le deja tomar hasta un 20% más de cuota de lo que ya paga.

- **Qué mide**: Las cuotas que paga hoy sin atrasos.
- **Para qué**: Prestar un poco más a quien ya demostró que puede, aunque no tenga un sueldo reportado.
- **Si se endurece**: Con 10%, entran menos independientes.
- **Si se afloja**: Con 30%, se suma más deuda sin ver el ingreso.
- **Ejemplo**: Paga 400 dólares al mes al día: puede sumar una cuota nueva de hasta 80.
- **A tener en cuenta**: No vale para quien ya paga más que lo verificado. Es una de las perillas que más mueve a los independientes.
- **De dónde sale**: el buró de bancos, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Alto: a 572 personas (16%) les cambia la salida al moverla un paso. A otras 373 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Suma deuda a quien puede estar al límite.
- **Quién la ajusta**: La institución, con topes. De 0% a 50%.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.margen_sobre_lo_que_paga` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| margen sobre lo que paga al día | 20% | 10% | 30% |

#### Una cuota estimada prueba que paga

Sin buró, la cuota de un banco se estima sobre el saldo; si no hay atraso, cuenta como pagada y prueba ingreso.

- **Qué mide**: Si la deuda está al día, aunque la cuota sea estimada.
- **Para qué**: Sin buró la cuota no viene, y descartarla dejaría sin evidencia a quien paga a un banco.
- **Si se endurece**: Apagada, quien paga a bancos sin buró casi no tiene cómo probar ingreso.
- **Si se afloja**: Ya está encendida.
- **A tener en cuenta**: Si el resultado depende de esa estimación, la salida pide el detalle de la deuda.
- **De dónde sale**: el buró de bancos, las tarjetas Diners
- **Impacto**: Alto: a 809 personas (22,6%) les cambia la salida al moverla un paso. A otras 605 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Apagarla niega a buenos pagadores de bancos.
- **Quién la ajusta**: La institución, con topes. Sí o no.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.cuota_estimada_como_pagada` · `escalera-del-ingreso.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| cuota estimada de bancos cuenta como pagada | sí | no | sí |

#### Ya paga más que su sueldo

Si ya paga en cuotas más que todo su ingreso verificado, no se le da deuda nueva sin confirmar el resto del ingreso.

- **Qué mide**: Las cuotas de hoy contra el ingreso verificado.
- **Para qué**: Pagar mucho prueba que hay otro ingreso, no que quede lugar para más deuda.
- **Si se endurece**: Con menos de 1 vez, se pide confirmar también a quien paga cerca de su sueldo.
- **Si se afloja**: Con más, se le presta a quien paga mucho más de lo que se ve.
- **Ejemplo**: Sueldo neto verificado de 500 y cuotas por 650: para prestarle más, la institución confirma el ingreso.
- **A tener en cuenta**: La institución elige cómo confirmarlo. No exige un documento determinado. No actúa si no hay nada verificado.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, Equifax
- **Impacto**: Medio: a 120 personas (3,4%) les cambia la salida al moverla un paso. A otras 72 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla endeuda más a quien ya está al límite.
- **Quién la ajusta**: La institución, con topes. De 0,4 a 2 veces.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.ya_paga_mas_que_lo_verificado` · `capacidad-vigente.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| margen sin sustento hasta veces lo verificado | 1 | 1 | 1 |

#### La deuda crece sin un ingreso verificado

Si la deuda subió 50% o más, y 2.000 dólares o más, en un año, y no hay un ingreso verificado, se pide confirmar el ingreso. También si Equifax marca sobreendeudamiento alto.

- **Qué mide**: La deuda de hoy contra la de hace 12 meses.
- **Para qué**: Ver a quien paga las cuotas viejas con deuda nueva.
- **Si se endurece**: Con 20%, casi cualquier crédito nuevo dispara la regla.
- **Si se afloja**: Con 100%, la deuda tiene que duplicarse.
- **Ejemplo**: Debía 4.000 dólares y hoy debe 9.000: subió 125% y 5.000 dólares, así que se pide confirmar el ingreso.
- **A tener en cuenta**: Tienen que pasar los dos cortes: el porcentaje y los dólares. Los números 50% y 2.000 los propuso CrediScope; el criterio es del negocio.
- **De dónde sale**: Equifax
- **Impacto**: Bajo: a 25 personas (0,7%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Aflojarla aprueba a quien entra en una espiral de deuda.
- **Quién la ajusta**: La institución, con topes. De 10% a 500%; de 0 a 50.000 dólares.
- **Dónde rige**: Sólo con buró. Igual para todos los productos. En producción.
- **En el código**: `ing.la_deuda_crece` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| suba mínima | 50% | 50% | 50% |
| suba mínima | USD 2.000 | USD 2.000 | USD 2.000 |
| con sobreendeudamiento alto | sí | sí | sí |

#### Qué es pagar al día

Con buró, una deuda prueba ingreso sólo si no tuvo atrasos en los últimos 6 meses.

- **Qué mide**: Los atrasos de cada deuda en los últimos seis meses.
- **Para qué**: Que un mes al día no pase por una costumbre de pago.
- **A tener en cuenta**: Hoy es un número del código, no un parámetro del estándar. Es buen candidato para pasarlo.
- **De dónde sale**: Equifax
- **Impacto**: Sin medir. No es un parámetro: no se puede correr sin tocar el código.
- **Riesgo**: Medio. Con menos meses, prueba ingreso quien recién se puso al día.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Sólo con buró. Igual para todos los productos. En producción.
- **En el código**: `ing.al_dia_seis_meses` · `escalera-del-ingreso.ts`

### Otras evidencias

#### Ingreso por el impuesto a la renta

Si pagó más de 100 dólares de impuesto a la renta en los últimos dos años fiscales, de ahí se despeja un ingreso mínimo.

- **Qué mide**: El impuesto causado que informa el SRI.
- **Para qué**: Reconocer a quien gana más de lo que reporta al IESS y lo declara al SRI.
- **A tener en cuenta**: Los 100 dólares separan la cuota fija del negocio popular. Los dos números están en el código, no en el estándar.
- **De dónde sale**: el impuesto a la renta
- **Impacto**: Sin medir. No es un parámetro: no se puede correr sin tocar el código.
- **Riesgo**: Medio. Una tabla del SRI vieja despeja mal el ingreso.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.impuesto_a_la_renta` · `escalera-del-ingreso.ts`, `fuentes-ingreso.ts`

#### Ingreso total estimado

A toda persona consultada se le estima cuánto gana en total por mes, con su rango. Informa: no entra en la capacidad de pago.

- **Qué mide**: La edad, los estudios, el sueldo y los aportes, el RUC, la pensión, los bienes y la deuda; con buró, también lo que informa Equifax.
- **Para qué**: Que nadie quede sin una idea de su ingreso. La institución decide cómo lo valida.
- **Ejemplo**: Una persona con sueldo de 1.300 dólares y RUC activo: se le estima 2.100 en total, con un rango de 1.300 a 3.900.
- **A tener en cuenta**: En 8 de cada 10 personas el ingreso real queda dentro del rango. Nunca queda por debajo del sueldo que ya le pagan, y ya lo incluye: no se suman. No usa el sexo, el estado civil ni los hijos, ni la cifra de ingreso de Equifax. Si la consulta no trajo la edad, los aportes o el RUC, no se estima: hay que reconsultar.
- **De dónde sale**: el predictor de ingresos, la identidad, los aportes al IESS, el RUC, Equifax
- **Impacto**: Sin medir. Informa: no cambia ninguna salida.
- **Riesgo**: Medio. Leída como un ingreso verificado, haría prestar de más.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.total_estimado` · `ingreso-total.ts`

#### Confianza de la estimación

Alta: dependiente sin RUC activo. Media: quien tiene RUC activo, pensión, deudas, bienes o aportes de los últimos años. Baja: quien no tiene nada de eso, o sólo deudas de menos de 500 dólares.

- **Qué mide**: Qué información económica dejó la persona.
- **Para qué**: Decir cuánto pesa la cifra en vez de callarla.
- **A tener en cuenta**: La confianza baja es muy poca gente (8 de 3.093 en la cartera), y casi no hay con quién comprobarla: hay que confirmar el ingreso.
- **De dónde sale**: el predictor de ingresos, los aportes al IESS, el RUC, la jubilación, los vehículos, los inmuebles, el buró de bancos
- **Impacto**: Sin medir. Informa: no cambia ninguna salida.
- **Riesgo**: Bajo. Cambia cómo se lee la estimación, no la decisión.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.confianza_del_total` · `ingreso-total.ts`

#### Ingreso Mínimo SBU

Si lo reportado al IESS está a 5% o menos del Salario Básico Unificado del año, se lee como el mínimo legal y no como lo que la persona gana.

- **Qué mide**: El monto reportado contra el SBU del año.
- **Para qué**: Muchos aportan sobre el mínimo aunque ganen más.
- **A tener en cuenta**: El SBU se carga cada enero. Si falta el del año, se usa el último.
- **De dónde sale**: los aportes al IESS
- **Impacto**: Sin medir. Lo fija el Estado cada año.
- **Riesgo**: Bajo. Cambia cómo se explica el ingreso.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ing.minimo_sbu` · `fuentes-ingreso.ts`

## 5. Capacidad de pago

**¿Le alcanza para la cuota?** Se suman las cuotas que ya paga y la nueva, y se comparan con el ingreso aceptado.

### Cuánto del ingreso puede ir a cuotas

#### Carga máxima general

La suma de todas las cuotas, con la nueva, no puede pasar del 40% del ingreso aceptado.

- **Qué mide**: Las cuotas actuales más la nueva, sobre el ingreso.
- **Para qué**: Que le quede para vivir después de pagar.
- **Si se endurece**: Con 35%, más personas reciben un monto menor o no alcanzan.
- **Si se afloja**: Con 45%, más aprobados y más ajustados.
- **Ejemplo**: Gana 1.000 dólares y paga 250 en cuotas: puede tomar una nueva de hasta 150.
- **A tener en cuenta**: Con la versión 37 la reemplaza la carga según el riesgo; ésta queda como el mínimo de aquélla y para medir a quien no tiene un nivel de riesgo. El 40% es decisión del negocio (2026-10-17). Una de cada diez personas que pagan bien usa más del 61% de su ingreso validado: un límite bajo deja afuera a gente que paga.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, los préstamos del BIESS, las pensiones alimenticias, Equifax, la solicitud de crédito
- **Impacto**: Bajo: a 6 personas (0,2%) les cambia la salida al moverla un paso. A otras 3 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Una carga alta aprueba a quien no puede pagar.
- **Quién la ajusta**: La institución, con topes. De 20% a 60%.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.carga_maxima` · `capacidad-de-pago.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| carga máxima | 40% | 35% | 45% |

#### Cuándo alcanza justo

En los últimos 5 puntos antes de su carga máxima, alcanza justo: se avisa y, con un riesgo Con observaciones y el ingreso verificado, va a Revisar.

- **Qué mide**: Qué tan cerca está de la carga máxima.
- **Para qué**: Distinguir a quien le sobra de quien queda en el límite.
- **Si se endurece**: Con 10 puntos, más personas quedan como justas.
- **Si se afloja**: Con 0, nadie queda como justo.
- **A tener en cuenta**: Con riesgo Bajo no cambia la aprobación, sólo quita la Aprobación Directa.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Medio: a 45 personas (1,3%) les cambia la salida al moverla un paso. A otras 25 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Un margen grande manda a Revisar a quien puede pagar.
- **Quién la ajusta**: La institución, con topes. De 0 a 15 puntos, menor que la carga máxima.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.margen_justo` · `capacidad-de-pago.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| margen justo | 5% | 5% | 5% |

#### Carga máxima según el riesgo

La suma de todas las cuotas, con la nueva, puede llegar a 60% del ingreso aceptado con riesgo Bajo, a 50% Con observaciones y a 40% con Deteriorado.

- **Qué mide**: Las cuotas sobre el ingreso neto, según el nivel de riesgo.
- **Para qué**: Dar más espacio a quien paga mejor y aprobar más. Lo decidió el negocio el 2026-12-24.
- **Si se endurece**: Todos vuelven cerca del 40%.
- **Si se afloja**: Más monto para los de mejor riesgo.
- **Ejemplo**: Gana 1.000 dólares y paga 250 en cuotas: con riesgo Bajo puede tomar una nueva de hasta 350; con Deteriorado, de hasta 150.
- **A tener en cuenta**: Se calcula sobre el ingreso: los gastos del hogar no los trae ninguna fuente. Medido sobre 677 créditos: quienes lo pidieron con una carga de 50% o más no se atrasaron más que el resto, con 7 meses de historia a lo sumo en la mitad de los casos. Si la consulta de la persona no quedó guardada, no se conoce su nivel y rige la carga máxima general (40%).
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, los préstamos del BIESS, las pensiones alimenticias, Equifax, la solicitud de crédito
- **Impacto**: Medio: a 60 personas (1,7%) les cambia la salida al moverla un paso. A otras 136 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Pasar de 40% a 60% aumenta la deuda de la mayoría.
- **Quién la ajusta**: La institución, con topes. Entre la carga máxima y 60%; nunca más carga con más riesgo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.carga_por_riesgo` · `estandar/lectura-de-la-escalera.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| base de la carga | ingreso neto | ingreso neto | ingreso neto |
| por nivel: bajo | 60% | 50% | 60% |
| por nivel: con observaciones | 50% | 45% | 55% |
| por nivel: deteriorado | 40% | 35% | 45% |

#### Carga extendida

Está apagada. Encendida, dejaría llegar a 50% con riesgo Bajo, historial probado e ingreso verificado.

- **Qué mide**: Si la persona cumple las tres condiciones.
- **Para qué**: Una excepción para los mejores casos.
- **Si se endurece**: Ya está apagada.
- **Si se afloja**: Encendida, los mejores casos pueden tomar más cuota.
- **A tener en cuenta**: La carga según el riesgo la reemplaza: no conviene usar las dos.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Sube la deuda admitida.
- **Quién la ajusta**: La institución, con topes. Entre la carga máxima y 60%.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.carga_extendida` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| habilitada | no | no | no |
| hasta | 50% | 35% | 60% |
| exige riesgo | bajo | bajo | bajo |
| exige historial | probado | probado | probado |
| exige evidencia | verificado | verificado | verificado |

### Las cuotas que ya paga

#### Cuota de una deuda que no la informa

Si una deuda llega con saldo y sin cuota, la cuota se estima: entre 6,5% del saldo por mes en deudas chicas y 2,5% en las grandes. Un hipotecario sin plazo, 1,07%.

- **Hoy moverla no hace nada**: La regla rige con estos mismos números escritos en el código: moverlos en el estándar no cambia nada.
- **Qué mide**: El saldo por operación de cada deuda sin cuota.
- **Para qué**: Una deuda sin cuota nunca vale cero.
- **Si se endurece**: Porcentajes mayores suman más cuota y bajan el monto.
- **Si se afloja**: Porcentajes menores esconden parte de la deuda.
- **Ejemplo**: Un saldo de 3.000 dólares en un banco, sin cuota: se estima en 195 dólares al mes.
- **A tener en cuenta**: Los porcentajes salen de comparar 590 personas con las cuotas de Equifax. Si el resultado depende de esta estimación, se pide el detalle de la deuda. Algunas deudas al día en cooperativas llegan con cuota cero: también se estiman, pero no cuentan como prueba de ingreso.
- **De dónde sale**: el buró de bancos, las cooperativas
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Estimar de menos aprueba a quien ya no puede pagar más.
- **Quién la ajusta**: La institución, con topes. De 0,1% a 25% del saldo.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `cap.cuota_estimada` · `capacidad-de-pago.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| tramos de saldo | hasta saldo por operación USD 2.000: factor 6,5%; hasta saldo por operación USD 5.000: factor 6,5%; hasta saldo por operación USD 10.000: factor 6,2%; hasta saldo por operación USD 20.000: factor 4,7%; hasta saldo por operación USD 50.000: factor 2,9%; hasta saldo por operación sin tope: factor 2,5% | hasta saldo por operación USD 2.000: factor 6,5%; hasta saldo por operación USD 5.000: factor 6,5%; hasta saldo por operación USD 10.000: factor 6,2%; hasta saldo por operación USD 20.000: factor 4,7%; hasta saldo por operación USD 50.000: factor 2,9%; hasta saldo por operación sin tope: factor 2,5% | hasta saldo por operación USD 2.000: factor 6,5%; hasta saldo por operación USD 5.000: factor 6,5%; hasta saldo por operación USD 10.000: factor 6,2%; hasta saldo por operación USD 20.000: factor 4,7%; hasta saldo por operación USD 50.000: factor 2,9%; hasta saldo por operación sin tope: factor 2,5% |
| hipotecario sin plazo | 1,07% | 1,07% | 1,07% |

#### Cuota de una tarjeta

Sin buró, la cuota de una tarjeta Diners se estima en 9% del saldo por mes.

- **Qué mide**: El saldo de la tarjeta.
- **Para qué**: El pago mínimo de una tarjeta es un porcentaje del saldo, no una cuota fija.
- **A tener en cuenta**: Es la mediana de las tarjetas en Equifax: la mitad paga más. El número está en el código, no en el estándar.
- **De dónde sale**: las tarjetas Diners
- **Impacto**: Sin medir. No es un parámetro: no se puede correr sin tocar el código.
- **Riesgo**: Medio. Cambia la deuda de quien usa tarjeta.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `cap.cuota_de_tarjeta` · `capacidad-de-pago.ts`

#### Cuota de un préstamo del BIESS

Sin buró, la cuota se calcula igual que la informa Equifax: el saldo a los meses que faltan, al 9% anual en un hipotecario y al 11% en un quirografario.

- **Qué mide**: El saldo y la fecha de fin de cada préstamo.
- **Para qué**: Que la persona tenga la misma cuota con buró y sin él.
- **A tener en cuenta**: Reproduce la cuota de Equifax en el 99% de los créditos. Las tasas son de la cuenta de Equifax, no del contrato.
- **De dónde sale**: los préstamos del BIESS
- **Impacto**: Sin medir. No es un parámetro: no se puede correr sin tocar el código.
- **Riesgo**: Medio. Mal calculada, cambia la capacidad de quien tiene un préstamo del BIESS.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Sólo sin buró. Igual para todos los productos. En producción.
- **En el código**: `cap.cuota_del_biess` · `capacidad-de-pago.ts`

#### El resultado depende de una cuota estimada

Si por una cuota estimada iba a salir Negar o Revisar, y contando sólo la cuarta parte de ella sale mejor, la salida es Aprobado con Requisitos y se pide el detalle de esa deuda. El mismo documento se pide si esa cuota es lo único que la separa de Aprobar, o lo que prueba su ingreso.

- **Qué mide**: La misma cuenta dos veces: con la cuota estimada entera, y con la cuarta parte de ella. Para quien ya salía Aprobado con Requisitos o mejor, la segunda es sin ella.
- **Para qué**: No negar ni aprobar por un número que calculamos nosotros.
- **Si se endurece**: Con la mitad, a más personas se les niega por una cuota que quizá es menor.
- **Si se afloja**: Con cero, sube también quien necesita que su deuda no exista.
- **Ejemplo**: Le estimamos 600 dólares al mes y no le alcanza. Si con 150 sí le alcanza, se pide el estado de cuenta; si tampoco, se niega.
- **A tener en cuenta**: Alcanza con la tabla de amortización o el estado de cuenta. De 391 personas con las dos cuotas, la de Equifax es menos de la cuarta parte de la estimada en 10 (2,6%) y menos de la mitad en 38 (10%). Si además tiene un problema de pago de hoy que nada compensa, se niega: el estado de cuenta no lo resuelve.
- **De dónde sale**: el buró de bancos, las cooperativas, las tarjetas Diners
- **Impacto**: Medio: a 57 personas (1,6%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Sin ella se negaría por una estimación.
- **Quién la ajusta**: CrediScope. De 0% a 50% de la cuota estimada.
- **Dónde rige**: Sólo sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.depende_de_lo_estimado` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| parte que se cuenta al probar | 25% | 25% | 25% |

### Con qué crédito se mide

#### Crédito de referencia

Si se consulta a una persona sin una solicitud, la capacidad se mide con 5.000 dólares a 36 meses.

- **Hoy moverla no hace nada**: Por ahora lo usan las mediciones, no la aplicación.
- **Qué mide**: Nada de la persona: es el crédito de ejemplo.
- **Para qué**: Poder decir si le alcanza antes de que pida algo.
- **Si se endurece**: Con un monto mayor, a menos personas les alcanza en la consulta.
- **Si se afloja**: Con uno menor, a más.
- **A tener en cuenta**: Conviene que se parezca al crédito más común de la institución. No otorga la Aprobación Directa: para eso hace falta una solicitud.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. La medición misma se hace con este crédito.
- **Riesgo**: Bajo. Sólo orienta: la solicitud se mide con lo que se pide.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `cap.credito_de_referencia` · `estandar/estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| monto | USD 5.000 | USD 5.000 | USD 5.000 |
| plazo meses | 36 | 36 | 36 |

#### Qué es un historial probado

Tiene historial probado quien paga al día 5.000 dólares o más en bancos o cooperativas, o dos o más operaciones.

- **Qué mide**: Las deudas vigentes al día, propias. Las casas comerciales no cuentan.
- **Para qué**: Otra entidad ya evaluó a la persona y le prestó.
- **Si se endurece**: Con 8.000 dólares, más personas quedan con historial corto y límites menores.
- **Si se afloja**: Con 3.000, más llegan a los límites mayores.
- **A tener en cuenta**: El historial decide los montos y plazos del paso siguiente.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, los préstamos del BIESS, Equifax
- **Impacto**: Bajo: a 19 personas (0,5%) les cambia la salida al moverla un paso. A otras 76 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Cambia los límites de monto de mucha gente.
- **Quién la ajusta**: La institución, con topes. Desde 1 dólar; de 1 a 10 operaciones.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `cap.historial_probado` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| deuda al día desde | USD 5.000 | USD 8.000 | USD 3.000 |
| operaciones al día desde | 2 | 2 | 2 |

## 6. Límites

**¿Hasta cuánto y a qué plazo?** Los límites del producto y, según lo que se sabe del ingreso y del historial, los de esa persona.

### El producto

#### Montos, plazos y tasa del producto

Crédito de consumo: de 1.000 a 120.000 dólares, de 6 a 120 meses, con una tasa de hasta 15,6%.

- **Hoy moverla no hace nada**: Rigen los mismos números, escritos en el simulador: moverlos en el estándar todavía no cambia nada.
- **Qué mide**: Lo que pide la solicitud.
- **Para qué**: Que nada se ofrezca fuera de lo que la institución vende ni de la tasa legal.
- **Si se endurece**: Un monto mínimo mayor deja afuera los créditos chicos.
- **Si se afloja**: Más plazo baja la cuota y sube el riesgo.
- **A tener en cuenta**: La tasa máxima la fija el Banco Central: hay que revisarla cuando cambia. Acá va cada producto nuevo, con sus propios límites.
- **De dónde sale**: la solicitud de crédito
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Pasar la tasa máxima incumple una norma.
- **Quién la ajusta**: La institución, con topes. Mínimo menor que máximo; hasta 480 meses.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.producto` · `simulador-credito.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| nombre | crédito de consumo | crédito de consumo | crédito de consumo |
| monto mínimo | USD 1.000 | USD 1.000 | USD 1.000 |
| monto máximo | USD 120.000 | USD 120.000 | USD 120.000 |
| plazo mínimo meses | 6 | 6 | 6 |
| plazo máximo meses | 120 | 120 | 120 |
| tasa nominal mínima | 0% | 0% | 0% |
| tasa nominal máxima | 15,6% | 15,6% | 15,6% |
| desgravamen anual | 0,6% | 0,6% | 0,6% |
| pide garante | no | no | no |

#### Si el producto pide colateral

El colateral se pide según el monto, el ingreso y el historial, con la tabla de abajo.

- **Qué mide**: El tipo de producto.
- **Para qué**: Un crédito automotriz ya trae su colateral: ahí este límite se apaga.
- **Si se endurece**: Rigen los montos sin colateral de la tabla.
- **Si se afloja**: Se presta cualquier monto sin pedirlo.
- **A tener en cuenta**: El garante y el colateral los decide cada institución (negocio, 2026-11-18).
- **De dónde sale**: la solicitud de crédito
- **Impacto**: Alto: a 623 personas (17,4%) les cambia la salida al moverla un paso. A otras 683 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Apagarlo en consumo deja montos grandes sin colateral.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.colateral_del_producto` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| colateral | lo pide según la celda | lo pide según la celda | lo pide según la celda |

#### Si pide más de lo que se presta sin colateral

Se ofrece el monto que sí se presta sin colateral (Cambio de Condiciones).

- **Qué mide**: El monto pedido contra el límite sin colateral.
- **Para qué**: Tener una respuesta concreta en vez de un Revisar.
- **Si se endurece**: La otra opción aprueba el monto pedido, con el colateral como requisito.
- **Si se afloja**: Ninguna es más floja: cambian el camino.
- **A tener en cuenta**: Elegir según si la institución sabe constituir un colateral rápido.
- **De dónde sale**: la solicitud de crédito
- **Impacto**: Alto: a 377 personas (10,5%) les cambia la salida al moverla un paso. A otras 2.157 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Bajo. Cambia el camino, no a quién se le presta.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.sobre_el_monto_sin_colateral` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| si se supera el monto sin colateral | Cambio de Condiciones | Cambio de Condiciones | Cambio de Condiciones |

### Según el ingreso y el historial

#### Ingreso verificado, historial probado

Es la mejor situación: puede llegar a la Aprobación Directa y hasta 15.000 dólares sin colateral.

- **Qué mide**: Un sueldo reportado por un tercero y deudas al día.
- **Para qué**: Dar el mejor trato a quien más demostró.
- **Si se endurece**: Con 10.000, menos monto sin colateral para los mejores casos.
- **Si se afloja**: Con 20.000, más monto sin colateral.
- **A tener en cuenta**: El monto lo pone la capacidad: acá no hay un tope por ingresos. Mientras la Aprobación Directa esté encendida, esta fila tiene que poder llegar a ella.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, Equifax, la solicitud de crédito
- **Impacto**: Alto: a 277 personas (7,7%) les cambia la salida al moverla un paso. A otras 259 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Es la tabla que permite los montos más altos.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.verificado_probado` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobación Directa | Aprobar | Aprobación Directa |
| monto máximo sin colateral | USD 15.000 | USD 10.000 | USD 20.000 |

#### Ingreso verificado, historial corto

Hasta 8 ingresos de monto y 10.000 dólares sin colateral. Sin Aprobación Directa.

- **Qué mide**: Un sueldo verificado y poca deuda al día.
- **Para qué**: Prestar según el sueldo hasta que haya más historia.
- **Si se endurece**: Con 5 ingresos, montos menores para quien recién empieza a tener deudas.
- **Si se afloja**: Con Aprobación Directa, se saltea al analista con poca historia.
- **A tener en cuenta**: Ocho ingresos es una propuesta sin medir contra pagos reales.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, Equifax, la solicitud de crédito
- **Impacto**: Bajo: a 17 personas (0,5%) les cambia la salida al moverla un paso. A otras 36 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Un múltiplo bajo recorta a buenos pagadores.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.verificado_corto` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobar | Aprobar | Aprobación Directa |
| monto máximo en ingresos | 8 | 8 | 8 |
| monto máximo sin colateral | USD 10.000 | USD 10.000 | USD 10.000 |

#### Ingreso verificado, sin historial

Primer crédito con sueldo: hasta 6 ingresos, 24 meses y 5.000 dólares sin colateral.

- **Qué mide**: Un sueldo verificado y ninguna operación de crédito.
- **Para qué**: Dejar entrar a quien nunca tuvo crédito, con un monto prudente.
- **Si se endurece**: Con 4 ingresos y 18 meses, primeros créditos más chicos.
- **Si se afloja**: Con 8 ingresos y 36 meses, más monto sin haber visto cómo paga.
- **A tener en cuenta**: El crédito de referencia es a 36 meses: en una consulta sin solicitud, a estas personas casi siempre se les ofrece otro plazo.
- **De dónde sale**: los aportes al IESS, la solicitud de crédito
- **Impacto**: Bajo: a 11 personas (0,3%) les cambia la salida al moverla un paso. A otras 15 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Se presta sin haber visto cómo paga.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.verificado_sin_historial` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobar | Aprobar | Aprobar |
| monto máximo en ingresos | 6 | 4 | 8 |
| plazo máximo meses | 24 | 18 | 36 |
| monto máximo sin colateral | USD 5.000 | USD 5.000 | USD 5.000 |

#### Ingreso sin verificar, historial probado

Se aprueba si la cuota nueva no supera la mayor cuota que ya paga al día. Para más, hay que sustentar el ingreso. Hasta 10.000 dólares sin colateral.

- **Qué mide**: La cuota nueva contra la mayor que ya paga.
- **Para qué**: Si ya pagó una cuota de ese tamaño, puede pagar otra igual.
- **Si se endurece**: Con Aprobado con Requisitos como máximo, todo independiente trae papeles.
- **Si se afloja**: Sin el tope de cuota, se presta más de lo que demostró poder pagar.
- **Ejemplo**: Su mayor cuota al día es de 220 dólares: se aprueba una nueva de hasta 220.
- **A tener en cuenta**: Es donde caen los independientes que pagan bien: mover esto los cambia a casi todos.
- **De dónde sale**: el buró de bancos, las cooperativas, los préstamos del BIESS, Equifax, la solicitud de crédito
- **Impacto**: Alto: a 528 personas (14,7%) les cambia la salida al moverla un paso. A otras 1.405 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Se presta sin un ingreso verificado.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.inferido_probado` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobar | Aprobar | Aprobar |
| cuota máxima | la mayor cuota pagada al día | la mayor cuota pagada al día | la mayor cuota pagada al día |
| monto máximo sin colateral | USD 10.000 | USD 10.000 | USD 10.000 |

#### Ingreso sin verificar, historial corto

Hasta 4 ingresos y 5.000 dólares sin colateral. Para más, hay que sustentar el ingreso.

- **Qué mide**: Un ingreso que sale de lo que paga o declara, y poca deuda.
- **Para qué**: Prestar poco mientras no haya más prueba.
- **Si se endurece**: Con Aprobado con Requisitos como máximo, todos traen papeles.
- **Si se afloja**: Con 8 ingresos, más monto con poca prueba.
- **A tener en cuenta**: Propuesta sin medir contra pagos reales.
- **De dónde sale**: el buró de bancos, las cooperativas, las casas comerciales, Equifax, lo que declara la persona, la solicitud de crédito
- **Impacto**: Bajo: a 22 personas (0,6%) les cambia la salida al moverla un paso. A otras 52 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Se presta con poca prueba de ingreso y de pago.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.inferido_corto` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobar | Aprobar | Aprobar |
| monto máximo en ingresos | 4 | 4 | 4 |
| monto máximo sin colateral | USD 5.000 | USD 5.000 | USD 5.000 |

#### Ingreso sin verificar, sin historial

Como máximo Aprobado con Requisitos: sustentar el ingreso. Hasta 3 ingresos y 24 meses.

- **Qué mide**: Un ingreso declarado, sin ninguna operación de crédito.
- **Para qué**: Pedir el documento antes de un primer crédito.
- **Si se endurece**: Con Revisar, los mira siempre una persona.
- **Si se afloja**: Con Aprobar, se presta sobre lo declarado.
- **A tener en cuenta**: En la cartera casi no aparece: hacen falta solicitudes con ingreso declarado.
- **De dónde sale**: lo que declara la persona, la solicitud de crédito
- **Impacto**: Bajo: a 12 personas (0,3%) les cambia la salida al moverla un paso. A otras 2 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. No hay prueba de ingreso ni de pago.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.inferido_sin_historial` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |
| monto máximo en ingresos | 3 | 3 | 3 |
| plazo máximo meses | 24 | 24 | 24 |

#### Sin evidencia de ingreso, con historial

Como máximo Aprobado con Requisitos: se pide sustentar un ingreso, con el monto exacto que hace falta.

- **Qué mide**: Que ninguna fuente muestre un ingreso, aunque haya deudas.
- **Para qué**: Falta un papel, no criterio: por eso no va a Revisar.
- **Si se endurece**: Con Revisar, los analistas miran a muchos que sólo tenían que traer un rol.
- **Si se afloja**: Con Aprobar, se presta sin saber de qué vive.
- **A tener en cuenta**: El ingreso que se pide sale de la cuota nueva y las actuales: es verificable.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, la solicitud de crédito
- **Impacto**: Medio: a 172 personas (4,8%) les cambia la salida al moverla un paso. A otras 258 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla presta sin ninguna prueba de ingreso.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.sin_evidencia_con_historial` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |
| salida máxima | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |

#### Sin evidencia de ingreso ni historial

Nada que leer: hasta 3.000 dólares y sustentando el ingreso.

- **Qué mide**: Que no haya ni ingreso ni operaciones de crédito.
- **Para qué**: Dejar una puerta chica a quien no aparece en ninguna fuente.
- **Si se endurece**: Con Revisar, la institución los mira de a uno.
- **Si se afloja**: Con más monto, se arriesga más con nada a la vista.
- **A tener en cuenta**: Es el grupo con menos información: conviene mirarlo en la simulación antes de aflojar.
- **De dónde sale**: los aportes al IESS, el buró de bancos, la solicitud de crédito
- **Impacto**: Medio: a 49 personas (1,4%) les cambia la salida al moverla un paso. A otras 49 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. No hay nada que respalde la decisión.
- **Quién la ajusta**: La institución, con topes. Salidas y montos positivos; el plazo, dentro del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `lim.sin_evidencia_sin_historial` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salida máxima | Aprobado con Requisitos | Revisar | Aprobado con Requisitos |
| monto máximo | USD 3.000 | sin límite | USD 5.000 |

## 7. Decisión

**¿Qué sale de las reglas?** El nivel de riesgo se cruza con la capacidad y da una de las seis salidas. La Aprobación Directa pide condiciones propias.

### Riesgo contra capacidad

#### Con riesgo Bajo

Si alcanza, aunque sea justo, Aprobar. Si no entra lo pedido, Cambio de Condiciones. Si no entra nada, Negar. Sin ingreso con qué medir, Aprobado con Requisitos.

- **Qué mide**: El resultado de la capacidad para quien no tiene señales en contra.
- **Para qué**: El problema es el monto o un papel, no la persona.
- **Si se endurece**: Mandar «justo» a Revisar frena a quien paga bien y queda en el límite.
- **Si se afloja**: Aprobar sin ingreso medido presta a ciegas.
- **A tener en cuenta**: Es la fila de la mayoría de las personas. Un riesgo mayor no puede salir mejor que uno menor: endurecer esta fila obliga a endurecer las de abajo.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Alto: a 1.246 personas (34,8%) les cambia la salida al moverla un paso. A otras 179 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Decide a la mayor parte de la cartera.
- **Quién la ajusta**: La institución, con topes. Cualquier salida menos la Aprobación Directa.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.riesgo_bajo` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| alcanza | Aprobar | Aprobar | Aprobar |
| justo | Aprobar | Aprobar | Aprobar |
| extendida | Aprobar | Aprobar | Aprobar |
| alcanza con cambio | Cambio de Condiciones | Cambio de Condiciones | Cambio de Condiciones |
| no alcanza | Negar | Negar | Negar |
| sin medir | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |

#### Con riesgo Con observaciones

Igual que con riesgo Bajo, salvo que «alcanza justo» va a Revisar. Si el ingreso no está verificado, Aprobado con Requisitos: sustentarlo.

- **Qué mide**: El resultado de la capacidad con alguna señal leve.
- **Para qué**: Un atraso leve con la capacidad al límite sí pide criterio.
- **Si se endurece**: Pasar «alcanza» a Aprobado con Requisitos pide papeles por un atraso de días.
- **Si se afloja**: Pasar «justo» a Aprobar suma dos señales de alerta y las deja pasar.
- **A tener en cuenta**: Se combina con «Cuándo alcanza justo»: mover las dos multiplica el efecto.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Medio: a 37 personas (1%) les cambia la salida al moverla un paso. A otras 102 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aflojarla aprueba con dos alertas a la vez.
- **Quién la ajusta**: La institución, con topes. Cualquier salida menos la Aprobación Directa.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.riesgo_con_observaciones` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| alcanza | Aprobar | Aprobar | Aprobar |
| justo | Revisar | Revisar | Aprobar |
| extendida | Cambio de Condiciones | Cambio de Condiciones | Cambio de Condiciones |
| alcanza con cambio | Cambio de Condiciones | Cambio de Condiciones | Cambio de Condiciones |
| no alcanza | Negar | Negar | Negar |
| sin medir | Aprobado con Requisitos | Aprobado con Requisitos | Aprobado con Requisitos |

#### Con riesgo Deteriorado

Si alcanza, Aprobado con Requisitos: ponerse al día y demostrarlo. Con cualquier otra capacidad, Revisar; si no alcanza, Negar.

- **Qué mide**: El resultado de la capacidad, con un problema de pago que todavía se puede arreglar.
- **Para qué**: Darle un camino a quien puede regularizar.
- **Si se endurece**: Con Revisar siempre, todos pasan por un analista.
- **Si se afloja**: Ya es lo más que se permite: no se puede aprobar sin el requisito.
- **A tener en cuenta**: El requisito cambia según el problema: estar al día, el juicio o la pensión alimenticia.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 11 personas (0,3%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Son personas con un problema de pago.
- **Quién la ajusta**: La institución, con topes. Aprobado con Requisitos, Revisar o Negar.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.riesgo_deteriorado` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| alcanza | Aprobado con Requisitos | Revisar | Aprobado con Requisitos |
| justo | Revisar | Revisar | Revisar |
| extendida | Revisar | Revisar | Revisar |
| alcanza con cambio | Revisar | Revisar | Revisar |
| no alcanza | Negar | Negar | Negar |
| sin medir | Revisar | Revisar | Revisar |

#### Con Mal comportamiento

Siempre Negar, le alcance o no. La IA puede pesar los atenuantes y recomendar otra cosa dentro de su margen.

- **Qué mide**: Si el nivel de riesgo es Mal comportamiento.
- **Para qué**: Que el ingreso no tape que no paga.
- **A tener en cuenta**: La fila es fija: lo que se ajusta es qué cuenta como Mal comportamiento, en el riesgo.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Es fija. Cuántas niega se ve en cada señal del riesgo. Niega por sí sola.
- **Riesgo**: Alto. Es la barrera contra quien no paga.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.mal_comportamiento` · `estandar/validar-estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| alcanza | Negar | Negar | Negar |
| justo | Negar | Negar | Negar |
| extendida | Negar | Negar | Negar |
| alcanza con cambio | Negar | Negar | Negar |
| no alcanza | Negar | Negar | Negar |
| sin medir | Negar | Negar | Negar |

#### No negar por un ingreso sin verificar

Si no alcanza, pero el ingreso no está verificado o se sabe que es mayor, no se niega: se pide sustentarlo.

- **Qué mide**: Si el ingreso con que se midió es de verdad todo el ingreso.
- **Para qué**: Negar por capacidad sólo es justo cuando se conoce el ingreso.
- **A tener en cuenta**: Con riesgo Deteriorado queda en Revisar: nadie queda mejor por no alcanzar. Tampoco queda peor quien alcanza justo que quien no alcanza.
- **De dónde sale**: los aportes al IESS, el impuesto a la renta, Equifax
- **Impacto**: Sin medir. Es una forma de decidir: no tiene un valor que correr.
- **Riesgo**: Medio. Sin ella se niega a independientes que ganan más de lo que se ve.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.no_negar_sin_ingreso_verificado` · `estandar/salida-base.ts`

### Aprobación Directa

#### Aprobación Directa encendida

Si está encendida, el sistema puede aprobar solo a quien cumple todas las condiciones de abajo.

- **Qué mide**: Una decisión de la institución.
- **Para qué**: Aprobar en el momento los casos sin ninguna duda.
- **Si se endurece**: Apagada, todas las aprobaciones pasan por la institución.
- **Si se afloja**: Ya está encendida en la plantilla.
- **A tener en cuenta**: Al apagarla hay que bajar también a Aprobar la fila «Ingreso verificado, historial probado». Además tiene un interruptor propio en el sistema, hoy apagado. Conviene encenderla después de unos meses mirando a quiénes habría aprobado.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 27 personas (0,8%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Nadie mira el caso antes del desembolso.
- **Quién la ajusta**: La institución, libre.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_encendida` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| habilitada | sí | no | sí |

#### Lo que siempre exige

Controles limpios, consulta completa, riesgo Bajo y capacidad que alcanza con holgura. Además, que las fuentes no se contradigan y que haya una solicitud.

- **Qué mide**: Los resultados de los pasos anteriores.
- **Para qué**: Que lo automático sea sólo lo indiscutible.
- **A tener en cuenta**: Ninguna institución puede quitar estas condiciones.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Es fija.
- **Riesgo**: Alto. Quitar una aprueba sin que nadie mire.
- **Quién la ajusta**: Nadie: es fija.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_lo_que_no_se_toca` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| exige controles | limpio | limpio | limpio |
| exige consulta | completa | completa | completa |
| exige riesgo | bajo | bajo | bajo |
| exige capacidad | alcanza | alcanza | alcanza |

#### Hasta qué monto y plazo

Hasta 5.000 dólares o 6 ingresos, lo que sea menor, y hasta 36 meses.

- **Qué mide**: Lo que pide la solicitud.
- **Para qué**: Limitar lo que se puede perder sin que nadie mire.
- **Si se endurece**: Con 3.000, menos casos automáticos.
- **Si se afloja**: Con 10.000 y 48 meses, más casos y más dinero sin mirar.
- **A tener en cuenta**: Se mide sólo sobre quienes ya cumplen lo demás: el porcentaje sobre todos parece chico.
- **De dónde sale**: la solicitud de crédito, los aportes al IESS
- **Impacto**: Bajo: a 27 personas (0,8%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Es dinero que sale sin que nadie mire.
- **Quién la ajusta**: La institución, con topes. Dentro de los límites del producto.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_monto_y_plazo` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| monto máximo | USD 5.000 | USD 5.000 | USD 10.000 |
| monto máximo en ingresos | 6 | 6 | 6 |
| plazo máximo meses | 36 | 36 | 48 |

#### Qué ingreso exige

Un ingreso verificado por un tercero y 12 meses o más de estabilidad.

- **Qué mide**: De dónde sale el ingreso y los meses de continuidad, en el empleo o con el RUC activo.
- **Para qué**: Aprobar solo cuando el ingreso es seguro y viene de antes.
- **Si se endurece**: Con 24 meses, quedan sólo los empleos largos.
- **Si se afloja**: Con 3 meses, entra quien está en período de prueba.
- **A tener en cuenta**: Un cambio de trabajo sin pausas no corta la continuidad.
- **De dónde sale**: los aportes al IESS, los empleos registrados en el IESS, el RUC
- **Impacto**: Bajo: a 2 personas (menos de 0,1%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Un ingreso inestable aprobado sin mirar.
- **Quién la ajusta**: La institución, con topes. De 0 a 60 meses.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_ingreso` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| exige peldaño | verificado por un tercero | verificado por un tercero | verificado por un tercero |
| meses mínimos de estabilidad | 12 | 12 | 12 |

#### Qué historial exige

Historial probado y ninguna demanda de cobro en los últimos 5 años.

- **Qué mide**: Las deudas al día y los juicios.
- **Para qué**: Que ya haya demostrado cómo paga.
- **Si se endurece**: Con 10 años sin demandas, quedan menos.
- **Si se afloja**: Admitir historial corto aprueba solo a quien tiene poca historia.
- **A tener en cuenta**: Para que entre el historial corto hay que abrir también su fila en los límites.
- **De dónde sale**: el buró de bancos, las cooperativas, las demandas, Equifax
- **Impacto**: Bajo: a 17 personas (0,5%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Poca historia aprobada sin mirar.
- **Quién la ajusta**: La institución, con topes. De 1 a 10 años.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_historial` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| historiales admitidos | probado | probado | probado; corto |
| años sin demanda de cobro | 5 | 5 | 5 |

#### Qué tan reciente es la consulta

La consulta de la persona tiene que tener 30 días o menos.

- **Qué mide**: Los días desde la consulta.
- **Para qué**: No aprobar solo con una foto vieja.
- **Si se endurece**: Con 7 días, hay que volver a consultar más seguido.
- **Si se afloja**: Con 90, pudo haber entrado en mora sin que se vea.
- **A tener en cuenta**: La información cambia cada mes: más de 30 días saltea un corte.
- **De dónde sale**: la solicitud de crédito
- **Impacto**: Sin medir. La medición toma cada consulta como hecha hoy.
- **Riesgo**: Alto. Aprueba con información vieja.
- **Quién la ajusta**: La institución, con topes. De 1 a 90 días.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_consulta_reciente` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| días máximos de la consulta | 30 | 30 | 30 |

#### Prueba con la cuota más alta

Tiene que alcanzar también si cada deuda sin cuota pagara el 6,5% de su saldo por mes.

- **Qué mide**: La capacidad con la peor cuota posible.
- **Para qué**: Sin buró la cuota de los bancos no consta: se aprueba solo si eso no cambia nada.
- **Si se endurece**: Con 10%, pasan menos.
- **Si se afloja**: No puede bajar del tramo más alto con que se estima.
- **A tener en cuenta**: Un hipotecario no entra en esta prueba.
- **De dónde sale**: el buró de bancos, las cooperativas
- **Impacto**: Bajo: a 5 personas (0,1%) les cambia la salida al moverla un paso.
- **Riesgo**: Alto. Sin ella se aprueba con una cuota que quizá es mayor.
- **Quién la ajusta**: La institución, con topes. Desde el tramo más alto de la cuota estimada (6,5%) hasta 25%.
- **Dónde rige**: Sólo sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_prueba_de_estres` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| fracción para la aprobación directa | 6,5% | 6,5% | 6,5% |

#### Score mínimo

El score que pone la IA tiene que ser de 750 o más.

- **Hoy moverla no hace nada**: Ninguna parte del código lo compara todavía.
- **Qué mide**: El score del análisis.
- **Para qué**: Que la IA también esté de acuerdo.
- **Si se endurece**: Con 850, sólo los mejores.
- **Si se afloja**: No puede bajar del inicio del riesgo Bajo.
- **A tener en cuenta**: El riesgo Bajo ya empieza en 750: hoy no agrega nada por sí solo.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. Subirlo quita casos buenos por diferencias chicas del score.
- **Quién la ajusta**: La institución, con topes. Dentro de la banda de riesgo Bajo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `dec.directa_score` · `estandar/estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| score mínimo | 750 | 750 | 750 |

## 8. Margen de la IA

**¿Qué puede cambiar la IA?** La IA lee el caso completo y puede mover la salida dentro de un margen, citando un hecho. Este paso lo ajusta sólo CrediScope.

### Cuánto puede mover la salida

#### Cuántos escalones puede mover

La IA puede subir o bajar la salida un escalón: por ejemplo, de Revisar a Aprobado con Requisitos.

- **Qué mide**: El caso completo, incluido lo que las reglas no miden.
- **Para qué**: Sumar criterio sin que reemplace las reglas.
- **Si se endurece**: Con 0, la IA sólo explica.
- **Si se afloja**: Con 2, puede pasar de Revisar a Aprobar de un salto.
- **A tener en cuenta**: Con 0 escalones, la IA tampoco puede recomendar Aprobar con Mal comportamiento. Nunca pasa del límite de un control ni de la tabla de ingreso e historial. La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 2.134 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Más escalones es más decisión sin una regla detrás.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.escalones` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| escalones hacia arriba | 1 | 0 | 1 |
| escalones hacia abajo | 1 | 1 | 1 |

#### La IA y la Aprobación Directa

La IA puede quitarla y nunca otorgarla.

- **Qué mide**: Si la salida es Aprobación Directa.
- **Para qué**: Lo automático lo deciden reglas; la IA sólo puede frenar.
- **A tener en cuenta**: Que no la otorgue es fijo, para todos.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Depende de lo que decida la IA.
- **Riesgo**: Alto. Daría dinero sin una regla que lo sostenga.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.aprobacion_directa` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| puede otorgar la aprobación directa | no | no | no |
| puede quitar la aprobación directa | sí | sí | sí |

#### Subir desde Cambio de Condiciones

La IA no puede aprobar el monto pedido cuando la cuenta dice que entra uno menor.

- **Qué mide**: Si la salida es Cambio de Condiciones.
- **Para qué**: Que un argumento no reemplace la capacidad de pago.
- **Si se endurece**: Ya no puede.
- **Si se afloja**: Podría aprobar un monto que no entra.
- **A tener en cuenta**: La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 304 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aprueba una cuota que no puede pagar.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.desde_cambio_de_condiciones` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| puede subir desde cambio de condiciones | no | no | no |

#### Todo cambio cita un hecho

Si la IA mueve la salida, tiene que nombrar un dato de la persona. Sin eso, el cambio se descarta.

- **Qué mide**: Si el motivo cita un dato que existe en el perfil.
- **Para qué**: Poder explicar y auditar cada decisión.
- **A tener en cuenta**: Es fijo, para todos.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Depende de lo que decida la IA.
- **Riesgo**: Alto. Sin ella no se puede explicar por qué cambió.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.motivo_con_un_hecho` · `estandar/validar-estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| exige motivo con un hecho | sí | sí | sí |

### Cuando hay mal comportamiento

#### Qué puede recomendar

Con Mal comportamiento, la IA puede mantener Negar o recomendar Revisar o Aprobar.

- **Qué mide**: Los atenuantes y agravantes del caso.
- **Para qué**: Una demanda vieja de alguien que hoy paga todo merece otra mirada.
- **Si se endurece**: Sin Aprobar, lo más que consigue es Revisar.
- **Si se afloja**: Ya están las tres.
- **A tener en cuenta**: La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 23 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Es la puerta para aprobar a quien no pagó.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.salidas_con_mal_comportamiento` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| salidas que la IA puede recomendar | Negar; Revisar; Aprobar | Negar; Revisar | Negar; Revisar; Aprobar |

#### Con mora de hoy

Si hoy no está pagando, la IA llega como máximo a Revisar.

- **Qué mide**: Si el mal comportamiento es actual o pasado.
- **Para qué**: No aprobar a quien en este momento no paga.
- **Si se endurece**: Ya es la opción más estricta.
- **Si se afloja**: Podría aprobar a quien está en mora.
- **A tener en cuenta**: La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 76 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Aprueba a quien hoy no paga.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.con_mora_de_hoy` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| con mora de hoy la IA puede subir hasta | Revisar | Revisar | Revisar |

#### Con una deuda castigada grande

Con Mal comportamiento y una deuda castigada de 500 dólares o más, la IA llega como máximo a Revisar, aunque la persona hoy esté al día.

- **Qué mide**: El castigo más grande, de hoy o de los últimos 24 meses del reporte de Equifax. No se suman: el banco y la empresa de cobranza informan la misma deuda.
- **Para qué**: No aprobar a quien dejó a un banco sin cobrar una deuda grande sin que alguien la mire.
- **Si se endurece**: Con 100 dólares, también un castigo chico impide aprobar.
- **Si se afloja**: Con 5.000, sólo los castigos muy grandes.
- **Ejemplo**: Está al día, pero en 2024 le castigaron 27.655 dólares: la regla da Negar y la IA puede subirla a Revisar, no a Aprobar.
- **A tener en cuenta**: Sin un reporte de Equifax, sólo se ven los castigos de hoy. La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: Equifax, el buró de bancos, las cooperativas
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 2 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Con un monto alto, la IA aprueba a quien no pagó una deuda grande.
- **Quién la ajusta**: CrediScope. De 100 a 100.000 dólares.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.con_un_castigo` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| castigo deja la IA en revisar desde | USD 500 | USD 500 | USD 500 |

#### Los atenuantes y su orden

Ocho hechos a favor, del que más pesa al que menos. Para subir hace falta uno de los tres primeros: una deuda al día en un banco o el BIESS, una en una cooperativa, o doce meses al día desde el último atraso.

- **Qué mide**: Si cada hecho se cumple, no se cumple o no se pudo medir.
- **Para qué**: Que un hecho menor, como pagar un almacén, no alcance para revertir un Negar.
- **Si se endurece**: Con uno de los dos primeros, menos casos se revierten.
- **Si se afloja**: Con ocho, cualquier atenuante alcanza.
- **A tener en cuenta**: Lo que no se pudo medir no juega en contra. Sin buró no se miden los doce meses ni la baja de la deuda. La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: el buró de bancos, las cooperativas, los préstamos del BIESS, los aportes al IESS, las casas comerciales, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 258 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Decide cuándo se puede revertir un Negar.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.atenuantes` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| atenuantes en orden | deuda al día en banco o BIESS; deuda al día en cooperativa; doce meses al día desde el último atraso; atraso pasado chico; estabilidad; endeudamiento a la baja; ingreso al alza; al día con una casa comercial | deuda al día en banco o BIESS; deuda al día en cooperativa; doce meses al día desde el último atraso; atraso pasado chico; estabilidad; endeudamiento a la baja; ingreso al alza; al día con una casa comercial | deuda al día en banco o BIESS; deuda al día en cooperativa; doce meses al día desde el último atraso; atraso pasado chico; estabilidad; endeudamiento a la baja; ingreso al alza; al día con una casa comercial |
| para subir hace falta uno de los primeros | 3 | 3 | 3 |
| mínimo de atenuantes | 0 | 0 | 0 |

#### Cuándo se cumple cada atenuante

Deuda al día: desde 500 dólares. Estabilidad: 12 meses. Sin atrasos: 12 meses. Deuda a la baja: 10% menos en un año. Estar al día es A1 y cero días.

- **Qué mide**: El valor de cada hecho.
- **Para qué**: Que un atenuante sea un hecho medible y no una impresión.
- **Si se endurece**: Con más meses o montos, se cumplen menos.
- **Si se afloja**: Con menos, se cumplen por cosas menores.
- **A tener en cuenta**: La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA.
- **De dónde sale**: el buró de bancos, las cooperativas, los aportes al IESS, los empleos registrados en el IESS, Equifax
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 18 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Cambia cuántos casos puede revertir la IA.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.cuando_se_cumple_un_atenuante` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| desde | USD 500 | USD 500 | USD 500 |
| meses mínimos | 12 | 12 | 12 |
| meses mínimos | 12 | 12 | 12 |
| sin buró | no medido | no medido | no medido |
| baja mínima | 10% | 10% | 10% |
| sin buró | no medido | no medido | no medido |

#### Definiciones de los atenuantes

Estar al día es A1 y cero días. La deuda se compara con la de hace 12 meses. El ingreso crece si sube más que el salario básico, comparando seis meses contra los seis anteriores.

- **Hoy moverla no hace nada**: La cuenta usa estas mismas definiciones, escritas en el código.
- **Qué mide**: Cómo se calcula cada atenuante.
- **Para qué**: Dejar escrita la definición.
- **A tener en cuenta**: Los 12 meses se pueden cambiar en el estándar y la cuenta seguiría usando 12.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Bajo. Mover el parámetro no hace nada.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.definiciones_de_los_atenuantes` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| calificación admitida | A1 | A1 | A1 |
| días de mora admitidos | 0 | 0 | 0 |
| compara | últimos 6 meses contra los 6 anteriores | últimos 6 meses contra los 6 anteriores | últimos 6 meses contra los 6 anteriores |
| descontando la variación del SBU | sí | sí | sí |
| en meses | 12 | 12 | 12 |

#### Ingreso al alza: ganar más que hace un año

Para decir que el ingreso sube, además de los últimos seis meses, el de hoy tiene que superar en más de 5% al del mismo mes del año anterior.

- **Qué mide**: El ingreso reportado al IESS en el último corte y doce meses antes.
- **Para qué**: Que volver al mismo sueldo, después de unos meses flojos, no parezca una mejora.
- **Si se endurece**: Con 10%, hace falta un aumento de verdad para compensar un problema de pago.
- **Si se afloja**: Con 0%, alcanza con ganar un poco más que hace un año.
- **Ejemplo**: Tiene una mora de hoy y gana 5% menos que hace un año. Su último semestre fue mejor que el anterior, pero eso ya no la compensa.
- **A tener en cuenta**: Con riesgo Deteriorado puede ser lo único que compensa un problema de pago de hoy: sin esto, la salida es Negar. Quien no tiene un aporte de hace un año se mide sólo por los semestres.
- **De dónde sale**: los aportes al IESS
- **Impacto**: Bajo: a 2 personas (menos de 0,1%) les cambia la salida al moverla un paso. A otras 1 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Un alza que no es tal deja en Revisar a quien hoy no paga.
- **Quién la ajusta**: La institución, con topes. De 0% a 50%.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.ingreso_mayor_que_hace_un_anio` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| suba mínima en un año | 0,05 | 0,05 | 0,05 |

#### Los agravantes y su orden

Ocho hechos en contra, del que más pesa al que menos: reincidencia, atraso de más de 90 días, monto vencido alto, atraso reciente, garante en atraso, mora en varios sectores, pensión alimenticia y casas comerciales.

- **Qué mide**: Si cada hecho se cumple.
- **Para qué**: Que la IA los pese con el mismo orden en todos los casos.
- **A tener en cuenta**: El orden guía a la IA y no hace ninguna cuenta: cambiarlo sólo se nota corriendo el modelo.
- **De dónde sale**: las demandas, el buró de bancos, las cooperativas, las casas comerciales, las pensiones alimenticias, Equifax
- **Impacto**: Sin medir. Depende de lo que decida la IA.
- **Riesgo**: Medio. Cambia lo que la IA considera más grave.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.agravantes` · `riesgo/atenuantes.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| agravantes en orden | reincidencia; atraso pasado de más de 90 días; vencido de entonces sobre la tolerancia de negar; atraso en los últimos 6 meses; garante de una operación en atraso; mora en más de un sector; pension alimenticia en mora dentro de la tolerancia; casa comercial en mora a su corte | reincidencia; atraso pasado de más de 90 días; vencido de entonces sobre la tolerancia de negar; atraso en los últimos 6 meses; garante de una operación en atraso; mora en más de un sector; pension alimenticia en mora dentro de la tolerancia; casa comercial en mora a su corte | reincidencia; atraso pasado de más de 90 días; vencido de entonces sobre la tolerancia de negar; atraso en los últimos 6 meses; garante de una operación en atraso; mora en más de un sector; pension alimenticia en mora dentro de la tolerancia; casa comercial en mora a su corte |

#### Atenuantes con riesgo Deteriorado

Un problema de pago de hoy se compensa si la persona hoy está al día, si su deuda baja o si su ingreso sube. La estabilidad se muestra, pero no alcanza sola.

- **Qué mide**: Los cuatro hechos, sólo con riesgo Deteriorado.
- **Para qué**: Separar a quien se está recuperando de quien empeora.
- **A tener en cuenta**: La estabilidad dejó de alcanzar sola el 2026-12-24: tener trabajo no muestra que esté pagando. Desde el 2026-12-24 lo aplica la regla «Un problema de pago de hoy que nada compensa», no la IA.
- **De dónde sale**: los aportes al IESS, el buró de bancos, las cooperativas, las pensiones alimenticias, Equifax
- **Impacto**: Medio: a 86 personas (2,4%) les cambia la salida al moverla un paso. A otras 48 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Decide entre Negar y dar una oportunidad con un problema de pago vigente.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.con_riesgo_deteriorado` · `riesgo/veredicto-de-riesgo.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| evitan negar el deteriorado | hoy al día; endeudamiento a la baja; ingreso al alza | hoy al día; endeudamiento a la baja; ingreso al alza | hoy al día; endeudamiento a la baja; ingreso al alza |

#### Score cuando la IA sube

Si la IA revierte un Negar por mal comportamiento, el score quedaría entre 250 y 599.

- **Hoy moverla no hace nada**: Ninguna parte del código lo lee.
- **Qué mide**: Si la IA subió la salida.
- **Para qué**: Que el score no diga «riesgo bajo» de alguien con mal comportamiento.
- **Si se endurece**: Un tope menor.
- **Si se afloja**: No puede pasar de la banda de Deteriorado.
- **A tener en cuenta**: Mientras no se conecte, el score se queda en la banda de Mal comportamiento.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Bajo. Sólo cambia el score que se muestra.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.score_si_sube` · `estandar/estandar.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| banda del score si la IA sube | de 250 a 599 | de 250 a 599 | de 250 a 599 |

### Qué le llega ya calculado

#### Lecturas de la deuda

La calificación de bancos traducida a atraso, las deudas en atraso sin monto, la deuda toda en atraso, lo que garantiza, el atraso de hoy en cooperativas, las casas comerciales a su corte, las cuotas que faltan, la cuota y la deuda sobre el ingreso, y si no tiene mora o historial.

- **Qué mide**: Las deudas de la persona, ya resumidas.
- **Para qué**: Que la IA lea el resultado y no tenga que calcularlo: calculando se equivoca.
- **A tener en cuenta**: Llega sólo lo que la persona tiene: a quien no tiene tarjetas no se le habla de tarjetas.
- **De dónde sale**: el buró de bancos, las tarjetas Diners, las cooperativas, las casas comerciales, los préstamos del BIESS, los aportes al IESS
- **Impacto**: Sin medir. Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo.
- **Riesgo**: Alto. Una lectura mal calculada engaña a la IA en todos los casos.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.lecturas_de_deuda` · `hechos/senales/lecturas.ts`

#### Lecturas judiciales

Hace cuántos años fue la última demanda de cobro y cuántas son de una institución financiera, qué procesos civiles cuentan, cómo está la pensión alimenticia y cuánto se paga, y la causa de un impedimento público.

- **Qué mide**: Los procesos judiciales, sin los archivados ni los trámites.
- **Para qué**: Que un divorcio no pese como una deuda.
- **A tener en cuenta**: El impedimento por una deuda con el Estado se lee como negativo; por otra causa, no.
- **De dónde sale**: las demandas, las pensiones alimenticias, el impedimento para cargos públicos
- **Impacto**: Sin medir. Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo.
- **Riesgo**: Alto. Leer mal un juicio cambia la recomendación.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.lecturas_judiciales` · `hechos/senales/lecturas.ts`

#### Lecturas del ingreso y el empleo

Si lo reportado es el Ingreso Mínimo SBU, los indicios de un ingreso mayor, si dejó de aportar, la continuidad, los meses sin aporte, la caída del último año, el régimen militar o policial, si no hay un empleo vigente, un posible negocio familiar, los empleos con terceros y el nivel de educación.

- **Qué mide**: El empleo y los aportes, ya resumidos.
- **Para qué**: Que la IA distinga entre no tener ingreso y no verlo.
- **A tener en cuenta**: Un posible negocio familiar no es negativo: pide otro respaldo. El nivel de educación sólo suma.
- **De dónde sale**: los aportes al IESS, los empleos registrados en el IESS, el historial mensual de aportes, el impuesto a la renta, el RUC, el seguro social militar, el seguro social policial, los títulos de estudio, la identidad
- **Impacto**: Sin medir. Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo.
- **Riesgo**: Medio. Leer mal el empleo baja a buenos pagadores.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.lecturas_de_ingreso` · `hechos/senales/lecturas.ts`

#### Qué datos recibe la IA

La IA recibe sólo el perfil del modelo: los datos de la persona sin nombre, cédula ni otros identificadores. En Configuración se puede apagar cada campo.

- **Qué mide**: Nada: define lo que se envía.
- **Para qué**: Proteger los datos de la persona y no distraer a la IA.
- **A tener en cuenta**: Apagar un campo cambia lo que lee la IA en todos los análisis, y hoy no queda como una versión nueva ni se simula. Por eso esta pantalla tendría que quedar sólo para CrediScope.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo.
- **Riesgo**: Alto. Apagar un campo puede esconderle a la IA una deuda o un juicio.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.que_campos_lee` · `perfil-del-modelo.ts`

#### El marco interpretativo

El texto que le enseña a la IA cómo leer cada dato y cómo explicar su recomendación.

- **Qué mide**: Nada: son las instrucciones.
- **Para qué**: Es el conocimiento de CrediScope.
- **A tener en cuenta**: La institución no lo ve ni lo edita. Conviene mandarle a la IA sólo lo que esa persona tiene. La pieza que recorta el texto está hecha y apagada hasta validarla.
- **De dónde sale**: ninguna: es una definición
- **Impacto**: Sin medir. Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo.
- **Riesgo**: Alto. Una frase cambia todos los análisis.
- **Quién la ajusta**: CrediScope.
- **Dónde rige**: Con y sin buró. Igual para todos los productos. En producción.
- **En el código**: `ia.marco` · `marco-interpretativo.ts`, `marco-por-cliente.ts`

## 9. Requisitos

**¿Qué hay que traer?** Lo que se le pide a la persona cuando la salida es Aprobado con Requisitos, y en qué momento.

### Sobre el ingreso

#### Sustentar el ingreso

Se pide un documento que muestre un ingreso neto de al menos el monto que hace falta para el crédito.

- **Qué mide**: El ingreso necesario: las cuotas actuales más la nueva, divididas para la carga máxima.
- **Para qué**: Que el pedido sea concreto y se pueda verificar.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **Ejemplo**: Pide 5.000 dólares a 36 meses y no hay ingreso a la vista: «Sustentar un ingreso neto mensual de al menos USD 455».
- **A tener en cuenta**: Es el requisito más común.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 477 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Pedirlo después de aprobar presta sin conocer el ingreso.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.sustento_de_ingreso` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |
| lleva ingreso necesario | sí | sí | sí |

#### Confirmar el ingreso

La institución confirma el ingreso como prefiera; no se exige un documento determinado.

- **Qué mide**: Aparece si ya paga más que su sueldo o si su deuda crece.
- **Para qué**: CrediScope estima; la institución decide cómo lo valida.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Decisión del negocio del 2026-12-23.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 242 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Confirmarlo después presta a quien puede estar al límite.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.confirmacion_del_ingreso` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |
| lleva ingreso necesario | sí | sí | sí |

#### RUC activo y declaraciones

Se pide el RUC activo y sus últimas declaraciones.

- **Qué mide**: Ninguna regla lo pide: lo puede pedir la IA.
- **Para qué**: Confirmar que el negocio sigue abierto.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Se suma al sustento de ingreso.
- **De dónde sale**: el RUC, el documento que trae la persona
- **Impacto**: Sin medir. Depende de lo que decida la IA.
- **Riesgo**: Bajo. No cambia a quién se le aprueba, sino qué se le pide y cuándo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.ruc_activo` · `textos-de-la-salida.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Certificado laboral

Un certificado de trabajo vigente.

- **Qué mide**: Por ahora sólo lo puede pedir la IA.
- **Para qué**: Confirmar que sigue en el empleo.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Ninguna regla lo pide todavía.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Sin medir. Ninguna regla lo pide: sólo la IA.
- **Riesgo**: Bajo. No cambia a quién se le aprueba, sino qué se le pide y cuándo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.certificado_laboral` · `textos-de-la-salida.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

### Sobre la deuda

#### Detalle de la deuda sin cuota

La tabla de amortización o el estado de cuenta de la deuda que no informa su cuota.

- **Qué mide**: Aparece si la decisión depende de una cuota estimada.
- **Para qué**: Cambiar una estimación por el dato real.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Con buró casi no aparece: Equifax trae la cuota.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 1.134 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Medio. Pedirlo después aprueba con una cuota que quizá es mayor.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Sólo sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.detalle_de_la_deuda` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Certificado de estar al día

Un certificado de que ya no debe lo que figura en atraso.

- **Qué mide**: Aparece con riesgo Deteriorado por una mora.
- **Para qué**: Aprobar sólo después de que se puso al día.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Si se pide antes de desembolsar, la persona puede usar el crédito para ponerse al día.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 9 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Pedirlo después presta a quien sigue en mora.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.al_dia` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Certificado del juicio

El estado del juicio de cobro.

- **Qué mide**: Aparece con riesgo Deteriorado por una demanda.
- **Para qué**: Saber si el juicio terminó o si puede venir un embargo.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Un juicio archivado puede tardar en actualizarse en la fuente.
- **De dónde sale**: las demandas, el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 2 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Pedirlo después presta con un juicio abierto.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.juicio` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Certificado de pensión alimenticia

Un certificado de estar al día en las pensiones.

- **Qué mide**: Aparece si debe más de lo tolerado.
- **Para qué**: Confirmar que regularizó.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Con la plantilla Base esos casos llegan hasta Revisar: el requisito sale sólo si la IA sube la salida.
- **De dónde sale**: las pensiones alimenticias, el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso.
- **Riesgo**: Medio. No cambia a quién se le aprueba, sino qué se le pide y cuándo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.pension` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Constituir el colateral

El colateral que cubra lo que pasa del monto sin colateral.

- **Qué mide**: Aparece si la institución eligió pedirlo en vez de ofrecer un monto menor.
- **Para qué**: Cubrir montos grandes.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Va antes de desembolsar: constituirlo lleva tiempo y cuesta dinero.
- **De dónde sale**: la solicitud de crédito, el documento que trae la persona
- **Impacto**: Sin medir. Con la plantilla Base no se pide: se ofrece un monto menor.
- **Riesgo**: Medio. Sin él, un monto grande queda sin respaldo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.colateral` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de desembolsar | antes de desembolsar | antes de desembolsar |

### Sobre la persona

#### Verificar la identidad

Confirmar que la persona es quien dice ser.

- **Qué mide**: Aparece si la cédula no coincide o hay un posible homónimo.
- **Para qué**: No prestarle a otro.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Cada institución usa su propio método.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 9 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Verificar después permite una suplantación.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.identidad` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Debida diligencia reforzada

El procedimiento reforzado de la institución.

- **Qué mide**: Aparece con una persona expuesta políticamente.
- **Para qué**: Cumplir la norma de prevención de lavado de activos.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: La norma lo pide antes de iniciar la relación: no conviene pasarlo a después.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Bajo: a 0 personas (0%) les cambia la salida al moverla un paso. A otras 41 les cambia sólo el score, los requisitos, la oferta o el margen de la IA.
- **Riesgo**: Alto. Hacerlo tarde incumple una norma.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.debida_diligencia` · `estandar/salida-base.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Aclarar una diferencia entre fuentes

Explicar por qué dos fuentes dicen cosas distintas.

- **Qué mide**: Debería aparecer si la diferencia cambia la decisión.
- **Para qué**: No decidir con el dato equivocado.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Hoy una diferencia sólo quita la Aprobación Directa.
- **De dónde sale**: el documento que trae la persona
- **Impacto**: Sin medir. Ninguna regla lo pide todavía.
- **Riesgo**: Bajo. No cambia a quién se le aprueba, sino qué se le pide y cuándo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. Sin construir.
- **En el código**: `req.aclaracion` · `textos-de-la-salida.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de aprobar | antes de aprobar | antes de aprobar |

#### Actualizar los datos

Confirmar dirección, teléfono y correo.

- **Qué mide**: Por ahora sólo lo puede pedir la IA.
- **Para qué**: Poder ubicar a la persona.
- **Si se endurece**: Pedirlo antes de aprobar demora la respuesta.
- **Si se afloja**: Pedirlo antes de desembolsar aprueba primero y verifica después.
- **A tener en cuenta**: Ninguna regla lo pide todavía.
- **De dónde sale**: las direcciones, los teléfonos, el correo
- **Impacto**: Sin medir. Ninguna regla lo pide: sólo la IA.
- **Riesgo**: Bajo. No cambia a quién se le aprueba, sino qué se le pide y cuándo.
- **Quién la ajusta**: La institución, con topes. Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.
- **Dónde rige**: Con y sin buró. Puede cambiar por producto. En producción.
- **En el código**: `req.datos` · `textos-de-la-salida.ts`

| Valor | Base | Conservadora | Optimista |
|---|---|---|---|
| momento | antes de desembolsar | antes de desembolsar | antes de desembolsar |

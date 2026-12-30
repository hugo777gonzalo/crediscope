# La capacidad de pago sale del ingreso estimado

2026-12-30. **Definición del negocio. Sin construir:** producción sigue con `capacidad-v11`. Este documento manda sobre lo que
otros digan en contra (sección 5). No lleva datos de personas; los ejemplos son inventados.

## 1. La definición

1. **El ingreso lo pone el predictor de ingresos**, para toda persona.
2. **Ingreso neto disponible** = ingreso estimado − gasto financiero − gasto del hogar − otros gastos.
   - **Gasto financiero:** lo que ya paga en todo el sistema financiero.
   - **Gasto del hogar:** USD 250 al mes por defecto, hasta definir un modelo.
   - **Otros gastos:** las pensiones alimenticias (SUPA) llevadas a un valor mensual y los demás rubros que se vean en
     Proveedor_Info_1, en las fuentes que consultamos nosotros o en el buró.
3. **Capacidad de pago** (cuota nueva máxima) = ingreso neto disponible × un porcentaje según el riesgo: 60% Bajo, 50% Con
   observaciones, 40% Deteriorado (los de la plantilla Base).
4. **A más riesgo nunca se supone más ingreso.** El riesgo sólo baja el porcentaje.

## 2. Ejemplos

Con la definición tal como está escrita, en USD al mes:

| | A | B | C | D |
|---|---|---|---|---|
| Ingreso estimado | 1.000 | 600 | 1.500 | 700 |
| − Gasto financiero | 200 | 0 | 600 | 500 |
| − Gasto del hogar | 250 | 250 | 250 | 250 |
| − Pensiones y otros | 0 | 0 | 150 | 0 |
| **= Neto disponible** | **550** | **350** | **500** | **−50** |
| Cuota nueva, Bajo (60%) | 330 | 210 | 300 | 0 |
| Cuota nueva, Con observaciones (50%) | 275 | 175 | 250 | 0 |
| Cuota nueva, Deteriorado (40%) | 220 | 140 | 200 | 0 |

**Lo que muestra el ejemplo C.** Con riesgo Deteriorado, 200 más los 600 que ya paga son 800: el 53% de su ingreso. La regla de hoy
(las cuotas no pasan del 40% del ingreso) le daría 0 con el mismo ingreso. El porcentaje sobre el neto, solo, deja pasar más
cuota a quien ya debe mucho y tiene peor riesgo. Por eso la decisión 1 de la sección 4.

## 3. De dónde viene la confusión

- **2026-11-18, decisión C2** (`estandar-de-la-institucion.md`, 4.1): el negocio ya había definido el neto disponible casi igual.
- **2026-12-01** (`pendientes.md`, sobre el adicional del dependiente): «el ingreso sale del predictor».
- **2026-12-24, V5** (`plan-marco-v37.md`): se propuso esperar porque ninguna fuente trae el gasto del hogar, y la carga según el
  riesgo quedó sobre el ingreso neto aceptado. Un valor por defecto lo habría resuelto.
- **2026-12-25** (PR 289): el predictor se conectó sólo para informar. Los documentos lo dicen como diseño; no hay registro de que
  el negocio decidiera dejarlo fuera de la capacidad.
- **El error que lo destapó:** el ingreso deducido de lo que la persona paga al día se divide por la carga de su nivel de riesgo
  (`capacidad-vigente.ts`, `cargaMaximaDelMargen`), así que a peor riesgo se le deduce más ingreso. Con el ingreso del predictor
  esa deducción deja de sostener la capacidad.

## 4. Lo que hay que decidir

1. **¿Un segundo límite sobre el total de cuotas?** Recomendado: la cuota nueva es la menor entre el neto × el porcentaje y lo que
   falta para que todas las cuotas lleguen a ese porcentaje del ingreso estimado. En A quedan 330, 275 y 200; en C, 300, 150 y 0.
2. **Qué cifra del predictor:** el valor central, el límite bajo o el alto del rango. «Máximo ingreso estimado» se puede leer como
   el límite alto. Recomendado: el central, y medir el límite bajo cuando la confianza es Baja.
3. **Qué pasa cuando hay un sueldo del IESS u otro ingreso verificado,** y con lo que declara la persona.
4. **Qué recomendación sale** cuando alcanza sólo con el ingreso estimado, sin nada verificado. Ya decidido por el negocio:
   alcanzar justo sin ingreso verificado es Aprobado con Requisitos.
5. **Los otros gastos:** cuáles, cómo se llevan a un mes y cómo no se cuentan dos veces.
6. **El gasto del hogar:** si los USD 250 son por persona o por hogar, y si la institución los puede cambiar.

## 5. Lo que cambia de lo ya escrito

- `estandar-de-la-institucion.md`: «El predictor no entra en la capacidad sin buró». Se midió con el predictor anterior.
- `plan-marco-v37.md`, V5: la carga sobre el ingreso neto aceptado.
- `propuesta-predictor-de-ingresos-para-todos.md`, 13, y `funciones-y-base.md`: «No entra en la capacidad de pago». Describe lo que
  hay en producción, no lo que el negocio quiere.

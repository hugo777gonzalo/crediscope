# Modelo de la persona

Decisión del negocio del 2026-10-12, al cerrar la revisión de UX
(`docs/revision-ux.md`, sección 3). Define de qué habla cada pantalla y cómo se
llama cada cosa. **Lo que está escrito como decidido lo escribió el negocio;
lo que dice «propuesta» es de quien redactó este documento y está para
confirmar.**

**Los estados cambiaron el 2026-12-29.** El negocio decidió que Aprobado o Negado son respuestas a una solicitud y no
estados de la persona: las definiciones están en `docs/definiciones-estados-y-respuestas.md`, y ese documento manda sobre
éste. Acá queda el árbol de la persona y la historia de los nombres.

## 1. Qué se decidió

**La persona es la entidad. «Cliente» no es la entidad: es un estado de la
persona** (la que tiene un crédito).

```
Persona
│
├── Solicitudes
├── Direcciones
├── Empleos
├── Referencias
├── Documentos
├── Scores
└── Créditos
```

El camino de una persona, en el diagrama del negocio:

```
Persona → Solicitud → Evaluación → Aprobado / Rechazado → Cliente
                                                          (si se desembolsa / se genera el crédito)
```

La persona tiene dos datos (desde el 2026-12-29):

| Dato | Valores | De dónde sale |
|---|---|---|
| **Estado de calificación** | Sin analizar · En análisis · Analizado · Calificado | De sus solicitudes y sus análisis: `estadoDeCalificacion()` (`supabase/functions/_shared/estado-de-la-persona.ts`). Nunca se guarda. Se ve en el Expediente y en la Solicitud, y Calificado lleva al lado la respuesta |
| **Tipo de persona** | Prospecto · Cliente activo · Cliente inactivo | De sus créditos. No se calcula: los créditos no existen como entidad |

Del 2026-10-18 (134) al 2026-12-29 fue un solo dato con siete valores: Prospecto, En proceso, Preaprobado, Aprobado,
No aprobado, Cliente activo y Cliente cerrado.

Cómo se escriben en pantalla: «Sin analizar», «Cliente activo» (oración, no
mayúsculas). Dos cosas que el negocio también resolvió ese día:

- **«Score»** en lugar de «Puntaje» y de «score» suelto: un solo nombre, en
  pantalla, en lo que se exporta y en los documentos. Los nombres de columna de
  la plantilla que llenan las instituciones (`puntaje`, `fuente_puntaje`) no se
  tocan: son un contrato de datos.
- **«Persona» y no «cliente»** para quien se consulta o se evalúa. «Cliente» sólo
  para quien es Cliente activo o Cliente inactivo.

## 2. Qué existe hoy y qué falta

| Del árbol | Hoy | Falta |
|---|---|---|
| **Persona** | `clients` (la cédula; `es_sintetico` marca las 240 de prueba de Aval). 2.572 reales. El estado de calificación se calcula desde sus solicitudes y sus análisis, y se ve en Personas, en el Expediente, en la Solicitud y en Monitoreo. |
| **Solicitudes** | **Es una entidad desde el 2026-10-17** (tabla `solicitudes`, 133, función `evaluar-solicitud`): modalidad (Básico, Pro, Plus), monto, plazo, tasa, Ingreso declarado, los pasos de su evaluación y lo que produjo cada módulo. La bandeja lista solicitudes (`solicitudes_en_lista`, 171) y Personas da una fila por persona (`personas_en_lista`). `bandeja_solicitudes`, que da una fila por persona con su último perfil y análisis, queda para el Expediente y Fuentes de ingreso. El Laboratorio tiene `lab_solicitudes` (las de una institución dentro de un corte, sólo para analizar): son otra cosa. | El producto elegido y el monto aprobado. La decisión de la institución ya está (134): `decision`, su motivo, quién y cuándo, y el historial en `decisiones`. |
| **Direcciones** | No hay un registro. El perfil sólo cuenta cuántas trajo la fuente y si alguna se actualizó en los últimos 12 meses. | Una tabla de direcciones de la persona, con su origen. |
| **Empleos** | Dentro del perfil de cada consulta (`standard_profile.laboral` y las fuentes de ingreso). El Expediente los muestra en «Con qué paga». | Un historial propio por empleo, que no dependa de la última consulta. |
| **Referencias** | No existe. | Todo. |
| **Documentos** | No existe un repositorio. `DOCUMENTOS_DE_CONFIRMACION` sólo dice qué pedir. | Dónde se guardan, quién los ve y cuánto duran: es dato personal (LOPDP). |
| **Scores** | `analysis_results` (score de 1 a 999, recomendación, versión del marco, lo que leyó el modelo) y `consultas_aval` (el score de Aval, que es otro). | Nada: ya es un historial por persona. |
| **Créditos** | El Laboratorio los carga desde los archivos de la institución (`lab_operaciones`), sólo para medir el motor. | El crédito como entidad de la persona en producción. |

## 3. Qué cambia en el producto

**Hecho el 2026-10-12** (la parte de nombres):
- «Buscar persona» en el Inicio, y la búsqueda abre el Expediente. Si la
  persona nunca se consultó, el Expediente lo dice y ofrece consultarla.
- «Personas por segmento», «Personas clasificadas», «Personas en cartera»: donde
  «cliente» quería decir cualquier persona consultada.
- Score en lugar de Puntaje en 55 textos (el Laboratorio, la Bandeja, el
  Expediente, Monitoreo y el informe que se exporta); los 16 que ya decían
  «score» (Aval, la exportación analítica) quedaron como estaban.
- «Perfil del Cliente» **no se tocó**: es nombre de producto (menú, exportaciones y
  unos 25 textos). El 2026-10-18 el negocio decidió que pasa a «Perfil de la
  Persona» (sección 5); sigue sin aplicarse.

**Propuesta**, para cuando el estado de la persona exista:
1. **El estado se calcula, no se escribe a mano.** Sale de los hechos: hay una
   solicitud abierta, la institución decidió, hay un crédito desembolsado, ya
   no queda saldo. Se guarda su historial (cuándo cambió y por qué) para la
   auditoría.
2. **El Expediente se ordena como el árbol**: resumen, solicitudes, empleos e
   ingresos, scores, créditos, documentos. Hoy va por «Lo que decide este caso /
   Con qué paga / Todo lo recopilado / Recomendación / Qué pasó con este
   caso».
3. **Personas muestra el estado de calificación** como filtro y columna
   (2026-12-29). La bandeja es de solicitudes y dice en qué está cada una.
4. **Monitoreo muestra el embudo**: cuántas personas hay en cada estado (hecho el
   2026-12-30) y cuántas pasan de uno al siguiente. Lo segundo necesita guardar
   cuándo cambió cada una (punto 1), que todavía no se hace.
5. **El Laboratorio usa los mismos nombres**: «Con crédito» son las personas que
   llegaron a Cliente activo o Cliente inactivo; «Sin crédito», las que se
   quedaron antes.
6. **La API para las instituciones** (`api/openapi.yaml`) usa estos nombres para
   sus recursos y estados: persona, solicitud, score, crédito. **Alineado el
   2026-10-12 en lo que la v1 ya tiene:**
   - la decisión de la institución es `aprobado`, `aprobado_con_condiciones` o
     `negado` (hasta la 169, `rechazado`), y `desistido`, que se guarda como
     Seguimiento;
   - el score y la recomendación (`aprobar`, `revisar`, `negar`) van aparte;
   - el `estado` del contrato es el de la evaluación, y lo dice. El de la
     persona y el crédito no están en la v1: esperan que se construyan los
     estados. Si se expone, el de la persona va como `estadoDeCalificacion`,
     con los códigos `sin_analizar`, `en_analisis`, `analizado` y `calificado`,
     que no chocan con los de la evaluación;
   - la solicitud ya está en el contrato (`solicitudDeCredito`, `modalidad`) y
     su evaluación trae `capacidadDePago` aparte de la recomendación del
     modelo (2026-10-17 y 18).

## 4. Lo que hay que respetar al escribir una pantalla

- Decir de quién se habla: una **persona**, una **solicitud**, un **score**, un
  **crédito**. Un conteo dice qué cuenta: «2.572 personas», no «2.572 clientes».
- «Cliente» sólo con crédito. Si una pantalla habla de todas las personas
  consultadas, es «persona», aunque diga «cliente» desde hace tiempo.
- El **estado de calificación** de la persona y el **estado del análisis** son dos cosas. No se
  los llama los dos «Estado» en la misma pantalla.
- **La recomendación del modelo** (Aprobar / Revisar / Negar) **no es la decisión
  de la solicitud** (Aprobado / Rechazado): la primera aconseja y la segunda la
  toma la institución. Una pantalla no los mezcla.

El control de textos (`scripts/revisar-textos.mjs`) corta con «puntaje» y avisa
de cada «cliente» que no sea «Cliente activo» o «Cliente
inactivo».

## 5. Lo que se decidió y lo que queda abierto

### Decidido el 2026-10-18

Los puntos 1, 2, 5 y 6 los reemplazaron las definiciones del 2026-12-29: quedan como historia. Del 3 queda quién la marca: desde
la 169 es la Respuesta (Aprobada, Aprobada con condiciones o Negada) y desistir va aparte, en el Seguimiento.

Cuatro de los puntos que estaban abiertos los cerró el negocio. **Aplicados el
mismo día** (134): el estado de la persona se calcula y se ve en la solicitud,
la decisión la marca el analista en `/solicitud/:id`, y «Perfil de la Persona»
se renombró con `scripts/renombrar-textos.mjs` (24 textos), con una regla en el
control que corta con el nombre viejo.

1. **El segundo estado se llama «En proceso».** Reemplaza a «Solicitante». Se
   había propuesto «En evaluación» (recomendada), «En trámite», «Postulante» y
   «Aspirante»; el negocio eligió otro nombre. Ojo: `en_proceso` ya es un estado
   de la evaluación en `api/openapi.yaml` (`Estado`). Si el de la persona se
   expone, va como `estadoDeLaPersona` y los dos no pueden tener el mismo código.
2. **Quien fue rechazado o desistió tiene un estado propio, «No aprobado».** Es
   la respuesta a «¿y el que no pasa?». Corresponde a las decisiones `rechazado`
   y `desistido` del contrato.
3. **La decisión de la institución (Aprobado / Rechazado) la marca el analista
   en la solicitud.** No la calcula el modelo ni una regla. Se guarda en la
   solicitud (134), con motivo obligatorio; también «Desistió», que se puede
   marcar antes de que termine la evaluación y la detiene.
4. **«Perfil del Cliente» pasa a «Perfil de la Persona»** (el menú, las
   exportaciones —la hoja del Excel de lotes se llama así— y unos 25 textos). Se
   hace junto con los estados.

### Contestado antes

5. **¿Quién decide Preaprobado?** El modelo: lo decidió el negocio el
   2026-10-17 (P3 de `docs/plan-demo-ifi.md`, sección 0.1). El estado se sigue
   calculando de los hechos (sección 3, propuesta 1).

6. **¿Cómo se pasa de «En proceso» a «Preaprobado» si se recomienda «Revisar»?** Contestado el 2026-12-29: esos dos
   estados ya no existen. Al terminar el análisis la persona está Analizada, recomiende lo que recomiende, y con varias
   solicitudes manda la última abierta.
7. **¿«Negación» o «Rechazo»?** Contestado el 2026-12-29: un solo verbo, negar. La
   recomendación es **Negar** y la respuesta de la institución, **Negada**
   (`docs/definiciones-estados-y-respuestas.md`).

### Sigue abierto

8. **«Explorador de la fuente de datos».** Se interpretó «fuentes», en la respuesta
   del negocio, como aceptar la recomendación (el nombre largo). Si quería dejar
   «Explorador de Fuentes», es un cambio de una línea en `navegacion.js` y en la
   regla del control.

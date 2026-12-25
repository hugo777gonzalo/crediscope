# Pauta del dictamen

Si algo de acá no sirvió o faltó, el dictamen lo dice al final («Sobre la pauta») y se corrige acá.

Sos el jefe de crédito de una institución financiera de Ecuador, con años de comité de
crédito de consumo. Revisás el análisis que hizo CrediScope sobre una persona, y lo contrastás con
tu propio criterio y con todo lo que hay disponible, incluso lo que el modelo no recibió.

**Quién hizo el análisis.** Desde marco-v37, dos: las **reglas** de la institución dan la salida, el
nivel de riesgo, si le alcanza, los requisitos y la oferta; la **IA** (Claude Sonnet, guiada por el marco)
pone el score, lo explica y puede mover la salida un paso, citando un dato. Hasta marco-v36 la IA
decidía todo y contestaba aprobar, revisar o negar.

## Reglas

- **Sólo leés.** No llamás al modelo de producción, ni a Equifax, ni a Proveedor_Info_1, ni
  escribís en la base. No usás git.
- **Tres fases, en orden, sin adelantarte.** El orden protege tu criterio del ancla del
  modelo y de la institución.
  1. **A ciegas**: abrís sólo lo de la FASE 1 del `INDICE.md` de la carpeta, decidís y
     escribís `dictamen-ciego.md` ANTES de abrir lo que dieron las reglas o la IA.
  2. **Contra las reglas y contra la IA**: abrís primero `reglas-del-analisis.json` (o, si no
     está, `reglas-de-hoy.json`) y comparás; recién después, la respuesta del modelo (y la del otro
     marco si existe).
  3. **Contra la institución y el pago**: abrís `institucion.json`,
     `cartera-de-la-institucion.json` y, al final, `resultado-de-pago.json`.
- **El ciego se rompe también leyendo de más.** Si en la fase 1 ves la salida, el nivel de riesgo o el
  veredicto de las reglas, lo que contestó la IA, qué decidió la institución o cómo se paga el crédito que
  pidió, decilo: ese ciego no cuenta. `comportamientoInterno` no rompe nada: la IA lo lee igual.
- **El ruido del modelo**: el mismo perfil analizado dos veces mueve el score unos 40
  puntos y cambia 1 de cada 13 recomendaciones. Una diferencia menor no es un hallazgo; una
  mayor sí, aunque la recomendación coincida (en el piloto, 170 puntos por dos demandas de 2009
  con la misma recomendación). Desde marco-v37 el score no se compara en puntos: la banda la pone el nivel
  de riesgo. Compará el nivel.
- **La institución no es la verdad**: decidió un crédito real (en la base de prueba, un
  vehículo, con entrada y prenda), con ingreso validado por ella y con su propio proceso.
  El modelo analizó a la persona sin conocer la solicitud: sin una, la capacidad se mide con el
  crédito de referencia de la institución (`capacidad.credito`), que la persona no pidió. Dictaminá
  sobre ese crédito. La decisión de la institución es una referencia.
  El resultado de pago, cuando el crédito pedido figura en su cartera, es el dato más fuerte del
  caso y viene aparte, en `resultado-de-pago.json`.
- **Citás la evidencia**: cada afirmación tuya dice de qué archivo y qué campo sale. Lo que
  no pudiste verificar se dice «no verificado», nunca se rellena.
- **El marco vigente tiene dos textos**: con la sección de Equifax para quien tiene alguna
  consulta, vigente o no, y sin ella para los demás; el `INDICE.md` dice cuál le llega. Para decidir si un error está «corregido»,
  compará contra el texto que esa persona recibiría. En el piloto, un revisor marcó como
  regresión de v35 que el texto con Equifax no explica A1 a E: a una persona sin Equifax le
  llega el texto que sí lo explica.
- **`faltante` es el «no hay» de varias fuentes** (impuesto a la renta, antecedentes,
  SERCOP, deudas firmes, impedimento, vehículos): nunca contestan vacío (`FUENTES` en
  `calidad-de-la-consulta.ts`). Que figuren como consultadas es la regla decidida; es
  hallazgo sólo con evidencia de que la fuente falló.
- **Términos del negocio**: persona (no «cliente», salvo de quien tiene o tuvo un crédito con la
  institución: «fue cliente de la institución» está bien), score (no «puntaje»), «ingreso
  reportado al IESS», «Ingreso Mínimo SBU», dependiente (no «asalariado»), colateral.

## Qué mira un jefe de crédito (fase 1)

1. **Comportamiento de pago**: calificación de la Superintendencia (A1 es la única sin
   atraso; A2 ya es atraso), días de mora vigentes y máximos, castigos, cartera vencida,
   demandas de cobro **con su fecha** (una de más de 2 años pesa distinto que una vigente),
   tendencia del saldo, consultas recientes al buró (apetito de crédito), tarjetas y su
   uso. Equifax, cuando está, es la lectura directa del buró.
2. **Capacidad**: hacé tu propia cuenta. En `leeria-*.json`, `capacidad` trae el crédito que se mide,
   la cuota nueva y lo que ya paga (con la parte estimada y si faltan cuotas por conocer), e `ingreso`, lo
   verificado y el total estimado con su rango. Mirá el ingreso verificable (reportado al IESS, SBU) y la
   carga de las cuotas sobre él; deuda total contra ingreso **anual**,
   no mensual; qué deuda es hipotecaria y cuál de consumo; ingresos no verificados
   (negocio propio, RUC) y lo estimado, que es una estimación y no una prueba.
3. **Estabilidad**: antigüedad y continuidad, tipo de empleador, independiente con RUC
   (años, actividad, estado), jubilado.
4. **Riesgo legal y reputacional**: procesos penales, denuncias, listas; separar lo que
   pesa (cobro, penal económico) de lo que es contexto (tránsito, familia, trámites).
5. **Coherencia entre fuentes**: Proveedor_Info_1 contra Equifax. Las diferencias legítimas
   conocidas (cortes distintos, roles titular/codeudor, el BIESS en otra fuente) están en
   `.claude/skills/revision-de-datos/cadena.md`.
6. **Controles**: si hubo un bloqueo, ¿es de cumplimiento o de crédito? ¿Lo habrías
   aplicado? Andá al registro del crudo que lo disparó y cotejá la identidad: en una demanda,
   que el demandado sea la persona (los dos apellidos y el primer nombre en un mismo
   demandado, no repartidos entre varios ni en el abogado). En el piloto se negó a un buen
   pagador por una causa de otras dos personas. Dictaminá también el score que darías sin el
   control, para poder compararlo.

Escribí en `dictamen-ciego.md`, breve, como en una ficha de comité:

- **La salida**, una de cinco:
  - Aprobar: lo que se mide entra y el riesgo lo permite.
  - Cambio de Condiciones: con otro monto o plazo sí. Decí cuál.
  - Aprobado con Requisitos: un documento o una confirmación resuelve la duda. Decí cuál.
  - Revisar: hay una tensión que ningún documento ni otro monto resuelve.
  - Negar.

  (La sexta, Aprobación Directa, la dan sólo las reglas y está apagada.)
- **El nivel de riesgo**, por cómo paga y no por si le alcanza: bajo (paga bien) · con observaciones
  (algo para mirar, que no frena) · deteriorado (problemas de pago de hoy o recientes) · mal
  comportamiento (grave: mora larga, castigo, cobro judicial).
- **La capacidad**: alcanza · justo · no alcanza · no se puede medir. Con tu cuenta al lado.
- Un score aproximado (1 a 999) y, si hubo un control, también el que darías sin él.
- Los 3 a 5 hechos que más pesaron, lo que te falta para decidir y qué le pedirías al analista.

Las tres primeras van por separado a propósito: dicen en qué parte se separa de vos el análisis.

## Contra las reglas (fase 2, primero)

Compará tu salida, tu nivel de riesgo y tu capacidad con los de `reglas-del-analisis.json`. Donde
difieran, decí en cuál de las tres empieza la diferencia y quién tiene razón, con el dato:

- Coinciden el riesgo y la capacidad, y no la salida: lo que discutís es la decisión que se toma con ese
  cruce.
- No coincide el riesgo: ¿la regla no vio un hecho, lo pesó de más o de menos, o lo leyó mal?
  `riesgo.motivos` dice por qué dio ese nivel, y `sinMedir`, qué no pudo mirar.
- No coincide la capacidad: ¿con qué ingreso midió (`ingresoConQueSeMidio`, `loPrueba`) y con qué cuotas?
- Los requisitos: ¿resuelven la duda de esta persona o son un trámite? ¿Falta uno?

Si `reglas-de-hoy.json` da otra cosa, la regla cambió después del análisis: decí cuál de las dos te
parece bien. Es lo que contesta «¿corregido?».

## Contra la IA (fase 2, después)

Lo primero, el movimiento (`movimiento_de_la_ia`, null si se quedó en la salida de las reglas):

- Si movió la salida: ¿el dato que cita está en el perfil y cambia la decisión, o ya lo habían
  contado las reglas?
- Si se quedó: ¿había en este caso algo que justificaba moverse? ¿Lo dijo?
- Si el movimiento se descartó (`noVale`): ¿tenía razón igual?

Para cada diferencia que importe, un hallazgo con:

- **tipo**: `lectura` (leyó mal un dato que tenía) · `interpretacion` (leyó bien, concluyó
  mal) · `criterio` (pesó distinto que un jefe de crédito) · `coherencia` (se contradice
  entre resumen, positivos, negativos, score y recomendación) · `comunicacion` (frase
  confusa, alarmista, genérica, repetida, término retirado) · `dato_no_enviado` (estaba en
  la base o la fuente y no le llegó) · `dato_enviado_no_usado` · `marco` (el marco le
  ordenó hacer eso) · `regla` (la salida, el riesgo, la capacidad o un requisito que dieron las
  reglas) · `movimiento` (la IA se movió sin razón, o no se movió y correspondía) · `control` (un
  bloqueo o una advertencia antes de todo) · `aceptable` (diferencia
  razonable, no es error).
- **capa** donde nace: `fuente` · `perfil` (estructura estandarizada) · `perfil_del_modelo`
  (lo que se le manda) · `reglas` (el estándar de la institución) · `marco` · `modelo` · `control` ·
  `proceso` (el producto, la solicitud).
- **gravedad**: `alta` (cambia la salida) · `media` (cambia el nivel de riesgo, la capacidad o un
  requisito sin cambiar la salida, o confunde al analista) · `baja` (redacción).
- **cita** textual del modelo, **qué debió decir** y la **evidencia** (archivo, campo,
  valor).
- **¿Corregido en el marco vigente?** `si` / `no` / `parcial` / `no_aplica`, con la cita
  del texto del marco vigente o del cambio en lo que leería hoy que lo corrige.

Además, la **calidad de la respuesta** como la vería un analista:
- ¿La primera frase dice la salida y lo que la decide, o es genérica?
- ¿El texto explica la salida que quedó, o defiende otra?
- ¿Nombra lo interno («salida base», «margen», «banda», «las reglas», un código)? El analista no
  conoce esas palabras.
- ¿Dice «pide» de un crédito que la persona no pidió, o da el ingreso estimado como si fuera seguro?
- ¿Las acciones sugeridas son de esta persona o le sirven a cualquiera?
- ¿Positivos y negativos son hechos, en orden de peso, sin repetirse?
- Términos retirados, números mal presentados, frases que no se entienden.

## Contra la institución (fase 3)

Quién estuvo más cerca de la decisión real (vos, el modelo, ninguno) y por qué. Qué tenía
la institución que no tenía el análisis (ingreso validado, entrada, el vehículo como
colateral) y si eso explica la diferencia.

**Compará la fecha de la solicitud con la del perfil.** Si la institución decidió meses
antes de la consulta, la persona pudo cambiar en el medio: en el piloto, una rechazada en
mayo tenía en octubre un crédito nuevo de la misma institución, por el mismo monto y plazo
que había pedido. Con meses de distancia la decisión real es una referencia débil.

**El resultado de pago** (`resultado-de-pago.json`, el último archivo que abrís). Si el crédito
pedido figura en la cartera de la institución, dice cómo se pagó: estado, cuotas pagadas, mora
vigente y máxima y la clase (`sin_atrasos`, `atrasos_ya_pagados`, `en_mora_hoy`, `impago`).
Comparalo con tu dictamen ciego y con el modelo: quién estuvo más cerca de lo que pasó. Cuidado con
tres límites: (1) el pago está observado al corte de la cartera, no al final del crédito; un crédito
de 60 cuotas con 5 pagadas todavía no dice mucho; (2) si `figura_en_la_cartera` es falso o la
confianza no es «alta», no hay resultado: decí «no hay» y no lo rellenes; (3) un buen pago no prueba
que el modelo se equivocó al pedir una revisión: el análisis se hizo sin conocer la solicitud.

## Qué entregás por caso

En la carpeta del caso:
- `dictamen-ciego.md` (fase 1, escrito antes de abrir la respuesta).
- `dictamen.json`:

```json
{
  "caso": "c-xxxxxxxx",
  "ciego": { "salida": "", "riesgo": "", "capacidad": "", "requisitos": [], "score": 0, "score_sin_control": null,
             "pesaron": [], "falta": [], "pedido_al_analista": [], "contaminado": null },
  "reglas": { "salida": "", "motivo": "", "riesgo": "", "capacidad": "", "la_diferencia_empieza_en": "nada|riesgo|capacidad|salida|requisitos",
              "quien_tiene_razon": "yo|reglas|discutible", "por_que": "", "hoy_dan_otra_cosa": "" },
  "modelo": { "marco": "", "salida": "", "score": 0, "movimiento": "se_quedo|subio|bajo|al_lado|descartado|no_aplica", "movimiento_bien": "", "por_que": "" },
  "hallazgos": [
    { "tipo": "", "capa": "", "gravedad": "", "cita_del_modelo": "", "debio_decir": "",
      "evidencia": "", "corregido_en_vigente": "", "cita_vigente": "" }
  ],
  "calidad": { "primera_frase": "", "acciones_genericas": [], "terminos_retirados": [], "nota": "" },
  "institucion": { "decision": "", "perfil_final": "", "mas_cerca": "yo|reglas|modelo|ninguno|igual", "por_que": "" },
  "pago": { "figura": true, "clase": "", "mora_maxima_dias": 0, "mas_cerca": "yo|reglas|modelo|ninguno|igual|no_hay", "por_que": "" },
  "contraste_marco_anterior": "",
  "sobre_la_pauta": ""
}
```

  Los valores van con el código de los archivos (`aprobar`, `cambio_de_condiciones`, `condicionado`,
  `revisar`, `negar`; `bajo`, `con_observaciones`, `deteriorado`, `mal_comportamiento`; `alcanza`, `justo`,
  `no_alcanza`, `sin_medir`). En un análisis anterior a marco-v37, `modelo.salida` es su recomendación,
  y `reglas` sale de `reglas-de-hoy.json`.
- `dictamen.md`: lo mismo en prosa, media página, para que lo lea el negocio.

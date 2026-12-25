# Bitácora de la revisión del análisis

Una línea por corrida: qué se revisó, qué se encontró, la página con sus propuestas y qué cambió
de la habilidad. Casos sólo como `c-xxxxxxxx`. La más nueva va arriba.

- **2026-12-25, la habilidad al día con marco-v37** (no es una corrida).
  - **Lo que estaba roto**: desde el PR 284 las carpetas se arman con el mensaje de marco-v37, que trae la
    salida, el riesgo y la capacidad de las reglas. Iban en la fase 1, y la guarda no los veía: la próxima
    corrida no habría sido a ciegas. La del 24/12 sí lo fue: se armó con marco-v36.
  - **Corregido**: las reglas van aparte, en la fase 2; el crudo va sin la cartera de la institución y el
    índice ya no dice si el crédito figura en ella; la pauta pide la salida, el riesgo y la capacidad por
    separado, y suma las reglas como capa.
  - **Probado sin modelo**: las 60 respuestas de la muestra del 24/12 y un análisis de producción, 16
    carpetas. En 6 de las 16 las reglas de hoy dan otra cosa que las del día del análisis (en 2 cambia la
    salida); no se siguió caso por caso qué cambió en el medio. **No se probó el dictamen**: ningún agente leyó todavía una carpeta nueva.

- **2026-12-24, sólo fase 1, 15 casos de la muestra de marco-v37** (por evento: paso 6 del plan). Resultado en `docs/plan-marco-v37.md`, sin página de
  propuestas. De la habilidad: el `INDICE.md` dice en la fase 1 que el crédito pedido figura en la cartera, y el crudo muestra cómo se paga (4 casos
  contaminados en parte); la pauta pide tres recomendaciones y el producto da cinco. Las dos cosas, corregidas el 2026-12-25. Un hallazgo falso: la deuda con la
  institución «sin sumar» ya estaba en la de bancos.

- **2026-11-06**, el piloto, a mano y antes de los guiones de medición
  (`research/revision-del-analisis/piloto-2026-11-06/`).
  - **Qué se revisó.** 12 análisis de la base de prueba de AWS, la que trae la decisión real de
    la institución: marco-v30 del lote del 31/10, y dos con v28 también. 3 agentes Opus, 4 casos
    cada uno, con la pauta de `dictamen.md`. Además, 247 análisis del lote medidos sin modelo.
  - **81 hallazgos**: 14 altos, 38 medios y 29 bajos.
    - **El 64% nace en los datos**: 26 en lo que se le manda al modelo, 18 en el perfil y 8 en la
      fuente. Los otros: 17 en el modelo, 6 en el marco y 6 en el proceso o un control.
    - **El 70% no lo corrige marco-v35**: 57 no, 16 a medias, 7 sí y 1 no aplica. Se juzgó
      leyendo el texto de v35 y lo que leería con el mismo perfil, sin correr el modelo.
    - El jefe de crédito coincidió con el modelo en 5 de 12 recomendaciones. De las 4
      aprobaciones del modelo habría negado 3, las mismas 3 que rechazó la institución.
  - **3 ciegos contaminados** (`c-3cec8b5f`, `c-40d771e1`, `c-e464c766`): `capacidad.json`, de la
    fase 1, traía el score del modelo y la decisión de la institución. `armar-carpetas.mjs` ya no
    los pone.
  - **Lo que resultó falso**, verificado contra el código:
    - la «regresión» de v35: a quien no tiene Equifax vigente le llega el texto sin esa sección,
      que sí explica A1 a E;
    - el «faltante» como falla: es el «no hay» de varias fuentes;
    - el medidor de homónimos daba por coincidente a una persona porque su primer nombre estaba
      en el abogado defensor. Se ajustó a un mismo demandado, y quedaron 8 de 33 bloqueados por
      la demanda de otra persona.
  - **Correcciones a la pauta**:
    - comparar la fecha de la solicitud con la del perfil;
    - contra qué texto del marco se juzga «corregido»;
    - qué quiere decir `faltante`;
    - en un caso negado por un control, cotejar la identidad en el registro del crudo que lo
      disparó y dictaminar también sin el control (`c-14f9ee80`);
    - una diferencia de score mayor que el ruido es hallazgo aunque la recomendación coincida
      (`c-5dfb1e00`, 170 puntos).
  - **10 propuestas** (p1 a p10) en https://claude.ai/artifact/7EsSQjxfejmkW2zNCNhsuS. El
    2026-11-08 el negocio aprobó las 10, sin comentarios. La p4 (Equifax que no llega) no tenía
    una opción recomendada: «aprobar» no dice cuál, y la habilidad ahora pide preguntarlo.
  - **Pregunta abierta para el negocio**: cómo valida la institución el «ingreso validado del
    titular». En 42 de 233 es igual (±5%) al ingreso que estima Equifax.
  - Las mediciones del lote, hechas a mano en `guiones-del-piloto/`, pasaron a `medir-lote.mjs` y
    `elegir-casos.mjs`.

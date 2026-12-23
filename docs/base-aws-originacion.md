# La base de originación en AWS (NOVABI)

Mapa de lo que se encontró el 2026-10-20 al leer la base Postgres de producción de
originación (el sistema donde un requerimiento de crédito lleva sus personas, ingresos,
consultas a Equifax y respuestas). **Es una base de Novacredit distinta de las de
CrediScope**: no está en `clientes/directorio.json` y ninguna función ni migración la toca.
Se la leyó con consultas de solo lectura; no se escribió nada. Los conteos son de esa fecha:
volver a medir antes de apoyarse en uno.

No se anotan acá el servidor, las credenciales ni datos de personas. Las extracciones que
salieron de esta base traen identificación y montos reales y viven en `research/ingresos-aws/`
(fuera de git).

## 1. Cómo se entra

- Las credenciales van en `clientes/aws-ingresos.env` (`PGHOST`, `PGPORT`, `PGDATABASE`,
  `PGUSER`, `PGPASSWORD`, `PGSSLMODE`). Está ignorado por git (`clientes/*.env`). Nunca se
  imprime ni se pega en el chat.
- **No se confirmó que el usuario sea de solo lectura.** Por eso toda consulta abre
  `begin read only` y fija `statement_timeout`.
- El cliente de DBeaver de la Microsoft Store guarda su espacio de trabajo en
  `AppData\Local\Packages\DBeaverCorp...\LocalCache\Roaming\DBeaverData\workspace6`, no en
  `AppData\Roaming`. Ahí está `credentials-config.json` (cifrado con la llave fija de DBeaver).
- Los scripts de lectura están en `research/ingresos-aws/scripts/` (fuera de git; ver su
  `LEEME.md`). El esquema es `public`.
- Postgres devuelve `numeric` y `bigint` como texto y `integer` como número: un `Map` por id
  mezcla las dos formas (ver `docs/lecciones.md`, Guiones).

## 2. Cómo se relacionan las tablas

```
requerimiento (id_requerimiento, numero, fecha_creacion, id_agencia, id_historico_respuesta_comercial)
 ├─ persona_requerimiento (id_persona_requerimiento, id_persona, id_tipo_deudor, forma_parte_analisis)
 │    ├─ persona (identificacion)            tipo_deudor: 1 titular, 2 cónyuge, 3 garante, 4 codeudor, 5 y 6 cónyuge de garante y de codeudor
 │    ├─ flujo_efectivo                      un ingreso por fila (principal o secundaria)
 │    │    └─ ingreso_independiente          los movimientos de cada ingreso (cuenta principal, secundaria, declaración de IVA)
 │    ├─ trabajos_persona_requerimiento      historial mensual de salarios del IESS (unos 43,5 millones de filas)
 │    └─ persona_requerimiento_consulta ── consulta_equifax ── resultado_segmentacion (IncomePredictor, scores)
 ├─ historico_respuesta_comercial ── respuesta_comercial     respuesta y perfil_final vigentes
 └─ agencia ── concesionario, canton ── provincia
persona ── persona_natural (fecha_nacimiento, género), persona_direccion ── direccion ── lugar (cantón, provincia)
consulta_equifax ── analisis_credito_sector_financiero, detalle_deuda_actual_reportada_* (rfrsbs, sicomsbs, sbssbs_educativo)
```

## 3. Lo que hay que saber antes de usarla

1. **El ingreso de un requerimiento se suma por actividad.** En `flujo_efectivo`, `ingreso` es
   el ingreso de una actividad (`id_tipo_actividad_economica`: 1 principal, 2 secundaria). Para un
   dependiente o público es el ingreso del IESS recuperado de Proveedor_Info_1 (observación «RECUPERADO
   PROVEEDOR_INFO_1»). El total de una persona es la suma de sus filas activas (`estado`) con monto mayor a
   cero. Los montos tienen 3 decimales y la pantalla del analista los redondea a 2. Se comprobó
   contra tres capturas de pantalla de un requerimiento: coinciden la actividad principal, la
   secundaria y el total. **Cómo se arma el de un independiente está en el punto 9.**
2. **La respuesta comercial vigente está en el histórico, no en `requerimiento`.**
   `requerimiento.id_respuesta_comercial` es un campo viejo: solo trae respuesta hasta diciembre
   de 2021 y esos requerimientos casi no tienen flujo de efectivo. Desde 2022 la respuesta y el
   `perfil_final` están en `historico_respuesta_comercial`, al que apunta
   `requerimiento.id_historico_respuesta_comercial` (es el último registro en 123.707 de
   123.708 casos). `respuesta_modelo` es la del modelo y casi nunca coincide con la comercial.
   El 65% de los requerimientos desde 2022 no tiene histórico: nunca tuvo respuesta.
3. **Criterio del negocio para tomar un dato como confiable:** OK FACTURAR y OK FACTURAR
   CONDICIONADO; APROBADO es opcional y menos confiable (puede que no se haya recogido todo el
   ingreso). Las variantes OK FACTURAR SD y SD CONDICIONADO están inactivas en el catálogo y sus
   titulares tienen ingreso con menos frecuencia (37% sin ingreso validado contra 6% en OK FACTURAR);
   **«SD» es «sin documentos»** (el negocio, 2026-10-22): el analista decide no pedirle al cliente respaldo de ingresos, patrimonio ni estabilidad.
4. **El `IncomePredictor` de Equifax es `resultado_segmentacion.income_predicator`.** Coincide con
   el campo `IncomePredictor` de la respuesta cruda (`consulta_equifax.response_json` desde 2025,
   `response` en XML antes) en 10.000 de 10.000 consultas muestreadas de 2021 a 2026.
   **`indicador_covid.income_predictor` es otro estimador** (escenarios 1 a 6): coincide solo en
   el 76% y suele ser menor (mediana 0,79). Mezclarlos fue la primera pista equivocada.
5. **La unidad del predictor es mensual en USD, pero su comportamiento cambió cinco veces en
   2026.** Mirar el máximo por año lo escondió (una primera versión de este documento decía «20.000
   en todos los años», lo cual era falso). Por fecha de consulta (valor guardado, que es idéntico al
   crudo desde 2025-10-01 en el 100% de las semanas):

   | Tramo | Qué se ve |
   |---|---|
   | Hasta 2026-01-13 | Valores continuos, tope 20.000 (el 2,2% de las consultas), mediana 1.362 |
   | 2026-01-14 y 15 | Solo ceros (902 consultas) |
   | 2026-01-16 a 2026-03-01 | Valores discretos (599 ×1.936, 437 ×1.054, ceros 362), mediana 951 |
   | 2026-03-02 a 2026-04-12 | Tope 10.000; repetidos 1.051, 2.051, 1.501, 701, 2.551; mediana 1.188 |
   | Desde 2026-04-14 | Vuelven valores sobre 10.000 (máximo 15.275, 1.413 consultas); repetidos 490 y 698; mediana 1.369 |

   Según el negocio, desde abril aplica una «corrección» al predictor (tabla de factores por tramos
   del «Ingreso V3»; por ejemplo 10.000 pasa a 15.276). **No se confirmó dónde queda guardado el
   número corregido:** como lo guardado coincide con el crudo, la corrección no está aplicada en
   `resultado_segmentacion` sobre el crudo. Contra el salario del IESS (115.212 consultas con aporte
   en los 3 meses previos, todos los tramos juntos): razón mediana 1,52 y correlación de logaritmos
   0,31. Sobreestima a quien gana menos de 470 (razón 3,37) y subestima a quien gana más de 5.000
   (0,58). **Esos números mezclan regímenes distintos del predictor.**
6. **Cobertura** (de 389.012 consultas con predictor, 278.504 personas, 2021-03 a 2026-10):
   96% se enlaza con un requerimiento; respuesta comercial 39%; `perfil_final` 34%; ingreso validado
   48%; IESS 34%; cantón de domicilio 53%; crédito mayor aprobado 86%.
7. **Geografía**: la agencia del requerimiento trae cantón y provincia (93% de las consultas); la
   persona tiene como máximo un domicilio y un trabajo (`persona_direccion`, tipos 1 y 2), con
   cantón en el 53% y el 81% de las consultas.
8. **Lotes masivos**: `persona_masivo.ingresos_verificados` casi no tiene datos (1.005 de 38.354);
   el ingreso verificado está en `reporte_calificacion_masivo` (13.408 de 13.440). El predictor del
   reporte coincide con el de Equifax en el 98%. Qué significa «verificado» ahí no está confirmado.
9. **Cómo se arma el ingreso «validado» de un independiente** (`ingreso_independiente`, 5 tipos de
   movimiento; medido sobre los flujos activos de independientes):
   - **El 83,5% es solo «INGRESO DECLARADO»** (tipo 4, 122.333 movimientos activos): lo que dijo la
     persona, sin documento. El 15,1% se apoya solo en movimientos bancarios, el 1,1% solo en
     declaración de IVA y el 0,3% mezcla. **«Validado» no significa verificado en la mayoría.**
   - **El monto declarado es redondo a mano:** el 79,7% de esos flujos es múltiplo exacto de 100 y
     el 37,9% de 1.000 (contra 6,3% y 1,4% en los de movimientos bancarios y 2,5% y 0,6% en los
     públicos). 54.437 flujos de independientes llevan la observación «INGRESADO POR INTEGRACIÓN CON
     CONCESIONARIOS».
   - **Un movimiento bancario o de IVA es una fracción de las ventas, no el depósito:** el monto es
     el promedio mensual de ventas o depósitos de `detalle_ingreso_independiente` (mediana de 3
     meses, de 1 a 12) **multiplicado por la rentabilidad de la macroactividad**
     (`macroactividad.rentabilidad`: comercio y servicios generales 0,30; fabricación, agricultura,
     construcción, transporte y telecomunicaciones 0,40; servicios profesionales 0,70; arriendos
     1,00). La razón mediana contra el promedio mensual de ventas es 0,30 en banco y IVA. La
     declaración de IVA semestral queda en 0,067.
   - **Hay ingresos que son el propio predictor.** Las observaciones «PREDICTOR», «PREDICTOR DE
     INGRESOS» y «AJUSTE PREDICTOR» están en unos 6.400 flujos activos. En los de independientes
     (3.766 «predictor» y 426 «ajuste») el ingreso es el predictor ±1 USD en el 41% y el 52%, y
     dentro de 5% en el 49% y el 54%. En los dependientes el analista lo bajó: razón mediana de
     0,50 y 0,35. **Estos flujos no sirven como verdad para entrenar un predictor de ingresos.**
10. **El ingreso validado de un dependiente con fuente IESS es el 90% del `promedio` de Proveedor_Info_1**
    (`trabajos_persona_requerimiento.promedio`): coincide con razón 0,900 en el 75,8% de los 50.472
    casos (72,9% de los dependientes y públicos con historial). **No** es el salario del último mes
    (coincide ±2% en el 1,8%), ni el promedio de 6 meses (2,4%) ni el de 12 (3,1%): cómo arma
    Proveedor_Info_1 ese `promedio` no está confirmado. Por eso, contra el último mes del IESS, la razón mediana
    es 0,90. Solo el 66% de los dependientes tiene historial. El IESS llega con 1 a 2 meses de retraso
    (mediana 2): el mes del requerimiento existe en 20 de 52.475 casos, así que «el IESS del mismo
    mes» casi nunca se puede medir. Un mes del historial coincide con el ingreso en solo el 1,3%.
11. **El crédito de un requerimiento** está en `requerimiento.id_simulador` → `simulador` →
    `datos_operacion` (`valor_financiar`, `plazo_operacion`, `cuota_pagar`, `tasa_credito`,
    `entrada_real`) y `datos_concesionario_vehiculo` (`precio_vehiculo`, `anio_vehiculo`, tipo).
    **El `monto`, el `plazo` y la `capacidad_pago` de `resultado_segmentacion` no son los de la
    solicitud**: `monto` coincide con `valor_financiar` en 1 de 41.949 casos (es una simulación de
    referencia). No hay un campo de «facturado» ni de «desembolsado»: lo más cercano es
    `estado_requerimiento` (de los 44.582 OK FACTURAR y OK FACTURAR CONDICIONADO, FINALIZADO 35.597,
    CADUCADO 8.598, VIGENTE 375, NEGADO - ASESOR 12). Que FINALIZADO signifique facturado **no está
    confirmado**. Con ese universo, la cuota sobre el ingreso del hogar tiene mediana 0,16 y percentil
    90 de 0,34; sobre el del titular, 0,44 con ingreso hasta 1.000, 0,28 de 1.000 a 2.000 y 0,14 desde 2.000.
12. **El ingreso se calcula después de la consulta a Equifax y se edita después** (solo desde
    2026-03-08: antes no hay auditoría ni fecha de creación del flujo; `ingreso_independiente` no
    tiene ninguna fecha ni auditoría, y `flujo_efectivo_aud` es de Envers con la fecha en `revinfo`).
    Con los requerimientos desde esa fecha: la consulta a Equifax ocurre en el mismo momento de la
    creación (mediana 0 días); el flujo se crea después de la consulta en el 98% al 100% de los
    casos (mediana de 0 a 50 minutos, percentil 90 de 1 a 6 días) y se edita después en el 99%. El
    64% al 78% de los flujos tiene más de una versión y **el monto cambia entre la primera y la
    última versión en el 25% de los OK FACTURAR, el 32% de los OK FACTURAR CONDICIONADO, el 28% de
    los APROBADO y el 34% de los RECHAZADO**; en estos últimos la razón mediana última sobre primera
    es 0,47 (se baja). El 4,5% de los OK FACTURAR y el 3,3% de los condicionados pasaron a una
    observación de predictor. La mediana entre la primera y la última versión es de 4 a 20 minutos.
13. **Por respuesta comercial, el ingreso de un independiente se arma de forma muy distinta** (flujos
    activos de titulares, todo el histórico):

    | Respuesta | Solo declarado | Solo bancario | Múltiplo de 100 | Con detalle mensual | Con archivo de ingresos | Marcado predictor |
    |---|---|---|---|---|---|---|
    | OK FACTURAR | 49,3% | 46,3% | 24,6% | 50,8% | 52,7% | 15,9% |
    | OK FACTURAR CONDICIONADO | 69,4% | 28,4% | 56,6% | 30,7% | 35,9% | 9,1% |
    | APROBADO | 91,7% | 7,5% | 85,9% | 8,6% | 19,0% | 1,2% |
    | APROBADO CONDICIONADO | 91,8% | 7,6% | 85,9% | 8,4% | 33,6% | 1,9% |
    | RECHAZADO | 68,4% | 29,4% | 42,3% | 31,8% | 38,6% | 1,4% |
    | Sin respuesta | 98,1% | 1,7% | 89,9% | 1,9% | 1,9% | 0,2% |

    El 93% de los independientes sin respuesta lleva «INGRESADO POR INTEGRACIÓN CON CONCESIONARIOS».
    **El catálogo `respuesta_comercial` trae la marca `consumo`: verdadera para APROBADO, APROBADO
    CONDICIONADO, PENDIENTE y RECHAZADO; falsa para la familia OK FACTURAR (que lleva
    `seguimiento`).** Se pensó que parte de la diferencia por respuesta era de producto (consumo
    contra automotriz); **no lo es** (negocio y datos, 2026-10-26): el cruce con `tipo_producto` da
    que todas las familias de respuesta son automotrices, y de los 57.061 independientes del
    entrenamiento del predictor, 54.906 son automotrices, 68 de consumo y 2.087 sin tipo
    (`docs/investigacion-predictor-de-ingresos.md`, 12.27). **Casi toda la base es crédito
    automotriz.** El negocio decidió el 2026-10-28 que automotriz y consumo son lo mismo: lo que se
    compara es el valor financiado (la entrada no se financia), así que no hay calibración por
    producto (12.27). Las medianas de ingreso de esta tabla son por flujo; las de la otra sesión son por
    persona y no coinciden.
14. **Motivos y condiciones.** De los 42.860 RECHAZADO, el 7,5% no guarda motivo; los más frecuentes
    (`motivos_respuesta` → `motivo_etapa` → `motivo`) son «Sin capacidad de pago» 31.450, «Fuera de
    política interna» 23.606, «Sin estabilidad mínima requerida» 7.327, «Irregular récord de pagos»
    4.923, «Zona de residencia fuera de políticas internas» 4.060 y «No se justifican ingresos
    adecuadamente» 1.620; el 75,1% tiene algún motivo de ingreso, capacidad o informalidad. **Los
    condicionados no guardan ningún motivo.** La condición que más incumplen es la tasa (22% de los
    APROBADO CONDICIONADO y 40% de los OK FACTURAR CONDICIONADO, de `requerimiento_condicion_credito`),
    después entrada, garantía, monto y seguro: ninguna es de ingreso.
15. **Lo que la base no guarda:** la respuesta cruda de Proveedor_Info_1 (solo 275 filas de
    `control_servicio_proveedor_info_1`), datos del SRI como tablas propias (RUC, establecimientos, impuesto a la renta),
    inmuebles, nómina y jubilación o pensión como tablas. **El SRI que trae Equifax sí está**, dentro de
    `consulta_equifax.response_json` (`informacion_sri`: estado, clase, obligado, fecha de inicio, suspensión y CIIU), pero solo en las
    105.070 respuestas JSON (desde diciembre de 2025); las 309.346 respuestas XML de 2021 a 2025 no lo traen (medido el 2026-10-21 en una muestra de 2.060 de los cinco años;
    `docs/investigacion-predictor-de-ingresos.md`, 12.24). **Lo que sí guarda por persona del
    requerimiento:** `persona_patrimonio` (activos declarados: vivienda en el 26% de las personas,
    vehículo 15%, muebles 78%; pasivos del buró 98%), `persona_egreso` (gasto familiar 79%, gasto
    financiero 99,9%, arriendo 10%), `persona_ingreso` (salario recuperado de Proveedor_Info_1 25%, declarado
    21%), `persona_incumplimiento` (conducta interna con Novacredit), `persona_relacion_laboral`,
    `documento_persona_requerimiento` (3 millones, tipos Básicos, Ingresos y Patrimonio) y
    `trabajos_persona_requerimiento` (IESS). `persona_actividad_economica` casi no se llena (1.857
    filas) y no cruza con los requerimientos.
16. **Jubilados** (fuente `JUBILACION`, 7.269 flujos): el 85% con relación «dependiente» y sin
    movimientos; la mediana es 1.250 y más de la mitad es múltiplo de 100. **Solo el 2,3% de los
    flujos tiene el valor recuperado de Proveedor_Info_1** (168 de 7.269); el 28% lleva «INGRESADO POR INTEGRACIÓN CON
    CONCESIONARIOS», el 43% no tiene observación y 132 dicen «predictor». O sea, el monto es declarado.
17. **Cuota de Equifax.** `cuota_estimada_mensual.pago` es idéntico a `cuota_financiera` en las 100.498
    consultas con JSON, y el punto «Actual» del historial también. **El historial tiene cinco
    puntos, no tres: −12, −6, actual, +6 y +12 meses (los dos últimos son proyecciones)** y solo
    existe en el JSON (desde diciembre de 2025, 100.536 consultas); en el XML anterior (288.969) no
    está, y allí `cuota_financiera` es numérica en el 83,2%. `indicador_covid.cuota_financiera`
    es texto: 48.638 valores son «No tiene deuda» o «-», y hay un máximo de 8,35 millones. En
    `detalle_deuda_actual_*` las filas sin tipo de crédito ni de riesgo (423.546) son **totales por
    sistema**: sumarlas con el detalle duplica (5% de coincidencia con la cuota financiera); solas
    coinciden en el 73%, y TITULAR más CODEUDOR (el detalle) en el 76%. `tipo_riesgo` viene con
    espacios de relleno y `tipo_credito` con variantes («Tarjeta» y «Tarjeta de Crédito»).
18. **Catálogos:** `perfil_riesgo_catalogo` (AAA PLUS, AAA, AA PLUS, AA, A, B, C, E) trae un ingreso
    mínimo por perfil (1.200 para los cuatro primeros, 1.500 para A y B, 1.700 para C y E).
    `macroactividad.rentabilidad` no tiene auditoría ni fecha: **no se puede saber quién la definió ni
    si cambió.** `tipo_motivo`: cambio de condiciones, apelación, revisión de documentos solicitados,
    números de contacto, otros y revisión de documentos de aprobación comercial.
    `estado_requerimiento`: vigente, negado por políticas internas, apelación, caducado, aprobado,
    finalizado, negado por asesor y análisis de persona jurídica.
19. **Significado de `forma_parte_analisis`:** es verdadero en todos los titulares y en el 97,7% de
    los cónyuges (falso en 2.450 personas, de las que solo 21 tienen ingreso). **Si el ingreso del
    cónyuge se suma al del titular en alguna decisión no se pudo confirmar:** el `total_ingresos` de
    la vista de BI coincide con el flujo del titular en el 10% y con titular más cónyuge en 25 de
    691 casos, así que no es la suma de los flujos y no se sabe cómo se arma.

## 4. Lo que se extrajo (fuera de git, en `research/ingresos-aws/`)

| Archivo | Qué trae |
|---|---|
| `ingresos_por_persona_requerimiento.csv` | 82.417 filas, una por persona y requerimiento, con respuesta OK FACTURAR (con y sin condicionado y SD) o APROBADO: ingreso validado, actividad, geografía, `perfil_final`, fechas, predictor |
| `predictor_equifax_por_consulta.csv` | 389.012 filas, una por consulta a Equifax con predictor: lo anterior más IESS, crédito y deuda de Equifax, demografía y lotes masivos |
| `credito_por_requerimiento.csv` | 44.582 requerimientos OK FACTURAR (con y sin condicionado), un titular por requerimiento: monto, plazo, cuota, tasa, vehículo, concesionario, estado y el ingreso validado de titular y cónyuge |
| `iess_mismo_mes.csv` | 79.153 consultas de dependientes y públicos: ingreso validado contra el último mes, los promedios de 6 y 12 meses y el promedio de Proveedor_Info_1, y el mes del IESS que coincide |
| `muestra_respuestas_equifax.jsonl` | 5.001 respuestas crudas de Equifax (467 MB), 1.667 titulares por tramo: hasta 2026-01-13, del 16 de enero al 12 de abril y desde el 14 de abril |
| `ingresos_por_actividad.csv` | 328.117 flujos de titulares y cónyuges: tipo, monto por tipo de movimiento, meses usados, macroactividad y rentabilidad, observación categorizada (las de 50 o más casos), estado y fechas |
| `equifax_cuota_por_consulta.csv` | 389.505 consultas: cuota financiera y cuota estimada, historial de cinco puntos (solo JSON) e indicador COVID |
| `equifax_deuda_por_tipo.csv` | 1,3 millones de filas: cuota, saldo y número de operaciones por consulta, tabla de origen, tipo de crédito y tipo de riesgo (incluye las filas de total, `SIN_DATO`) |
| `datos_por_persona_requerimiento.csv` | 224.887 personas con ingreso: patrimonio, egresos, ingresos recuperados y declarados, conducta interna |
| `LEEME-predictor-equifax.md` | Diccionario de columnas, cuidados y lo que no se pudo cerrar |
| `crudo-equifax/` | El respaldo de las consultas crudas de Equifax: 50.620 en JSON (al 2026-11-30) y 21.600 en XML (al 2026-12-22), 62.862 personas entre los dos (ver abajo) |
| `scripts/` | Los guiones de lectura que las generaron |

### El respaldo crudo de Equifax (`crudo-equifax/`)

Una fila de `consulta_equifax` por línea (`to_jsonb` de la fila completa, con `response_json` o,
en las viejas, `response` en XML), en `json/*.jsonl.gz` y `xml/*.jsonl.gz`, con
`manifiesto.jsonl` (ids, filas y huella de cada archivo) y el estado para retomar
(`estado-json.json`, `estado-xml.json`). Sin consultas repetidas. Lo que hay en JSON, al
2026-11-30:

| Tanda | Consultas | Ids de `consulta_equifax` |
|---|---|---|
| Por lotes, del 2026-10-27 al 2026-11-09 | 20.660 | 400.216 a 420.882 |
| Dirigidas, 2026-11-09 y 10 (OK FACTURAR y condicionado; `extraer_crudo_dirigido.mjs`) | 2.760 | 314.421 a 400.205, salteadas |
| Por lotes, 2026-11-24 (autorizadas 30.000; quedó en 14.050) | 14.050 | 385.655 a 400.215 |
| Por lotes, 2026-11-25 (autorizadas 2.500, lotes de 25 cada 2 min) | 2.500 | 383.055 a 385.654 |
| Por lotes, 2026-11-26 y 27 (pedidas 3.000 personas; 3.400 consultas) | 3.400 | 379.583 a 383.054 |
| Por lotes, 2026-11-27 y 28 (pedidas 3.000 personas; dieron 2.854) | 3.550 | 375.880 a 379.582 |
| Por lotes, 2026-11-29 (pedidas 1.000 personas; dieron 1.060) | 1.250 | 374.581 a 375.879 |
| Por lotes, 2026-11-30 (pedidas 2.000 personas; dieron 2.089) | 2.450 | 372.004 a 374.580 |
| **Total** | **50.620** | |

Y en XML, **de enero de 2022 en adelante** (pedido del 2026-12-02: de la id 37.767 hacia arriba),
en lotes de 25 cada 2 minutos. «Personas nuevas» son las que no estaban en JSON ni en una tanda
XML anterior:

| Tanda | Consultas | Ids de `consulta_equifax` | Personas nuevas | Fechas de consulta |
|---|---|---|---|---|
| 2026-12-02 | 3.400 | 37.767 a 41.166 | 3.126 | 2022-01-01 a 2022-02-13 |
| 2026-12-03 | 3.200 | 41.167 a 44.366 | 2.892 | 2022-02-13 a 2022-03-17 |
| 2026-12-09 | 3.200 | 44.367 a 47.566 | 2.843 | 2022-03-17 a 2022-04-14 |
| 2026-12-14 | 3.200 | 47.567 a 50.766 | 2.795 | 2022-04-14 a 2022-05-18 |
| 2026-12-16 (pedidas 4.000 personas; 4.600 consultas) | 4.600 | 50.767 a 55.366 | 3.835 | 2022-05-18 a 2022-07-11 |
| 2026-12-21 y 22 (pedidas 4.000 consultas) | 4.000 | 55.367 a 59.366 | 3.333 | 2022-07-11 a 2022-08-19 |
| **Total** | **21.600** | | **18.824** | |

La del 2026-12-21 y 22 cortó a las 2.350: la base tardaba de 16 a 23 s por lote de 25 (el tope es 20 s)
y el guion paró por cinco errores seguidos. Con la base ya normal se retomó con lotes de 15 y siguió
sin cortes (hubo siete errores sueltos que se reconectaron solos).

La tanda del 2026-12-16 quedó 165 personas corta (83 de cada 100 consultas, no 87): cuanto más
adelante, más personas que ya estaban.

- **Personas (JSON):** 44.038 distintas por `id_persona` de AWS; 42.877 con `reporteCrediticio`. Las fechas
  de consulta van del 2025-12-30 al 2026-10-26: lo de los lotes es casi todo de septiembre y octubre
  de 2026, y las dirigidas van de diciembre de 2025 a agosto. Pesa 380 MB comprimido.
- **En nuestra base y en Storage:** 3.542 consultas (3.440 personas) migradas a `consultas_equifax`
  y 20.617 objetos en `crudo-equifax-migrado` (la subida del 2026-11-06 y uno del 2026-11-09). Las
  30.060 bajadas desde el 2026-11-09 no entraron en esa subida ni en la migración (no se comprobó
  objeto por objeto): están en la carpeta local.
- **Lo que falta en AWS:** hay 105.070 respuestas JSON (conteo del 2026-10-21), de la id 308.922 a la
  419.414. De las 309.346 XML de 2021 a 2025 hay 21.600 bajadas (id siguiente 59.367), y las de 2021 (antes de la id
  37.767) no se pidieron. Bajar es por pedido explícito del negocio.
- **Cómo se baja** (`scripts/extraer_crudo_equifax.mjs`): el JSON, de la id más nueva a la más
  vieja; el XML, de la más vieja a la más nueva
  (`--extraer --formato=xml --col-xml=response --orden=asc --lote=25 --pausa=120000 --max=N`), lanzado desligado de
  la sesión porque dura horas. Retoma desde el estado y salta en la consulta las dirigidas ya
  bajadas. Cada 100 consultas XML dan de 83 a 92 personas nuevas, menos cuanto más adelante. Desde el 2026-11-24
  se reconecta solo si la conexión se corta (cinco intentos con espera creciente y después para),
  mantiene despierta la computadora mientras corre y tiene `--diagnostico`, que mira el tramo
  siguiente sin bajar respuestas (ids, tamaños y el plan).
- **El ritmo que aguanta la base:** en octubre, 500 filas tardaban de 3 a 6 s. El 2026-11-24, 100
  filas tardaban de 10 a 23 s y rozaban el `statement_timeout` de 20 s; 50 filas tardaban de 6 a
  10 s. A las 18:49 y a las 19:31 (hora de Ecuador) la base dejó de contestar en el mismo punto, con
  los datos y el plan normales: una consulta de 300 ids tardó 3 s. No se sabe si es carga propia de
  la base a esa hora o el peso de la descarga; por eso se paró. El 2026-11-25 se retomó en ese mismo punto con lotes de 25 cada 2 minutos: 100 lotes de 3 a 5 s en unas 3 h 20 min, con un solo corte de conexión que se reconectó solo. La tanda del 2026-11-26 fue igual (lotes de 1 a 3 s), pero la computadora se suspendió de las 18:05 a las 8:51 (tapa o botón: el pedido del guion a Windows no lo frena) y siguió sola al despertar. La del 27 se cortó otra vez de 21:47 a 0:32: la computadora estaba a batería y Windows la hibernó; siguió sola al volver la red. Cada 100 consultas nuevas dan de 80 a 89 personas nuevas, menos cuanto más atrás se va. Para seguir, lotes chicos
  (`--lote=25 --pausa=120000` o menos) y antes preguntar a quien administra la base si notó carga y
  a qué hora conviene.

## 5. Sin confirmar

- Qué mide cada campo de `analisis_credito_sector_financiero` (mca, cmr, cma, reca): el significado
  sale del nombre de la columna.
- Si las tres tablas `detalle_deuda_actual_*` se solapan (la cuota que se suma puede duplicar
  operaciones) y el rol (titular, codeudor, garante) de cada operación.
- Qué es «verificado» en los lotes y cómo se arma `trabajos_persona_requerimiento.promedio`. («SD» ya se respondió: sin documentos, 2026-10-22.)
- Dónde queda guardado el predictor «corregido» desde abril de 2026 (tabla de factores del «Ingreso V3»):
  lo guardado en `resultado_segmentacion` es idéntico al crudo de `consulta_equifax` en todas las semanas
  desde 2025-10-01. Y qué cambió en la salida de Equifax el 2026-01-14 y el 2026-03-02.
- Si el valor de «INGRESO DECLARADO» lo escribe la persona, el asesor o la integración con el concesionario
  (54.437 flujos dicen «INGRESADO POR INTEGRACIÓN CON CONCESIONARIOS»).
- Qué quiere decir la marca `consumo` de `respuesta_comercial`: **no separa el producto** (todas las familias
  son automotrices, 2026-10-26). `estado_requerimiento` FINALIZADO es que el requerimiento terminó todo el
  proceso con una respuesta final; **no significa facturado** (negocio, 2026-10-26).
- Si los puntos +6 y +12 meses del historial de cuota son proyecciones (es por la etiqueta).
- Resuelto: las observaciones «RECUPERADO PROVEEDOR_INFO_1 MENOS IESS» **no** son ingresos adicionales de
  dependientes. De los 1.496 flujos cuya observación nombra al IESS, 1.178 (79%) son de actividad
  principal y 318 de secundaria (1.449 personas), casi todos de fuente IESS: es el salario recuperado
  de Proveedor_Info_1 al que el analista le restó el aporte personal al IESS (cerca de 9,45%), o sea un
  salario neto. No se pueden contrastar con `iess_mismo_mes.csv`: ninguna de esas personas tiene
  promedio de Proveedor_Info_1 ni salario del último mes. Verificado también: ingreso = suma de montos por
  tipo en el 99,9% de los flujos con algún monto, e ingreso / ventas = rentabilidad en el 81,9% de
  los 24.707 con ventas (`docs/investigacion-predictor-de-ingresos.md`, 12.15).
- Por qué el 17% de los movimientos bancarios y de IVA no cumple ingreso = ventas × rentabilidad (razones
  de 0,05 a 0,07, que parecen la declaración de IVA semestral).
- Cómo se arma el `total_ingresos` de la vista de BI (`v_reporte_bi`). La pantalla de flujo de efectivo del
  sistema sí suma el ingreso del titular y el del cónyuge (visto en una captura del negocio, 2026-10-22);
  falta confirmar que la vista de BI use el mismo total.
- Si `macroactividad.rentabilidad` cambió: **las fija crédito** (el negocio, 2026-10-22), sobre un flujo real de
  ingresos de la actividad (estados de cuenta y declaraciones de IVA) y según el giro del negocio; la tabla
  no tiene autor ni fecha, así que un cambio no se vería. **Por confirmar:** el ejemplo que dio el negocio
  (comercio 40% y construcción 30%) no coincide con la tabla (comercio y servicios generales 0,30; construcción 0,40).
- Qué significan «alerta de ingreso» y «alerta de antigüedad» de la pantalla de flujo de efectivo y si la base las guarda.
- **Si el contrato con Equifax permite entrenar un modelo propio con sus salidas.** No se revisó.
- Si el usuario de la base es de solo lectura.

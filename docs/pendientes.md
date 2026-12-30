# Pendientes

Sólo lo abierto. Lo hecho se borra y queda en su PR; lo medido que todavía sirve
vive en el documento de su área (`docs/lecciones.md`, `docs/laboratorio-guia.md`,
`docs/propuesta-estructura-equifax.md`, `docs/plan-demo-ifi.md`...). Cada punto dice
qué falta, por qué importa, quién lo destraba y cómo se verifica. Los números son
de la fecha que dice el estado vigente: antes de actuar sobre uno, volver a medirlo.

**Regla del negocio (2026-10-03):** toda prueba masiva con el modelo (comparaciones,
lotes) se corre sólo con su autorización explícita y el costo estimado. Una llamada
suelta para comprobar un despliegue está aceptada. **Cada consulta a Equifax se
cobra** (USD 0,40): no se corre ninguna sin autorización.

## Estado vigente (cada línea dice cuándo se midió)

- **En producción desde el 2026-12-24: marco-v37, estructura-v38, fuentes-v13, fuentes-obligatorias-v3, capacidad-v10 y la migración 159** (PR 281).
  Funciones con el sello **`590c962bc096`**, 13 de 13. Comprobado con una llamada al modelo sobre `c-5837b8d9`, desde el equipo y no desde la pantalla.
  - **Recálculos:** las 301 estructuras de Equifax, hechas (0 con error; base en 438 de 500 MB). Ingresos y OFAC, hechos juntos: 3.763 de
    3.763 perfiles; 19 suman «obligado a llevar contabilidad» y 9 se desbloquean; en los demás sólo cambia la versión. Dos versiones que suben a la vez se recalculan en una pasada (`--grupos=cumplimiento,fuentesIngreso`): por separado se frenan.
  - **Los guiones ya arman la v37:** `analizar-en-lote.mjs` y `armar-carpetas.mjs`, con `_comun/analisis-del-perfil.mjs`. `comparar-razonamiento.mjs` queda
    frenado: para comparar versiones está el banco de casos. El sandbox no cambia: la v1 de la API no entrega la salida ni los requisitos.
  - **Falta:** un análisis desde la pantalla con una sesión real.
  - **Desplegado el 2026-12-25: atrasos repetidos** (`riesgo-v4`, PR 285), sello `c7ec35ffaae5`.
  - **Desplegado el 2026-12-25: los meses con USD 0 en la tabla de decaimiento** (`riesgo-v5`, PR 288; `estandar-de-la-institucion.md`, 2.6), sello
    `ce653e51cbae`.
- **En producción desde el 2026-12-26: `salida-base-v7`**, sello `dd739e330e3b` (PR 300). Reglas en `estandar-de-la-institucion.md`, 7.11. Con la Base, 73 personas bajan: 65 a Negar y
  8 a Revisar. Al desplegar, los análisis guardados siguen con las reglas con que se hicieron. **Por decidir:** contar la cuarta parte también a quien
  ya sale Aprobado con Requisitos o Cambio de Condiciones (37 cambian de salida y a 288 se les pide otro documento).
- **En producción desde el 2026-12-28: `riesgo-v6`, `capacidad-v11` y `estructura-v41`**, sello `ed3ebcfc7e5f`, 13 de 13, con la migración 163
  (PR 310, 311, 312, 313, 315 y 324; `estandar-de-la-institucion.md`, 7.12). El ingreso al alza pide ganar más que hace un año, la cuota en cero de una
  cooperativa se estima, y la licencia y las multas sin respuesta son «sin dato». Con la Base, 23 personas cambian de salida; los análisis guardados no
  cambian. Cartera recalculada: 3.765 de 3.766; `c-e35e6d40` queda en la v39 (difiere en la marca del corte del IESS). Base en 446 de 500 MB; auditoría de
  seguridad, 85 de 85. En 20 personas, `capacidad-de-pago` y `estimar-ingreso` contestan lo mismo que antes con los mismos datos.
  - Capacidad de pago, vista en la pantalla con una sesión real el 2026-12-30 (`c-27662fec`): estima la cuota en cero de la cooperativa y lo dice. La
    prueba de la API va en su punto, más abajo.
  - **Cuatro personas que pasan a Negar, confirmadas por el negocio (2026-12-29).** `c-55e8fce1`, `c-d69e44a2` y `c-4bfd6514`, al perder el atenuante del ingreso; `c-cbc82344`, porque la cuota
    estimada de su cooperativa ya no deja que le alcance. En las cuatro el problema de pago es una letra B1 o B2 de un banco sin días informados. En
    tres no hay nada vencido; en `c-cbc82344` hay USD 57 en un tramo por antigüedad, que se lee desde la v42. **Cambió con riesgo-v8 (PR 346, en
    producción):** ya con Equifax, `c-d69e44a2` y `c-4bfd6514` están al día y no salen Negar; `c-cbc82344`, con 55 días de atraso hoy, pasa a Revisar con riesgo-v9 (7.15);
    `c-55e8fce1` pasa a Revisar: sus 13 días con USD 0 vencidos cuentan como estar al día (`estandar-de-la-institucion.md`, 7.14).
  - **La mora como codeudor pesa como propia, y se queda así** (negocio, 2026-12-29): pesa más que la de un garante o, como mínimo, igual. Es lo que hace
    `mora-vigente.ts`, que sólo baja un tramo a `rol === "garante"`; la ficha `rie.garante` decía «garante o codeudor» y se corrigió. La B1 de `c-d69e44a2` y
    `c-4bfd6514` es de una deuda así. **Falta** analizar las implicaciones legales, y con eso revisar que el resumen para la IA presenta esa deuda como
    contingente (`garanteContingente()` de `hechos/senales/lecturas.ts`), al revés que la regla. Tratarla como la de un garante cambiaría 19 de 3.766 personas.
- **En producción desde el 2026-12-29 (PR 323, migración 164):** el administrador levanta un bloqueo de lista negra que se mantiene de una
  consulta anterior, con motivo y constancia en `audit_log`; rige desde el próximo análisis. **Falta** probarlo en producción
  con una sesión de administrador.
- **Construida y sin desplegar: `estructura-v43`**, el ingreso promedio de 6 meses sólo con aportes del último año (`estructura-estandarizada.md`). Cambia
  ese dato en 683 personas (613 quedan sin promedio) y ninguna salida de las reglas. El negocio aprobó el texto «Trabajó hasta» el 2026-12-30.
  **Falta** desplegar y recalcular (`--grupos=laboral`). No se probó con el modelo.
- **En producción desde el 2026-12-29: `estructura-v42`** (PR 336), lo vencido de bancos que viene en los tramos. No cambia ninguna salida. Cartera
  recalculada: 3.764 de 3.766 (quedan `c-77c9533b` en la v41 y `c-e35e6d40` en la v39).
- **En producción desde el 2026-12-29: un atraso ya regularizado va a Revisar** (`riesgo-v8`, `salida-base-v8`, `equifax-estructura-v6`;
  `estandar-de-la-institucion.md`, 7.14), sello `014a4cafb158` (PR 346), 13 de 13, sobre el esquema 171. Con la Base, 47 personas pasan de Negar
  a Revisar. Las 310 estructuras de Equifax guardadas están rehechas en la v6. Los análisis guardados siguen con las reglas con que se hicieron.
  **Falta** probarlo con el modelo.
- **En producción desde el 2026-12-29: un atraso de hoy por un monto chico va como mucho a Revisar** (`riesgo-v9` y `salida-base-v9`;
  `estandar-de-la-institucion.md`, 7.15), sello `b0204bc68729` (PR 347; el vigente es `22e8c08fb1cc`, PR 349, 13 de 13, 2026-12-30), 13 de 13, sobre el esquema 171. Con la Base, 8 personas pasan de Negar
  a Revisar. Con los datos vivos, `c-cbc82344` y `c-55e8fce1` dan Revisar, y `c-d69e44a2` y `c-4bfd6514`, Aprobado con Requisitos. **Falta** probarlo
  con el modelo. El texto lo aprobó el negocio el 2026-12-30: «Hoy tiene un atraso, por un monto menor.»
- **En producción desde el 2026-12-29: `riesgo-v7` y `equifax-estructura-v5`**, sello `49532346010c` (PR 338), 13 de 13, sin migración
  (`estandar-de-la-institucion.md`, 7.13): lo castigado se suma al monto, muchos meses de un atraso serio son Mal comportamiento, una deuda comercial de menos
  de USD 50 no cuenta y un castigo grande deja a la IA en Revisar. Con la Base, 18 personas cambian de salida. Las 310 estructuras guardadas
  están rehechas. Los análisis guardados siguen con las reglas con que se hicieron. **Sin probar con el modelo.**
- **El predictor de ingresos, segundo examen hecho (2026-12-24):** `propuesta-predictor-de-ingresos-para-todos.md`, secciones 11 y 12. El negocio
  decidió (2026-12-25) que toda persona lleva un ingreso estimado y aprobó los tres niveles de confianza. **En producción desde el 2026-12-25** (PR 289,
  sección 13): migración 160, los dos modelos `total-v2` vigentes y las funciones. Reconsultadas las 673 con la consulta incompleta (terminado el 2026-12-26): **3.765 de 3.766
  personas tienen su estimación** (alta 637, media 3.109, baja 19). La que falta es `c-8b595446`: la cédula está bien formada y el proveedor contesta sin
  sus datos personales; sin la edad no se estima.
- **Vigente desde el 2026-12-26: estructura-v39 y la migración 161.** Funciones con el sello `826903e13061`, 13 de 13 (PR 290, 291 y 293; la
  versión fija de supabase-js, PR 294, salió con `dd739e330e3b`). Cartera entera en estructura-v39: cambió el empleo más largo en 269 personas y en
  las demás sólo la versión; `c-f059ebe9` quedó al día al reconsultarla. La 161 anota en `audit_log` cada cambio de configuración y rechaza en `clients`
  una cédula mal formada. Auditoría de seguridad, 85 de 85; base en 447 de 500 MB.
- **En producción desde el 2026-12-23: capacidad-v9, estructura-v37, fuentes-v12 y la migración 157** (PR 244, 254, 243, 242 y
  238). Funciones con el sello **`ed9665444d25`**, 13 de 13. Cartera recalculada: 3.765 de 3.766 perfiles; en uno el crudo no
  reproduce el perfil (`c-f059ebe9`, `numeroSiniestros`), resuelto al reconsultarlo el 2026-12-26. Los segmentos no cambiaron en nadie.
  - **La escalera del ingreso es la capacidad de pago**, con la plantilla Base. En seco, sobre las 3.766 sin buró: alcanza 280,
    justo 1.303, no alcanza 1.213, sin medir 970 (con capacidad-v7: 126, 40, 1.787 y 1.813).
  - **Diners sin buró** se debe al 9% del saldo y prueba ingreso con el factor por tramo (`montoQuePrueba`; negocio,
    2026-12-23): con el 9% en los dos lados, 74 personas mejoraban por deber más. Así, 455 bajan de veredicto y ninguna sube.
  - **La renta y el impedimento para cargos públicos** quedan «sin dato» si su extractor falla y no frenan ni topan la entrega.
  - **Falta:** ver las pantallas de capacidad y solicitud con una sesión real; escribir la fila del estándar en
    `estandares_de_institucion` (V3, pide su propio sí; mientras tanto rige la Base) y publicar el modelo del adicional.
- **La salida base del estándar (paso 3 de marco-v37, 2026-12-23), construida, sin conectar y con las dos decisiones del negocio de ese día**
  (`docs/estandar-de-la-institucion.md`, 7.7 y 7.8). En seco baja Revisar del 72,5% al 10,7% con la Base. Sigue el paso 4 (perfil del modelo,
  marco y respuesta). Al conectarla, la capacidad de la pantalla tiene que tratar igual a quien ya paga más que lo verificado.
- **Acceso nuevo de Proveedor_Info_1 (2026-12-08).** El proveedor entregó accesos en otra dirección y con otro
  espacio (el realm del login y el segmento de todas las rutas); los anteriores dan 401 desde el **2026-12-01 21:15 UTC**
  (incidente `fuente_datos` abierto: desde ese día no se consulta a nadie). El espacio pasó a un secreto,
  `PROVEEDOR_INFO_1_ESPACIO`, como la ruta de la pensión: el repositorio público no nombra la cuenta.
  - **En producción desde el 2026-12-08 (#240):** las cinco secrets cargadas a las 18:01 UTC (huellas iguales a
    `.env.functions`) y funciones desplegadas con el sello **`6c907a0792df`**, 13 de 13 (`despliegues`). Una consulta de
    la persona autorizada con `consultar-lote.mjs` guardó su perfil en 12 s: 43 de 52 fuentes contestan, como en la
    prueba desde la PC. El vigía cerró el incidente a las 18:15 UTC (fuente de datos «operativo», 521 ms).
  - **Los aportes del IESS ya no dependen de `nova_bases_internas` (#248, en producción desde el 2026-12-14, sello `68a4891d1627`, 13 de 13 funciones).** Con la base interna
    en 500 (sigue igual el 14/12) `conLosAportesDelMecanizado()` (`aportes-del-mecanizado.ts`, llamada al final de
    `consultarTodasLasFuentes`) arma `tiess` con el historial mecanizado y deja `basesInternas` «ok» con `origen`. Medido
    con los 2.567 crudos del 03/10: en 2.203 personas y 151.746 meses el mecanizado y `tiess` coinciden en mes, salario,
    RUC y tipo de empleador; armado el perfil con la base caída y reconstruida contra el de la base real, **no cambia nada
    de los ingresos** (`fuentesIngreso`: piso, promedios, continuidad, segmento) ni de `cumplimiento`. Lo que sí cambia:
    el cargo sale en mayúsculas (193 personas), 7 con otro conteo de empleadores de 24 meses (nombre escrito distinto),
    el historial con la institución queda «sin dato» (no «no es cliente») y se pierden los créditos del BIESS que sólo ve
    la base interna (236 personas con otra lista de operaciones: 54 hipotecarios vigentes que `pn_credito/*` no ve, 2,1%).
    El perfil lleva `metaConsulta.baseInternaReconstruida` y el modelo no lee «historial de pago con Proveedor_Info_1»
    como consultado. Si la base interna vuelve a contestar, manda ella. El negocio lo aprobó y se desplegó el mismo día; no hubo migración ni cambio de
    `FUENTES`. **Falta:** medir en la primera consulta real (`basesInternas.origen`) y, cuando el proveedor arregle la base interna, que vuelva a mandar ella. La pregunta al proveedor ya no es por los aportes.
    **Verificado contra hoy (2026-12-14, 19 personas elegidas entre las que cambian: 13 con un hipotecario, 4 con
    quirografarios y 2 con lo enriquecido; Equifax nuevo en 14, USD 5,60; Proveedor_Info_1 reconsultado):** el empleador
    vigente del mecanizado es el mismo en las 19 (sólo suma 2 meses), así que los ingresos no envejecieron. De los 13
    hipotecarios, 5 los ven también `pn_credito/hipotecario` y Equifax; **8 sólo la base interna**, y en esos 8 el
    historial de 24 meses de Equifax no trae nunca un hipotecario del BIESS (el control, que sí lo trae, aparece en los 24
    meses): es una brecha de cobertura, no un crédito que cambió. Los quirografarios con fin pasada (2021-2022) no
    aparecen vivos en Equifax. Las 19 consultas de hoy dieron la base interna armada con el mecanizado (19 de 19).
  - **El vigía no ve lo que falta:** su prueba de vida es sólo el login, así que dice «operativo» con `basesInternas`
    caída; lo que la delata es que las consultas quedan incompletas.
  - **Medido con una persona autorizada por el negocio, con los accesos nuevos:** contestan 45 de 52. **`basesInternas`
    da HTTP 500 en todos los intentos** (en el respaldo del 03/10 contestó para 2.567 de 2.567) y es obligatoria: hasta que
    el proveedor la active, toda consulta queda incompleta y el modelo no corre. El negocio sabe que la parte de la
    institución (`personasIncumplimientos`) no va a venir; el resto del paquete (`tiess`, préstamos del BIESS, listas)
    sí hace falta. `sriImpuestoRenta` contesta «E005 ERROR EN EL SERVIDOR DE LA FUENTE», que el cliente lee como
    `faltante` y `FUENTES` como «no hay renta»: es una falla leída como dato. Pedido al proveedor hecho por el negocio.
  - **Respuesta del proveedor (2026-12-12) y qué trae `basesInternas`, medido el 2026-12-12.** El proveedor dice que las
    listas de control están en `pn_listas_control` (contesta bien), que los extractores de SRI renta, impedimento de
    cargos públicos y SERCOP están apagados mientras los rehacen, y no menciona `nova_bases_internas`: **sigue en 500**.
    Mandó una muestra de 10.000 personas (`muestra_iess_deudas_2026-12.zip`, cifrada; la clave llegó y está medida, punto 18). Con los 2.567
    crudos del 03/10 se armó cada perfil con la base interna completa, con sólo `tiess` y sin ella
    (`buildStandardProfile`):
    - **Listas (`tpeps`, `tofac`, `tconsep*`, `tprovidencias`): ya tienen fuente propia.** `pn_listas_control` trae las
      mismas personas (PEP 41 y 41, providencias 5 y 5; `tofac` y `tconsep` en 0 mientras `ofacsOpr` tiene 10 y
      `homonimosOpr` 56): sin las listas internas el grupo `cumplimiento` no cambia en ninguna de las 2.567.
    - **Aportes del IESS (`tiess`): no tienen otra fuente.** Sin ellos cambian `fuentesIngreso` (continuidad, promedios,
      aportes por mes, corte) en unas 2.200 personas y `laboral` (empleos actuales, empleadores de 24 meses) en unas
      1.700. Es lo que hay que pedir al proveedor: la serie mensual con salario, empleador y fechas, aunque venga de otro
      servicio (la muestra de `aportes_iess.csv` es el mismo dato en lote).
    - **Créditos del IESS/BIESS (`tcredHipotecarios`, `tcredQuirografarios`):** casi todo lo trae `pn_credito/*`. La base
      interna suma en 235 personas: en 173 hipotecarios completa la tasa, la cuota y el fin pactado de una operación que
      la otra fuente ya ve; **en 54 es un hipotecario vigente que la otra fuente no ve** (2,1%); el resto son unas pocas
      operaciones con fin ya pasado (16 quirografarios). Cambia `tieneCreditoIessBiess` en 19. (Las cuentas son por
      operación y por persona: 248 operaciones en 235 personas.)
    - **Lo que no va a venir** (`personasIncumplimientos`, `tclientesNovacredit`: lo de la institución, decidido) cambia
      `comportamientoInterno` en 2.533, y no pasa por ninguna otra fuente.
    - **Para pedir:** la ruta de un servicio con `tiess` y los créditos (sin lo de la institución). Con eso la obligatoria
      `basesInternas` se puede sostener sin la parte de la institución.
  - **Falla del extractor leída como «no hay» (PR #244, en producción desde el 2026-12-23).** `pn_sri_impuestos_renta` y
    `pn_impedimento_cargos_publicos` contestan `E005` y `pn_sercop` «ERROR EN LA EXTRACCION DE DATOS» con HTTP 200: el
    cliente los guardaba como `faltante`, que para esas tres es «no hay». Ya pasaba en octubre (renta 254 de 2.567,
    SERCOP 116). El PR las guarda como `error` y deja el código y el mensaje de cualquier otro estado (E014 es la cédula
    inválida). **Decisión del negocio (2026-12-22):** la renta queda «sin dato» y no frena: pasa a secundaria
    (fuentes-obligatorias-v2, estructura-v35, y la 157 para la bandeja).
    **El impedimento también** (2026-12-23): deja de ser secundaria de peso, porque falla en 40 de 40 y nada habría
    llegado a «aprobar». Se acepta el riesgo de no ver un impedimento mientras la fuente esté caída.
  - **Medido el 2026-12-22 con 40 personas que en octubre traían renta de 2025** (sin guardar perfiles): la renta llega
    en error en 36, cortada en 2016 o 2017 en 3 y completa en 1; el impedimento y SERCOP fallan en las 40. El detector
    `renta-que-retrocede` marca a quien la última consulta le trae un año anterior al que ya tenía. **No reconsultar
    la cartera hasta que el proveedor lo resuelva.**
  - **Respaldo de los accesos anteriores** en `clientes/proveedor-info-1-anterior.env` (sin la ruta de la pensión, que
    sólo vivía en las secrets): se borra sólo cuando el negocio lo diga.
  - **Conteo de siniestros y pólizas: estructura-v34 en producción (2026-12-12, #245).** `pn_siniestros` y `pn_polizas`
    llegan agrupados por aseguradora y los dos conteos contaban aseguradoras. Funciones desplegadas con el sello
    `c7fe2c3636e0` (13 de 13) y cartera recalculada (`recalcular-grupos.mjs --grupos=transitoVehicular`): 3.765 perfiles
    suben a v34 y 10 cambian de contenido (9 de pólizas, 1 de siniestros). No cambia ningún veredicto: el modelo no lee
    esos campos. Queda en v33 el perfil que no reproduce (`fuentesIngreso.camposSinDato.corteIessUsado`, el recálculo de la
    v31). La columna `ruta` de `proveedor_info_1_resource_config` conserva el espacio anterior; nadie la lee.

- **capacidad-v7 en producción (2026-11-30, #230).** Funciones desplegadas con el sello **`65f32cf1641b`**, 13 de 13 (`despliegues`), sobre la migración 156, que ya estaba aplicada. `CAPACIDAD_VERSION` es `capacidad-v7`: la cuota del quirografario del BIESS sin buró como la informa Equifax, y el hipotecario en meses de calendario. La escalera, sin conectar, es `capacidad-v8` (con el peldaño 4 compuesto del #233). Sin estructura nueva: no hizo falta recálculo. `auditar-seguridad.mjs` dio 82 controles, «todo cerrado»; `revisar-datos.mjs`, 0 regresiones.
- **capacidad-v6 (2026-11-29, #227):** sello `1769091bdfff`, 13 de 13, sobre el esquema 155: el hipotecario del BIESS como la informa Equifax. La reemplazó la v7 al día siguiente.
  - **Corrección sobre el quirografario del BIESS (2026-11-28):** su `fechaCorte` dice 2025-02-01, pero el saldo es del cierre de febrero de 2026, igual que el del hipotecario (se interpoló en la serie de Equifax de 499 créditos): no es «veintiún meses peor», como se anotó el 27/11 («el mismo problema y peor»). La fecha que trae la fuente está un año atrás de su saldo. El #230 lo midió contra la cuota de Equifax y lo llevó a ella (capacidad-v7, arriba).
- **estructura-v33 en producción (2026-11-27, #223).** La cuota del hipotecario del BIESS sin buró ahora sale como la informa Equifax.
  - **Funciones:** sello **`7ba20475a343`**, 13 de 13 (`despliegues`), sobre el esquema 155.
  - **Recálculo:** `recalcular-grupos.mjs --grupos=comportamientoBancario`, sobre 3.766 de 3.766 personas, sin ningún perfil que no se reproduzca. A 941 les cambió el comportamiento bancario: 938 por `operacionesIessBiess`, que ahora guarda el monto, la concesión, la tasa, la cuota estimada y el corte, y 3 por `camposSinDato`.
  - **Controles:** `auditar-seguridad.mjs` dio 82 controles, «todo cerrado»; `revisar-datos.mjs`, 0 regresiones. El detector nuevo `hipotecario-biess-vencido-con-saldo` lista 7 operaciones para revisar.
  - **La capacidad sube a capacidad-v6** con este cálculo del hipotecario, y la escalera, que no está conectada, pasa de v6 a v7 (#227). Entre el despliegue del #223 y el del #227, los veredictos de este cálculo salieron rotulados capacidad-v5.
- **estructura-v32 y hechos-v5 en producción (2026-11-27, #217, #220 y #222).**
  - **Base:** migración 155 aplicada con el corredor (`estandares_de_institucion`, que todavía no lee nada); la base quedó «al día».
  - **Funciones:** desplegadas con el sello **`760b7bd424b0`**, 13 de 13 (`despliegues`).
  - **Recálculo judicial:** `recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil --ignorar=fuentesIngreso`, sobre 3.766 de 3.766 personas. Cambió el contenido de 39, en sus demandas de cobro; las demás sólo subieron de versión.
  - **Fuentes de ingreso:** `recalcular-fuentes-ingreso.mjs` puso al día 648 personas a fuentes-v11. Les faltaba la marca «sin dato» del corte del IESS que trae la v31.
  - **Controles:** `auditar-seguridad.mjs` dio 82 controles, «todo cerrado»; `revisar-datos.mjs`, 0 regresiones, con el arreglo de los detectores (#224).
  - **Sin conectar:** el veredicto de riesgo (E10) y el estándar de la institución.
- **marco-v36 y estructura-v21 en producción (2026-11-17, #151 y #153):** migración 150 aplicada con el corredor,
  funciones desplegadas con el sello **`dd771515bdc0`**, 13 de 13 (`despliegues`), y el recálculo de las 3.766
  personas reales a estructura-v21 (escritas 3.766 de 3.766; 0 perfiles que no se reproducen). Cambiaron el
  colateral de vehículos en 1.361, el saldo del BIESS en 767, `tieneCreditoIessBiess` en 192 y el saldo de
  Comportamiento Interno en 557. `revisar-crudo.mjs`: las regresiones `comportamiento-interno-de-otra-operacion`
  (0 de 782) y `colateral-de-vehiculos-sobre-el-precio-promedio` (0 de 2.197) dan 0. Ya no hay advertencia de no
  desplegar `main`. Falta un análisis con el modelo en marco-v36 (sin ninguno todavía).
- **Espacio de la base (2026-11-06): 409 MB de 500 MB del plan Free** (91 MB de margen; el 05/11 eran
  485 y el 06/11 llegaron a 534, por encima del plan, y bajaron a 478 tras el `vacuum full` de `consultas_equifax` y a 409 tras el
  de `cron.job_run_details`); se midió con `pg_database_size`. Lo que lo llenó, medido:
  `cron.job_run_details` con 82 MB (89.361 filas, 1,6 MB por día; la 149 lo dejó en 16 MB y lo limpia a diario; falta ver que la tarea
  corra sola), el TOAST de
  `lab_reconsultas` (80 MB) y de `client_profiles` (69 MB), y `storage.objects` (55 MB: sólo sus metadatos e
  índices; los 20.616 objetos de la subida del crudo de Equifax sumaron unos 35). Otras sesiones escriben (perfiles,
  laboratorio): **no cargar nada grande sin medir**. Con ese techo una reconsulta masiva de Proveedor_Info_1 la vuelve a llenar. Pasar
  a Pro es la salida de fondo. **Vaciar una columna no devuelve espacio**: el 06/11 la base subió 26 MB mientras se vaciaba
  el crudo de Equifax y recién bajó con `vacuum full consultas_equifax` (de 58,4 a 5,3 MB; hay que pedirlo con confirmación).
- **El crudo de las migradas de AWS está en Storage (2026-11-06; 148, PR 138):** las 3.542 consultas con
  `respuesta_cruda` en null y `crudo_ruta` puesta, en el depósito `crudo-equifax-migrado` (162,9 MB comprimido con las
  20.616 bajadas y su respaldo; Storage total, 255,5 MB de 1 GB). La lectura se probó en producción con una persona
  de fila vacía (c-6da51438): «Ordenar la consulta guardada» armó sus tablas. Las consultas pagadas por nosotros
  siguen con el crudo en la fila (2,3 MB). **Volver a correr `migrar-equifax-aws.mjs` mete el crudo en la fila otra vez**:
  después se repite `subir-equifax-migrado-a-storage.mjs` (subir, `--enlazar`, `--vaciar --confirmo`) y el `vacuum full`.
  Un JSON de AWS sin fila en la base se encuentra por cédula en el índice de Storage (p4, 2026-11-09), pero la supresión
  del titular todavía no lo lee: falta que `derechos-del-titular.mjs` borre esos crudos y saque a la persona del índice.
- **Consultas de Equifax migradas de AWS (2026-10-31):** 3.542 crudos (3.440 personas, del 18 al
  27/10, sin tablas derivadas) con `node scripts/migrar-equifax-aws.mjs`. Valen hasta el 17/11, pero
  **no se borran al vencer** (negocio, 2026-11-05: una consulta queda como la base de lo que se
  analizó; volver a consultar suma una nueva y no reemplaza la anterior). Equifax autorizó reutilizarlas (`docs/equifax.md`). Faltan las
  anteriores al 18/10 y los ~86.000 JSON por bajar: no entran en 500 MB. Unas 15.000 personas que
  creó la primera corrida quedaron en `clients` sin datos (`audit_log` impide borrarlas) y entran
  en los totales de personas reales: medirlo antes de dar un total.
- **Base:** última migración aplicada, la **172** (el corredor, 2026-12-30: el Explorador por grupo de Monitoreo en una consulta, #353; ninguna función depende de ella; `auditar-seguridad.mjs`, 103 de 103). `agregar_por_campo()` quedó sin uso y se puede retirar. Antes, la **171** (el corredor, 2026-12-29: la bandeja por solicitud y Personas, #344; ninguna función depende de ella). Antes, la **170** (el corredor, 2026-12-29: los permisos de `authenticated`, #327; ninguna función depende de ella). Antes, la **169** (el corredor, 2026-12-29: Respuesta y Seguimiento, #335), con `ESQUEMA_MINIMO` en 169 y las 13 funciones en el sello **`5b3d7a657fe1`**. Antes, la **168** (el corredor, 2026-12-29: la API, #318 a #321), con las 13 funciones en el sello `8039bad3e0dd`; `auditar-seguridad.mjs`, 97 de 97. Antes, la **164** (levantar el bloqueo de lista negra, #323). Antes, la **163** (el corredor, 2026-12-28: tope de consultas por usuario, #305), con `ESQUEMA_MINIMO` en 162 y las 13 funciones en el sello `b2a8e3f67b60`. Antes, la **162** (2026-12-26: requisitos recibidos, #302). Antes, la **156** (el corredor, 2026-11-30: la columna `tipo` de `modelos_de_ingreso`, #233), con `ESQUEMA_MINIMO` en 154. Antes, la **155** (el corredor, 2026-11-27). Lo que sigue es de antes: la **150** (marco-v36, el corredor, 2026-11-17; antes la 149, 2026-11-06; la 149 es la limpieza diaria del registro de
  pg_cron; no hay 137: la del PR 82 pasó a 139), y `ESQUEMA_MINIMO` está en 148 (el crudo en
  Storage). La 146 son los
  permisos por defecto de las tablas nuevas de `public` (PR 127). `auditar-seguridad.mjs` dio 79 de 79
  después de desplegar, «todo cerrado». La 140 sacó de la agenda la clave que la 139 dejó en texto plano.
- **Funciones:** sello **`65f32cf1641b`**, 13 de 13, desplegado el 2026-11-30 sobre el esquema 156: capacidad-v7 (#230). Antes, `1769091bdfff`, 13 de 13, el 2026-11-29 sobre el esquema 155: capacidad-v6 (#227). Antes, `7ba20475a343`, 13 de 13, desplegado el 2026-11-27 sobre el esquema 155: estructura-v33 (la cuota del hipotecario del BIESS como la informa Equifax). Antes, `760b7bd424b0`, el mismo día y sobre el mismo esquema: estructura-v32, hechos-v5 y el veredicto de riesgo sin conectar. Antes, `dd771515bdc0`, 13 de 13, desplegado el 2026-11-17 sobre el esquema 150
  (`despliegues`): marco-v36 y estructura-v21. Antes, `661445837c92` (2026-11-06): la lectura del crudo de Equifax
  desde Storage (#138). Antes, `03dc54558780` (el freno del
  predictor, #135; `auditar-seguridad.mjs`, 79 de 79) y `6d30f65ed598`:
  estructura-v19 (#133), y con él `consultar-equifax` con la acción `ordenar` (#130).
  Antes, `cc88fd66866f` (marco-v35 y estructura-v18, #129) y `ece1d189789d` (las sesiones 1 a 4
  de `docs/propuesta-fuentes-obligatorias.md`), y antes `59f5ef0466c9` (marco-v32). El núcleo de la API está desplegado y
  apagado para terceros. `API_SANDBOX` está puesto y el sandbox se probó de punta a punta el
  2026-10-31: Básico, Pro y Plus con los siete casos, sin filas en las tablas de personas. Con
  `2f30bffab7fd`, por la pantalla: la consulta corrió con c-79e1ac23 y el análisis reutilizó el de
  c-38661efd. La llamada real al modelo se midió con `36dbe4af0dde` (c-38661efd, marco-v30, USD 0,07),
  y **todavía no hubo una consulta buena de Proveedor_Info_1 seguida de su análisis con el código nuevo**.
- **Proveedor_Info_1 (2026-10-31):** contesta HTTP 500 en 41 de 52 fuentes en las tres consultas de
  c-79e1ac23 del 30 y el 31. El 28/10 pasó en 494 de 1.215 perfiles y antes casi nunca (33 el 25/09).
  El negocio confirmó que es un problema general: **por ahora Proveedor_Info_1 no se puede usar**.
- **Base de prueba (2026-10-31):** 244 personas en `research/base-prueba-2026-11/`, con perfil de 19
  fuentes buenas o más y Equifax de AWS, sin consultar a nadie. Pro y Plus ya están calculados con un
  crédito de USD 5.000 a 36 meses: Plus cambia 111 veredictos, todos para peor (Pro ve las cuotas de
  casi nadie). No es una base típica: cuota mediana de USD 2.857 contra USD 605 de todo AWS. El lote
  corrió el 2026-10-31 (245 análisis con marco-v30, USD 3,95, 0 fallidos): 53 aprobar, 179 revisar y
  13 negar. De los 53 aprobados, 42 no alcanzan en Plus y sólo 5 cumplen: el modelo no lee las cuotas
  de Equifax (`marco-v31` apagado). `cruce-flujos.csv` en esa carpeta; el crédito es igual para todos.
- **Versiones en producción hasta el 2026-12-23** (las de hoy, arriba): marco-v36 (2026-11-17) con Claude Sonnet 5.5 y el buró de la institución encendido,
  sin ningún análisis todavía; antes marco-v35 (2026-11-05; marco-v31 a v33 no llegaron a usarse, 0
  análisis; v34 es el texto sin buró). estructura-v21 (el último perfil de las 3.766 personas reales,
  recalculado el 2026-11-17); fuentes-v11 (2026-10-30); las 240 sintéticas quedaron en v3,
  perfil-laboral-v3, simulador-v4, capacidad-v3. La estructura y las fuentes salen de la base
  (`structure_version`, `fuente_version`); el resto, del código de `main`.
- **Personas (2026-10-28, `clients`):** 3.764 reales y 240 sintéticas. **1.191 reales son nuevas
  desde el 2026-10-21**, casi todas del lote de paridad del predictor del 2026-10-28 (1.176
  independientes de la base de AWS consultados a Proveedor_Info_1, base legal «Contrato NovaCredit: cartera
  con crédito vigente»; `docs/investigacion-predictor-de-ingresos.md`, 12.29). Entran en los totales
  de la cartera, la bandeja y Monitoreo como cualquier persona real, y 553 de sus perfiles quedaron
  con la respuesta incompleta de Proveedor_Info_1 (HTTP 502; punto 2.18). **Son cartera: no se marcan
  aparte** (negocio, 2026-10-29).
- **Análisis (2026-10-29, `analysis_results`):** 207 con marco-v28 (el último del 13/10) y 8 con
  marco-v30 (el último del 18/10), todos de personas reales; **ninguno nuevo desde el 18/10**. Los 73
  restantes son de versiones anteriores a la v28 (288 en total).
- **Equifax (2026-10-29):** 88 consultas, y **sólo 1 del ciclo vigente** (va del 18/10 al 17/11; las
  87 anteriores caducaron).
- **Modelo (2026-10-31, `gasto_del_mes`):** octubre lleva **USD 13,92 de los 10**, por el lote autorizado de la base de prueba, del presupuesto
  (3.037 llamadas, ninguna sin medir). Desde el 2026-10-20 las 940 llamadas son todas pruebas del
  vigía; no hubo análisis.
- **Control de seguridad:** 74 de 74 en orden el 2026-10-29 (`auditar-seguridad.mjs`, desde la
  carpeta principal), el primero después de la 138 y del despliegue del 2026-10-28. Sigue
  marcando como «INFO» que GitHub Pages no manda las cabeceras de seguridad (las trae la mudanza,
  punto 2.15).

- **Freno por consulta incompleta (2026-10-31, negocio):** el modelo no corre sin las 21 fuentes (20 desde el PR #244: sale la renta)
  obligatorias (`FUENTES`, `calidad-de-la-consulta.ts`). Alcanza a 769 de los 3.765 últimos perfiles
  reales, que hay que reconsultar antes de analizarlos, y 12 personas quedan a revisión manual. La bandeja
  («Consulta incompleta», 145), los lotes de consulta, la API y el vigía ya lo aplican (sesiones 2 a 4 de
  `docs/propuesta-fuentes-obligatorias.md`, sección 12, desplegadas el 2026-11-04). Falta la 5, lo que
  lee el modelo, con la versión del marco del predictor. El análisis de c-79e1ac23 del 2026-10-31 se hizo antes del freno y
  sigue guardado: se reemplaza al reconsultarla. Los tres perfiles de ese día dieron error en 41
  fuentes; parece una caída de Proveedor_Info_1, sin confirmar. El 409 se probó en vivo con c-79e1ac23
  el 2026-10-31: quedó `client.analyze_frenado` y no se llamó al modelo.

## Reestructuración del núcleo: ola 1 hecha (2026-11-13)

La propuesta de reestructuración del núcleo (2026-11-10) y su plan de 61 tareas viven en un doc privado de Claude: https://claude.ai/artifact/AdZJBTAUAc5tNTkwVkKnCd (pestañas «Plan de ejecución» y «Contrato del análisis premium»). El informe visual de ejemplo está en https://claude.ai/artifact/AmiHUuoqFvFNYEXdsswLqA. El negocio la aprobó con ajustes el 2026-11-11 y aprobó la ola 1 el 2026-11-12.

**Lo decidido (negocio, 2026-11-11):**
- CrediScope es un analista con IA y entrega una recomendación; decide una persona de la institución. Seis salidas: Aprobación Directa, Aprobar, Cambio de Condiciones, Aprobado con Requisitos (antes Condicionado, 2026-11-18), Revisar y Negar.
- Se diseña primero para la institución sin buró. Los datos de la institución son referencia cualitativa. El Laboratorio, el score estadístico y el lector de documentos quedan para después.
- Un mal comportamiento de pago recomienda negar salvo atenuantes medibles: hoy al día, endeudamiento a la baja, 12 meses o más de estabilidad, ingreso al alza.

**Decisiones del 18/11 (negocio, las 36 pendientes de los diseños; los documentos `estandar-de-la-institucion.md`, `capa-de-hechos.md` y `escalera-del-ingreso.md` las recogen):**
- Aceptadas como se recomendaron: R5, C1, I1, I3, I4, I6 a I11, S1, S2, S4, S6, D1 y O1.
- Distinto de lo recomendado: S5 («Aprobado con Requisitos», no «Condicionado»; la clave `condicionado` no cambia); S3 (en la v1 Cambio de Condiciones equivale a aprobar; el contrato y `COMPATIBLES_CON_HOY` ya lo reflejan, ningún caso del banco cambia); C3 (Aprobación Directa sin buró, activable por institución); C4 (garante y colateral son requisitos de cada institución; el modelo sólo menciona el patrimonio); C2 (carga del 40 al 60% según el riesgo, sobre el neto disponible del negocio); R6 (pensión alimenticia: tolerancia USD 300, por encima Revisar, agravante menor); D2 (b, validar con R1); D3 (b); D5 (una sola operación con la institución); D6 (unir Super y Diners); D7 (seguir bloqueando por todas las listas del proveedor); D8 (la lista de la ONU se puede usar: **el negocio lo confirmó el 18/11 y el documento escrito lo tiene el negocio**; guardarlo en `docs/cumplimiento/`, fuera de git, cuando lo entregue; **el cotejo del PR 168 hay que corregirlo aparte**, porque su texto decía que el uso no se permite).
- D4 (bancos sin buró): decidido con alcance acotado, el modelo nombra el atraso como «en atraso», sin días de cada operación. Nada en la capa de hechos ni en `api/openapi.yaml` da días al modelo cuando la fuente no los informa; no se cambió nada.
- **Abierto, pide propuesta:** R1 (demanda de cobro: antigüedad más proceso terminado, ¿sale del crudo o de la Función Judicial?); R2 y R3 (umbrales de mora por sector, parametrizados por institución: tarea adicional por institución); R4 (atenuantes y agravantes ordenados, con umbrales de monto y de tiempo); I5 (c de la cota por cuotas: c = 0,75 provisional; el negocio pidió una explicación más larga y quedó en la pestaña «Explicación de c = 0,75» del documento de la propuesta, a la espera de su respuesta). **Confirmado el 19/11:** la lectura de I2 como la opción (b) (ver `docs/escalera-del-ingreso.md`).
- **Ingreso adicional por corroborar** (pedido del 22/11): diseño en `docs/ingreso-adicional-por-corroborar.md`, sobre la escalera, con su seco (`scripts/medir-ingreso-adicional.mjs`: 1.607 de 3.766 con adicional material). A1 a A13 aceptadas por el negocio el 22/11 como se recomendaron; A14 (el predictor sobre un sueldo) abierta: el negocio pide medir el predictor sobre dependientes con ingreso extra antes de decidir. La construcción (C1 a C9) puede empezar.

**El estándar de la institución como dato (F14, 2026-11-22; fusionado en el #211, sin conectar):** `_shared/estandar/` trae la forma, las tres plantillas (Base, Conservadora y Optimista), el validador (un valor fuera de rango o una plantilla incompleta no se carga y dice cuál) y la configuración de una institución nueva con datos, sin tocar código. `evaluarEscalera()` puede leer de ahí la carga y las fracciones (`estandar`), con la misma salida de siempre en 252 casos de paridad. La tabla `estandares_de_institucion` es la migración 155, **aplicada el 2026-11-27** con el corredor (nada la lee todavía). El negocio aceptó el 23/11 los porcentajes de C2 por riesgo (nada los lee todavía), la prueba de estrés de la Aprobación Directa al 6,5% del saldo y los nombres de las plantillas: Base, Conservadora y Optimista.

**El veredicto de riesgo y las señales (E10, 2026-11-23; PR abierto, sin conectar):** `_shared/riesgo/` con las 14 decisiones de R2, R3 y R4 (el negocio las aceptó el 22/11, en `docs/estandar-de-la-institucion.md`, 2.6) como funciones puras sobre la capa de hechos y datos del estándar, con una prueba por decisión. El seco sin modelo está en `scripts/medir-riesgo.mjs` y su informe en el PR. Queda abierto lo que el proveedor no trae (días de bancos sin buró, lo vencido de una B o C y del IESS y el BIESS), las propuestas de 2.6 que el negocio no decidió y conectarlo con la versión mayor del marco.

**`quienDemanda()` no lee como persona natural a una entidad (estructura-v32, 2026-11-24; PR abierto, sin fusionar ni recalcular):** de 374 demandantes de cobro leídos como «persona», 29 son entidades (fondos, cooperativas «COOP.», comité, agencia, S.A. pegada, bancos pegados a otra palabra); 39 de 3.766 perfiles cambian (`riesgoJudicialCrediticio` y, en 3, `riesgoJudicialCivil`) y, sin buró, el nivel cambia en 1 persona con la Base, 1 con la Optimista y 3 con la Conservadora. Se despliega primero y se recalcula después (`recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil`), con el sí del negocio. **Para decidir:** ¿un fiscal que figura como demandante (8 demandas, 5 personas, sin efecto en el nivel) cuenta como entidad? (La otra pregunta, si la persona natural pesa más que una entidad de 3 a 7 años en la Conservadora, la cerró el negocio el 2026-11-25: no, ver el párrafo siguiente.) Las 85 demandas sin demandante son otro problema (de extracción) y siguen abiertas.

**La cuota del hipotecario del BIESS sin buró, como la informa Equifax (estructura-v33, 2026-11-27; fusionado en el #223, desplegado con `7ba20475a343` y recalculado ese día):** el negocio decidió que la verdad es la cuota de Equifax (una anualidad del saldo al 9,0%). La fuente de préstamos trae el saldo del cierre de febrero de 2026 (`fechaCorte`, siete meses antes de los perfiles); `cuotaHipotecariaComoEquifax()` lo lleva a hoy y da ±10% en el 97% de 112 hipotecarios de la cartera que están en AWS y en el 98% de 1.845 de AWS. Seco: cambian de veredicto 10 de 270 personas sin buró. Recalculado el 2026-11-27 (`recalcular-grupos.mjs --grupos=comportamientoBancario`): 3.766 de 3.766, 941 con contenido nuevo, 0 que no se reproducen (los recálculos de la v31 y la v32 se aplicaron antes). Queda abierto: (a) [resuelto: la capacidad subió a capacidad-v6 en el #227] si la capacidad sube de versión (`capacidad-v5` seguía; el veredicto cambia en 10); (b) un hipotecario con el fin posterior al corte del saldo y ya vencido (3 de 7 con fin pasado y saldo; probable plan pagado; detector `hipotecario-biess-vencido-con-saldo`); (c) la tabla de tasas del BIESS, por confirmar (casi no pesa); (d) el corte de la fuente de préstamos (siete meses). La nota de que el quirografario es de 2025-02-01 («veintiún meses») era un error de lectura: la fecha que trae está un año atrás del saldo (medido el 2026-11-28, ver el párrafo siguiente).

**La cuota del quirografario del BIESS sin buró, como la informa Equifax (2026-11-29; fusionado en el #230 y desplegado con `65f32cf1641b` el 2026-11-30; sin estructura nueva ni recálculo; capacidad-v7):** `cuotaQuirografariaComoEquifax()` (`capacidad-de-pago.ts`): la cuota de Equifax de un crédito del BIESS que no es de vivienda es la anualidad del saldo al 11,0% con los meses de calendario que quedan (tasa implícita mediana 10,99% en 22.585 cuotas de AWS), a la fecha del corte que informaría hoy (dos meses antes: 71% de 8.327 consultas). El saldo de la fuente de préstamos es del cierre de febrero de 2026 aunque su `fechaCorte` diga 2025-02-01; se le suma un año mientras no pase de hoy (`CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES`; el detector `corte-de-la-fuente-de-prestamos-distinto` avisa si la fecha cambia). Contra Equifax: de los 379 quirografarios que sigue listando, ±10% 99% (el negocio aceptó medir sobre ésos: «ok estoy de acuerdo»); con los 91 que ya no lista (52 pagados antes de tiempo, que la foto de febrero no ve, y 39 vencidos), «exactos» el 80%. **Decisiones del negocio del 2026-11-29:** el quirografario vencido con saldo cuenta la cuota del contrato sin pasar del saldo, igual que el hipotecario («ok de acuerdo»; 298 operaciones de 221 personas; la cuota tocó el tope del saldo en 40; ninguna sin monto o concesión), y el hipotecario pasa a meses de calendario y al corte de dos meses atrás («si hazlo asi»): su cobertura no cambia (97% en 112 pares y 98% en 1.845 de AWS, igual que antes) y 4 de 372 operaciones se mueven más de 1%. Seco con las tres cosas juntas (683 personas sin buró y con ingreso, de 938 con un hipotecario o un quirografario; hoy: alcanza 32, justo 13, no alcanza 638): **cambian de veredicto 6** (no alcanza → justo 2, no alcanza → alcanza 1, alcanza → justo 1, alcanza → no alcanza 1, justo → no alcanza 1); 4 por el quirografario solo y 2 por los dos tipos; el hipotecario solo, 0. Después: alcanza 31, justo 15, no alcanza 637. La cuota total de los quirografarios queda en 0,62 de la de antes. Queda abierto: (a) los créditos pagados antes de tiempo, que desde la foto no se ven; (b) la base interna del quirografario (20 operaciones) sigue como antes: sin pares en AWS para medirla; (c) la versión: este cambio es `capacidad-v7` y la escalera, sin conectar, pasa a `capacidad-v8`.

**La demanda de cobro de una persona natural decae con los años (E10, 2026-11-25; fusionado en el #222 y desplegado con `760b7bd424b0` el 2026-11-27; no sube ninguna versión):** el negocio decidió que pierde peso con las mismas ventanas que la de una entidad en cada plantilla y un nivel menos (Base y Conservadora: deteriorado dentro de la ventana, con observaciones hasta «pesa menos», después sólo se menciona; Optimista: con observaciones dentro de la ventana, después sólo se menciona). Antes valía lo mismo hasta `pesaMenosHastaAnios`. Va en el estándar (`deUnaPersonaNaturalMientrasPesaMenos`, en `estandar-forma-v1` sin subir la forma) y en `demandaDeCobro()`. Sin buró, el nivel cambia en 2 personas con la Base, 60 con la Conservadora (37 deteriorado → bajo, 14 mal comportamiento → deteriorado, 7 mal comportamiento → con observaciones, 2 deteriorado → con observaciones; 17 de las 60 tienen análisis del modelo: 16 «revisar» y 1 «negar», el caso de oro c-b03f091d, que en la Conservadora baja de mal comportamiento a deteriorado) y 0 con la Optimista. El veredicto de riesgo no está conectado: no hay nada que desplegar ni recalcular, y el perfil guardado no cambia.

**Lo medido en la ola 1 (2026-11-12 y 13):**
- El proveedor sigue caído: en una consulta de prueba con una persona autorizada contestaron 7 de 52 fuentes y fallaron 15 de las 21 obligatorias. La consulta se guarda con que conteste una sola fuente, y el resumen de la persona toma el último perfil aunque sea peor que el anterior.
- De 444 personas con recomendación: 96 aprobar, 322 revisar y 25 negar. De los 322 «revisar», 282 mencionan una deuda sin cuota informada y 195 un ingreso «Por confirmar» (conteo por palabras clave: es una cota).
- Con una definición amplia, 166 de 435 personas tienen mal comportamiento de pago; 116 es sólo por una demanda de cobro, sin distinguir su antigüedad.
- El PR 150 bajaría 92 de 95 aprobaciones a «revisar»: se recomienda cerrarlo y llevar la idea a la versión mayor del marco.
- Cotas del ingreso contra 28.906 ingresos validados de la originación: la cuota pagada al día sobre una carga de 0,75 cubre el 94,5%; el cupo de tarjetas sirve poco; una de cada diez personas aprobadas y sin mora paga en cuotas más del 61% de su ingreso validado.
- El lote de paridad no alcanza para mejorar el predictor sin buró: es todo de independientes y su crudo es posterior a los ingresos validados. Depende de la base grande pedida al proveedor.
- El respaldo crudo de Equifax tiene 50.620 respuestas JSON y 17.600 XML, de 59.529 personas (2026-12-16). Las 2.760 dirigidas del 2026-11-10 las confirmó el negocio el 2026-11-13. El estado, en el punto 9 de la sección 1.

**PR abiertos de la ola 1 y qué esperan:**
- #151, marco-v36 mínimo: revisado; espera marcarse listo y el sí a fusionar. Fusionarlo activa v36 y pide la migración 150 antes de desplegar (la secuencia está en su descripción).
- #157 (control del crudo con crudos inventados), #158 (base imponible desde el impuesto a la renta) y #159 (banco de casos de oro, 25 casos): revisados, esperan el sí a fusionar.
- #156, mediciones del predictor, ya con sus cuatro arreglos. El #155 no se fusiona como está: hay que rehacer la especificación con la escalera de evidencia, el nivel sin buró y las cotas.

**Sigue (ola 2, con el sí a fusionar y desplegar v36):** el corredor del banco de casos, el despliegue de estructura-v21 con su recálculo, el diseño del estándar por institución, el de la capa de hechos y el de la escalera del ingreso.

**Capa de hechos, grupo 1, etapa B (estructura-v25, E4; 2026-11-19, PR abierto):** process.ts arma bancos, retail, el registro de deudores, el BIESS y cooperativas desde los hechos, y una fuente caída deja el campo en null con `camposSinDato`. Seco: 672 de 3.766 personas cambian, todas por el «sin dato» (`docs/capa-de-hechos.md`, 4.1). Espera el sí a fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=comportamientoBancario,comportamientoCooperativas`). Para la versión mayor del marco (v37): que el modelo lea el null y la marca (sacar `conLosValoresDeAntes()` de `armarPerfilDelModelo()`, con su texto en el marco) y decidir si la capacidad de pago avisa también una fuente `faltante`.

**Capa de hechos, grupo 3, etapa B (estructura-v27, E6; 2026-11-20, PR abierto):** process.ts arma el riesgo judicial (cobro, civil y seguridad ciudadana) desde los hechos, el control de bloqueo toma de ellos su hallazgo de seguridad ciudadana y una fuente caída deja el campo en null con `camposSinDato`. Seco: 768 de 3.766 personas cambian, todas por el «sin dato»; el bloqueo da 0 y 0 (24 y 16). Espera el sí a fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil,riesgoSeguridadCiudadana --bloqueo`). Para la versión mayor del marco (v37), además de lo del grupo 1: que el modelo lea el null y la marca de los tres grupos judiciales, y decidir si una fuente judicial caída sin delito debe salir como un aviso del control (hoy no hay hallazgo y la consulta queda incompleta). `pensionAlimenticia` (pn_supa) no trae al obligado y ninguno de sus registros cuenta (668 registros en 488 personas, 0 con obligado): su caída no deja las pensiones sin dato (668 personas sin dato, no 705).

**Capa de hechos, grupo 4, los ingresos, etapa B (estructura-v31, E7; 2026-11-20, PR abierto):** process.ts arma `fuentesIngreso` desde los hechos y deja de llamar a `analizarFuentesIngreso()` (la llama el grupo, una sola vez; las reglas no se mudaron). Una fuente caída deja el campo en null con `camposSinDato` (los del `detalle` con nombre con punto). Va con la **migración 154** (`grupo_de_antes()` y `refrescar_resumen_por_persona()`): la bandeja, Monitoreo y Fuentes de ingreso leen `fuentes_ingreso` del resumen y con el null cambiaría el segmento de 694 personas. Seco: 694 de 3.766 cambian, todas por el «sin dato»; el predictor (variables, selector y columnas) da lo mismo en las 3.766; el bloqueo da 0 y 0. Espera el sí a migrar (la 154), fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=fuentesIngreso --bloqueo`), en ese orden. Con esto el grupo 4 queda entero en etapa B. Para la versión mayor del marco (v37): que el modelo lea el null y la marca de `laboral` y `fuentesIngreso`; y decidir si el segmento «sin dato» (hoy `sin_datos` para el modelo y las pantallas) debe mostrarse como tal.

**Capa de hechos, grupo 4, parte laboral, etapa B (estructura-v30, E7; 2026-11-20, PR abierto):** process.ts arma `laboral` desde los hechos y una fuente caída deja el campo en null con `camposSinDato` (antes: «sin empleo», 0 empleadores o «sin RUC»). Va con la **migración 153** (`valor_de_antes()` y `refrescar_resumen_por_persona()`): con un `empleosActuales` en null de JSON la función viva falla. Seco: 678 de 3.766 personas cambian, todas por el «sin dato»; el predictor (nivel 1) da lo mismo en las 3.766; el bloqueo da 0 y 0. Espera el sí a migrar (la 153), fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=laboral --bloqueo`), en ese orden. **Falta `fuentesIngreso` (el siguiente PR):** `process.ts` sigue llamando a `analizarFuentesIngreso()` y el grupo `ingresos` lo vuelve a llamar (corre dos veces); la decisión es mantener esa función como la única implementación y que `process.ts` tome el resultado de los hechos. Sus lectores son la bandeja, Monitoreo y Fuentes de ingreso (`fuentes_ingreso` del resumen) y las pantallas de ingresos, que leen listas (`fuentes`, `senalesDeEscala`, `paraConfirmar`) que con el null habría que proteger. Para la versión mayor del marco (v37): que el modelo lea el null y la marca de `laboral`.

**Capa de hechos, grupo 2 (historial con la institución), etapa B (estructura-v29, E7; 2026-11-20, PR abierto):** process.ts arma `comportamientoInterno` desde los hechos (una sola operación, D5) y una base interna caída deja los siete campos en null con `camposSinDato`: hasta la v28 la tarjeta decía «No es cliente interno» de alguien a quien no se pudo mirar. Seco: 648 de 3.766 personas cambian, sólo `esClienteInterno`, todas por el «sin dato»; el bloqueo da 0 y 0. Espera el sí a fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=comportamientoInterno --bloqueo`). Para la versión mayor del marco (v37): que el modelo lea el null y la marca de este grupo (sacar `conLosValoresDeAntes()`).

**Capa de hechos, grupos penal y de cumplimiento, etapa B (estructura-v28, E7; 2026-11-20, PR abierto):** process.ts arma `riesgoPenal` y `cumplimiento` desde los hechos, el control de bloqueo toma de ellos todos sus hallazgos (ya no lee el crudo) y una fuente caída deja el campo en null con `camposSinDato`. Arregla la tarjeta de «Riesgo Penal / Fiscalía», que con la fuente de denuncias caída decía «sin denuncias» (c-dfeb4f7c). Seco: 753 de 3.766 personas cambian, todas por el «sin dato»; el control entero da 0 y 0 (79 bloquean antes y ahora). Espera el sí a fusionar, desplegar (`--funciones`) y recalcular (`recalcular-grupos.mjs --grupos=riesgoPenal,cumplimiento --bloqueo`). Para la versión mayor del marco (v37): que el modelo lea el null y la marca de estos dos grupos (sacar `conLosValoresDeAntes()`), y decidir si una lista de control o la lista negra caídas deben salir como un aviso del control (hoy no hay hallazgo y la consulta queda incompleta: lista negra sin dato en 663 personas).

**Capa de hechos, E8: Super y Diners (estructura-v26, D6; 2026-11-20, PR abierto):** la operación que viene en las dos listas se cuenta una vez (`ban.union@1`). Medido sobre las 3.766: ninguna viene en las dos (Diners trae sólo a BP Diners, que Super no trae), así que ningún perfil cambia y no hace falta recalcular. Espera el sí a fusionar y desplegar (`--funciones`), junto con la v25 o después.

**Capa de hechos, E9: la conciliación entre fuentes (2026-11-20, PR abierto):** los 16 puntos de la sección 6 de `docs/capa-de-hechos.md`, con su estado en la sección 10. Se sumaron cinco diferencias sin cambiar ningún valor (`dif.inst.posible_en_bancos`, `dif.biess.cantidad`, `dif.tra.posible_repetida`, `dif.ide.nivel_de_educacion` y `dif.end.bancos`; la del PEP vino con el grupo de cumplimiento); seco sobre las 3.766: el perfil entero y el bloqueo iguales a estructura-v28, sin versión nueva ni recálculo. Lo que más pesa: la operación con la institución ya figura en la deuda de bancos en 1.606 de 2.529 personas con una vigente. Esperan decisión del negocio las ocho de la sección 10.5 (las que cambian un valor: el obligado, 19 personas; el nivel de educación, 227; el reloj de la consulta, 3.232 perfiles si se rearman hoy). No hay fuente directa del SRI: queda listo para el frente D (10.4). Espera el sí a fusionar; no hace falta desplegar para medir, pero el código va con el próximo `--funciones`.

**Capa de hechos, grupo de patrimonio, etapa A (2026-11-22, PR abierto):** `hechos/grupos/patrimonio.ts` emite los 12 campos de `patrimonio` (vehículos, inmuebles e inversiones; pólizas y siniestros son de tránsito) con dos reglas que eligen: el colateral de cada vehículo (`pat.colateral@2`, que cita el precio de mercado y descarta el avalúo) y los tipos comerciales. Seco sobre las 3.766: 45.192 de 45.192 campos iguales, 0 registros que no resuelven, 0 recuentos que no cuadran, el perfil entero igual a origin/main. `process.ts` no cambió: sin versión nueva ni recálculo. **Para la etapa B (otro PR, con el sí):** 1.515 personas tendrían algún campo sin dato, 853 sólo por inversiones; antes, decidir si el `faltante` de inversiones (939 personas) es su «no hay» o una caída, como dice hoy `FUENTES` (`docs/capa-de-hechos.md`, 4.5). **Para la v37 (P61):** que al modelo no le llegue `valorAvaluoVehiculos` y el marco pierda su oración (264 caracteres); difieren del colateral en 1.464 de 2.196 personas con vehículos, aunque el modelo ya sigue la regla (2 de 460 análisis mencionan el avalúo). Decidir también si dejan de llegar las tres sumas de precios. Espera el sí a fusionar; no hace falta desplegar.

**Capa de hechos, E11: las lecturas, fuera del marco (2026-11-20, PR abierto):** 27 lecturas deterministas (`lec.*`) en `hechos/senales/lecturas.ts`, funciones puras sobre los hechos que citan lo que leen, con su prueba; el inventario de las 83 reglas de marco-v36 (y 15 de la sección del buró), con lo que es lectura, definición, estructura, criterio o redacción, en `docs/capa-de-hechos.md`, 11.1. **No llegan al modelo**: el marco y el mensaje al modelo dan igual byte a byte en las 3.766 personas (`scripts/medir-lecturas.mjs`), y el perfil entero y el bloqueo, iguales a estructura-v28 (`comparar-hechos.mjs`). Sin versión nueva ni recálculo. Para la versión mayor del marco (v37): los 20 tramos de `hechos/senales/marco-v37.ts` (8.016 de 40.209 caracteres, ~3.380 tokens) salen, vuelven tres líneas de criterio, y entran las lecturas de cada persona (11.3). Fusionado (#197). El negocio decidió el 2026-11-20 (11.2, `lecturas-v2`, PR aparte): los años de una demanda de cobro se cuentan con el día del análisis, y las casas comerciales cuentan para «sin mora vigente». P53, P54 y P63 resueltos en `lecturas-v3` (2026-11-22, PR aparte, abajo); pendientes: P60 (el grupo de seguridad social, en etapa A: ver abajo); P61, el grupo de patrimonio en etapa A (arriba) y la propuesta para la v37; P67 se cierra sin código (negocio, 2026-11-22): el comportamiento con la institución es sólo información para el modelo, sale de un modelo interno de la institución, no entra en ningún cálculo y sus categorías no se clasifican (11.1). La sección del buró espera el contrato neutro (sección 7).

**Capa de hechos, grupo de seguridad social, etapa A (2026-11-22, PR abierto):** `hechos/grupos/seguridad-social.ts` emite los 10 campos de `seguridadSocial` con su procedencia (`docs/capa-de-hechos.md`, 4.5); militares y policías salen de `fuerzas-armadas-policia.ts`, sin copia. Seco sobre las 3.766: paridad 37.660 de 37.660 campos, 0 registros que no resuelven, el perfil entero igual a estructura-v31. Sin versión nueva ni recálculo. **Falta la etapa B** (PR aparte, con el sí del negocio): `process.ts` lo arma desde los hechos y una fuente caída deja el campo en null con `camposSinDato`. Antes hay que decidir qué es `faltante` en `afiliacionIess` (2.431 de 2.567 en el respaldo del 2026-10-03): el perfil lo lee como «no se pudo» (null, P60) y `FUENTES` como «no hay». Con el perfil, ~95% de las personas tendría `afiliadoIessActivo` sin dato. P60 sale del marco con la v37, cuando el modelo lea la marca.

**Capa de hechos: P53, P54 y P63 y el grupo de identidad en etapa A (`lecturas-v3`, 2026-11-22, PR abierto):** con el sí del negocio a lo recomendado (el nivel de educación más alto de los dos, y el técnico superior cuenta como tercer nivel). El grupo de empleo emite la relación de cada empleo vigente con su patrono (`lab.empleos_actuales.relacion`); tres lecturas nuevas (`lec.lab.posible_negocio_familiar`, `lec.lab.empleos_con_terceros`, `lec.ide.tercer_o_cuarto_nivel`); el grupo de identidad, lleno en etapa A con `ide.nivel_educacion.mas_alto` (la decisión 4 de 10.5) y `dif.ide.nivel_de_educacion` mudada de `conciliacion.ts`. Seco sobre las 3.766: perfil entero, bloqueo y mensaje al modelo iguales; 2 personas donde el mensaje de hoy dice «posible negocio familiar» de lo que por el RUC es su propio negocio (`docs/capa-de-hechos.md`, 11.5). Sin versión nueva ni recálculo. P63 en esas 116 personas lo decidió el negocio («se cumple», abajo); queda la etapa B de identidad (con la decisión 6 de 10.5). Espera el sí a fusionar.

**Decisiones del negocio del 2026-11-22 y 23 (R2, R3, R4, E9, «faltante» y P63):** las anotan la pestaña «Decisiones
pendientes» del doc de la propuesta y `docs/capa-de-hechos.md` (10.5 y 4.5). **Destraban F14 y E10.** Todas siguen lo
recomendado en la pestaña «Propuesta R2, R3 y R4», salvo dos:
- **Mora vigente (R2 y R3):**
  - se compara sólo lo vencido de más de 30 días;
  - sin buró, en bancos manda la letra (B1 a C2 Revisar, D y E Negar);
  - entre sectores manda el peor, sin sumar;
  - el IESS y el BIESS van en SBS, por días;
  - los umbrales van en dólares, revisados cada enero;
  - el tramo Revisar sale Aprobado con Requisitos con el certificado de estar al día, si la capacidad alcanza;
  - con mora de hoy en Negar, la IA sube como mucho hasta Revisar.
  - **R2-5 (más de 90 días con monto chico) quedó sin preferencia**: se construye con la recomendada (mínimo Revisar)
    como provisional.
- **Historial (R4):**
  - el retail de julio de 2025 es historial;
  - está superado si hoy está al día en todo y tiene una deuda formal al día de USD 500 o más;
  - el decaimiento es a 6, 12 y 24 meses;
  - la demanda de cobro baja un tramo si la mora está superada, después de R1;
  - el orden propuesto de los atenuantes y agravantes;
  - para subir hace falta citar uno de los tres primeros atenuantes.
- **E9:** la 1, la 2 y la 6 se aceptaron; la 3 y la 5 se cerraron.
- **Inversiones:** tres estados, con el capital aportado en cada compañía y el total.
- **Regla general de `faltante` para todas las fuentes:** es «no hay» sólo si la fuente nunca contesta vacío y llega
  sin mensaje de error. Seguimiento: guardar el mensaje para separar los casos mezclados de SERCOP y de renta.
- **P63:** «se cumple» en los 116 con el Registro Civil en tercer o cuarto nivel.
- **Afiliación al IESS, distinto de lo recomendado:** el negocio pidió validarla con la fuente directa
  coberturasalud.msp.gob.ec, que va al frente D, sin evadir barreras contra robots. Mientras tanto su `faltante` es
  «la fuente no respondió».

## 1. Lo que Claude puede hacer ya

1. **Laboratorio, paso 1: registrar el Universo.** Falta registrarlo como solicitudes reales
   (cartera propia, sin institución); el negocio dijo el 2026-10-13 que se retomaba la semana del
   2026-10-19, y esa semana pasó sin que entrara nada del Laboratorio a `main`. **Queda sin fecha**
   (negocio, 2026-10-29). Importa porque sin él no hay punto de partida para la reconsulta del 25/12.
   Lo hace Claude en una sesión (`docs/laboratorio-guia.md`, paso 1; sin pantallas nuevas hasta
   el paso 4). Se verifica con los conteos por origen y por análisis; antes hay que decidir el
   t0 de los 200 del lote del 07/10, que se analizaron sobre la consulta del 03/10.
2. **API para la institución, Fase 1: construida, desplegada y apagada para terceros** (2026-12-29, PR 312, 315 y 318 a 322; migraciones 165 a 168;
   sello `8039bad3e0dd`, 13 de 13). Atiende sólo la sesión de un administrador. Las credenciales no se atienden hasta poner `API_CLIENTES=activo`.
   **Probada en producción el 2026-12-29** (sello `b559b67ee110`, antes de la etapa 3) con 12 evaluaciones simuladas: los ocho casos dan lo que dice la
   especificación, en unos 3 segundos y con 9 a la vez; andan la idempotencia, la decisión y los tres módulos. No dejó filas en `clients` ni gastó Equifax
   o modelo. api-v1 no tiene CORS: se probó desde un servidor local (puerto 5173) que le pasa los pedidos.
   **Falta probar:** la CPU y la memoria de `POR_INVOCACION = 4`.
   **Básico sin monto ni plazo, corregido y probado en producción** (2026-12-30, PR 349, sello `22e8c08fb1cc`, c-40d771e1, desde la pantalla): Revisar,
   420, con el crédito de referencia, en 56 segundos, una llamada al modelo y sin consultar a Equifax. Antes medía un crédito de USD 0 y cortaba; el
   sandbox no lo ve, porque saltea ese cálculo. Costó unos USD 0,12 (26.149 tokens de entrada y 6.657 de salida), no los USD 0,07 estimados.
   **Lo que dejó esa prueba, corregido y sin publicar ni desplegar:** la pantalla dejaba de mirar a las 8 vueltas (unos 45 segundos) un paso que corre
   otro pedido, y seguía en «En curso» con el análisis ya guardado: ahora espera 6 minutos y, si no termina, lo dice (`src/lib/avanceDeLaSolicitud.js`).
   Se reprodujo con una base simulada; por qué ese paso lo tenía otro pedido no quedó confirmado. Y un error a mitad del análisis cierra su fila de
   `ingestion_runs` como `fallido`. **Queda** una sola fila abierta, la de ese día (`4bdd0f82`), que se cierra a mano.
   **Decidido por el negocio el 2026-12-29 y en producción (PR 340):** la evaluación se puede cancelar mientras no terminó (antes, las 4
   intentadas dieron 409) y, si el modelo no contesta a tiempo, se entrega sin recomendación en vez de fallida (D5).
   La cancelación se probó en producción el 2026-12-30 con la persona simulada que demora: en proceso, quedó cancelada, también al repetir el
   pedido. La entrega sin recomendación sólo tiene pruebas automáticas.
   **El tope quedó en 300 evaluaciones por día** en producción. Una base nueva nace con 2.000 (la 167): se ajusta al dar el alta.

   **Antes de encender las credenciales:** comprobar que `cf-connecting-ip` llega y que no la puede escribir quien llama, fijar `API_URL`, y
   comprobar que la función resuelve nombres con `Deno.resolveDns` (si no, no sale ningún aviso firmado).
   **Decide el negocio** cuándo encender las credenciales.
   `recibirPerfil` se valida y no se entrega: espera el permiso de Proveedor_Info_1 (3.3).
3. **La API: lo que la especificación dice y el código no hace.** Las validaciones de `/capacidades-de-pago` están hechas
   (`modulos-de-la-api.test.ts` compara la puerta con cada esquema). Queda el adicional del dependiente con RUC activo:
   `estimar-ingreso` se lo contesta a la pantalla y `EstimacionDeIngreso` no lo tiene, así que la API no lo entrega.
   Sumarlo como campo opcional lo decide el negocio.
4. **`recalcular-grupos.mjs` no tolera un corte de red.** Con 3.766 crudos en el depósito, cuatro corridas en seco se cayeron por un
   `ECONNRESET` (2026-12-26), y cuatro procesos a la vez saturaron la base al escribir (50 fichas de 3.747, repetidas después). Falta que
   reintente las lecturas y que baje varias a la vez con un solo escritor.
5. **Probador de Equifax:** hecho el 2026-12-25; prueba las 279 respuestas guardadas y todas dan bien.
6. **Cobertura de deuda de Proveedor_Info_1 contra Equifax.** Medido el 2026-10-31 sobre 91 personas con
   las dos fuentes, con el crudo guardado: en bancos, con el mismo corte, 20 de 23 cuadran al dólar.
   Las 3 restantes tienen atrasos y difieren entre 1,5% y 2,7%, sin explicar. Unas 60 tienen cortes
   distintos y no se comparan sin reconsultar. Los 4 casos de la sección 9 de
   `docs/propuesta-estructura-equifax.md` quedaron explicados: aperturas posteriores al corte, BIESS
   (va en otra fuente de Proveedor_Info_1) y comercial. Las 63 filas de retail traen el corte de julio de 2025.
   Importa: sostiene «un solo buró por institución».
7. **Base de una institución nueva desde cero.** Probada en un proyecto vacío de Supabase el 2026-12-29
   (`docs/alta-de-una-institucion.md`, sección 5): esquema igual al de producción, funciones, 503 y control de seguridad 86 de 86.
   La línea base está en la 168. **Sin probar:** el primer usuario, publicar los modelos de ingreso y el sitio (pasos 8, 10 y 12):
   se prueban con la primera institución.
8. **Hoja de ruta de la auditoría externa (E6 a E26).** Recuento hecho el 2026-12-25: el estado de cada punto y el orden
   propuesto, en `auditoria/2026-12-25-recuento-e6-a-e26.md` (fuera de git). E12 (PR 294), E14 y la cédula de E16 (migración 161), hechos. E8 (tope de consultas por
   usuario, migración 163), en producción desde el 2026-12-28 (PR 305).
   **Las fuentes con menos datos, medidas el 2026-12-28** (30 personas que traían los tres datos en septiembre u octubre, reconsultadas):
   - `afiliacionSiisspol` y `deudasEmov` contestan (30 de 30, con datos del día). El 25/12 llegaron vacías en dos de cada tres y no se sabe por qué.
   - Fallan en la fuente: `licenciaConducir` (20 de 30, «WARN») y `deudasAnt` (12 de 15, HTTP 500). También se pierden la renta (8 de 12, E005) y la
     base interna (4 de 30, HTTP 500). El ingreso estimado no cambió en ninguna.
   - `listaNegra` no trajo ningún registro en unas 720 consultas desde el 25/12 (antes, cerca del 1%): `c-77c9533b` quedó sin su bloqueo al
     reconsultarla. Desde el 2026-12-28 una lista vacía mantiene el bloqueo que ya se había visto (PR 311): reconsultada ese día, volvió a
     quedar bloqueada, con la fecha en que se vio (2026-10-28). Si el proveedor confirma que salió de la lista, lo levanta el administrador (PR 323). Falta su
     respuesta.
   - `tieneLicenciaVigente` no mira la fecha de vencimiento.
   - **No reconsultar la cartera** mientras tanto: el último perfil queda con menos datos que el anterior. Lo que sigue pide el sí del negocio, porque cambia la base.
9. **Respaldo local de las consultas crudas de Equifax de la base de AWS** (pedido del
   negocio el 2026-10-22; el negocio ya avisó a quien administra la base). El JSON quedó **en
   pausa desde el 2026-11-30** con **50.620 consultas de 44.038 personas**; desde el 2026-12-02
   se baja el XML de 2022 en adelante (**17.600 consultas al 2026-12-16**), todo en `research/ingresos-aws/crudo-equifax/` (fuera de git). El
   2026-11-24, sobre el JSON, el negocio autorizó bajar
   30.000 más «de a poco»; quedó en 14.050 porque la base de AWS dejó de contestar dos veces
   en el mismo punto (id 385.655), y el negocio decidió parar. El 2026-11-25 autorizó 2.500 más y del 26 al 30, 9.000 personas más (10.650 consultas), que se bajaron sin problema
   en lotes de 25 cada 2 minutos. Cada tanda nueva, con un sí del negocio. Las tandas, lo que está en Storage y en
   la base, el ritmo medido y cómo retomar: `docs/base-aws-originacion.md`, sección 4. Las
   30.060 JSON bajados desde el 2026-11-09 y los XML no entraron en la subida a Storage ni en la
   migración, y ningún guion lee todavía el XML. Equifax autorizó reutilizar sus consultas pagadas
   (`docs/equifax.md`).
10. **El marco y el JSON del modelo, en paralelo a la API** (decisión del 2026-10-21: el
    modelo sigue leyendo solo el perfil en la primera entrega de la API). Se lanzó un
    agente con Opus en su propio worktree (`.claude/worktrees/agent-a2c7577caaf0cb832`, rama
    `worktree-agent-a2c7577caaf0cb832`) que cortó por el límite de uso sin avanzar (un solo
    archivo tocado, `nombres-ingresos.ts`, sin commitear). Se retoma con el mismo brief:
    diseño del JSON de envío (solicitud, cuota, capacidad con `cumple`, Equifax), afinar el
    texto del marco con `docs/observaciones-del-negocio.md`, versión nueva apagada, sin llamar
    al modelo ni a Equifax sin autorización con la cifra.
11. **Deuda técnica sin urgencia** (la hace Claude cuando toque el área):
   - retirar `humanizarTexto()` con una versión nueva de fuentes que guarde meses y dólares
     con el formato de la casa, y recalcular;
   - volver generadas por la base las cinco columnas `fuente_*` (regla 8 de CLAUDE.md);
   - estilos en línea a clases (1.776 en 124 archivos); Excel de un lote en el servidor
     pasadas las mil personas; `comparar-razonamiento.mjs` que lea el buró.
12. **Equifax: la ventana de 24 meses y los saldos del comercial (PR 106).** El código está hecho
    (2026-10-31): la ventana sale del corte
    del reporte (`_shared/equifax-ventana.ts`, `equifax-estructura-v2`), el detalle actual del
    comercial lee `saldo_deuda` como lo por vencer (`equifax-tablas-v3`) y la pantalla suma la fila
    «Suspensión definitiva» del RUC. Desplegado con `8a778f905f10`. Falta:
    - **Rehacer lo guardado con `node scripts/cargar-tablas-equifax.mjs`, `--seco` antes.** Dos
      condiciones: (a) **`migrar-equifax-aws` ya terminó** (2026-10-31: 3.542 crudos migrados, todos
      sin tablas). **Cuidado:** esas 3.542 cuentan como «sin tablas», y `cargar-tablas-equifax.mjs`
      sin filtro les derivaría ~300 filas a cada una (más de un millón de filas, cientos de MB) y
      volvería a llenar la base de 500 MB: usar `--consulta=<uuid>`, o excluirlas con un filtro
      nuevo, antes de correrlo; (b) el guion lista
      las consultas sin paginar (`scripts/cargar-tablas-equifax.mjs:92`) y PostgREST corta en
      1.000: dice «consultas guardadas: 1000» cuando hay más de 2.200, así que hay que paginarlo
      (`traerTodas()`) antes o rehace sólo las más viejas.
    - **La pantalla sale al fusionar**, así que hasta el reproceso la franja (nueva) y los
      contadores de la estructura (vieja) pueden no coincidir, y el comercial seguirá mostrando
      «no cuadra» con los saldos viejos.
    - **La historia mensual del comercial queda sin conciliar**: ahí `saldo_deuda` se comporta como
      en bancos y unos 2.000 meses no cuadran con `deuda_historica` por ninguna lectura. Va como
      pregunta a Equifax (`docs/equifax-pedido-de-diccionario.md`, 3.1 a 3.3), igual que el
      significado de `total_vencer` en el comercial y si el último mes de la evolución es siempre
      el corte (en 13 consultas con detalle no viene).
    - **`probar-equifax-tablas.mjs` conserva 3 fallas que ya estaban** (score, estado de cartera y
      consultas recibidas, 61, 61 y 60 de 62): no son de este cambio y siguen abiertas. La
      paridad con AWS no bajó en ninguna variable (`s_consumo` y `saldo` subieron). Subir sus
      umbrales queda a criterio del negocio.
13. **estructura-v16 (PR 105): historial de empleos, BIESS y corte del retail.** Desplegado con
   `8a778f905f10` y recalculado el 2026-10-31: 3.765 de 3.765 escritos y un seco posterior que da 0
   a escribir y 0 que el crudo no reproduzca. Queda:
   - **`recalcular-fuentes-ingreso.mjs` estaba frenado igual**: `recalcular-grupos.mjs` fallaba con
     `statement timeout` en la paginación de `client_profiles` (`count=exact` con `offset`). El PR lo
     arregla (paginación por `id`, hasta una página vacía) en los dos, y el segundo está probado sólo
     en seco. Siguen con `count=exact` y `offset`, sin arreglar, `validar-perfil-del-modelo.mjs`,
     `detectar-atipicos.mjs`, `explorar-crudo.mjs`, `procesar-reconsultas.mjs` y
     `simular-un-anio.mjs`: si fallan igual, el mismo arreglo.
   - **Efecto en la capacidad de pago:** `tieneCreditoIessBiess` pasa a verdadero en 308 de 918
     personas con créditos formales, y `capacidad-de-pago.ts` suma entonces «Préstamo del IESS o
     BIESS» a las deudas sin cuota en esas personas. Con el saldo nuevo podría mostrarse la
     cifra; no se tocó.

## 2. Espera una decisión del negocio

000. **El módulo de reglas (2026-12-24).** El levantamiento está hecho: `docs/levantamiento-de-reglas.md`, desde
   `_shared/reglas/`. El negocio aceptó: la institución propone y activa dentro de topes, queda el usuario que
   hace el cambio y, en texto, quién lo autorizó; simulación obligatoria con ventana de tiempo; rige desde el
   día siguiente y sólo para análisis nuevos; estructura por producto; el texto del marco, el margen y los
   parámetros de la IA los ajusta sólo CrediScope. La pantalla para ver y comparar
   (paso b) es Configuración › Modelo de riesgo, sólo consulta y sólo para la administración. Sigue el paso c: editar,
   simular y aprobar, con marco-v37 en producción; antes de darle acceso a una institución, sus reglas «sólo
   CrediScope» no pueden viajar en el paquete de la pantalla. Falta decidir:
   - **Los 13 parámetros que no hacen nada**, uno por uno: conectar o quitar (la lista, en el levantamiento).
   - **OFAC en tres casos (estructura-v38, negocio, 2026-12-24)**: hoy bloquea a 10 personas y 9 son otras. Se despliega
     junto con marco-v37 y después se recalcula (`recalcular-grupos.mjs --grupos=cumplimiento --bloqueo`). Falta que el
     responsable de cumplimiento de la institución confirme que un registro con otro apellido no limita.
   - **La carga según el riesgo (60/50/40) rige con marco-v37** (el negocio corrigió la pausa el 2026-12-24): con la Base, los Aprobar suben de 515 a
     592. La capacidad que se muestra ya la usa (`capacidad-v10`, en producción). Cómo paga quien ya tiene una carga de 50% o 60%: medido, no paga peor (`estandar-de-la-institucion.md`, 7.10); repetirlo con más meses de historia.
   - **La pantalla de Fuentes**: pasar al módulo el nivel y el encendido de cada fuente, con versión y simulación;
     los campos que lee la IA, sólo CrediScope; lo que ve el analista queda donde está.
   - **Enviar al modelo sólo la parte del marco que le toca a la persona** (`componerMarco()`): falta llevarla a
     marco-v37 y validarla con el banco de casos.

00. **Lo que dejó la primera revisión de datos (habilidad `revision-de-datos`, 2026-11-05).**
   - **estructura-v19: aplicada el 2026-11-05** (PR 133, funciones en `6d30f65ed598`, 3.766 perfiles
     recalculados). El perfil laboral cambió en 20 personas, y `cargo-vigente-sin-aporte-vigente` bajó de 17
     a 0. No volvió ninguna regresión, `validar-perfil-del-modelo.mjs` da 0 fallas y
     `auditar-seguridad.mjs`, 79 de 79.
   - **Los 85 análisis que dicen «sin atraso» con A2 o peor no se rehacen** (negocio, 2026-11-05). Son
     de marco-v30 o anterior y quedan en la bandeja como están. El detector
     `atraso-leido-como-sin-atraso` los sigue contando, por marco.
   - **El predictor sobre consultas incompletas: sí afecta** (medido el 2026-11-05 sin guardar,
     `estimar-ingresos-en-lote.mjs` y una simulación). `estimar-ingreso` no aplica el freno, y 624 de las
     2.061 estimaciones de la cartera serían de consultas incompletas:
     - En 532 faltan a la vez la identidad (`general`) y los aportes (`basesInternas`). Sin aportes no se
       sabe si la persona tiene un ingreso verificado, que es lo primero que decide el selector. Sin edad
       ni sexo, en 694 perfiles completos la estimación baja en mediana un 13%, cambia más de 20% en el
       19% y cambia el lado de USD 1.000 del mínimo al 90% en el 39%.
     - En 56 faltan sólo otras obligatorias (denuncias, listas). En 23 personas con una consulta completa
       anterior, la razón mediana del valor central es 0,97.
     - **Freno decidido por el negocio y construido el 2026-11-05.** No se estima si no contestó
       `general`, `basesInternas` o `contribuyente` (`FUENTES_DEL_PREDICTOR`, motivo
       `consulta_incompleta`), y las demás obligatorias no frenan. Medido sin guardar: los estimados
       bajan de 2.061 a 1.493, con 666 en `consulta_incompleta` y ninguno sin edad ni sexo. Desplegado
       el 2026-11-05 (`03dc54558780`), sin probar en vivo: la función exige la sesión de un analista. Se
       prueba con la primera estimación de una consulta incompleta, que debe contestar
       `consulta_incompleta` sin guardar fila. El detector `estimacion-sobre-consulta-incompleta` es de regresión.
   - **Dos RUC que el SRI da activos** (c-0be1e991, c-74997fb7, revisados por el negocio el 2026-11-05).
     El SRI coincide con Equifax: ACTIVO, con la misma fecha de cese y un reinicio en 2025 (18/07 y
     23/10). El crudo de Proveedor_Info_1 del 2026-10-03 no trae ese reinicio y suma una cancelación que
     el SRI ya no muestra, así que el perfil los da con el RUC inactivo. Entre quienes tienen Equifax son
     2 de 86 (detector `ruc-activo-difiere`). Sin acción por ahora: es el dato de la fuente.

0. **marco-v35 (PR 113 y 129).** Las correcciones de la revisión de casos del 2026-10-31 (v32), el
   RUC depurado neutro para todas las depuradas y el buró de la institución encendido (negocio,
   2026-11-04). Aplicado el 2026-11-05: la 147, las funciones en `cc88fd66866f` y los 3.766 perfiles
   reales recalculados a estructura-v18. Un seco posterior da 0 a escribir,
   `validar-perfil-del-modelo.mjs` da 0 fallas en las 14 reglas y 169 personas tienen
   `rucDepuradoPorElSri` (336 sin RUC que evaluar). Una consulta del buró sólo cuenta si está vigente
   hasta el 17 del mes. Queda:
   - **Los USD 4,4 de la base de prueba:** `analizar-en-lote enviar` corrió el 2026-10-31 a las 12:06,
     antes del PR 113, con autorización del negocio. Un envío nuevo lee el código de la copia desde
     donde corre, y `main` ya dice v35.
   - **Sin medir, porque hace falta el modelo:** si deja de escribir «sin atraso» con A2 y «nadie
     miró», y cuánto mueven el score estas correcciones (punto 2.1).
   - **Sin tocar, a revisar:** `eventos-entre-consultas.ts` no cuenta como deterioro pasar de A1 a
     A2; es del Laboratorio, no de lo que lee el modelo. Y la medición de A2 en el retail que trajo
     la revisión (7 de 8 filas, A1 en 0 de 116) no se pudo repetir: ni `retails` de Proveedor_Info_1 ni el
     crudo guardado de Equifax traen calificación; salió de otra lectura.
1. **La comparación de marco-v30, v34 y v35** (se escribió para v32 y v33, que pasaron a v34 y v35 con
   el RUC depurado). Falta autorizarla con una cifra: 62 personas con las tres versiones, unos USD 3,5
   en lote (estimado, no medido: USD 0,0178 por análisis de v30, medido con v28; v32 sumaba unos USD
   0,0001 con el marco en caché y v33, USD 0,0019). Sin el brazo de v30,
   USD 2,4. Importa para saber cuánto mueven las correcciones y el buró
   (`docs/propuesta-marco-equifax.md`, secciones 6 a 8).
   **Las consultas de esas 62 caducaron el 18/10**: o se vuelve a pagar Equifax (USD 24,80, se
   autoriza aparte) o el lote acepta una fecha de análisis anterior al corte (un cambio chico).
   Octubre lleva USD 9,97 de 10 (punto 2.2), así que va desde noviembre. Se verifica con la
   comparación y su lectura.
   **Espera a la versión del marco con el predictor de ingresos** (punto 2.4, negocio, 2026-10-29), y
   **no se prueba ningún marco nuevo hasta terminar todos los arreglos** (negocio, 2026-10-31): vale
   para lotes, comparaciones y recálculos con el modelo sobre marco-v31 o cualquier versión nueva.
2. **El presupuesto del modelo.** `presupuesto_llm_mensual_usd` queda en 10 (negocio, 2026-10-29);
   octubre lleva USD 13,92 y pasó los avisos del 70 y el 85%. Lo que sigue abierto: el límite de la
   consola de Anthropic es otro y manda (en septiembre cortó el 28 con USD 6,00 medidos por nosotros,
   antes de nuestro aviso), y nuestro presupuesto tiene que ser el de la consola o menor. Lo compara
   el negocio, porque Claude no ve la consola.
3. **Marco por cliente y adelgazar el marco.** Hecho y apagado (`marcoPorCliente` en
   `CONFIG_LLM`): omite las secciones que el perfil no trae y baja el marco de ~12.050 a
   ~9.100 tokens (~USD 0,006 por análisis). Falta autorizar la validación
   (`comparar-razonamiento.mjs --configs=hoy,porCliente`, 14 casos, ~USD 2): tiene que quedar
   dentro del ruido (±40 de score, 1 de 13 recomendaciones). Después, una versión nueva con
   el número libre y su fila, y guardar qué secciones se omitieron.
4. **El marco y el modelo, al final** (decisión del negocio). **El plan de la tanda de marco-v37 (qué entra,
   los pasos, las decisiones, el costo y las fechas) está en `docs/plan-marco-v37.md`** (2026-12-01, sin
   construir). **La próxima versión del marco se
   hace con los resultados del predictor de ingresos** (negocio, 2026-10-29): el ingreso estimado y
   su rango (punto 2.18). Que el modelo lea la solicitud,
   la cuota y la capacidad (P3 del plan de la demo) es una versión nueva del marco. Se suman a
   esa versión: el texto de `antiguedadEmpleoActualMeses` null (desde v14 también significa
   «su afiliación vigente no es trabajo»: 37 de 2.567 perfiles) y, si el negocio lo pide,
   sacar los atributos de la persona (hoy llegan como contexto sin peso en el score, grupo 12).
   **Dos frases sobre las cuotas estimadas** (negocio, 2026-12-26). Salieron de armar, sin llamar a la IA, los
   73 mensajes a los que `salida-base-v7` les cambió la salida. Ninguna es urgente, y se prueban con el modelo
   junto con el resto de esa versión:
   - **«faltanCuotasPorConocer=true: puede pagar más que eso» empuja para un solo lado.** La marca se enciende
     también cuando esa deuda ya está estimada y sumada (`obligacionesIncompletas`, `capacidad-de-pago.ts`): llega
     en los 73. La cuota real puede ser mayor o menor: Equifax da 1,04 veces la estimada en la mediana (391
     personas). La IA lo repite: en `c-045a90f3` escribió que la carga real «es mayor a la conocida».
   - **Falta decirle que las reglas ya descontaron lo estimado.** De los 73, 65 salen Negar: 49 porque no les
     alcanza ni contando la cuarta parte de lo estimado, y 16 por un problema de pago de hoy. El marco no lo
     cuenta ni explica `dependeDeCuotasEstimadas`, y dice a la vez «no niegues por lo que no se sabe» y que no
     mueva la salida «por un dato que falta». Podría subir a Revisar por eso. No se vio: en las 70 respuestas
     guardadas de marco-v37 (2026-12-24), de 35 con base Negar o Revisar no subió ninguna. **Sin medir**: 55 de los
     73 tienen todas las cuotas estimadas, y no hay respuestas de casos así con estos motivos.
5. **Declaración de disponibilidad completa.** Falta `cobertura`
   (`docs/declaracion-de-disponibilidad.md`). `suficienteParaPuntaje` quedó resuelto con las
   fuentes obligatorias (`FUENTES`, negocio, 2026-10-31): un caso que no se puede evaluar no se
   guarda como análisis, salvo la negativa de un control.
6. **Observaciones sobre los análisis de marco-v28** (en pausa desde el 2026-10-09): la regla de
   capacidad, bloqueos que no son de cumplimiento (48 de 77), demandas viejas que pesan (56),
   calificaciones sin monto en atraso, saldo de Proveedor_Info_1 repetido con otro banco (68), y que el
   modelo manda demasiados casos a revisar (143 de 200 en el lote del 07/10). Todo medido en
   `docs/observaciones-del-negocio.md`; se decide con el cuadro completo.
7. **Validar los criterios dentro de cada grupo del marco** (qué campo pesa cuánto). El orden de
   los grupos ya lo definió el negocio. Lo destraba una sesión de revisión con el negocio.
8. **Laboratorio: pantallas, simulación y decisiones.** El negocio recorre las pantallas con una
   sesión de admin (lista en `docs/laboratorio-pantallas.md`, final; lo ve desde el 2026-10-04) y
   llena `research/laboratorio/simulacion-institucion-2026-10-v2.xlsx` para el paso 2. Decide:
   qué son los «comentarios institucionales» (hoy la institución no entra), si hay una
   instalación para varias instituciones o una por institución, cuánto se conserva el crudo de
   Proveedor_Info_1 (LOPDP) y cómo medir una propuesta ya aplicada (`docs/laboratorio-guia.md`).
9. **La API: niveles de acceso, quién paga Equifax y D5 a D15.** Propuesta del negocio del
   2026-10-19: dueño, administrador de la institución, usuario A (consulta y evalúa) y usuario B
   (sólo ve); la cuenta de Equifax es del dueño y la institución la autoriza con su tope. Falta
   decidirla y construirla (rol `lector`, `exigirRol()` en cada función, prueba en
   `auditar-seguridad.mjs`). «Descargas» ya es sólo de admin. Decidir también D5 a D15
   (`docs/cumplimiento/api/`) y si `datos`, `procedencia` y `aprobado_con_condiciones` quedan.
   **Decidido el 2026-10-21:** en Plus por la API, si la persona no tiene una consulta de Equifax
   vigente, la API la consulta y se cobra (USD 0,40), con el tope diario que ya existe
   (`EQUIFAX_TOPE_DIARIO`, hoy 30 en toda la base). Falta decidir **quién paga** cada institución
   y su tope propio, y qué pasa cuando el tope diario se agota a mitad de un día de campaña (hoy
   la evaluación termina `fallida`/`tope_diario_agotado`, sin reintentar hasta mañana).
10. **Los estados de la persona y de la solicitud.** Monitoreo muestra el estado de calificación desde el 2026-12-30: cuántas personas
    consultadas hay en cada uno. **Cuántas pasan de uno al siguiente, y en cuánto tiempo, no se puede decir**: el estado se calcula y nadie
    guarda cuándo cambió. El tipo de persona (Prospecto, Cliente activo, Cliente inactivo) espera a los créditos.
    Abierta en `docs/modelo-de-la-persona.md`, sección 5: confirmar «Explorador de la fuente de datos».
    **Definiciones nuevas (negocio, 2026-12-28 y 2026-12-29)**: Aprobado o Negado son respuestas y no
    estados; la solicitud tiene Estado, Recomendación, Respuesta y Seguimiento. Están en
    `docs/definiciones-estados-y-respuestas.md`, con el mapa por etapas (sección 6). La 1, los nombres en pantalla,
    y la 2, el estado de calificación y guardar una solicitud sin analizarla, están hechas; el texto del paso
    «Recomendación» salió con el despliegue del 2026-12-29. La 3 (Respuesta,
    Seguimiento, reabrir, el aviso de otra solicitud y la vigencia) está publicada (2026-12-29, PR 335 y 337, migración 169). Falta la migración
    que retira lo viejo, cuando ninguna pantalla abierta lo use: la acción `decidir`,
    `decidir_solicitud()` y el valor `desistido` de `solicitudes.decision` (antes, comprobar que ninguna fila lo tenga); se suma `bandeja_conteos()`,
    que la pantalla deja de llamar con la 4. No entró «Anular por
    duplicada». **La 4 (la bandeja por solicitud y Personas) está publicada (2026-12-29, PR 344 y 345,
    migración 171).** La 5 espera el sí del negocio, y «Aprobar Directo» y «Aprobar con Requisitos», la próxima versión del marco.
11. **Qué consulta de Equifax entra en la capacidad de pago.** La pantalla y la función usan la
    última de la persona aunque haya vencido; Plus, sólo la vigente; Pro, ninguna. El enlace
    «Ver el detalle de la capacidad de pago» de la solicitud puede dar otra cuota que la
    solicitud. Se verifica comparando las dos cuotas para una misma persona.
    **Propuesta (p4, 2026-11-09)**: desde la p4 el análisis lee la última consulta, vigente o no
    (`ultimaConsultaDeEquifax()`). Que la capacidad de pago (pantalla, función y Plus) lea esa
    misma, y que la vigencia sólo decida si Plus vuelve a pagar: una sola regla para leer y otra
    para cobrar. Hoy la de la capacidad toma la última por cédula sin mirar la fecha del cálculo
    ni la identidad, y no ve las consultas de AWS sin fila. Pro seguiría sin Equifax salvo que el
    negocio decida que lea la guardada, que no cuesta. Decide el negocio.
12. **Diseño y producto de la revisión de UX** (`docs/revision-ux.md`, sección 3): Inicio como
    pantalla de trabajo, un solo camino a una persona (falta Aval), unir «Empleos vigentes» y
    «Fuentes detectadas», esqueletos en vez de
    «Cargando...» y la auditoría con nombres (permisos). La leyenda «Ya paga» de Capacidad de
    pago sin la cifra la valida el negocio. Y el Panorama de Fuentes de ingreso: 8 preguntas en
    `docs/propuesta-panorama-respaldo-y-evidencia.md` y 13 personas sin documento sugerido.
13. **Ver en pantalla con la sesión del negocio.** Claude no escribe contraseñas: el negocio
    ingresa en el panel (`npm run dev -- --port 5184`). Falta ver con datos la bandeja,
    Monitoreo, Configuración, Costos › Detalle de llamadas, las pantallas de la persona, un lote
    con base legal, la vista de un analista (la cuenta de QA es admin) y el PDF de Equifax
    desde el diálogo del navegador (`docs/revision-ux.md`, secciones 1 y 7). Y la prueba de E1:
    reanalizar a una persona sobre el mismo perfil; la fila nueva trae `reutiliza_analisis_id`.
14. **Reglas de clasificación que el negocio puede afinar.** Tipos de demanda que quedaron en
    «Otras» y parecen deuda (expensas de copropietarios 2, pago de rubros 2, remuneraciones
    atrasadas 1: `_shared/demandas.ts`). La antigüedad de las demandas no llega al perfil (diferida
    por el negocio el 2026-09-29; las 8 personas «con demandas de cobro» de estructura-v12 lo son
    por demandas de 1997 a 2010). El indicio por renta supone la tarifa máxima (37%): con la tabla
    progresiva completa del SRI vería más.
15. **Mudanza a Cloudflare Pages y repositorio privado** (decisión del negocio). El negocio crea
    el proyecto (`npm run build`, salida `dist`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
    `NODE_VERSION=24`), pasa la URL y la pone en Supabase › Authentication; antes decide GitHub
    Pro (sin él, un repositorio privado pierde la protección de ramas). Después Claude suma el
    dominio a `ORIGENES_PERMITIDOS`, corre el control con `--sitio=<url>` y, con confirmación,
    vuelve privado el repositorio y retira `deploy.yml`. Cierra el riesgo 5.2.
16. **Cuentas y credenciales.** Cambiar la contraseña de Proveedor_Info_1 (el usuario estuvo en el
    repositorio público; **no se verificó si ya se cambió**) y cargarla con
    `npx --yes supabase@latest secrets set --env-file <temporal>`. Decidir el doble factor (si
    se exige, la cuenta de QA deja de servirle a Claude) y los plazos de retención
    (`docs/cumplimiento/lopdp.md`). Confirmar que la fila `client.structure` del 2026-09-04 de
    `audit_log`, con un actor que no es de ningún usuario, era una cuenta de prueba borrada.
17. **Extracciones de la base de AWS: compartirlas y usarlas.** Hay nueve archivos con identificación
    y montos reales en `research/ingresos-aws/` (`docs/base-aws-originacion.md`, sección 4). Antes de
    sacarlos de este equipo hay que decidir si se seudonimizan (la investigación del predictor
    propone un hash de la cédula con una clave única). Y falta decidir con el negocio qué
    requerimiento se toma cuando una persona tiene varios (el último, el más antiguo o todos) y si
    las variantes SD entran al entrenamiento. El predictor ya se midió contra el IESS y contra el
    ingreso validado calculado; lo que sigue (comparar con el ingreso verificado de una institución)
    espera el dato de la institución.
18. **Predictor de ingresos: propuesta aprobada por el negocio (2026-12-23), con la tanda de 2.500 personas en curso.** `docs/propuesta-predictor-de-ingresos-para-todos.md`:
    el ingreso total de toda persona con su rango, sin y con Equifax. Publicar y conectar espera el examen y su sí. Las decisiones, en la sección 8. Contar el mínimo
    en la capacidad quedó fuera de este frente. Lo que sigue es el plan anterior y su historia.
    **Predictor de ingresos: construirlo según la especificación.** `docs/especificacion-predictor-de-ingresos.md`
    (la investigación está en `docs/investigacion-predictor-de-ingresos.md`; en `main` están los pasos 1, 2, 4 y
    5 del nivel 1 y el entrenamiento, y el predictor no está desplegado: lo que falta para eso, en el punto 7 de abajo). **Decidido el 2026-10-22:** no se piden patrimonio, gastos ni entrada, y el predictor
    tiene dos niveles (1: Proveedor_Info_1 con su SRI; 2: Proveedor_Info_1 y buró de Equifax). **Aclarado el 2026-10-28
    (12.27): no hay calibración por producto.** AWS es crédito automotriz en su 96% (54.906 de 57.061
    independientes; 68 de consumo), pero el negocio dijo que automotriz y consumo son lo mismo: el
    valor financiado es el mismo (consumo 20.000; automotriz 20.000 más 5.000 de entrada, un auto de
    25.000, con 20.000 financiados), y lo que importa es el predictor general de Equifax. Se conserva el
    dato, no la propuesta de «sin calibrar para consumo». **Destilación (12.28):** hay 400.000
    consultas a Equifax con predictor en cinco años; medido, destilar no mejora la predicción del
    ingreso validado (R² 0,341 el nivel 2 solo; 0,349 con el predictor de Equifax mismo) y serviría para
    independizarse de ese predictor. El negocio dijo el 2026-10-29 que la quiere para mejorar la
    asertividad, que es justo lo que lo medido no respalda (sumar el alumno al nivel 2 lleva el R² de
    0,341 a 0,342): falta decidir si se hace igual.
    **Decidido el 2026-11-09: una estimación para todos, por tipo de persona, con su confiabilidad**
    (especificación, 3.5; nada construido). Los tipos son dependiente con o sin ingreso extra,
    independiente formal, semiformal y poco formal, rentista, pensionista e informal. Cambia la decisión
    del 2026-10-30: el pensionista recibe la referencia por afiliación. El extra del dependiente **no se
    estima, ni con rastro formal** (12.36: AUC 0,62, R² 0,01): queda como indicio sin monto. Cartera
    medida ese día (3.766 personas con perfil): 1.941 independientes sin separar, 1.339 dependientes,
    262 jubilados y 80 informales. **Alineada el 2026-11-17 con la escalera del ingreso** (PR 164): la
    confiabilidad es el peldaño (el predictor es el 4) y las cotas del negocio son peldaño 3, no
    entradas; sin buró, semiformal y poco formal no se separan (la clase sólo llega por Equifax); el
    nivel intermedio sin buró (especificación, 3.6) espera la base del proveedor. **Lo que sigue, en
    orden:** la tabla de pensiones, el tipo y el peldaño en la respuesta junto con la escalera, y el
    nivel intermedio cuando llegue la base. Las reglas sin buró y la del rentista las confirma el negocio.
    **Decidido el 2026-10-29 (12.30):** el nivel 1 es la edad, el sexo y el SRI de Proveedor_Info_1 (más la
    fecha de la consulta), sin estado civil, zona ni IESS; el «obligado a llevar contabilidad» se queda y
    va al perfil; completar el lote de paridad queda para después; la próxima versión del marco se hará
    con los resultados del predictor.
    **Decidido el 2026-11-23 (A14, `docs/ingreso-adicional-por-corroborar.md`, 6.1):** el predictor sigue sin estimar al
    dependiente con sueldo verificado (`SEGMENTOS_QUE_SE_ESTIMAN` no cambia), y se suma la señal sin monto «tiene RUC activo:
    puede tener ingresos que no constan»; el monto lo ponen la renta, el IVA y las cuotas. Medido en seco sobre 3.874
    dependientes y públicos de AWS con RUC activo:
    - el mínimo de `ingreso-v2` cubre 64,6% y 67,5% (niveles 1 y 2) contra la meta de 90%;
    - la estimación central queda dentro de ±20% en 20,6% y 29,6%, contra 65,0% del sueldo solo;
    - el nivel 1 no separa a quien tiene adicional (AUC 0,498), y lo que separa el nivel 2 lo da el buró solo;
    - la cifra de Equifax tampoco le gana al sueldo (35,5% contra 63,3% dentro de ±20%);
    - con RUC activo el adicional material es del 39,3%, contra 20,8% sin RUC.
    **El negocio confirmó el mismo día que la cifra de Equifax nunca es variable del predictor** (`comun.PROHIBIDAS` ya lo impide). Bajar
    más historia de AWS no se recomienda: las extracciones ya llegan a 2021, el SRI no existe antes de fines de 2025 y la curva de
    aprendizaje está plana (12.32). Lo que falta es calidad de la etiqueta: los documentos anotados (D8).
    **Pedido el 2026-11-23: intentar el adicional del dependiente con la etiqueta por componente**
    (`docs/propuesta-adicional-del-dependiente.md`). En AWS, el total validado es el sueldo más los ítems con el check (99,99%), y
    cada ítem dice su origen. De 9.106 adicionales materiales, 5.881 son declarados, 1.356 de cuentas o IVA (393 con archivo) y 477
    del predictor. El modelo con la etiqueta vieja ya falló (12.36). **Lo que sigue, en sesiones limpias:**
    1. datos y etiquetas, sin modelo: **hecha el 2026-11-23** (propuesta, sección 6; `adicional_por_componente.py`);
    2. el modelo, con las reglas fijadas en la propuesta: **hecha el 2026-11-24, se cierra** (propuesta, sección 7; `adicional_modelo.py`);
    3. conectarlo: no se hace.

    **Medido el 2026-11-27 (sesión 3, propuesta sección 8): dos cambios, y sigue cerrada.**
    - **El negativo corregido**, sólo de quien el sueldo no le alcanzaba (`adicional_negativo.py`). Se probaron tres definiciones conocidas al
      consultar: sueldo debajo de 1.200, debajo de 1.700, y cuota del buró más la pedida sobre el sueldo por encima de 0,40 (sólo OK FACTURAR).
      - No limpia el negativo: lo comprobable con RUC activo sube de 6,8% a sólo 7,7% a 8,8%.
      - El AUC con RUC activo queda entre 0,47 y 0,64, contra 0,631 sin cambiar el negativo.
      - R3 no tiene umbral en ninguna.
    - **El RUC reconstruido con el catastro del SRI** (`adicional_catastro.py`). Son 24 ZIP de datos abiertos, con corte al 2026-11-01, en
      `C:\datos\ingresos\catastro-sri`.
      - Contra el bloque de Equifax de 2026, la sensibilidad es 95,4% y la especificidad 95,6%. Se degrada lejos de la foto: 98% en octubre y 94,5%
        en enero.
      - Para medir enero se sacaron 1.858 bloques de Equifax que se contradicen, todos de ese mes.
      - Con 2023 a 2025 reconstruidos, los comprobables del entrenamiento pasan de 251 a 1.213, y el AUC sube de 0,619 a 0,694 (0,639 a 0,752).
      - Pero lo mostrado no pasa de 12% comprobable (meta 70%), y el mínimo queda en 84,5% (meta 90%).
    - **El entrenamiento sin las personas sin respuesta comercial** (8.4, `adicional_sin_respuesta.py`; 12.748 fuera del entrenamiento, la prueba
      igual): el AUC sube a 0,701, y a 0,718 sin los anclados (0,660 a 0,771). R3 sigue sin umbral: sigue cerrada.
    - **Decidido por el negocio el 2026-11-27: SUMAR el adicional estimado al dependiente con RUC activo** (nombre pendiente: «Dependiente con
      Ingresos Adicionales»). Medido antes de construir (8.5, `adicional_suma.py`), en la prueba con RUC activo (1.740) contra el total validado:
      - sumar el mínimo (unos 335 dólares de mediana, igual para todos) a todos lleva a los A o B de 0,63 a 0,86 de su total;
      - pero sobrestima en más de 20% al 43% de todos, y al 70% de los negativos (techo: «sin adicional documentado» no es «sin adicional»);
      - lo que queda a ±10% baja de 62% a 13%;
      - sumarlo sólo sobre el umbral del clasificador casi no cambia nada (a 204, de los que 18 son comprobables);
      - calibrado al 90%, el 31% queda sobrestimado en más de 20%.
      **El negocio lo confirmó el 2026-11-28 con estos números: se suma a todos los dependientes con RUC activo.** El plan para conectarlo, con
      sus sesiones y las cinco decisiones que faltan, está en la sección 9 de la propuesta. Va como una lectura del total en el peldaño 4 (el
      sueldo más el mínimo del adicional), no como una suma entre peldaños. Cuánto cuenta lo decide el estándar de cada institución.
      **Decidido el 2026-11-29:**
      - en la plantilla Base cuenta el 75% del mínimo calibrado: el 17,8% de los dependientes con RUC activo queda sobrestimado en más de 20%;
      - hay dos diseños, sin buró y con buró, que sobrestiman casi lo mismo al 75%;
      - el RUC sale de Proveedor_Info_1 y del catastro público del SRI, no de Equifax;
      - las fracciones del adicional por plantilla: Conservadora 50%, Base 75%, Optimista 100% (propuesta, 9.3).
      Falta el nombre de pantalla.
      **Los dos modelos de producción están entrenados y exportados (2026-11-29, sesión 1 de 9.2; propuesta, sección 10), sin publicar:**
      - `adicional-v1` (con buró, nivel 2, 48 variables) y `adicional-v1-sin-buro` (nivel 1, 9 variables), con 1.357 comprobables y la calibración conforme al 90%
        (factores 0,812 y 0,834). Huellas: `1f89a0db796503f7…` y `127f28abb99412fc…`.
      - La medición de 9.4 con el corte de julio da lo mismo; sin la clase ni el CIIU el sin buró da lo mismo (diferencias de 0,4 puntos y 0,0), así que
        **producción no necesita el catastro del SRI**.
      **Construido sin conectar (2026-11-29, sesión 2 de 9.2):** el peldaño 4 compuesto (sueldo neto más el mínimo del adicional), la
      fracción en el estándar, `decidirEstimacion(..., { conAdicional })` y `armarEstimacion()` con los dos modelos, sin el arrastre a medio
      SBU para el adicional, y la migración **156** (`modelos_de_ingreso.tipo`), para que el adicional no retire al `ingreso-v2`. La cobertura
      del mínimo en los A de la prueba es 89,8% con buró y 84,7% sin buró, no 90%.
      **2026-11-30:** la 156 aplicada con el corredor y los dos modelos publicados como candidatos (no vigentes). La medición en seco
      (`scripts/medir-adicional-del-dependiente.mjs`, propuesta, sección 11): 715 dependientes con RUC activo; el adicional cambia el veredicto
      de 5, 10 y 13 (50, 75 y 100%) porque 94% no alcanza sin él: lo que ya pagan es 1,70 veces el sueldo en mediana (con buró, más), casi
      sobre todo tarjetas (11.4). **Decidido el 2026-12-01** (11.4 y 11.5): el ingreso sale del predictor, no de esperar la declaración; la
      tarjeta como la informa Equifax; lo que paga al día con un margen, aceptado, con sus cuatro reglas (V15 a V18 del plan de marco-v37);
      el nombre «Dependiente con Ingresos Adicionales». **Decidido el 2026-12-08**: sin Equifax, Diners con la cuota de una tarjeta, el 9% del
      saldo (opción A de 11.4; lo construye la sesión de la escalera). Falta:
      que `estimar-ingreso` filtre por tipo y pida el adicional (paso 2 del plan de marco-v37, autorizado el 2026-12-08; se activa con la
      escalera conectada) y el seguimiento con las declaraciones del SRI.

    **Medido el 2026-11-24 (sesión 2): no pasa ninguna regla de las que deciden, en ninguna variante ni escenario.** Hacia adelante (71 A en la prueba):
    - AUC de A contra el negativo con RUC activo: 0,631 sin SRI y 0,619 con SRI, contra 0,75 (12.36 dio 0,624 con la etiqueta vieja). Sin los
      anclados a la cifra, 0,683 con SRI (0,623 a 0,740).
    - De lo que se mostraría con RUC activo, ningún umbral llega al 70% comprobable: el máximo en el entrenamiento es 20,8%, y en la prueba el 20% de
      puntaje más alto tiene 8,0% contra una tasa base de 5,9%.
    - El mínimo cubre 87,3% y 84,5% de los A (meta 90%), con la mediana del mínimo en 0,59 del real. El monto es lo único con señal (R² de 0,35 en
      logaritmo, contra 0,01 en 12.36), pero sin saber quién tiene el adicional no hay a quién mostrárselo.
    - El sueldo movido ±10% no cambia nada (la probabilidad, menos de un punto en la mediana; el mínimo, igual).
    **Se cierra la opción (b) de A14 hasta tener documentos anotados (D8)**; sigue la señal sin monto del RUC activo.
    **2026-11-28, la fuente del monto real** (`docs/fuente-declaraciones-sri.md`, diseño, sin código): no hay convenio ni proveedor que
    entregue las declaraciones (reserva del art. 99 del Código Tributario y del 101 de la LRTI); la vía es que la persona baje del SRI en
    línea su 104 y su renta y se los entregue a la institución, que los valida por el QR y los anota en D8 (peldaño 2, `otro_ingreso`).
    Esperan al negocio once decisiones (D-SRI-1 a 11): la autorización ampliada con la casilla de medición, la cláusula del contrato de
    encargo, las cartas al SRI, Proveedor_Info_1 y Equifax, y un piloto de 400 dependientes con RUC activo.

    Lo que dejó la sesión 1, con las respuestas del negocio:
    - Los ítems sin el check son casi todos copias automáticas del sueldo y sólo existen desde el 2026-03-08: los rechazos de verdad son el 2,4%
      de las personas, no el 15,4%. Lo de antes de esa fecha no se puede medir.
    - El «IESS no recuperado» (antes «IESS escrito a mano»; fuente IESS sin la observación RECUPERADO) es un ajuste hacia la cifra de Equifax
      (requerimientos 349207, 354014 y 346660 de AWS) y queda fuera de la etiqueta, como el predictor.
    - **Toda la etiqueta está anclada a la cifra**: el total queda a ±1% de ella en el 20,4% del IESS no recuperado, el 48,4% del predictor y el 7,0%
      de cuentas o IVA. La sesión 2 mide también sin esos casos (374 A y 888 B).
    - Arriendo y jubilación son adicional para entrenar, en una columna aparte, con y sin ellos.
    - Se entrena con `ver_f`, que coincide con el peldaño 1 de producción a ±10% en el 79,4% (771 con crudo en la cartera). La cifra de Equifax nunca
      es insumo (reafirmado el 2026-11-24).
    - La prueba de la etiqueta A tiene 71 casos y decide la cifra central. Si la regla del mínimo pasa sólo por ella (el intervalo baja de 80%), queda
      «sigue» sin conectar hasta juntar más A (unos 15 a 17 por mes). No hizo falta: el mínimo no pasa ni por la cifra central.

    **Hecho** (fusionados al 2026-10-28): PR 85 (la tabla `equifax_analisis_credito`, migración 138, y
    `_shared/variables-de-ingreso.ts`, con la paridad medida), PR 86 (el entrenamiento reproducible en
    `scripts/predictor-ingresos/`), PR 87 (calibración, robustez del nivel 1, exportación compacta y
    casos de oro) y PR 89 (el evaluador `_shared/predictor-ingresos.ts`, paso 2: lee el formato
    `crediscope-arboles-1` sin dependencias, para Deno y el navegador; la prueba de oro dio diferencia 0
    en el logaritmo en los 200 casos de cada nivel contra el modelo real, en local con
    `PREDICTOR_INGRESOS_MODELOS`, y en la integración continua corre con un modelo chico inventado).
    **Fusionado el 2026-10-29 (PR 96):** el nivel 1 reentrenado con 8 variables
    (R² de 0,157 contra 0,172 del anterior; hacia adelante el mínimo del 90% cubre 89,1% contra 88,1%, y
    calibrado, 90,4%), exportado a `C:\datos\ingresos\modelos\exportado\` con sus casos de oro (prueba de
    oro con diferencia 0), `variables-de-ingreso.ts` con el nivel nuevo y el sexo de Proveedor_Info_1, y la
    prueba en sombra con el perfil de CrediScope de 532 personas de AWS: 89,1% (86,5 a 91,7), lo mismo
    que hacia adelante en AWS.

    **Lo que sigue, en este orden:**
    1. Mantener el orden de las migraciones: las tablas de Equifax ya están en `equifax-tablas-v2` (88
       consultas rehechas el 2026-10-28, 0 con error, `equifax_analisis_credito` con sus filas).
       La del PR 82 pasó de 137 a 139 el 2026-10-30 (una 137 no se habría aplicado nunca).
    2. La calibración conforme de cada institución va en `modelos_de_ingreso.calibracion` de su base
       (`Calibracion`, en logaritmo, con 500 casos o más) y hoy está vacía (decisión del 2026-10-30). Se
       enciende con esa fila, sin desplegar, cuando una institución traiga sus casos.
    3. **Lo que quedó del obligado y del RUC activo** (estructura-v15 y fuentes-v11, PR 97, desplegado y
       recalculado el 2026-10-30; 12.31). El perfil guarda el obligado, el nivel 1 lo lee de ahí y la prueba
       en sombra «a la consulta» ya da lo mismo que «con el obligado» (R² 0,187; 89,1%).
       - `fuentes-ingreso.ts` reconoce sólo «SI» para el indicio de ingreso mayor y el tamaño del negocio, y
         no ve la «S» (4 de 2.567 en el crudo del 03/10): pasarlo a `obligadoALlevarContabilidad()` de
         `ruc.ts` cambia lo que lee el modelo. Va con la próxima versión del marco (decisión del negocio).
       - La «S» no está cotejada contra Equifax (ninguna de las 87 la trae).
       - El recálculo pasó 60 personas del lote de «sin datos» a «independiente» por el RUC activo, 56 de
         ellas de las respuestas que el HTTP 502 dejó incompletas: se revisan con ellas (punto 4).
    4. Completar el lote de paridad (queda para después, decisión del 2026-10-29): 1.620 de 2.162 sin
       respuesta buena (986 sin consultar y 634 con error o sin datos), con menos hilos y primero la mitad
       con el SRI de Equifax en AWS (2026), que es la única que mide el SRI de Proveedor_Info_1 contra el de
       Equifax; con el sí del negocio. Revisar además los 553 perfiles que el HTTP 502 dejó guardados con
       la respuesta incompleta (el guion los contó como hechos). La prueba en sombra se repite tal cual
       (`node scripts/sombra-predictor-ingresos.mjs` y `scripts/predictor-ingresos/medir_sombra.py`).
       Las 542 de 12.29 sí tienen RUC en Proveedor_Info_1 (512): lo que no tienen es el SRI de Equifax.
    5. ~~Reentrenar el nivel 2 desde las respuestas crudas~~ **No hace falta (12.35, 2026-11-06)**: con `variables-de-ingreso-v2` la
       función reproduce el extracto (100% en las 3.935 que cruzan, y en cada mes desde febrero en las 5.001), así que el nivel 2 se entrena
       con el extracto y se sirve igual. El estado civil, la zona y el IESS salieron del nivel 2 en `ingreso-v2` (lo que costaban, en 12.35).
    6. (Sólo si se quisieran volver a meter en el nivel 2: `ingreso-v2` ya no los usa, 12.35.) Completar el módulo de variables para el nivel 2: el mapeo del estado civil, la provincia y el cantón
       de AWS a Proveedor_Info_1 (el sexo ya está medido), la zona en el perfil y las filas mensuales del IESS
       (`trabajoHistoricosMecanizado`; sección 9 de la especificación).
    7. **Desplegados para el nivel 1 (2026-10-31):** `modelos_de_ingreso`, `estimaciones_de_ingreso`
       (migración 141), `estimar-ingreso` y `POST /estimaciones-de-ingreso`, con lo que el negocio decidió
       el 2026-10-30 (especificación, sección 1). `ingreso-v1` nivel 1 está vigente (huella
       `b6bc58139cac`, 200 casos de oro iguales). La función rechaza una identificación inválida (400) y
       sin sesión (401). **Falta una estimación de verdad**, con una persona autorizada por el negocio y
       con un perfil bueno. La referencia de pensión de los jubilados (sección 3.3) no está construida.
    8. La capacidad de pago y la tarjeta de pantalla (pasos 6 y 7). Antes de mostrar los tramos, revisar
       con el negocio la regla de `cdf` (`comun.py`): con un mínimo alto, el tramo de menos de un salario
       básico queda en 2,5% y los siguientes en 0,01%, porque por debajo del primer cuantil vale la mitad
       de su nivel.
    9. **Fase 0 de la revisión del predictor, medida el 2026-11-06** (12.32; `scripts/predictor-ingresos/linea_base.py`, agregados en
       `metricas/linea-base-2026-11.json`). Hacia adelante, contra una línea base sin variables, el nivel 1 baja la pérdida de cuantiles 11,0% y el 2,
       27,8%; tramo exacto o vecino 67,6% y 82,3% contra 59,2%; el mínimo del 90% aprueba por error 0,5% y 0,2% de las decisiones de capacidad y
       niega de más 23,1% y 24,0%. **Metas propuestas, a decidir**: agudeza 13% y 30%, tramo exacto o vecino 70% y 84%, decisión con error de
       1% o menos y negadas de más de 21% y 20% o menos. Para las fases que siguen: entrenar sin rechazados y calibrar con OK FACTURAR, la cola
       exponencial de `cdf` (con espaciado mínimo de 0,30 en logaritmo; resuelve sólo el extremo, no el centro) y el salto de la etiqueta de OK
       FACTURAR al pasar al tope de 10.000 del predictor de Equifax.
    10. **Fase 2, primer paso: la matriz del nivel 2 desde el crudo, medida el 2026-11-06** (`scripts/predictor-ingresos/matriz-desde-crudo.mjs`; agregados
        en `metricas/matriz-desde-crudo-2026-11.json`). Las 20.560 respuestas bajadas (ids 400316 a 420882) pasaron por `derivarTablas` y `vectorDeNivel2`
        sin una falla (734 sin `reporteCrediticio`, que quedan sin variables). **Cruzan con la tabla de entrenamiento 3.935 de las 21.260 que entrenan**
        (OK FACTURAR 591, condicionado 184), **todas de septiembre y octubre**: de las 12.604 que entrenan hasta junio no cruza ninguna. Faltan del
        respaldo 17.325 (OK FACTURAR y condicionado: 1.925 hasta junio y 838 desde julio; ids 314409 a 400306), que se bajan de la más nueva a la más
        vieja. Con lo bajado no se puede reentrenar el nivel 2: hay que seguir hasta la id 314409 (diciembre de 2025).
        **Paridad de las 19 variables (3.935)**: desde `equifax_operaciones` coinciden con el extracto entre 25,3% (`c_tarjeta`) y 100%, y donde el
        extracto tiene dato, `c_tarjeta` 0,0%, `c_consumo` 19,0%, `n_consumo` 33,5% y `n_oper` 39,4%. Para tarjeta la cantidad de operaciones (97,6%) y el
        saldo (99,5%) casi coinciden y la cuota es otra (la mediana del módulo, 1,9 veces la del extracto). **Desde las listas de `interconnectResponse`
        coinciden al 100% en 16 de las 19, 99,6% en `max_dias_t` y 98,7% en `max_mora`** (74,5% a 100% en las 5.001 de todo el año, sección 9 de la
        especificación): con las consultas recientes la regla que no se encontraba se cumple casi entera. Entrenar con lo que arma el módulo sigue siendo
        coherente (la misma implementación entrena y sirve), pero cambia el significado de esas 19 (**resuelto en 12.35: las listas, con la mora como texto; punto 13**); la decisión entre las dos fuentes se toma al conocer
        la paridad de las consultas anteriores a septiembre, que no se midió.
    11. **Pedido a Proveedor_Info_1 de la base del IESS y el historial de deudas, armado el 2026-11-05** (12.33; libro y correo en
        `research/ejemplos-pedido-ingresos/`, fuera de git). El negocio lo envía. Lleva la cédula directa, cuatro cortes del IESS (octubre y julio
        de 2026, diciembre y octubre de 2025) y 13 meses de deudas por operación, con un número de operación estable. Va primero una muestra de
        10.000 personas: **llegó el 8 y 9/12/2026 y está medida (2026-12-23, propuesta nueva, sección 4); se propone no pedir la base
        completa por ahora**. Lo que se había previsto al recibirla:
        - revisar el formato y las respuestas a las cinco preguntas del correo (sobre todo si los bancos traen número de operación);
        - medir la cuota desde el saldo en bancos, contra las cooperativas y el BIESS, que la traen;
        - decidir si se construye el estimador de 4.11;
        - pedir la base completa.
    12. **Fase 4, destilación con propósito, medida el 2026-11-06** (12.34; `scripts/predictor-ingresos/destilacion.py`, agregados en
        `metricas/destilacion-2026-11.json`). Hacia adelante, con la regla de cada hipótesis fijada antes de medir:
        - **D3 sigue**, pero sólo la calibración: calibrar el mínimo con OK FACTURAR y condicionado lleva la cobertura ahí a 90,2% y 90,5% (hoy 95,7% y
          93,3%) con un mínimo mediano de 1.462 y 1.690 (hoy 1.158 y 1.521). Los pesos por calidad de la etiqueta no entran: ganan a lo sumo 1,6% de
          pérdida en OK y la pierden en el resto. Una de cada tres etiquetas de OK FACTURAR es la cifra de Equifax tal cual (54% sin documento).
        - **D2 se descarta**: el alumno del predictor de Equifax (R² 0,791 contra la cifra) no anticipa que el ingreso quede bajo el mínimo (AUC de 0,43 a
          0,54 en OK); la cifra misma sí (0,68 en el nivel 2), pero en las etiquetas editadas baja a 0,56: es el ancla. Las consultas que paga CrediScope
          traen la cifra (96 de 97, `equifax_resumen.ingreso_estimado_usd`).
        - **D1 se descarta**: con 16.375 consultas sin ingreso validado etiquetadas por la cifra, la pérdida empeora entre 0,1% y 4,6%.
        - **Para `ingreso-v2`**: entrenar como hoy y calibrar con OK FACTURAR y condicionado **en los dos niveles (decidido por el negocio el
          2026-11-06)**. En el nivel 1 el «alcanza» por error sube de 0,5% a 1,2% (0,9 a 1,5), arriba de la meta propuesta de 1%, y niega de más 20,6%
          en vez de 23,1%; en el nivel 2 queda en 0,4%. Con el mínimo calibrado, la cobertura baja a 80% en todas y a 60% en los rechazados, cuya
          etiqueta baja por la decisión. Se aplicó al exportar `ingreso-v2` (punto 13); `ingreso-v1` sigue sin calibrar.
        - **Arreglado de paso**: desde el renombre del proveedor (#111) `preparar.py` no reconocía lo recuperado del IESS y armaba una tabla mala
          (57.340 independientes en vez de 57.061); la tabla en uso, del 22/10, estaba bien. Con el arreglo vuelve a salir idéntica.

    13. **`ingreso-v2` armado el 2026-11-06, sin publicar ni activar** (12.35; `scripts/predictor-ingresos/ingreso_v2.py`, agregados en
        `metricas/ingreso-v2-2026-11.json` y `metricas/ingreso-v2-nivelN.json`; los archivos, en `C:\datos\ingresos\modelos\exportado\`).
        - **El nivel 2 se sirve igual que se entrena**: `variables-de-ingreso-v2` arma las 19 de las operaciones de las listas de
          `interconnectResponse` con la mora máxima comparada como texto, como AWS («65» > «259»). Las 44 variables de Equifax coinciden con el
          extracto en el 100% de las 3.935 que cruzan; en las 5.001 de todo el año, en cada mes desde febrero (diciembre y enero, no). En
          producción el crudo se lee con `vectorDeNivel2DeLaConsulta` (`leerCrudoDeLaConsulta()`).
        - El nivel 2 ya no lleva el estado civil, la zona ni el IESS: servidos vacíos le costaban 1,31% de pérdida. Se entrena desde febrero
          (regla fijada antes de medir: cuesta 0,30% de pérdida y deja el entrenamiento igual a lo que se sirve).
        - **Calibrado con OK FACTURAR y condicionado, adentro del archivo** (corrimiento −0,227 y −0,117). Hacia adelante: cobertura en OK
          90,2% y 91,5%, mínimo mediano 1.462 y 1.688, «alcanza» por error 1,20% y 0,26%, niega de más 20,6% y 23,1%. Agudeza 11,0% y 27,1%,
          tramo exacto o vecino 67,6% y 81,9%: **pasan los pisos de la fase 0, no las metas**. El nivel 1 tiene los mismos árboles que
          `ingreso-v1`: sólo cambia la calibración.
        - **Arreglado**: la estimación tapaba con el null de la fila la calibración que trae el archivo (`estimacion-de-ingreso.ts`).
        - **Para decidir (negocio)**:
          - el sexo: con él, 0,002 y 0,001 de R² y una brecha de cobertura de 1,9 y 2,7 puntos; sin él, 2,4 y 2,2. Lo exportado lo lleva;
            sin él es `ingreso_v2.py --sin-sexo` y volver a exportar;
          - activar el nivel 1 de `ingreso-v2` en lugar de `ingreso-v1`: `node scripts/publicar-modelo-de-ingreso.mjs --modelo=... --seco`, y
            compararlo antes con el vigente (especificación, 7);
          - entrenar el nivel 2 con diciembre y enero si se prefieren los 0,3 puntos de agudeza.
        - **Falta para servir el nivel 2**: el selector de `estimar-ingreso` que lo use con una consulta de Equifax vigente (hoy sólo sirve
          el nivel 1) y una prueba con una persona autorizada.

    14. **Tipos de persona y agrupaciones, medidos el 2026-11-10** (12.36; `scripts/predictor-ingresos/tipos_y_grupos.py`, agregados en
        `metricas/tipos-y-grupos-2026-11.json`). Es el paso 1 del orden de trabajo de 3.5 de la especificación, sobre `ingreso-v2`.
        - **Ninguna agrupación mejora el predictor.** Probadas: los tipos, k-medias, mezcla de gaussianas, Gower, un árbol sobre el error y
          las hojas del modelo. Como variable, lo mejor es el tipo en el nivel 1 (+0,34%, la regla pedía 1%); un modelo por grupo pierde
          siempre. La calibración por grupo no deja todos los grupos entre 88% y 92%: la única ya lo hace en el nivel 1, y calibrar por tipo
          empeora (no se repite de un período al otro). **`ingreso-v2` queda como está.**
        - **La confiabilidad por tipo, medida** (cobertura del mínimo en OK, nivel 1 / nivel 2): formal 89,1% / 98,3%; semiformal 91,0% /
          90,0%; poco formal 88,7% / 92,5%. En el RUC no activo y el sin RUC no se puede medir: 26 casos OK de 1.363. Los rentistas (84 en
          la prueba) van con el semiformal. El formal lo subestima el nivel 2 (niega de más 37%).
        - **El extra del dependiente no se puede estimar** (AUC 0,62 con RUC activo, R² 0,01). El modelo de independientes aplicado a ese
          extra cubre 16% a 23%: da un mínimo del doble. **La fila de 3.5 ya no lo estima** (PR 155): sin monto,
          «con o sin indicios; se valida con documentos».
        - **Límites de esta medición** (de la revisión):
          - los tipos de persona se definen aquí con la clase del contribuyente y el obligado a llevar contabilidad que trae Equifax, no con las
            reglas de la especificación: **sin buró esa clasificación no se puede armar**;
          - el «rentista» se define por la composición de la etiqueta validada (arriendos la mitad o más de lo no verificado): sirve para medir,
            y **no se reproduce en producción**;
          - la probabilidad por umbral sale de cuantiles sin calibrar y la isotónica se ajusta con todas las respuestas, mientras el mínimo que se
            sirve está corrido con OK FACTURAR: **la probabilidad y el «certifica al menos» pueden contradecirse**. Se midió así; el método no se
            cambió.
        - **Para el marco, medido**:
          - la probabilidad de superar cada monto está bien calibrada en el nivel 1; en el nivel 2, en 2.000 sobreestima 5 puntos (ECE
            0,052), y una isotónica por umbral la arregla (medida, no construida);
          - «lo declarado está por encima de lo probable» anticipa que el validado baje: AUC 0,76 a 0,79 con el nivel 2. Con el nivel 1 no
            suma al declarado solo;
          - el ancho del rango sirve de grado de confiabilidad en el nivel 1 (tramo exacto o vecino de 78,8% a 61,5%), no en el 2.
        - **Para decidir (negocio)**: qué de esto se le entrega al marco y con qué nombres. Y si se construye la isotónica del nivel 2
          antes de entregarle la probabilidad.

    **Decisiones abiertas del negocio** (la destilación quedó medida con tres propósitos y no mejora la asertividad, punto 12; las de `ingreso-v2`, en el punto 13):
    las variables de la persona del nivel 2 (en `ingreso-v2` salieron: no se pueden servir); los nombres de pantalla; la base de 3,8 millones (pedido listo, punto 11); y `p42` y
    `nnivins` de la ENEMDU (los códigos de la ENIGHUR se confirmaron). Falta también cotejar el SRI de
    Proveedor_Info_1 con el de Equifax en más de 87 personas.
19. **Lo que quedó de la QA con cinco usuarios (2026-11-05, hoy `cinco-usuarios.md` de la habilidad `revision-ux`).** Lo demás
    se decidió y se desplegó ese día (PR 130, sello `2d898f9ea4e9`). Queda:
    - **El crudo de Equifax en Storage: hecho el 2026-11-06** (148, PR 138; el estado, arriba). El crudo de las migradas
      pasó de 50,4 MB en la fila a 41 KB; `consultas_equifax` bajó de 60,9 a 5,3 MB tras el `vacuum full`. Quedan las tablas
      derivadas: **ordenar las 3.533 migradas de una vez no entra** (unos 390 MB), y se arman sólo cuando alguien consulta a
      la persona mientras su consulta está vigente, o con «Ordenar la consulta guardada» (administración).
    - `/solicitud/no-existe` y una solicitud que no existe dan dos mensajes distintos; a los emojis el
      Inicio los llama «pasaporte».
20. **La revisión del análisis: las 10 propuestas, aprobadas y sin aplicar** (habilidad
    `revision-del-analisis`, piloto del 2026-11-06). Un jefe de crédito (Opus, a ciegas) revisó 12 análisis
    de la base de prueba de AWS, y se midieron sin modelo los 247 del lote del 31/10. De 81 hallazgos, el 64%
    nace en los datos que le llegan al modelo, y marco-v35 no corrige el 70%. Las propuestas están en
    https://claude.ai/artifact/7EsSQjxfejmkW2zNCNhsuS, y el 2026-11-08 el negocio aprobó las 10 sin
    comentarios (colección `decisiones`). Cada una va en su sesión y su PR, por el circuito de siempre; las
    que tocan el marco van juntas en la versión del predictor (p7). **La p4 no tenía una opción
    recomendada**: falta que el negocio diga cuál, y con cuántos días si es leer la última consulta. Las
    cuatro altas:
    - **p1, bloqueos por la demanda penal de otra persona**: el control toma la demanda sin cotejar al
      demandado, y en 8 de 33 bloqueados por una demanda el demandado es otro. En c-14f9ee80 se confirmó a
      mano, y la institución le había aprobado un crédito. Es el riesgo aceptado 5.5 (demandas de un
      homónimo), pero acá la demanda ajena no sólo pesa: bloquea.
    - **p2, aprobaciones sin razonamiento**: 45 de las 53 aprobaciones del lote salieron sin razonamiento.
      Sin razonar el modelo aprueba el 39%; razonando, el 6%.
    - **p3, la cartera de la institución llega mal al modelo**, en 7 de 12 casos: una sola operación, a
      veces la cancelada, sin cuota y fuera de la deuda.
    - **p4, Equifax existe y no llega**: 214 de 247 análisis piden una cuota que Equifax ya tenía, y sólo
      28 de las 244 personas tienen la consulta en la base. **En curso (2026-11-09)**: el negocio decidió
      que el análisis lea la última consulta, vigente o no; construida con un índice por cédula en Storage
      (281 KB, nada en la base). Medido sin costo: base de prueba, de 0 a 244 de 244 con buró a la fecha de
      su análisis (mediana de 17 días, máximo 58); cartera real con perfil, de 6 a 399 de 3.766 si se
      analizara hoy (mediana de 26 días, máximo 67). Falta subir el índice (`--indice`, escribe en
      producción), desplegar y la comparación con el modelo, con el sí del negocio (USD 3,8 a 9,3).

    **Hecho el 2026-11-09**: `armar-carpetas.mjs` sirve para cualquier marco, `medir-lote.mjs` mide los
    homónimos y los días entre la solicitud y la consulta, y `resultado-de-pago.mjs` arma el resultado de
    pago (p8): en 197 de las 232 personas de la base de prueba con solicitud, el crédito figura en la
    cartera de la institución; 18 están en mora hoy y ninguna en impago. **Pregunta abierta para el negocio**:
    27 de las 33 solicitudes con «RECHAZAR» en `credito-real.json` tienen el crédito en la cartera, así que
    esa decisión no es la que decidió si se otorgaba: ¿es automática y la revierte un analista?

    **Al día con marco-v37 el 2026-12-25**: separa lo que dieron las reglas de lo que dijo la IA y vuelve a ser ciega (desde el
    PR 284 no lo habría sido). Falta la primera corrida con agentes; sin modelo, en la muestra del 24/12 la IA movió 12 de 60, todas
    hacia abajo.

    Lo que queda de la habilidad, sin decisión del negocio:
    - crear la tarea programada local del barrido mensual, con el sí del negocio.

    **Pregunta abierta**: cómo valida la institución el «ingreso validado del titular». En 42 de 233
    casos es igual (±5%) al estimado de Equifax.

    Se cierra cuando cada propuesta aprobada tenga su PR y su medición posterior (habilidad, paso 7).

21. **Modelos de decisión, score tradicional y probabilidad de acierto** (`docs/propuesta-modelos-de-decision.md`,
    2026-11-30). No se enruta entre modelos. El score tradicional se arma ya con la cartera de Novacredit desde
    2021, sin esperar a diciembre. La probabilidad de que la recomendación sea certera se calibra después, y ahí
    se prueba un modelo de decisión como una de sus fuentes. Espera las ocho decisiones de su sección 9 (base
    legal de la cartera, contrato con Equifax, atributos protegidos, Básico y Pro sin buró, meta de tiempo y
    gastos) y el archivo del comportamiento mensual para la fase 0, que no cuesta.

22. **Requisitos y políticas de crédito: en producción desde el 2026-12-26** (PR 302, migración 162). Los marca el
    analista, sin adjuntar el documento, y uno sin recibir avisa y no frena la decisión. Se probó marcar y desmarcar en
    `c-5837b8d9`. Falta que el negocio confirme los nombres de la pestaña (`terminologia.md`). Para después: adjuntar el
    documento, y políticas propias de cada institución (hoy la tabla muestra las reglas con que se midió el análisis).
23. **Lo que mostró la primera solicitud real con marco-v37** (2026-12-26, `c-5837b8d9`, Plus: Aprobado con Requisitos).
    El Expediente la muestra bien. Quedan dos cosas:
    - El resumen del modelo dice «puntaje», que el negocio retiró: es del marco, no de la pantalla (`revisar-textos.mjs` no lee
      lo que escribe el modelo).
    - Otra persona (`c-e35e6d40`) no se pudo evaluar en dos intentos: `nova_bases_internas` falla y su historial mecanizado viene
      «faltante», así que `conLosAportesDelMecanizado()` no tiene con qué reconstruir los aportes. Del 14 al 26/12 son 16 de 695
      perfiles sin la base interna: en 14 falló también el mecanizado y en 2 (los de esta persona) no había. Falta decidir si
      un mecanizado «faltante» alcanza para analizar, o si se sigue frenando.

## 3. Espera a terceros

1. **Equifax: el diccionario de datos.** Lo consigue el negocio; lo que hay que pedir, con la
   evidencia y la prioridad, está en `docs/equifax-pedido-de-diccionario.md` (3.8, la prioridad
   alta: los garantes de la lista no coinciden con el detalle). Importa: hay campos con nombres
   que prometen más de lo que el dato cumple. Lo que conteste se carga sin pagar de nuevo: se
   sube la versión de tablas o de estructura y se corre `cargar-tablas-equifax.mjs` (`--seco`
   primero). Con él, `coincideConLasOperacionesDeRolCodeudor` se separa por tipo.
2. **Equifax: aprobación y fichas de cumplimiento.** Equifax está en proceso de aprobación
   (negocio, 2026-10-13). Cuando termine, sumarlo como encargado y destinatario en
   `docs/cumplimiento/` (fuera de git). Lo destraba Equifax; lo hace Claude.
3. **Proveedor_Info_1, por escrito: capacidad y contrato.** Si una cuenta sostiene 60 perfiles por
   minuto (hoy se satura cerca de 20) y si el contrato permite entregar sus datos a la
   institución, que es lo que necesitan la API y el perfil opcional. Mientras no conteste, la
   API no entrega lo que viene de Proveedor_Info_1. Se verifica con la respuesta escrita archivada.
4. **Proveedor_Info_1: lo que falta saber.** ¿Expone el régimen RIMPE? ¿Funciona el recurso
   `pensionista` (devolvía `estado=false` en las 389 de la muestra)? Además, el corte de
   septiembre de la Super: cuando lo publique, reconsultar a `c-b980f5b2` y `c-79f1a4ae` (su
   deuda es de septiembre); `c-23474215` tiene una diferencia de cobertura sin explicar.
5. **Legal.** Revisar el texto de autorización del titular y el anexo de seguridad. Los plazos
   del contrato modelo no coinciden con la norma SPDP-SPD-2025-0030-R: el encargado suprime en 3
   días desde el aviso y devuelve o suprime en 5 días al terminar el contrato, y el contrato
   dice 5 días hábiles y 30 días. Borradores en `docs/cumplimiento/api/` (fuera de git).
6. **Antes de la primera institución externa:** acuerdos de tratamiento (DPA) de Supabase y Anthropic,
   prueba de restauración, cifrado de disco de la máquina con `research/`, validación legal y
   prueba de intrusión independiente. Lo destraban los terceros y el negocio.
7. **Una institución con buró: el resultado en el t1 del Laboratorio.** La definición de impago
   ya juzga por días, pero falta traer el resultado de Equifax en el t1, con una consulta paga
   por solicitud y contando por mes desde la historia de 24 meses
   (`docs/propuesta-dias-de-mora-con-buro.md`, sección 3). Se construye con la primera carga
   real de una institución con buró; hoy no hay ninguna.
8. **Aval: el WAF rechaza la IP de Supabase.** Hoy se consulta desde la IP ecuatoriana con
   `scripts/consultar-aval-local.mjs`. Lo destraba Aval (o la institución que lo use).
9. **SMTP propio (Resend)**, para volver al código de 6 dígitos al crear una cuenta.
10. **SRI:** confirmar los umbrales de «obligado a llevar contabilidad», que hoy son un
    indicio de ingreso mayor. «Declaraciones de IVA de los últimos 6 meses» no existe para los
    negocios populares del RIMPE y es semestral para los emprendedores: hoy se pide a 956 personas
    (cifra del 2026-09-29, sin remedir).
11. **Base de originación en AWS: definiciones.** Quien administra esa base tiene que confirmar:
    si las tres tablas de deuda se solapan, qué es «SD» en la respuesta comercial y «verificado» en
    los lotes masivos, si el usuario de la base es de solo lectura (hoy toda consulta lo fuerza con
    `begin read only`), qué cambió en Equifax en enero y marzo, qué significan «consumo» en el
    catálogo de respuestas y FINALIZADO en el estado del requerimiento, cómo se arma el
    `total_ingresos` de la vista de BI (si suma al cónyuge) y **quién fijó la rentabilidad por
    macroactividad** (no tiene autor ni fecha, y define el ingreso calculado de cuentas e IVA). Lista
    completa en `docs/base-aws-originacion.md`, sección 5. **Resuelto el 2026-10-21**
    (`docs/investigacion-predictor-de-ingresos.md`, 12.20 a 12.24): los campos de
    `analisis_credito_sector_financiero` son campos de la respuesta de Equifax; entrenar con las
    salidas de Equifax no necesita contrato (decisión del negocio); el predictor «corregido» ya viene
    en los datos guardados.

## 4. Con fecha

1. **2026-12-25: la primera reconsulta de la cartera** (ronda de 3 meses). Antes tienen que
   estar los pasos 1 a 3 de `docs/laboratorio-guia.md` (punto 1.1). Reconsultar la cartera
   entera tarda unas 2 h 10 min (concurrencia 20) y una tarea en segundo plano se corta a las
   2 h: `consultar-lote.mjs` retoma. Proveedor_Info_1 no cobra. Se verifica con los conteos de la ronda.
2. **Después de esa reconsulta:** mirar `client_profiles.duracion_por_fuente_ms` para ajustar
   `PLAZO_POR_FUENTE_MS` y construir el disyuntor por fuente que alimenta el vigía (E5).
3. **Desde el 2026-12-25, con impagos reales:** la tarjeta de puntaje (E1,
   `docs/tarjeta-de-puntaje.md`), la validación independiente y las pruebas de equidad (ficha
   del modelo, sección 7). Puede adelantarse con la cartera de Novacredit desde 2021, si el
   negocio decide la base legal (`docs/propuesta-modelos-de-decision.md`, sección 5 y punto 2.21).
4. **Después del paso 4 de la guía del Laboratorio:** llevar al Informe de Desempeño del Modelo
   (`informeLaboratorio.js`) la evidencia sobre quienes el modelo dio por buenos (aprobar o
   revisar) y cayeron (decisión del negocio del 2026-10-06; análisis en
   `docs/propuesta-revision-del-laboratorio.md`, 10.3). Sin datos reales no hay evidencia que juntar.
5. **Los valores de cada enero:** el Salario Básico Unificado y la fracción básica de renta en `SBU_POR_ANIO` y
   `FRACCION_BASICA_RENTA` (`fuentes-ingreso.ts`), y el salario también en `SBU` (`variables-del-ingreso-total.ts`) y en
   `FuentesReglas.jsx`. Un año que falta en la tabla de renta no da indicio. **2027 cargado** ($500 y $12.452). Falta confirmar
   el acuerdo ministerial que manda emitir el Decreto 538: al 2026-12-28 no se encontró publicado.

## 5. Riesgos aceptados

La fecha es en la que se vuelve a mirar cada uno (propuesta; el negocio la cambia).

1. **Las credenciales de Equifax siguen sin rotar.** Se pegaron en un chat; el negocio dijo
   otra vez el 2026-10-13 que no es posible por ahora y que sigue en observación. Se rotan al
   terminar el desarrollo. Revisar el 2026-11-20.
2. **El repositorio es público con cédulas reales en el historial** (31 cédulas, 121 menciones,
   sacadas del árbol el 2026-10-09; los commits las conservan). Se cierra volviendo privado
   (punto 2.15); limpiar el historial exige un empuje forzado con confirmación y `git filter-repo`,
   que necesita Python y no está. Revisar el 2026-11-20.
3. **Sin doble factor de autenticación** («de momento ninguno», punto 2.16). Revisar el
   2026-12-15 o al abrir la primera institución externa, lo que ocurra primero.
4. **Un solo ambiente (E3):** el negocio decidió esperar al ambiente de prueba. Las pruebas de
   la API van con simuladores. Revisar al abrir la primera institución externa.
5. **Demandas de un homónimo.** Proveedor_Info_1 asocia las demandas por nombre y no trae la cédula de
   las partes: 31 de 4.602 (0,7%) no tienen el nombre de la persona entre los demandados y 331
   tienen ese campo vacío (cifras de septiembre, sin remedir). Las denuncias sí se filtran por
   cédula. Revisar el 2026-12-25, con la reconsulta.
6. **Dos consultas a Equifax a la vez por la misma persona** (el botón de administración y una
   solicitud Plus): sin candado por decisión del negocio del 2026-10-19; el costo es una
   consulta de USD 0,40 de más. Revisar si el uso de la API sube. Fecha: 2027-01-15.

## 6. Limpieza

1. **Ordenado el 2026-10-28** (con el sí del negocio): se fusionaron el PR 91 (paridad, 12.29) y el
   55 (Dependabot), y el 32 se cerró sin fusionar porque contradecía la decisión del 2026-10-20 sobre
   E27 (su rama `claude/heuristic-noether-e0671c` se conserva). Se borraron 32 ramas remotas y 58
   locales de PR ya fusionados, y 6 carpetas de trabajo. Antes de borrar cada rama se comprobó que su
   punta estuviera dentro de la cabeza de su PR: los PR se fusionan con squash, así que «no es
   ancestro de `main`» no dice si hay trabajo perdido. Así apareció un commit del 2026-10-21 que no
   había entrado: entró con el PR que trae esta nota. Las 20 líneas sin commitear de la carpeta de un
   agente (las etiquetas del veredicto de capacidad para un «marco-v32» de entonces, que no es el marco-v32
   de la revisión de casos) quedaron en
   `research/parches/`, fuera de git.
2. **Quedan** las carpetas `cranky-goodall-f18441` (PR 82) y `suspicious-gagarin-e12f62` (la sesión
   de la paridad), con sus ramas. `claude/postgres-aws-data-review-66a14e` y
   `claude/cranky-goodall-f18441` son de PR fusionados (79 y 66), pero las nombra la sesión de la
   API: se borran cuando se archive.
3. **Cartera sintética del Laboratorio** (carga «Cartera sintética (semilla 1)»): se queda, es
   la que prueba los cálculos. Si se regenera, anular la anterior desde la pantalla.

## Para ubicar

- **Marco por cliente y adelgazar el marco (2.3):** no tienen un documento de área; el diseño
  vive en el encabezado de `_shared/marco-por-cliente.ts`. Si el negocio lo retoma, conviene
  una propuesta propia (`docs/propuesta-marco-por-cliente.md`) y dejar acá sólo la decisión.
- **Referencias que quedaron apuntando a números de este archivo:** `docs/revision-ux.md`
  (línea 5: «sección 1» ahora es 2.12), `docs/laboratorio-de-riesgo.md` (924: «pendientes, 0a»),
  `docs/remediacion-auditoria-externa.md` (sección 6, puntos 1 y 2: E27 está cerrado),
  `docs/plan-demo-ifi.md` (226 y 329) y `docs/propuesta-revision-del-laboratorio.md` (varias).
  Ninguna se tocó; las ajusta quien edite cada documento.

## Cambio de nombre del proveedor a Proveedor_Info_1 (contrato, 2026-10-31)

**Hecho el 2026-10-31.** Repositorio, memoria y pantallas; secretos `PROVEEDOR_INFO_1_*` (los anteriores borrados);
migraciones 142 y 143; 24.807 filas de historial reescritas; 6.364 objetos del depósito de crudo copiados y el
anterior borrado; funciones desplegadas (sello `aedc9aa014c3`) y la `explore` anterior borrada.
`revisar-textos.mjs` corta si el nombre anterior vuelve. Queda fuera: el **historial de git** (commits y PR
pasados lo nombran; reescribirlo exige forzar `main`, protegida).

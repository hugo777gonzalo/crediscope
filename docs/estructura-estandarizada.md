# Propuesta de estructura estandarizada (capa de "procesamiento")

> **v2 (implementada, en validación)** — v1 agregó los 27 campos nuevos
> de `Cambios Reagrupacion - Estructura_Estandarizada v1.xlsx` (hoja
> `Nuevos_Campos`) más el grupo `comportamientoInterno`, y corrigió el
> bug de `tiposDemandasComoDemandado` (leía `tipoDemanda.descripcion` —
> el ROL, constante — en vez de `demanda.delito` — el tipo de caso
> real). v2 corrige 5 campos más señalados por el usuario tras revisar
> el Excel de validación:
> - `laboral.tieneEstablecimientoActivo` (y por lo tanto `esIndependiente`):
>   la fuente correcta es `contribuyente` (RUC: fecha_cancelacion /
>   fecha_suspension_definitiva / fecha_reinicio_actividades), no
>   `establecimientoActEconomica`.
> - `tributario.esAfiliadoUnipersonal`: misma fuente (`contribuyente`);
>   un registro "cascarón" con `estado.codigo=OK` pero todos los campos
>   `null` (Proveedor_Info_1 lo hace cuando la persona nunca tuvo RUC — ver
>   cédula c-636cb156) ahora da `false`, no `null`.
> - `laboral.empleoActual` (empleador/cargo/salarioAprox): la fuente
>   correcta es `trabajoHistoricosMecanizado` (trae `baseDate`
>   `"YYYY-MM"`, la fecha real de actualización mensual de IESS), no
>   `basesInternas.tiess` (que no tiene `baseDate`). Se descarta si el
>   registro más reciente tiene más de 3 meses (frecuencia máxima de
>   actualización).
> - `seguridadSocial.esPensionista`: hay que leer `.estado` (booleano
>   real) de cada registro de `pn_pensionista`, no solo si el recurso
>   trajo algún registro.
>
> **La interfaz de abajo quedó desactualizada por el volumen de
> cambios — la fuente de verdad ahora es `StandardClientProfile` en
> [supabase/functions/_shared/types.ts](../supabase/functions/_shared/types.ts),
> construida por [process.ts](../supabase/functions/_shared/process.ts)**
> (validada contra los 25 clientes reales — incluidos los casos
> específicos que reportó el usuario — ver
> `research/CrediScope_Estructura_Estandarizada_Validacion.xlsx`).
>
> **v3 — conectada a `analyze-client`/`llm-scoring` (`framework-v1`,
> ver [interpretive-framework.ts](../supabase/functions/_shared/interpretive-framework.ts)).**
> El LLM ahora recibe el `StandardClientProfile` en vez del
> `ClientContext` casi crudo — payload ~4-5x más chico, lo que resolvió
> cortes de respuesta a medias por `max_tokens` (`SyntaxError` al
> parsear el JSON de salida) en clientes con mucho historial judicial.
>
> **v4 — auditoría contra el SRI real (cédulas c-f059ebe9 y
> c-64955685), corrigió `laboral.tieneRucActivo`:** leía `.obligado`
> ("obligado a llevar contabilidad" — casi siempre "NO" para personas
> naturales de régimen general, sin relación con el estado del RUC), lo
> que hacía que el campo diera `false` casi siempre sin importar el
> estado real. Ahora usa la misma fuente/lógica que
> `tieneEstablecimientoActivo` (`rucRegistroActivo()`). También se
> agregaron 3 campos de auditoría en `laboral`:
> `fechaInicioActividadesRuc`, `fechaCeseActividadesRuc`,
> `fechaReinicioActividadesRuc` (fechas crudas del registro RUC activo,
> o el primero disponible) — para poder validar estos booleanos contra
> el SRI sin ir a la data cruda de Proveedor_Info_1 cada vez. Nota: el SRI
> también muestra una "fecha de actualización" que **Proveedor_Info_1 no
> provee** en este recurso — no se puede exponer.
>
> El usuario señaló que el estado del RUC (a nivel de contribuyente) es
> DISTINTO del estado de cada establecimiento — una persona puede tener
> el RUC activo con un establecimiento abierto y otro cerrado.
> Confirmado con datos reales: la cédula c-64955685 tiene 2
> establecimientos (el SRI solo mostraba la matriz). El recurso
> `establecimientoActEconomica` (dejado de usar para
> `tieneEstablecimientoActivo` en v2 por ser la fuente equivocada para
> ESE campo) sí trae `estado_establecimiento` por establecimiento — se
> agregaron 3 campos nuevos en `laboral`: `numeroEstablecimientosActivos`,
> `numeroEstablecimientosInactivos`, `tieneEstablecimientosRegistrados`.
> No reemplazan a `tieneEstablecimientoActivo` (que sigue siendo a nivel
> de RUC, per spec original del usuario). Ojo: las fechas de este
> recurso vienen en formato DD/MM/YYYY, no se usaron para evitar el
> parseo ambiguo de `Date`.
>
> **v5 — auditoría de `transitoVehicular`, reportada por el usuario:
> "todos los clientes tienen una multa".** Confirmado como bug, no
> coincidencia: `deudasEmov` trae 1 registro RESUMEN por persona
> (`infraccion: []` en el 100% de la muestra de 25) — se estaba
> contando ese resumen como 1 multa real, sin importar si la persona
> tenía o no infracciones. Además `deudasAnt` (única fuente con datos
> reales confirmados, 4/25) usa el campo `.total`, no `.valorAdeudado`
> (que no existe en esos registros) — el monto se estaba perdiendo para
> esos clientes. `numeroMultas`/`valorAdeudadoTransito` ahora detectan
> automáticamente si un registro es "resumen con `.infraccion[]`
> anidado" (EMOV, y por prudencia AMT — nunca se ha visto poblado en la
> muestra) vs "registro plano" (ANT). Tras el fix: 21/25 clientes pasan
> de `numeroMultas=1` a `numeroMultas=0`; los 4 con datos reales de ANT
> quedan con el monto correcto (validado a mano contra la suma de
> `.total`).
>
> **v6 — auditoría de `compliance.impedimentoCargosPublicos`, bug más
> grave encontrado en esta ronda.** `impedimentoCargosPublicos.data` es
> un ARRAY (no un objeto como el resto de recursos "singleton" de
> fiscalía/judicial) — el helper `obj()` rechaza arrays por tipo y
> devolvía `null` siempre, así que este campo daba `false`/`null` **para
> absolutamente todos los clientes, sin importar la realidad**.
> Encontrado auditando cédula c-f059ebe9 (la misma del caso RUC): SÍ
> tiene `registraImpedimento: true` real, con causal "DEUDORES A
> ENTIDADES DEL SECTOR PUBLICO" — se estaba mostrando como "sin
> impedimento" (clasificado "positivo") cuando en realidad tiene un
> impedimento legal vigente para contratar con el Estado. En la muestra
> de 25 solo 1 caso tiene esta condición (es infrecuente, la mayoría de
> consultas a este recurso vienen "faltante"), pero para ESE caso el
> dato mostrado era exactamente el opuesto de la realidad. De paso se
> corrigió el texto del marco interpretativo (`framework-v4`): decía que
> este campo ya era un guardrail resuelto aparte — nunca lo fue (no
> existe en `guardrails.ts`) — ahora es explícito que el LLM debe
> juzgarlo y penalizar fuerte.
>
> **v7 — `riesgoPenal.numeroDenunciasFiscalia` no distinguía el rol del
> cliente en la denuncia** (denunciante/víctima/perjudicado vs
> sospechoso), mismo criterio ya aplicado a
> `numeroDemandasComoDemandado`/`ComoOfendido` en `riesgoJudicialCivil`
> pero que no se había extendido a fiscalía. `denuncias[].detalleDenuncia[]`
> trae el rol de cada parte por cédula — se reemplaza por
> `numeroDenunciasComoSospechoso` (penaliza) y
> `numeroDenunciasComoVictima` (solo contexto). Confirmado con datos
> reales: cédula c-ba2f93c3 aparece como SOSPECHOSO en una denuncia por
> ABUSO DE CONFIANZA — antes se contaba igual que las denuncias donde
> otros clientes son solo denunciantes/víctimas. `framework-v5`.
>
> **v8 — auditoría de valuación de vehículos, pedida por el usuario
> ("para el tema de colaterales, es importante llegar al valor más
> aproximado").** Proveedor_Info_1 trae hasta 8 campos de precio distintos por
> vehículo que NO coinciden entre sí: `valorAvaluo` (avalúo fiscal SRI,
> depreciación lineal — castiga fuerte vehículos viejos, ej. $82 en una
> moto 2016 o $1,200 en un camión 1984), `precioPromedio`/
> `precioComercial`/`precioVentaPublico` (casi siempre idénticos entre
> sí, precio de mercado actual), `precioMinimo`/`precioMaximo` (rango
> de mercado), `precioVentaPromedio` (promedio de comercial y promedio
> cuando difieren, confirmado con 2 casos reales) y `precioVenta`
> (sospechosamente alto en vehículos viejos — ej. Nissan X-Trail 2010:
> `precioVenta=$29,990` vs `precioMaximo=$20,500` de mercado actual —
> parece ser precio de lista cuando el vehículo era nuevo, se le
> consultó al usuario y confirmó excluirlo). Nuevo campo
> `patrimonio.valorColateralVehiculos`: suma, por vehículo, el MÁXIMO
> entre `valorAvaluo`/`precioPromedio`/`precioMinimo`/`precioMaximo`/
> `precioComercial`/`precioVentaPublico`/`precioVentaPromedio` (sin
> `precioVenta`) — `valorAvaluo` sirve de piso para vehículos donde los
> campos de mercado vienen todos en 0 (confirmado con un caso real,
> Suzuki Grand Vitara con `precioPromedio=0` pero `precioComercial`
> poblado). `framework-v6`.
>
> **v9 — separación de "Función Judicial" en 2 grupos, pedida por el
> usuario.** `riesgoJudicialCivil` mezclaba demandas de cobro/pagarés/
> ejecuciones (señal fuerte de comportamiento de pago) con demandas
> civiles genéricas (laboral, familia, tránsito, propiedad — contexto).
> Nuevo grupo `riesgoJudicialCrediticio` (`numeroDemandasComoDemandado`,
> `tiposDemandasComoDemandado`, filtradas con `KEYWORDS_PROBLEMA_CREDITICIO`)
> reemplaza al booleano `demandaProblemaCrediticio` que vivía dentro de
> `riesgoJudicialCivil`. Posición en el orden de prioridad: justo
> después de `comportamientoCooperativas`, antes de `riesgoJudicialCivil`.
>
> De paso, a pedido del usuario ("temas de seguridad que hoy son los
> principales problemas del Ecuador"), se agregó
> `compliance.tieneDelitoGraveSeguridad`/`categoriasDelitoGraveSeguridad`
> — guardrail duro nuevo (fuerza el score a 1, mismo trato que listas de
> sanciones) para lavado de activos, narcotráfico/tráfico de sustancias,
> trata de personas, tenencia/porte de armas y extorsión. Se revisan
> demandas, denuncias y descripción de antecedentes penales. **Ojo:**
> de estas categorías, solo lavado de activos tiene un caso real
> confirmado en la muestra (cédula c-4e0fe648, demanda "317 LAVADO DE
> ACTIVOS...") — el resto de palabras clave son terminología del COIP
> por conocimiento general, sin validar contra casos reales; ajustar si
> aparece un caso real que no se detecta. `framework-v7`.
>
> **v10 — ajuste de terminología en todo el proyecto, a pedido del
> usuario** (usar español ecuatoriano estándar de la industria
> financiera/legal, salvo que no exista término en español):
> - `compliance` → **`cumplimiento`** (grupo del StandardClientProfile
>   y todo lo derivado: clasificación, prompt del LLM, frontend).
> - "guardrail" → **"control de bloqueo"** (`guardrails.ts` →
>   `controles-bloqueo.ts`; `GuardrailResult`/`GuardrailFinding`/`GuardrailCode`
>   → `ResultadoControlBloqueo`/`HallazgoControlBloqueo`/`CodigoControlBloqueo`;
>   campo `blocking` → `bloqueante`; la clave `guardrailHallazgos` que
>   recibe el LLM → `hallazgosControlBloqueo`).
> - "AML" → **"PLA/FT"** (Prevención de Lavado de Activos y
>   Financiamiento del Terrorismo — sigla oficial ecuatoriana).
> - "central de riesgos" → **"buró de crédito"**
>   (`numeroOperacionesCentralRiesgo` → `numeroOperacionesBuroCredito`;
>   recursos de ingesta `centralRiesgoSuper`/`Diners`/`Coop` →
>   `buroCreditoSuper`/`Diners`/`Coop`).
> - `tieneOperacionJudicializada` → **`tieneOperacionConDemanda`**
>   ("demanda" es más común que "judicializada").
> - `peorCalificacionRiesgo` ahora tiene su contraparte
>   **`mejorCalificacionRiesgo`** — un cliente con 2+ operaciones de
>   crédito puede tener calificaciones distintas; antes solo se exponía
>   la peor (la señal de riesgo más relevante, sigue pesando más), ahora
>   se ve también la mejor como contexto.
> - "`interpretive-framework.ts`" → **"`marco-interpretativo.ts`"**
>   (`FRAMEWORK_VERSION`/`INTERPRETIVE_FRAMEWORK` →
>   `MARCO_VERSION`/`MARCO_INTERPRETATIVO`).
> - Se mantienen sin cambio: "castigada" (cartera castigada — término
>   oficial de la Superintendencia de Bancos del Ecuador), OFAC/CONSEP/COIP
>   (nombres propios), PEP (ya es sigla en español), "score" y
>   "colateral" (confirmado con el usuario — de uso estándar en la
>   industria crediticia ecuatoriana).
> `marco-v8`.
>
> **v11 — auditoría sobre 10 clientes nuevos** (con datos que los 25
> iniciales no tenían: buró de crédito rico, IESS rico, listas negras,
> homónimos), a pedido del usuario. Encontró 1 bug de bloqueo duro y 3
> huecos de datos:
> - **BUG**: `homonimosOpr`/`tconsephomonimos` se trataban igual que
>   OFAC/providencias (bloqueante, fuerza score a 1) — pero sus
>   registros NUNCA traen la cédula del cliente consultado, son OTRA
>   persona con el mismo nombre. Confirmado con 4 casos reales
>   (identificación del "homónimo" nunca coincide con la del cliente:
>   cédulas c-10a696c9, c-7c7071e4, y 2 casos en c-33f99fb0). Ahora es
>   informativo, no bloqueante —
>   `cumplimiento.tieneHomonimoEnListaControl`, hallazgo
>   `homonimo_en_lista_control` con `bloqueante: false`.
> - `cumplimiento.detallePep` (nuevo) — antes PEP se colapsaba a un
>   booleano; ahora expone `cargo`/`empresa`/`sueldo`/`fecha` del
>   registro PEP más reciente (confirmado poblado en 5/35 clientes
>   reales, ej. cédula c-66c4bfb5: "Director Administrativo, GAD
>   Samborondón, $2,368, 2024-11-25").
> - `comportamientoBancario.saldoEnMoraBuroCredito` /
>   `comportamientoCooperativas.saldoEnMora` (nuevos) — `saldoVigente`/
>   `saldoTotal` NO incluyen lo que está en mora (campos separados en
>   Proveedor_Info_1). Caso real (cédula c-c861d3f1): 4 operaciones bancarias
>   calificación E, `saldoVigente = 0` en las 4, pero **$11,812.67**
>   reales en mora (`saldomora`) — `saldoTotalVigente` solo hubiera
>   mostrado $0, ocultando un default severo.
> - `laboral.numeroEmpleadoresUltimos24Meses` (redefinido) — antes
>   contaba empleadores por fecha de INGRESO en los últimos 24 meses: un
>   empleo estable de años daba 0, igual que un cliente sin empleo hace
>   2 años (mismo valor, casos opuestos — bug de semántica, no de
>   cálculo). Ahora cuenta empleadores ACTIVOS en algún momento de los
>   últimos 24 meses, usando `fecSal` (fecha de salida, vacía si el
>   empleo sigue activo hoy) — caso real cédula c-5515c4b7 (empleo
>   estable desde 2018): pasó de 0 a 1.
> - Se refrescó la caché local de los 25 clientes originales
>   (`research/proveedor-info-1-raw/`, gitignored) con `--force`, porque
>   guardaban datos de buró de crédito con las claves de recurso viejas
>   (`centralRiesgo*`, previas al rename a `buroCredito*` de `marco-v8`)
>   — el refresco reveló el caso real de mora de arriba, que antes
>   quedaba oculto en la muestra local (no afectaba producción, que
>   siempre consulta Proveedor_Info_1 en vivo).
> `marco-v9`.
>
> **v12 — nuevo grupo `riesgoSeguridadCiudadana`**, mismo nivel que
> Riesgo Judicial Crediticio/Civil (justo después de `cumplimiento`), a
> pedido del usuario. Antes vivía como 2 campos sueltos dentro de
> `cumplimiento` (`tieneDelitoGraveSeguridad`/`categoriasDelitoGraveSeguridad`,
> ahora `tieneDelitoSeguridadCiudadana`/`categoriasDelitoSeguridadCiudadana`).
> Validado con 4 cédulas reales aportadas específicamente para esto
> (c-8e0922fb, c-57faa96e, c-7b1a4b5d, c-13e359f8):
> - Confirmó funcionando **extorsión**, **tenencia de armas** y **lavado
>   de activos** (2 casos reales más, sumados al original).
> - Encontró un hueco real: **"DELINCUENCIA ORGANIZADA"** (COIP Art.
>   369) aparecía 4 veces en 2 de los 4 clientes y no estaba en ninguna
>   palabra clave — se agrega como categoría nueva.
> - Se agregan también **"Asociación ilícita"** (COIP Art. 370,
>   preparatorio/relacionado, 2 casos reales) y **"Asesinato/homicidio
>   intencional"** (aparecido real y reiterado en 1 cliente) — esta
>   última excluye explícitamente "homicidio culposo"/"preterintencional"
>   (ej. muerte por accidente de tránsito), perfil de riesgo muy
>   distinto a un homicidio intencional.
> - Narcotráfico/tráfico de sustancias y trata de personas siguen sin
>   caso real que las confirme.
> - Código de hallazgo renombrado: `delito_grave_seguridad` ->
>   `delito_seguridad_ciudadana`.
> - De paso se corrigió una inconsistencia real en
>   `marco-interpretativo.ts`: la lista de "controles ya resueltos"
>   seguía mencionando homónimos como bloqueante de sanciones
>   (contradecía la nota de homónimos de `marco-v9`, que es
>   informativa).
> `marco-v10`.
>
> **v13 — refina 3 criterios cualitativos del prompt**, sin cambios al
> `StandardClientProfile` (surgió de la fase de diseño de la vista
> "Perfil del Cliente", conversación aparte a esta auditoría):
> - `patrimonio`: un vehículo/inmueble ahora se explica también como
>   **colateral potencial** que reduce el riesgo real de la operación,
>   no solo como señal de solvencia — puede compensar señales negativas
>   de otros grupos.
> - `riesgoJudicialCivil`: `deudaPensionAlimenticia > 0` sin mora ahora
>   se trata como un **gasto fijo comprometido** que resta capacidad de
>   pago real (antes solo se explicaba el caso de mora, que ya
>   penalizaba).
> - `identidad`: `nivelEducacion` (tercer/cuarto nivel) pasa a ser un
>   atenuante leve de contexto de capacidad (empleabilidad) — única
>   excepción parcial del grupo. Edad, estado civil y género siguen
>   explícitamente **sin ningún peso** en el score, en cualquier
>   dirección — decisión explícita del usuario para evitar
>   discriminación indirecta, mismo criterio que ya aplicaba a
>   `familia`.
> `marco-v11`.

Este es el objetivo del paso **3 (Creación de una estructura de información más estándar)** del flujo:

```
1. Ingesta Proveedor_Info_1 → 2. Procesamiento → 3. Estructura estándar → 4. Scoring LLM → 5. Persistencia → 6. Web pública
```

## Principio de diseño

Hoy el LLM recibe el `ClientContext` casi crudo (~11-15K tokens de entrada en los casos ricos, con arrays completos de demandas, historial laboral mes a mes, etc.). Eso ya causó un bug real (la respuesta se cortaba por `max_tokens`) y es más caro/lento de lo necesario.

La estructura de abajo reemplaza eso por campos **ya calculados**: números, booleanos, y strings cortos en vez de arrays completos de objetos anidados. La regla que apliqué para decidir qué se calcula vs. qué se deja como texto:

- **Se calcula** (número/booleano) todo lo que es agregable sin perder matiz: conteos, máximos, sumas, "¿existe X?".
- **Se deja como texto corto** (lista de strings, no de objetos) lo que el LLM necesita para su juicio *cualitativo* — ej. el tipo de demanda o la descripción de un antecedente penal — porque ahí SÍ hace falta el matiz que un número no captura. Pero se recorta a lo esencial (no se manda `judicatura`, `numeroProceso`, `juez` — eso es ruido para el score, útil solo para auditoría, y ya vive en el `raw` guardado aparte si hace falta consultarlo).
- **Se corrige** antes de llegar al LLM: valores numéricos que Proveedor_Info_1 entrega como string (`"360.00"` → `360`), certificados negativos que Proveedor_Info_1 redacta como oración (`"No tiene afiliaciones registradas"` → `false`), y duplicados entre fuentes que dicen lo mismo (ej. `pensionAlimenticia` y `pensionAlimenticiaProveedorInfo1` se combinan en un solo resultado).

## Estructura propuesta (`StandardClientProfile`)

```ts
interface StandardClientProfile {
  cedula: string;
  consultadoEn: string; // ISO timestamp

  identidad: {
    nombreCompleto: string;
    edad: number | null;
    genero: string | null;
    estadoCivil: string | null;
    nivelEducacion: string | null;
    profesiones: string[];
    fallecido: boolean;       // guardrail, pero se incluye igual para contexto del LLM
    tieneConyuge: boolean;
  };

  contacto: {
    numeroDirecciones: number;
    numeroTelefonos: number;
    numeroCorreos: number;
  };

  familia: {
    numeroHijos: number;
    tieneHijoMenorEdad: boolean;
    padresFallecidos: number; // 0-2
  };

  laboral: {
    empleoActual: { empleador: string; cargo: string; salarioAprox: number } | null;
    numeroEmpleadoresUltimos24Meses: number;
    ingresoPromedioUltimos6Meses: number | null;
    esEmpleadorOAdministrador: boolean;
    tieneRucActivo: boolean;
    tieneEstablecimientoActivo: boolean;
  };

  seguridadSocial: {
    afiliadoIessActivo: boolean;
    esPensionista: boolean;
    esJubilado: boolean;
  };

  patrimonio: {
    numeroVehiculos: number;
    valorAvaluoVehiculos: number;
    numeroInmuebles: number;
    numeroInversiones: number;
  };

  // La sección más importante para el score — ver hallazgo de
  // personasIncumplimientos en docs/historico/reagrupacion-propuesta.md
  comportamientoPagoFormal: {
    proveedorInfo1ResultadoHabitoPago: "Mal pagador" | "Buen pagador" | null; // veredicto propio de Proveedor_Info_1
    proveedorInfo1PerfilInterno: "MALO" | "BUENO" | null;
    proveedorInfo1DiasMoraMaxima: number | null;
    proveedorInfo1DiasMoraVigente: number | null;
    proveedorInfo1SaldoCapitalVigente: number | null;

    numeroOperacionesCentralRiesgo: number;
    peorCalificacionRiesgo: string | null; // ej. "A1".."E", la peor entre todas las operaciones
    tieneOperacionJudicializada: boolean;
    tieneOperacionCastigada: boolean;
    saldoTotalVigente: number;

    numeroCreditosFormales: number; // hipotecarios + quirografarios
    numeroDeudasRetail: number;
    diasMoraMaximaRetail: number;
    totalDeudaRetail: number;

    tieneCreditoIessBiess: boolean;
    diasMoraCreditoIessBiess: number;
  };

  comportamientoPagoCooperativas: {
    numeroOperaciones: number;
    diasMoraMaxima: number;
    saldoTotal: number;
    tieneOperacionJudicializada: boolean;
    tieneOperacionCastigada: boolean;
  };

  transitoVehicular: {
    tieneLicenciaVigente: boolean;
    puntosLicencia: number | null;
    numeroMultas: number; // ANT + AMT + EMOV combinadas
    valorAdeudadoTransito: number;
  };

  riesgoJudicialCivil: {
    numeroDemandasComoDemandado: number;
    tiposDemandasComoDemandado: string[]; // ej. ["Cobro de pagaré a la orden"] — texto corto, no el objeto completo
    numeroDemandasComoOfendido: number;   // informativo, NO penaliza (ser víctima no es riesgo de pago)
    pensionAlimenticiaEnMora: boolean;
    deudaPensionAlimenticia: number;
  };

  riesgoPenal: {
    tieneAntecedentesPenales: boolean;      // descripcion !== "NO"
    descripcionAntecedentes: string | null; // solo si tiene, texto tal cual
    numeroDenunciasFiscalia: number;
  };

  // Guardrails — YA resueltos de forma determinística (ver guardrails.ts),
  // se incluyen como contexto informativo, el LLM no debe recalcularlos
  compliance: {
    enListaControl: boolean;   // OFAC/homónimos/providencias/PEP
    enListaNegra: boolean;
    impedimentoCargosPublicos: boolean;
    causalImpedimento: string | null;
    registraSercopContraloria: boolean;
  };

  // Qué se pudo medir, fuente por fuente (las 52), en los tres estados
  // de docs/declaracion-de-disponibilidad.md. Desde estructura-v3.
  metaConsulta: {
    fuentesConDatos: string[];   // contestó y hay información
    fuentesSinDatos: string[];   // contestó y no hay nada. ES evidencia
    fuentesNoMedidas: string[];  // falló o está apagada. NO es evidencia
  };
}
```

> **estructura-v3 (2026-09-23)** — `metaConsulta` pasó de contar nueve
> "ejes" a nombrar las 52 fuentes, y de dos estados a tres. Los nueve
> bloques agregaban: uno figuraba consultado con UNA de sus catorce
> fuentes respondiendo, así que "9 de 9 ejes" quería decir entre 14 y 25
> de 52 fuentes en los perfiles donde se pudo medir con las dos reglas.
> El tercer estado separa "la fuente dijo que no hay" —un hecho sobre la
> persona— de "la fuente no contestó" —un hueco—, que hasta ahora
> llegaban al modelo como el mismo silencio.
>
> Los perfiles anteriores conservan `ejesOk`/`ejesFaltantes`/`ejesConError`
> y no se pueden convertir: el detalle por fuente se perdió al agregarlo.

> **estructura-v4 (2026-09-25)** — Dos arreglos del grupo `laboral`:
>
> - `empleosActuales` salía sólo del mecanizado del IESS con una regla de
>   "últimos 3 meses contra hoy", mientras la clasificación de ingresos lee
>   los aportes (`tiess`) contra el corte. En 359 perfiles la clasificación
>   veía un aporte vigente y el perfil decía que no había empleo actual.
>   Ahora, si el mecanizado no trae un registro reciente, el empleo actual
>   sale de los aportes vigentes al corte. Donde las dos fuentes traen dato,
>   el sueldo coincide en 272 de 272. Los 374 perfiles guardados con el
>   problema se corrigieron desde sus propios aportes con
>   `scripts/corregir-empleo-actual.mjs` (marcados en
>   `laboral.correccionEmpleoActual`).
> - `antiguedadEmpleoActualMeses` se medía hasta hoy y
>   `duracionEmpleoMasLargoMeses` hasta el último aporte: la antigüedad del
>   empleo actual podía superar a la del empleo más largo, que lo incluye.
>   Ahora las dos se miden hasta el último aporte. Los perfiles guardados no
>   se recalculan (hace falta el crudo).

> **estructura-v5 (2026-09-25)** — Con dos empleos vigentes a la vez,
> `antiguedadEmpleoActualMeses` es la del más largo (decisión del negocio).
> Antes era la del primero de un orden por mes, que entre dos empleos del
> mismo mes es cualquiera: c-fd1139cb tenía 2 meses (un contrato nuevo)
> con otro empleo vigente de 46.

> **estructura-v6 (2026-09-25)** — "RUC activo" (`tieneRucActivo`,
> `tieneEstablecimientoActivo`) sale de `_shared/ruc.ts`, la misma regla
> que usa la clasificación de ingresos: cese = el más reciente entre
> cancelación, suspensión definitiva y solicitud de suspensión (cese
> temporal); activo si no hay cese o el reinicio es posterior, y con al
> menos un establecimiento abierto si el SRI los informa.
> `tipoUltimoCeseRuc` puede valer `"suspension_temporal"`. Sobre las 389
> crudas ningún campo de `laboral` cambió (no hay ceses temporales ni RUC
> con todo cerrado); la regla existe para cuando aparezcan. El cambio que
> sí se vio fue en `fuentesIngreso` (fuentes-v7): 77 personas con el RUC
> reactivado figuraban sin actividad.
> Hay que leer las dos formas — ver `metaDeLaConsulta()` en
> `_shared/calidad-de-la-consulta.ts`.

> **estructura-v7 (2026-09-26)** — `clienteEsSuPropioEmpleador` sale del
> RUC del patrono (`_shared/patrono.ts`: RUC = cédula + 001/002/003; el
> nombre, sin tildes y con la Ñ rota, sólo si el aporte no trae RUC). La
> regla por nombre marcaba como su propio empleador a quien trabaja para su
> padre homónimo (4 casos, ahora "comparte apellido") y no veía los
> apellidos compuestos ("DE LA VEGA", 6 casos que el RUC sí prueba).
> `numeroEmpleadosRegistrados` y `esEmpleadorOAdministrador` ya no cuentan
> a la propia persona, que se afilia en su propia nómina: 150 perfiles
> pasaron de 1 empleado a 0. `numeroEstablecimientosActivos` es 0 si el
> RUC no está activo aunque el SRI muestre alguno ABIERTO (registro sin
> actualizar, pedido del negocio). Junto con fuentes-v8 (el aporte bajo el propio
> RUC es cuenta propia). Los 2.185 perfiles con crudo local se recalcularon
> con `scripts/recalcular-fuentes-ingreso.mjs`, que sólo reemplaza
> `fuentesIngreso` y estos cuatro campos, y deja lo anterior en
> `fuentesIngreso.detalle.recalculo`.

> **estructura-v8 (2026-09-27)** — De la revisión de los primeros análisis
> con marco-v23. Detalle en `docs/propuesta-estructura-v8-marco-v24.md`.
> - **`comportamientoBancario`:**
>   - cuenta sólo lo PROPIO (`riesgo` T); lo garantizado o codeudado
>     (G/C) va aparte, en `numeroOperacionesComoGaranteOCodeudor`,
>     `deudaComoGaranteOCodeudor` y `peorCalificacionComoGaranteOCodeudor`;
>   - se agregan `saldoNoDevengaIntereses`, `deudaEnAtraso`,
>     `operacionesEnAtrasoSinMonto` y `valorVencidoRetail`;
>   - el vencido cae a `mora` cuando `saldomora` es 0;
>   - "AL" nunca es la peor calificación.
> - **`comportamientoCooperativas`:** se agrega `cuotaMensualTotal`, y
>   `diasMoraMaxima` es el atraso al corte.
> - **`riesgoJudicialCrediticio`:** palabras clave completas, con
>   exclusiones (divorcio, daño moral, alimentos y pensión, silencio
>   administrativo, devolución de garantía).
> - **`riesgoJudicialCivil`:** las pensiones se cuentan por proceso; la
>   deuda es la suma; se agregan `numeroPensionesAlimenticias`,
>   `numeroPensionesVigentes`, `valorMensualPensiones` y
>   `numeroPensionesEnMora`.
> - **Montos:** se guardan a centavos.
>
> Los 2.567 perfiles reales se recalcularon con
> `scripts/recalcular-grupos.mjs`, que reemplaza esos cuatro grupos
> enteros y marca `structure_version`.

> **estructura-v9 (2026-09-28)** — De la comparación de razonamiento de
> marco-v24, con decisiones del negocio.
> - **Denuncias por el papel de la persona** (`_shared/denuncias.ts`, la
>   misma regla en el perfil y en el control de bloqueo):
>   - acusada = figura con su cédula como sospechosa, procesada o
>     aprehendida;
>   - una denuncia sin su cédula entre las partes no es suya y no cuenta:
>     232 de 1.780;
>   - `numeroDenunciasComoSospechoso` suma a las procesadas (antes contaban
>     como víctimas);
>   - `numeroDenunciasComoVictima` cuenta sólo las denuncias en que figura
>     con otro papel.
> - **`riesgoSeguridadCiudadana` y el bloqueo:** sólo las denuncias en que
>   la persona es la acusada. 42 de las 59 personas bloqueadas lo estaban
>   por haber denunciado o sufrido el delito, o ser testigos. Se
>   desbloquearon 41; quedó bloqueada la procesada.
> - **`seguridadSocial`:**
>   - `afiliadoSeguridadMilitar` y `afiliadoSeguridadPolicial` cuentan sólo
>     al titular (antes, también a esposas e hijos);
>   - se agrega `servicioMilitarOPolicial` (servicio activo, pasivo o
>     montepío), de `_shared/fuerzas-armadas-policia.ts`.
> - **`riesgoJudicialCrediticio`:** "EJECUTIVO" es juicio de cobro (17
>   personas); "decreto ejecutivo" no.
>
> Recalculados los 2.565 perfiles reales con crudo del último perfil,
> junto con fuentes-v9, en dos pasos que se tienen que correr en este
> orden, porque cada script exige que el resto del perfil coincida:
> 1. `recalcular-grupos.mjs --grupos=... --ignorar=fuentesIngreso --bloqueo`;
> 2. `recalcular-fuentes-ingreso.mjs`.
>
> c-2a50c228 y c-3293f7eb quedan en v8: se reconsultaron el 2026-09-27 y
> su crudo no está en local.

> **estructura-v10 (2026-09-28)** — Decisión del negocio sobre los tipos de
> demanda que quedaban como civiles.
> - **Son de cobro:** "DINERO" a secas, la insolvencia y la venta con
>   reserva de dominio (y sus variantes de embargo, remate o aprehensión).
> - **No es de cobro:** la confesión judicial. Se excluye explícitamente,
>   aunque alguna variante nombre dinero.
> - **Efecto:** las personas con demandas de cobro pasan de 408 a 442, y
>   las demandas de 922 a 1.033.
>
> Recalculados los 2.565 perfiles reales (`recalcular-grupos.mjs
> --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil`).

> **estructura-v11 (2026-09-28)** — Aprobado por el negocio.
> - **`riesgoJudicialCivil.demandasPorCategoria`:** cada demanda civil cae
>   en una categoría de un catálogo cerrado (`_shared/demandas.ts`):
>   familia, laboral, tránsito, investigación penal cerrada sin cargos,
>   trámite (no es una demanda), delito contra el patrimonio, otro delito o
>   contravención, propiedad e inmuebles, constitucional o administrativa,
>   daños y perjuicios, y otras. Cada una trae su cantidad y sus tipos.
> - **Por qué:** el texto libre tiene 615 variantes en 4.602 demandas, y
>   el conteo de "demandas civiles" mezclaba juicios con 300
>   investigaciones archivadas y 251 trámites.
> - **Tipos legibles** (los dos grupos judiciales):
>   - sin el número de artículo del COIP ni "ART.", "INC.", "NUM."
>     (también entre paréntesis);
>   - con las tildes rotas reparadas (Proveedor_Info_1 manda "TR��NSITO");
>   - sin los espacios dobles que a veces trae la fuente, que impedían
>     coincidir.
> - **La regla de cobro** se mudó a `demandas.ts` (`esDemandaDeCobro`).
> - **"ESTUPEFACIENTES" es narcotráfico** para el bloqueo (decisión del
>   negocio). La lista de delitos de seguridad ciudadana queda en
>   `_shared/delitos-seguridad.ts`: estaba copiada en `process.ts` y en
>   `controles-bloqueo.ts`. Se compara sin tildes.
> - **Efecto:** 4 personas pasan a quedar bloqueadas por estupefacientes
>   (74 en total) y nadie se desbloqueó. "Otras" queda en 298 de 3.562
>   demandas civiles.
>
> Recalculados los 2.565 perfiles reales con
> `recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil,riesgoSeguridadCiudadana --bloqueo`.

> **estructura-v12 (2026-09-29)** — Decisión del negocio, vistos los casos
> de la cartera que quedaban en "Otras".
> - **De cobro por el tipo:** el embargo (5, tres de bancos o
>   financieras), la aprehensión del bien (6, cuatro de quienes venden o
>   financian autos) y los vales de tarjeta de crédito (2).
> - **De cobro por quién demanda:** cuando el tipo no dice el tema
>   ("Otros", "Especial", "Comerciales", "Ínfima cuantía", sin tipo…) y
>   quien demanda (`demanda.ofendido`) es un banco, una cooperativa de
>   ahorro y crédito, una mutualista, una financiera o una emisora de
>   tarjetas: 18 demandas. Su tipo se lee "Otros (demanda de una
>   institución financiera)". Con un tipo que sí dice el tema decide el
>   tipo, aunque demande un banco.
> - **Cambian de categoría:** la rescisión por lesión enorme va a
>   Propiedad e inmuebles (2) y la aprehensión de un auto que circula sin
>   matrícula, a Tránsito (2).
> - **Siguen en "Otras":** cumplimiento, resolución y rescisión de
>   contrato: casi todas entre personas, sin señal de deuda. Las medidas
>   de protección no aparecen como demandado: las 6 que hay son de personas
>   que pidieron protección, y ésas no se clasifican.
> - **Efecto** (crudo de las 2.567 personas reales): las personas con
>   demandas de cobro pasan de 442 a 450, las demandas de cobro de 1.033 a
>   1.064, y "Otras" de 299 a 264. Fuera de los dos grupos judiciales, 0
>   diferencias en el perfil entero.
>
> Recalculados 2.564 perfiles con
> `recalcular-grupos.mjs --grupos=riesgoJudicialCivil,riesgoJudicialCrediticio`;
> c-3293f7eb se reconsultó. c-03646286 y c-a09d9e5d quedaron en v11: se
> consultaron desde la pantalla después del respaldo y su crudo local es de
> un perfil anterior.
> Dos correcciones de la limpieza, dentro de la misma versión, se
> reescribieron con `--forzar`.

> **estructura-v13 y fuentes-v10 (2026-10-03)** — Proveedor_Info_1 cambió el formato.
> - **Qué pasó:** en la reconsulta de la cartera del 2026-10-03 el estado de
>   algunos establecimientos del SRI llega abreviado ("ABI", "CER") y convive
>   con el de siempre ("ABIERTO", "CERRADO"). En el crudo del 2026-09-25 no
>   había ninguno.
> - **Qué rompía:** la regla buscaba exactamente "ABIERTO". Quien tenía su
>   establecimiento en "ABI" quedaba sin RUC activo y con 0 establecimientos
>   activos, y eso arrastraba el segmento, la continuidad por cuenta propia,
>   el perfil laboral y lo que lee el modelo.
> - **Arreglo:** `establecimientoAbierto()` de `ruc.ts` acepta las dos formas,
>   y `process.ts` y `fuentes-ingreso.ts` la llaman (la comparación estaba
>   copiada en tres lugares).
> - **Efecto** (código viejo contra nuevo, perfil entero): en el crudo del
>   2026-09-25, 0 diferencias en 2.567 personas; en la reconsulta entera del
>   2026-10-03, 67 de 2.567 cambian, todas en `laboral` y `fuentesIngreso`
>   (RUC activo de 1.715 a 1.774, segmento y estado en 9).
> - Desplegado a las 22:36 UTC con la reconsulta en curso. Los 530 perfiles
>   de ese día anteriores al despliegue se recalcularon desde su crudo con
>   `recalcular-grupos.mjs --grupos=laboral --ignorar=fuentesIngreso` y
>   `recalcular-fuentes-ingreso.mjs`, ambos con
>   `--carpeta=research/proveedor-info-1-raw-2026-10-03` (530 de 530, 0 que el crudo no
>   reproduzca); `calcular-columnas-del-perfil.mjs --seco` da 0 por corregir
>   en 8.482 perfiles. Los 2.587 perfiles de ese día quedaron en v13.

> **estructura-v14 (2026-10-20)** — la antigüedad con la regla de la continuidad.
> - **Qué pasó:** en Fuentes de Ingreso una persona mostraba una continuidad
>   laboral de 12 años y una antigüedad en el empleo actual de 14. La
>   continuidad cuenta el aporte por cuenta propia sólo con RUC activo (y el
>   RISE siempre); la antigüedad contaba cualquier afiliación vigente desde su
>   fecha de ingreso. Medido en la base: 35 de 1.644 personas con la
>   antigüedad más larga que la continuidad (21 aportaban por su cuenta antes
>   de abrir o reabrir el RUC; 9, voluntarios sin RUC; 3, con un empleo y una
>   afiliación voluntaria más larga; 2, del hogar o con un código desconocido).
> - **Arreglo (decisión del negocio):** la regla vive en un solo lugar,
>   `reglaDeTrabajo()` de `fuentes-ingreso.ts`; la usan la continuidad y
>   `antiguedadEmpleoActualMeses`. Un empleo actual es sólo trabajo, y el
>   aporte propio empieza, como muy temprano, cuando abrió el RUC.
> - **Efecto** (código viejo contra nuevo, perfil entero, crudo del
>   2026-10-03): 68 de 2.567 cambian, sólo en `antiguedadEmpleoActualMeses`
>   (37 pasan a null, 31 bajan); antigüedad mayor que la continuidad, de 46 a
>   0. La continuidad no cambia en ninguno (la regla se movió sin cambiarla).
> - **Lo que lee el modelo:** el campo es el mismo; null ahora también es
>   «su afiliación vigente no es trabajo». El texto del marco que lo describe
>   no lo dice todavía (`docs/pendientes.md`).
> - Desplegado el 2026-10-20 (f09531e) y recalculados 2.561 perfiles con
>   `recalcular-grupos.mjs --grupos=laboral
>   --carpeta=research/proveedor-info-1-raw-2026-10-03` (0 que el crudo no
>   reproduzca). Después: 0 descalces en v14; 10 últimos perfiles siguen en
>   v13 (sin crudo local).

> **estructura-v15 y fuentes-v11 (2026-10-29)** — el «obligado a llevar
> contabilidad» en `laboral`, y el RUC inactivo sólo con una fecha que lo
> respalde.
> - **El obligado, por qué:** el nivel 1 del predictor de ingresos lo usa
>   (`sri_obligado`) y el perfil no lo guardaba: sin él el nivel 1 pierde 0,027
>   de R² y no certifica «al menos 2.000» a nadie (investigación del
>   predictor, 12.30). Decisión del negocio del 2026-10-29: va al perfil y el
>   predictor lo lee de ahí, no de quien llama.
> - **El obligado, qué es:** `laboral.obligadoALlevarContabilidadRuc`, de
>   `contribuyente.data.datosContribuyente[].obligado` del mismo RUC de
>   referencia que las fechas (el activo si hay uno, si no el primero). Lo lee
>   `obligadoALlevarContabilidad()` de `ruc.ts`: «SI» y «S» son `true`, «NO» y
>   «N» son `false`; sin RUC o con otro valor, `null` (no `false`). Proveedor_Info_1
>   abrevia como con el estado de los establecimientos (estructura-v13): en el
>   crudo del 2026-10-03, «NO» 2.063, «SI» 128, «N» 106 y «S» 4. Que la «S» es
>   «sí» lo decidió el negocio.
> - **Paridad del obligado con Equifax**
>   (`equifax_resumen.sri_obligado_a_contabilidad`), en las 87 personas que
>   tienen las dos fuentes (consultas de producción, 13 días de mediana entre
>   una y otra): coincide en las 83 con RUC (60 no obligadas, 23 obligadas; las
>   4 «N» son «no» en Equifax) y las 4 sin RUC lo están en las dos. Ninguna
>   trae «S»: esa lectura sigue sin cotejar.
> - **El RUC activo** (decisiones del negocio del 2026-10-29: «inactivo» tiene
>   que estar respaldado por una fecha de cese, reapertura o cierre, y una
>   reapertura posterior al cierre es que reinició actividades). En el crudo
>   del 2026-10-03, 5 registros traían el número de RUC, el inicio (2019 a
>   2024) y un establecimiento, sin fecha de inscripción ni ninguna fecha de
>   cese, y el perfil los daba con la actividad `activa_sin_interrupciones` y a
>   la vez `tieneRucActivo = false`. En `ruc.ts`, ahora:
>   - un registro con el número es un RUC aunque no traiga la inscripción (el
>     cascarón viene sin número);
>   - un establecimiento que reabrió después de su último cierre está abierto
>     aunque el estado diga cerrado: 285 «CERRADO» o «CER» traen el reinicio
>     posterior al cierre;
>   - si no, manda el estado: de los 624 abiertos con fecha de cierre, 614
>     reabrieron después y 10 no traen la reapertura (siguen abiertos), y los
>     282 «CERRADO» sin ninguna fecha siguen cerrados;
>   - uno sin estado está abierto salvo una fecha de cierre. El estado vacío es
>     mucho más frecuente en las respuestas que Proveedor_Info_1 dejó incompletas el
>     2026-10-28 (HTTP 502): en el lote de paridad, todos los establecimientos
>     sin estado en 4 de 512 personas con la respuesta entera, 33 de 543 sin
>     Registro Civil y 12 de 56 sin la fuente. Ahí el hueco es de la fuente, no
>     un cierre, y deciden las fechas del RUC, que llegaron enteras.
> - **Efecto** (código viejo contra nuevo, perfil entero): en las 2.567
>   personas del crudo del 2026-10-03, el campo nuevo en todas (2.169 `false`,
>   132 `true`, 266 `null`) y la versión de `fuentesIngreso`; 14 pasan a RUC
>   activo (8 por la inscripción o el estado vacío, 6 por la reapertura), 134
>   cambian sus establecimientos activos (y el tamaño del negocio) y 4 su
>   segmento (de «informal o sin actividad» a «independiente»). En las 1.176 del
>   lote de paridad, 70 pasan a RUC activo, 129 cambian sus establecimientos y
>   65 su segmento (60 de «sin datos» a «independiente»), 60 de esos 65 con la
>   respuesta incompleta.
> - **Lo que lee el modelo:** el obligado ya le llegaba, interpretado, en
>   `fuentesIngreso` (el indicio de ingreso mayor y
>   `tamanoDelNegocio.obligadoContabilidad`), leído sólo como «SI», y el campo
>   nuevo no llega (decisión del negocio; `CAMPOS_DEL_PREDICTOR_QUE_NO_LLEGAN`
>   en `perfil-del-modelo.ts`). El mensaje sale idéntico en 2.433 de 2.567
>   personas; las 134 que cambian son las del RUC activo y los establecimientos,
>   un dato y no el marco.
> - **Desplegado** el 2026-10-30 a las 00:20 (`dabb60be9f3c`, 10 de 10) y
>   **recién después recalculado**: al revés, el código desplegado de antes le
>   habría pasado el campo nuevo al modelo con el rótulo marco-v30. Dos pasos,
>   los dos con `--carpeta=research/proveedor-info-1-raw-2026-10-03` y con el seco
>   antes: `recalcular-grupos.mjs --grupos=laboral --ignorar=fuentesIngreso`
>   (3.764 de 3.764 escritos) y `recalcular-fuentes-ingreso.mjs` (3.764 de
>   3.764; 69 cambian de segmento, todos a «independiente»: 60 desde «sin
>   datos» y 9 desde «informal o sin actividad»). 0 perfiles que el crudo no
>   reproduzca; las 240 sintéticas no tienen crudo y quedaron en v3. Después,
>   en la base, el último perfil de las 3.764 personas reales está en
>   estructura-v15 y fuentes-v11 y trae el obligado.
>   `validar-perfil-del-modelo.mjs` da 0 fallas en las 13 reglas sobre 4.004
>   perfiles (la 13: ninguna ruta de `RUTAS_QUE_NO_LLEGAN`, así que el obligado
>   no llega al modelo), y `calcular-columnas-del-perfil.mjs --seco`, 0 por
>   corregir en 9.812.

> **estructura-v16 (2026-10-31)** — el historial de empleos, los préstamos del
> IESS/BIESS y el corte del retail, de la revisión de casos reales del negocio.
> - **Por qué:** varios campos leían una fuente vieja o incompleta y el modelo
>   lo tomó por una contradicción (c-5ee429cc: «el cargo de pasante y el
>   salario máximo chocan con el ingreso reportado»). `trabajoHistoricos`
>   trae como mucho un registro, casi siempre viejo, y una salida en
>   1900-01-01 es la fecha centinela de «sigue empleado».
> - **`laboral`:** `salarioMasAltoRegistrado` es el máximo entre
>   `trabajoHistoricos`, el mecanizado y los aportes; `historialEmpleosRegistrados`
>   cuenta empleadores distintos de las tres fuentes (por RUC; un registro sin
>   RUC se une al empleador de igual nombre comparable, sin tildes ni siglas
>   societarias); `cargoVigente` es el del empleo actual (con dos, el mejor
>   pagado) y `null` sin empleo actual; `empleadorVigenteSituacionLegal`,
>   `...TipoCompania`, `...AntiguedadAnios` y `empleadoresJuridicos` salen de
>   `trabajoHistoricos` sólo si ese registro es del mismo empleador que un
>   empleo actual (RUC; la cédula de un patrono persona natural se compara como
>   su RUC), y si no son `null`. `empleadoresJuridicos` pasa a `number | null`.
> - **BIESS:** `tieneCreditoIessBiess` y `diasMoraCreditoIessBiess` leen también
>   `creditoQuirografario` y `creditoHipotecario` (`data.prestamos`), sin contar
>   dos veces una operación que esté en las dos fuentes (por número de
>   operación, o por fecha de concesión y monto). El hipotecario de la base
>   interna trae la mora en `srDiasmoraafi`, que no se leía. Campo nuevo:
>   `saldoPrestamosIessBiess` (por vencer más vencido; `null` sin préstamos).
>   Medido sobre 560 personas que tienen las dos fuentes: 1.428 operaciones de
>   la base y 1.396 de los préstamos, y ninguna coincide en número ni en fecha y
>   monto: son operaciones distintas, y la deduplicación es una protección.
> - **Retail:** `fechaCorteRetail` (YYYY-MM-DD), la `fecha` de las filas de
>   `retails` (`fechaActualizacion` es el día de la consulta y no sirve). Si
>   las filas traen cortes distintos, el más antiguo. En las 490 personas con
>   retail de la cartera es julio de 2025 en todas, y ninguna trae dos cortes.
> - **Efecto** (código viejo contra nuevo, perfil entero, 3.765 personas reales,
>   desde el crudo guardado; el código viejo reproduce el perfil guardado en las
>   3.765): fuera de `laboral` y `comportamientoBancario` no cambia nada.
>   El salario más alto estaba por debajo del sueldo de un empleo actual en
>   1.068 de 1.682 (menos de la mitad en 359) y ahora en 0; el cargo vigente no
>   era el de ningún empleo actual en 1.356 de 1.857 y estaba presente sin empleo
>   actual en 408, ahora 0 y 0; el historial tenía menos empleadores que el IESS
>   en 830 de 2.593, ahora 0; 308 de 918 con créditos formales figuraban sin
>   crédito del IESS/BIESS, ahora 0 (la mora cambia en 345, y sube en 45); los
>   datos del empleador vigente pasan de 1.239 a 536 personas (el empleador del
>   historial es el del empleo actual).
> - **Lo que lee el modelo:** los valores corregidos de los campos que ya
>   existían llegan; `saldoPrestamosIessBiess` y `fechaCorteRetail` no
>   (`CAMPOS_NUEVOS_QUE_AUN_NO_LLEGAN` en `perfil-del-modelo.ts`): el mensaje
>   sigue siendo el de marco-v30, con esos valores corregidos. La sesión del
>   marco los abre cuando tenga el texto que los explique.
> - **Sin aplicar:** el perfil guardado sigue en estructura-v15 hasta recalcular
>   (`recalcular-grupos.mjs --grupos=laboral,comportamientoBancario`, con el seco
>   antes). Se despliega primero y se recalcula después, por el mismo motivo
>   que en v15.

> **estructura-v17 (2026-10-31, decisión del negocio)** — `laboral` suma
> `rucDepuradoEnRelacionDeDependencia` (`ruc.ts`): `true` si el RUC de referencia
> trae «DEPURACION» en `observ_solicitud_suspension` y uno de sus establecimientos
> tiene una actividad «RELACION DE DEPENDENCIA»; `false` si no; `null` sin RUC.
> Lo pide marco-v32 para dejar neutra esa baja: el motivo no estaba en el perfil.
> `CALIFICACIONES_EN_ATRASO` suma A2 y A3 (`operacionesEnAtrasoSinMonto`).
> - **Efecto** (código viejo contra nuevo, perfil entero, desde el crudo de las
>   3.765 personas reales): sólo se suma ese campo, `true` en 17 y `null` en 335.
>   `operacionesEnAtrasoSinMonto` no cambia en nadie: de las 647 operaciones
>   propias A2 y A3, ninguna viene sin deuda.
> - **Sin aplicar:** se despliega primero y se recalcula después
>   (`recalcular-grupos.mjs --grupos=laboral,comportamientoBancario`, `--seco`
>   antes). Sin el recálculo el campo no llega y el análisis sigue como hasta ahora
>   para esa persona. No se muestra en pantalla: el nombre lo decide el negocio.

> **estructura-v18 (2026-11-04, decisión del negocio)** — el campo pasa a
> `rucDepuradoPorElSri` (`ruc.ts`): `true` si el RUC de referencia trae
> «DEPURACION» en `observ_solicitud_suspension`, con la actividad que sea;
> `false` si no; `null` sin RUC. La baja la decide el SRI, no la persona, y la v17
> dejaba afuera a 152 de las 169 depuradas (77 con «SIN ACTIVIDAD ECONOMICA»). Lo
> lee marco-v34 (y v35, con el buró).
> - **Aplicada el 2026-11-05:** desplegada primero (`cc88fd66866f`) y recalculada
>   después (`recalcular-grupos.mjs --grupos=laboral`): 3.766 de 3.766 escritos,
>   `true` en 169, `false` en 3.261 y sin RUC en 336. Un seco posterior da 0 a
>   escribir y `validar-perfil-del-modelo.mjs`, 0 fallas.

> **estructura-v19 (2026-11-05, pedido del negocio)** — el empleo actual del
> mecanizado exige además que su mes no sea anterior al corte del IESS con que
> `fuentes-ingreso.ts` decide si la persona sigue aportando (`corteIessUsado`).
> Con los tres meses de tolerancia solos, quien dejó de aportar un corte antes
> seguía con empleo actual y cargo vigente mientras sus ingresos decían «no
> aparece en el corte». El mecanizado y los aportes coincidían en el último mes.
> Lo encontró el detector `cargo-vigente-sin-aporte-vigente` de
> `scripts/revisar-datos.mjs` (habilidad `revision-de-datos`): 23 casos. 17 eran
> esto, y 6 tenían los aportes en error, con el cargo cierto (c-d4625b8b es de
> los 17).
> - **Seco del 2026-11-05** (`recalcular-grupos.mjs --grupos=laboral --seco`): cambia
>   el grupo laboral en 20 de 3.766. Se les vacía `empleosActuales`, con sus marcas
>   de empleador (`clienteEsSuPropioEmpleador`, `empleadorConApellidoDelCliente`).
>   A 17 se les quita el `cargoVigente`, a 8 los empleadores jurídicos y a 5 la
>   antigüedad del empleador. Ningún perfil queda sin reproducirse.
> - **Aplicada el 2026-11-05:** desplegada primero (`6d30f65ed598`) y recalculada después.
>   - Se escribieron 3.766 de 3.766, y cambiaron los mismos 20.
>   - `revisar-datos.mjs`: `cargo-vigente-sin-aporte-vigente` bajó de 17 a 0 y no volvió ninguna regresión.
>   - `validar-perfil-del-modelo.mjs`: 0 fallas.

> **estructura-v20 (2026-11-09, p1 de la revisión del análisis, aprobada por el
> negocio el 2026-11-08)** — una demanda por un delito de seguridad ciudadana es de
> la persona sólo si UN MISMO demandado lleva sus dos apellidos juntos y su primer
> nombre (`cotejarDemandado()`, `demandas.ts`; `delitosDeSeguridadEnDemandas()`,
> `delitos-seguridad.ts`). La fuente las encuentra por el nombre. Lo que no
> coincide (otro nombre, los apellidos en otro orden, sin demandado o sin el nombre
> de la persona) no cuenta en `riesgoSeguridadCiudadana` y el bloqueo lo avisa sin
> bloquear: `posible_homonimo_en_demanda_penal`, «Posible homónimo: verificar».
> - **Seco del 2026-11-09** (`recalcular-grupos.mjs --grupos=riesgoSeguridadCiudadana
>   --bloqueo --seco`, viejo contra nuevo con el perfil entero): 3.766 perfiles, ninguno
>   deja de reproducirse; cambia `riesgoSeguridadCiudadana` en 13 y se desbloquean 12
>   de las 36 personas bloqueadas por este control (0 bloqueos nuevos). De las 12: 9
>   con el nombre de otro demandado (una es la abogada defensora), 1 con los
>   apellidos en otro orden, 1 sin demandado y 1 sin el nombre (identidad en error:
>   la consulta queda incompleta y se frena). El detector es
>   `bloqueo-por-demanda-de-otro-demandado` (`scripts/revisar-crudo.mjs`).
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio.

> **estructura-v22 (2026-11-17, F12, BIESS en la capacidad de pago)**
> - `comportamientoBancario.operacionesIessBiess`: cada préstamo del IESS/BIESS con
>   `tipo`, `saldo` y `fechaFin` (la de la base interna, o concesión más plazo original
>   en la fuente de préstamos). Sólo lo lee la capacidad de pago, que estima la cuota
>   por anualidad; no llega al modelo (`CAMPOS_DE_LA_CAPACIDAD_QUE_NO_LLEGAN`).
> - **Sin aplicar:** se despliega primero y se recalcula después; un perfil anterior sigue
>   funcionando (el BIESS sale como deuda sin cuota, con su saldo total).
> **estructura-v24 (D2 del negocio, 2026-11-18, confirmada el 2026-11-19)** — una demanda
> de cobro o civil en la que el demandado es OTRA persona deja de contar, como en v20 con
> las penales. La fuente las busca por el nombre y `esDemandaDeCobro` y
> `demandasPorCategoria` daban por propia toda la que traía.
> - **Una sola atribución** (`atribuirDemandas()`, `demandas.ts`, con el `cotejarDemandado()`
>   de v20): «otra persona» y los apellidos en otro orden salen de las cuentas de
>   `riesgoJudicialCrediticio` y `riesgoJudicialCivil` (el negocio, 2026-11-19: el orden
>   invertido es otra filiación, como en v20). Sin demandado y sin el nombre de la persona
>   **siguen contando** y se avisan: lo que no se puede atribuir va como «sin cotejo»,
>   nunca como «no es de ella».
> - **Campos nuevos**, en los dos grupos: `numeroDemandasDeOtroDemandado` (las que no se
>   cuentan, con los apellidos invertidos: «posible homónimo») y `numeroDemandasSinCotejo` (las que se cuentan sin
>   confirmar). Son para el aviso en pantalla y **no llegan al modelo**
>   (`CAMPOS_DE_CONTROLES_QUE_NO_LLEGAN`); al modelo sólo le cambian los números de las
>   demandas. El catalogador de procesos (R1, PR 184) no lee demandas: no comparte esta lectura.
> - **Detector** del crudo `demanda-de-cobro-o-civil-de-otro-demandado` (`revisar-crudo.mjs`,
>   «regresión»), con un criterio distinto del cotejo: el perfil no puede contar más
>   demandas que las que traen alguna palabra del nombre de la persona en el demandado.
>   Casos sintéticos: `demandas-de-otro-demandado-dispara.json` y `...-no-dispara.json`.
> - **Seco del 2026-11-19** (`recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil
>   --bloqueo --seco`, crudo del 2026-10-03 y depósito): 3.766 perfiles, ninguno deja de
>   reproducirse; cambian los conteos de 151 personas (53 por demandas de cobro, 134 por
>   civiles). Sobre el crudo: de 1.406 demandas de cobro, 147 dejan de contar (119 de otra
>   persona y 28 con los apellidos en otro orden) y 90 no se pueden cotejar (85 sin
>   demandado, 5 sin el nombre) y siguen contando; de 4.422 civiles, dejan de contar 634
>   (594 y 40) y 353 son sin cotejo (334 y 19). 34 personas quedan sin ninguna demanda de
>   cobro y 34 sin ninguna civil. 284 personas llevan al menos un aviso de «sin cotejo».
>   Bloqueo: 0 se desbloquean y 0 se bloquean (D2 no lo toca). Cambia de salida: no se
>   midió; depende del modelo (no se usó). De las 151, 30 tienen un análisis guardado (24
>   Revisar, 2 Aprobar, 3 Negar, 1 sin recomendación).
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio.

> **estructura-v23 (E12, R5 del negocio, 2026-11-18; la v22 es la del PR 173)**
> - La providencia de **certificación** (un pedido de información de un fiscal o un
>   juez) ya no bloquea: `cumplimiento.enListaControl` no la cuenta, el hallazgo
>   `providencia_certificacion` avisa y la recomendación no pasa de Revisar
>   (`salidaMaxima`, `fila-del-analisis.ts`). La de retención sigue bloqueando. El tipo
>   sale de `notificacion` (`providencias.ts`). Campo nuevo `tieneProvidenciaDeCertificacion`,
>   que no llega al modelo.
> - Sin cambio, por decisión del negocio (D7): todas las listas de control del proveedor
>   (OFAC incluida) bloquean; fraude documental, delito de seguridad y fallecido, también.
> - Medido en seco sobre el crudo del 2026-10-03 (`scripts/medir-bloqueos-o2.mjs`): 2 de
>   65 bloqueados dejan de bloquear.
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio.

> **estructura-v25 (E4, 2026-11-19: etapa B del grupo 1 de la capa de hechos y el «sin dato»)**
> - `comportamientoBancario` y `comportamientoCooperativas` salen de la capa de hechos
>   (`hechos/grupos/`, `docs/capa-de-hechos.md`, 4.1): misma regla, una sola implementación.
> - Con una fuente que no contestó (o apagada), el campo es `null` y el grupo lo lista en
>   `camposSinDato` con lo que trajeron las demás fuentes. Hasta la v24 se escribía ese
>   parcial, o 0, como si fuera el total. Sin fuentes caídas, la clave no está.
> - El modelo y la capacidad de pago leen el valor de antes (`_shared/campos-sin-dato.ts`)
>   hasta la versión mayor del marco; la pantalla muestra «sin dato» por fuente.
> - Medido en seco sobre las 3.766 personas reales: cambian 672 (4.654 campos, todos sin
>   dato): el BIESS en 672 y el retail y el registro de deudores en 658.
> - **Sin aplicar:** se despliega primero y se recalcula después
>   (`recalcular-grupos.mjs --grupos=comportamientoBancario,comportamientoCooperativas`), con
>   el sí del negocio.

> **estructura-v26 (D6 del negocio, 2026-11-18; E8 de la capa de hechos, 2026-11-20)**
> - Una operación que viene en la lista de la Superintendencia y en la de Diners se cuenta
>   una vez (`ban.union@1`, `hechos/grupos/comportamiento-bancario.ts`): misma entidad (por
>   código; sin código, por nombre), mismo rol, misma calificación, mismo corte y la deuda a
>   un dólar, mayor que cero. Manda Super; la operación es una entidad con las dos vistas y
>   la diferencia de deuda queda en `dif.ban.posible_repetida`. Hecho nuevo
>   `ban.operaciones.unidas.cantidad`, que no llega al modelo.
> - Medido el 2026-11-20 sobre las 3.766 personas reales (sólo lectura): **ninguna operación
>   viene en las dos listas**. Diners trae una sola entidad, BP Diners (código 4624), y Super
>   no la trae nunca; entre entidades distintas, la misma deuda sale tanto como contra el
>   Super de otra persona (a 1%: 23 pares contra 26). Ningún perfil cambia: la unión queda
>   puesta por si la fuente cambia, con su detector (`operacion-en-super-y-diners`).
> - No hace falta recalcular: el perfil de cada persona es el mismo de la v25.

> **estructura-v27 (E6, 2026-11-20: etapa B del grupo 3 de la capa de hechos y el «sin dato» judicial)**
> - `riesgoJudicialCrediticio`, `riesgoJudicialCivil` y `riesgoSeguridadCiudadana` salen de la
>   capa de hechos (`hechos/grupos/riesgo-judicial.ts`, `docs/capa-de-hechos.md`, 4.3): misma
>   regla (la atribución de la v24, D2), una sola implementación. El control de bloqueo toma de
>   los mismos hechos su hallazgo de seguridad ciudadana y el aviso de homónimo.
> - Con una fuente que no contestó (o apagada), el campo es `null` y el grupo lo lista en
>   `camposSinDato` con lo que dicen las que sí contestaron, como en la v25. `demandas` marca los
>   campos de demandas y de seguridad; `demandasOfendido`, las demandas que presentó;
>   `pensionAlimenticiaProveedorInfo1`, los siete campos de pensión (pn_supa no los marca: no trae
>   al obligado y ninguno de sus registros cuenta); `denuncias`, los de seguridad.
> - **Una fuente caída no desbloquea a nadie ni bloquea a alguien.** El control lee el parcial: un
>   delito en una fuente que contestó sigue bloqueando; sin delito y con la fuente caída no sale
>   hallazgo y la consulta queda incompleta (esas fuentes son obligatorias).
> - El modelo y la capacidad de pago leen el valor de antes (`_shared/campos-sin-dato.ts`) hasta
>   la versión mayor del marco; la pantalla muestra «sin dato» por fuente y no esconde un delito
>   que consta en otra.
> - Medido en seco sobre las 3.766 personas reales: cambian 768 (12.721 campos, todos sin dato,
>   0 sin declarar); el bloqueo da lo mismo que el de la v26 en las 3.766 (24 bloquean, 16 con el
>   aviso de homónimo).
> - **Sin aplicar:** se despliega primero y se recalcula después
>   (`recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil,riesgoSeguridadCiudadana --bloqueo`),
>   con el sí del negocio.

> **estructura-v43 (negocio, 2026-12-26: el ingreso promedio de 6 meses, sólo con aportes del último año)**
> - **Por qué:** tomaba los 6 últimos meses con aportes que hubiera, sin mirar de cuándo eran. En `c-086ac777` eran de 2023, y el modelo lo leyó como una
>   contradicción entre fuentes.
> - **Qué cambia:** `laboral.ingresoPromedioUltimos6Meses` usa sólo los 12 meses que terminan en el corte del IESS (`emp.promedio@2`), la misma ventana de
>   `mesesConAporteUltimos12`. Sin ninguno va en null, y la pantalla dice «Trabajó hasta» con el mes de `continuidadLaboral.hasta`, que el modelo ya leía.
> - **Medido en seco sobre las 3.766 personas reales, el perfil entero contra la v42:** cambia sólo ese campo, en 683: 613 quedan sin promedio (ninguna
>   tiene un ingreso reportado hoy) y 70 con otro número. De las 613, 572 traen hasta cuándo trabajaron; 41 no, porque el IESS no les registra trabajo.
> - **Ninguna regla lo lee:** la entrada del riesgo, los datos de la capacidad, las variables del predictor y las columnas del perfil dan lo mismo en las
>   3.766. Lo leen el modelo y dos pantallas. No cambia lo que se le manda (el campo es el mismo): no pide versión del marco.
> - **Sin desplegar.** Después del despliegue, `recalcular-grupos.mjs --grupos=laboral` (primero en seco), con el sí del negocio.

> **estructura-v42 (2026-12-29: lo vencido de bancos que viene sólo en los tramos por antigüedad)**
> - **Por qué:** con `mora` y `saldomora` en cero, Proveedor_Info_1 manda lo vencido en `saldo0_1` a `mas_36`. No se leían porque en otras filas suman
>   1,00; esas traen siempre `mora`. En el respaldo del 2026-10-03, 99 deudas (USD 164.538) figuraban con USD 0 vencido.
> - **Qué cambia:** los montos en atraso de `comportamientoBancario`, propios y como garante o codeudor (`ban.vencido@2`). La letra no se toca.
> - **Comprobado con Equifax al mismo corte:** 17 de 17 iguales a su vencido.
> - **Medido en seco, plantilla Base, sobre las 214 personas con letra B1 a E y tramos sin leer (332 deudas, USD 613.305):** cambia el monto propio en
>   atraso de 194; la salida, el nivel de riesgo y el motivo no cambian en ninguna. En el respaldo, las filas así tienen todas letra B1 o peor.
> - **En producción y recalculada el 2026-12-29:** 3.764 de 3.766 personas. Quedan `c-77c9533b` en la v41 y `c-e35e6d40` en la v39.

> **estructura-v41 (negocio, 2026-12-28: las operaciones de cooperativas que llegan sin su cuota)**
> - La v40 es la de la licencia, las multas y los seguros sin respuesta (otro PR, del mismo día).
> - **Por qué:** Proveedor_Info_1 manda «0.0» en la cuota de algunas operaciones al día que en Equifax sí tienen una. La capacidad de pago las
>   tomaba como si no pagaran nada. El perfil guardaba sólo la suma de las cuotas, y ahí un cero no se ve.
> - **Qué cambia:** un campo nuevo, `comportamientoCooperativas.operacionesSinCuota`, con el saldo de cada operación a 0 días, sin castigo ni demanda,
>   cuya cuota es menor que 0,2% del saldo. Ningún otro campo cambia y no llega al modelo.
> - **Medido sobre las 1.521 operaciones de la cartera:** 111 así, en 81 personas. Las cuotas saltan de 0,08% a 0,67% del saldo, sin nada en el
>   medio: el corte de 0,2% no toca ninguna cuota de verdad.
> - **Aplicada el 2026-12-28, junto con la v40** (`recalcular-grupos.mjs --grupos=transitoVehicular,comportamientoCooperativas`, en cuatro partes con
>   `--perfiles`, de a una): 3.765 de 3.766. `c-e35e6d40` queda en la v39: su perfil y el rearmado difieren en la marca del corte del IESS. La base no creció (446 MB).

> **estructura-v40 (2026-12-28: la licencia, las multas y los seguros sin respuesta son «sin dato»)**
> - **Por qué:** con la fuente caída, `transitoVehicular` decía «sin licencia» y «0 multas». Medido con 30 personas reconsultadas: 20
>   perdieron la licencia («WARN») y 12 de 15 las multas de la ANT (HTTP 500).
> - **Qué cambia:** cada campo es null y va en `camposSinDato` si alguna de sus fuentes no contestó (`error` o `faltante`; el «no hay» de
>   estas fuentes es el vacío). Las multas salen de tres fuentes: con una caída, el total es sin dato y se guarda lo que dijeron las otras.
> - **Medido por el estado de las fuentes, sin escribir, sobre las 3.766:** 1.896 con algún campo sin dato (licencia 1.059, multas 1.853,
>   siniestros 36, pólizas 33). Con marco-v37 el modelo lo lee como sin respuesta; no entra en el bloqueo ni en la capacidad de pago.
> - **Aplicada el 2026-12-28, junto con la v41:** 1.895 con algún campo sin dato (licencia 1.059, multas 1.852).

> **estructura-v39 (2026-12-25: el empleo más largo cuenta sólo lo que es trabajo)**
> - **Por qué:** `laboral.duracionEmpleoMasLargoMeses` contaba el aporte voluntario, y el propio desde la fecha de ingreso aunque fuera
>   anterior al RUC. La antigüedad del empleo actual no lo hace desde estructura-v14 (decisión del negocio, `reglaDeTrabajo()`). El
>   marco lee ocho años o más como estabilidad.
> - **Qué cambia:** sólo ese campo. Si la persona no tiene ningún empleo, queda sin dato.
> - **Medido sin escribir sobre las 3.766 personas:** cambian 210 de 2.649 con dato, todas para abajo (mediana 27 meses); 51 quedan sin
>   dato, una de ellas con «-1»; 39 dejan de tener ocho años o más. La antigüedad del empleo actual no cambia en ninguna, y en nadie el más largo
>   queda por debajo del actual. Ninguna regla lee el campo: lo leen la IA y la pantalla.
> - **Aplicada el 2026-12-26:** cambió en 269 personas y no en 210, porque la reconsulta trajo la historia laboral de 673 que no la tenían: 202 de las
>   demás (las mismas de la medición) y 67 de las reconsultadas (antes 8). Ninguna sube.

> **estructura-v38 (negocio, 2026-12-24: un registro de OFAC bloquea sólo si es de la persona)**
> - **Por qué:** Proveedor_Info_1 busca en OFAC por parecido (le basta con los dos nombres y un apellido) y OFAC no informa la
>   cédula. De 3.766 personas, 10 tenían registros (40) y todas salían Negar con score 1: en 9 el registro llevaba un apellido
>   distinto; en c-57faa96e coinciden el nombre completo y la fecha de nacimiento.
> - **La regla** (`ofac.ts`): nombre completo y fecha de nacimiento iguales, bloquea (`lista_control`); nombre completo sin una
>   fecha igual, pide verificar la identidad (`posible_coincidencia_ofac`, control `ofac_sin_identificacion` del estándar); algún
>   nombre o apellido distinto, sólo se informa (`homonimo_en_lista_control`). Tolera una letra de diferencia por palabra. Con la
>   misma fecha y un apellido distinto se verifica, y sin el nombre de la persona bloquea como antes.
> - **Qué cambia:** `cumplimiento.enListaControl` y el control de bloqueo, sólo en quien tiene registros en `ofacsOpr`. Las
>   providencias de retención y las listas internas bloquean igual. No sube el marco.
> - **Sin aplicar:** se despliega junto con marco-v37 (el límite de «verificar» lo pone la salida base, que marco-v36 no usa) y
>   después se recalcula con `recalcular-grupos.mjs --grupos=cumplimiento --bloqueo`, con el sí del negocio.

> **estructura-v37 (negocio, 2026-12-08: la tarjeta Diners sin buró)**
> - `comportamientoBancario.deudaEnDiners`: cuánto de `saldoTotalVigente + deudaEnAtraso` es de Diners (saldo por vencer y en
>   atraso de sus operaciones propias; la que es la misma operación que una de Super se cuenta en Super). Los totales no cambian.
>   Sólo lo lee la capacidad de pago; no llega al modelo.
> - **Por qué:** sin Equifax, la deuda de bancos se estimaba entera con el factor por tramo de saldo (2,5% a 6,5% por mes), y la
>   cuota de una tarjeta es mayor: la mediana de cuota sobre saldo de las tarjetas en Equifax es 9% (p25 5%, p75 20%). El negocio
>   decidió contar Diners con ese 9% (opción A de la propuesta del adicional, 11.4). Es la única tarjeta que se reconoce sin buró: el
>   buró de Proveedor_Info_1 no dice el tipo de crédito y Diners viene en su lista aparte (`buroCreditoDiners`). El resto de la
>   deuda de bancos conserva el factor que tenía.
> - **Qué versión sube:** la estructura (v37) y la capacidad (v8). No sube el marco ni la capa de hechos cambia de forma (suma el
>   código `ban.saldo.diners`).
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio
>   (`recalcular-grupos.mjs --grupos=comportamientoBancario`). Hasta recalcularlo, un perfil anterior calcula como antes.
> - **Medido en seco** el 2026-12-09 (`node scripts/medir-diners-sin-buro.mjs`, 3.766 personas reales; el crudo reproduce los
>   totales de bancos en las 3.766): **tienen deuda de Diners 1.735** (46%; para 83 es toda su deuda de bancos y 60 tienen una
>   consulta vigente de Equifax, a las que el cambio no les llega). Su cuota estimada de Diners pasa de una mediana de USD 222 a
>   378 por mes. Con el crédito de referencia (USD 5.000, 36 meses, Tasa máxima, o el de su solicitud) y sin buró **cambian de
>   veredicto 19 personas**, todas a peor: justo → no alcanza 9, alcanza → justo 7, alcanza → no alcanza 3. Son pocas porque
>   hoy sólo 166 de las 3.766 quedan en alcanza o justo: 1.813 no tienen ingreso y a 1.787 ya no les alcanza.

> **estructura-v36 (negocio, 2026-12-22: una prima de seguro no es una deuda)**
> - `comportamientoBancario.figuraEnRegistroDeudores` deja de contar las pólizas «POR PRIMAS» de `pn_deudores`, el registro de
>   deudores de las aseguradoras (aseguradora › `encabezados[]`, sin monto). Otro motivo, o ninguno, sigue contando.
> - **Por qué:** la fuente vino vacía en las 2.567 personas del 2026-10-03 y con el acceso nuevo trae a 38 de 40, con 638 de 639
>   pólizas por primas. El modelo leía «figura en el registro de deudores» en contra de quien tiene un seguro.
> - **Al recalcular** (`--grupos=comportamientoBancario`) cambian a lo sumo 4 perfiles, los que hoy lo tienen en `true`.

> **estructura-v35 (negocio, 2026-12-22: la renta que falla es «sin dato», no «no hay»)**
> - Con `sriImpuestoRenta` en `error`, la renta y el ISD de `tributario` son `null` y van en `camposSinDato` (hasta la v34 se
>   escribía «no genera» y «no paga»). Un `faltante` sigue siendo su «no hay». El modelo lee lo de antes en esos campos
>   (`conLosValoresDeAntes`) y la renta entre los temas sin respuesta.
> - **El segmento se calcula igual.** Sin la renta cambian 11 de las 2.567 personas del respaldo del 2026-10-03, todas de
>   independiente a informal: ese motivo dice que la renta no se pudo consultar (`fuentes-v12`).
> - Los perfiles guardados no cambian al recalcular: su crudo trae `faltante`, sin el motivo.

> **estructura-v34 (2026-12-12: el conteo de siniestros y de pólizas deja de contar aseguradoras)**
> - `transitoVehicular.numeroSiniestros` y `numeroPolizas` cuentan las pólizas y los siniestros de adentro. `pn_polizas` llega
>   como aseguradora › `polizas[]` y `pn_siniestros` como aseguradora › `siniestros[]` (una por póliza) › `siniestros[]`; hasta la v33
>   se contaban las filas de afuera. Ningún otro campo cambia, y no llegan al modelo ni a la capacidad (el perfil del modelo no
>   los trae), así que no cambia ningún veredicto: cambia lo que muestra la pantalla y el perfil guardado.
> - **Por qué no se vio:** la forma se supuso plana con una muestra que venía vacía (16 de 16) y el número era plausible. Medido en
>   el respaldo del 2026-10-03 (2.567 personas): 8 traen pólizas (el perfil decía 2, 2, 4, 2, 5, 2, 6 y 7; las reales, 2, 5, 19, 4,
>   40, 8, 9 y 17) y 1 trae siniestros (decía 2, son 7). El catálogo (`proveedor-info-1-fields-catalog.md`) las da por vacías.
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio
>   (`recalcular-grupos.mjs --grupos=transitoVehicular`, primero en seco). Un perfil anterior sigue mostrando el número de aseguradoras.

> **estructura-v33 (negocio, 2026-11-27: la cuota de un hipotecario del BIESS como la informa Equifax)**
> - `comportamientoBancario.operacionesIessBiess`: cada préstamo suma `monto`, `fechaConcesion`, `tasaAnual` (fracción; sólo la
>   base interna la trae), `cuotaEstimada` (también de la base interna), `fuenteDelSaldo` (`prestamos` o `base_interna`) y
>   `fechaCorte` (la de la fuente de préstamos; `null` en una operación sólo de la base interna). Lo que ya traía (`tipo`,
>   `saldo`, `fechaFin`) queda igual. Sólo lo lee la capacidad de pago; no llega al modelo.
> - **Por qué:** el negocio decidió que la verdad es la cuota que informa Equifax («es la que paga el cliente en la realidad»).
>   Esa cuota (`reporteCrediticio.cuota_mensual`) es una anualidad del saldo del corte al 9,0% con los meses hasta el vencimiento
>   (tasa implícita mediana 9,02% en 2.394 cuotas del BIESS de AWS; el bloque `interconnect` usa 10,45% y no se lee). La fuente de
>   préstamos de Proveedor_Info_1 trae el saldo de UN corte (`fechaCorte`, en toda la cartera el cierre de febrero de 2026, siete
>   meses antes de los perfiles de octubre: contra Equifax coincide con el saldo del fin de ese mes), así que la capacidad lo lleva a
>   hoy con el plan del contrato y calcula la anualidad al 9,0% (`cuotaHipotecariaComoEquifax()`, `capacidad-de-pago.ts`). Los
>   campos nuevos son lo que esa regla necesita.
> - **Medido** (contra la cuota de Equifax, con los campos de Proveedor_Info_1): ±10% en 97% de 112 hipotecarios de la cartera que
>   también están en AWS (mediana 0,999; sobreestima más de 15% en 2%, no subestima ninguno) y en 98% de 1.845 créditos del BIESS de
>   AWS con el saldo de seis meses antes como foto y sin la tasa declarada. Los guiones están en `research/hipotecario-cuota/` (fuera de git, con montos reales).
> - **Qué versión sube:** la estructura (v33): cambia el perfil guardado. No sube `hechos` (la forma de la capa no cambia: `biess.operaciones.detalle`
>   sigue siendo una lista), ni el marco, ni la capacidad (ver el PR: la cuota del hipotecario sin buró cambia para unos pocos veredictos).
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio (`recalcular-grupos.mjs --grupos=comportamientoBancario`).
>   Un perfil anterior sigue funcionando: sin fuente ni corte del saldo, la capacidad toma el saldo como el de hoy.
> - **Medido en seco** (3.766 personas reales): **se escriben 3.079 perfiles** (suben a v33) y **cambian de contenido 926** (`operacionesIessBiess`;
>   938 personas tienen préstamos del IESS/BIESS); 687 no se reproducen por lo pendiente de la v31 (`fuentesIngreso.camposSinDato.corteIessUsado`, 648)
>   y la v32 (`riesgoJudicialCrediticio.demandasDeCobro`), que no es de esta versión: pasan a v33 cuando se apliquen esos recálculos. En la
>   capacidad con el crédito de referencia (USD 5.000, 36 meses, Tasa máxima), de 270 personas sin buró y con ingreso **cambian de veredicto 10**
>   (alcanza → justo 5, justo → no alcanza 4, no alcanza → justo 1).

> **estructura-v32 (negocio, 2026-11-24: `quienDemanda()` deja de leer como persona natural a una entidad; E10)**
> - La revisión con casos reales de E10 (23/11) halló entidades leídas como «persona»; el negocio aprobó el 24/11 mejorar el
>   clasificador. R1 pesa menos la demanda de cobro de una persona natural, así que cada una bajaba el peso de una demanda que no
>   era de un particular. Nuevas marcas en `demandas.ts`, todas con un caso medido en la cartera y una prueba
>   (`demandas-quien-demanda.test.ts`, con apellidos que contienen las letras y no cambian: «Fondón», «Banquero», «Cooper»):
>   - **Institución financiera:** el banco pegado a otra palabra («FILANBANCO», «PRODUBANCO», «AUSTROBANK OVERSEAS (LTD)»), «BCO.», y
>     «COOP.» con «ahorro» o «crédito» (antes sólo «COOPERATIVA»). «Banco Pichincha Ca», como lo escribe e-SATJE, ya lo era; queda con prueba.
>   - **Empresa (entidad no financiera):** la S.A. o la C.A. pegada a otra palabra («TECNICENTRO DEL AUSTRO S.A.TEDASA»), S.C., S.C.C., S.R.L.,
>     LTD, INC, CORP, CORPORATION, LLC; fondo, comité, agencia, centro, fideicomiso, titularización, ejército, «Estado ecuatoriano», edificio y
>     las siglas de cooperativa («COOPMEGO», «COOPCCP»; no «COOPER»).
>   - **Lo que NO es marca:** «representante legal de» (también representa a un menor: «madre y representante legal de <niño>») y «procurador judicial
>     de» (lo es de una persona igual que de una entidad): el que representa es de entidad por lo que el nombre de quien representa lleve («<nombre> ...
>     REPRESENTANTE LEGAL DE LA COOP. LUZ DEL VALLE» sale por «COOP.»). Tampoco «fiscal» ni «fiscalía»: el que figura es el fiscal, no el acreedor; 8
>     demandas de cobro de 5 personas (cheques sin fondos, uso doloso de documentos) siguen como «persona» y, leídas como entidad, no cambia el nivel de ninguna
>     con ninguna plantilla. **Pendiente del negocio.** «D'CARNES COOL» y «ESPOIR» (un representante o procurador de quien no dice la forma) tampoco se distinguen.
> - **Medido** (3.766 personas reales, respaldo del 2026-10-03 y depósito, sólo lectura; 5.828 demandas y 4.132 demandantes distintos): de los 374 demandantes de
>   cobro que se leían «persona», **29 dejan de serlo** (ninguno de los 107 demandantes de toda la cartera que cambian de clase es una persona: todos revisados a ojo; la
>   lista está en `research/e10-seguimiento/`, fuera de git). **48 demandas de cobro cambian de clase en 36 personas** (30 persona→empresa, 4 persona→institución
>   financiera y 14 empresa→institución financiera: las cooperativas escritas «COOP. DE AHORRO Y CRÉDITO» y «PRODUBANCO S.A.», que el marco ya leía distinto de una empresa), y **3
>   demandas entran al cobro** (un banco escrito «ABN AMRO BANK», «BCO. CONTINENTAL» y «PRODUBANCO ...» con un tipo sin tema) en 3 personas: 39 perfiles cambian en total,
>   sólo `riesgoJudicialCrediticio` (`demandasDeCobro[].quienDemanda`, y en 3 `numeroDemandasComoDemandado`, `tiposDemandasComoDemandado`) y `riesgoJudicialCivil`.
> - **El nivel de riesgo** (E10, `medir-riesgo.mjs`, sin buró, antes y después; 3.766 personas): **Base, 1 persona cambia** (deteriorado → mal comportamiento: una demanda de una entidad dentro de
>   los 2 años); **Optimista, 1** (la misma: con observaciones → mal comportamiento); **Conservadora, 3** (deteriorado → bajo). En la Conservadora una persona natural cuenta como mal
>   comportamiento hasta los 7 años y una entidad de 3 a 7 años sólo como deteriorado, así que leerla como entidad la baja un tramo: es lo que dice la plantilla, no un error de esta regla (**decisión del negocio:
>   ¿una persona natural debe pesar más que una entidad en la Conservadora?**). El caso de oro c-b9fc9a82 es uno de los 3 (con la Conservadora pasa de deteriorado a bajo; con las otras dos ya era bajo).
>   De los 4 distintos, 2 tienen un análisis del modelo (ambos «revisar»).
> - **Qué versión sube:** la estructura (v32): cambia el perfil guardado. No sube `hechos` (`hechos-v5`: la forma de la capa no cambia, sólo el valor de `quienDemanda` y el
>   conteo de cobro en 3 personas; se deriva en cada lectura) ni el marco (el texto de `demandasDeCobro` no cambia; la huella del pedido de las 39 personas cambia sola en el próximo análisis).
> - **Sin aplicar:** se despliega primero y se recalcula después, con el sí del negocio (`recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil`, sólo
>   las 39 cambian de contenido). Se apila sobre la v31: lo que esté sin desplegar de la v22 a la v31 sale con ella (el estado vigente de `docs/pendientes.md`
>   dice qué hay en producción). El veredicto de riesgo (E10, sin conectar) no necesita el recálculo: deriva los hechos del crudo en cada lectura.

> **estructura-v31 (E7, 2026-11-20: etapa B del grupo 4 de la capa de hechos, los ingresos)**
> - `fuentesIngreso` sale de la capa de hechos (`hechos/grupos/ingresos.ts`, `docs/capa-de-hechos.md`, 4.4): `process.ts` dejó de
>   llamar a `analizarFuentesIngreso()`; la llama el grupo, una sola vez, y `fuentes-ingreso.ts` sigue siendo la única
>   implementación de las reglas y de los textos (no se mudaron).
> - Con una fuente que no contestó (o apagada), el campo es `null` y el grupo lo lista en `camposSinDato` con lo que
>   escribía la v30 (los del `detalle`, con el nombre con punto: `detalle.aportesPorMes`). El segmento lee nueve fuentes.
> - El modelo, la capacidad de pago, el selector del predictor de ingresos, las columnas del perfil, las pantallas de ingresos y
>   el resumen por persona (migración 154, `grupo_de_antes()`) leen el valor de antes.
> - Medido en seco sobre las 3.766 personas reales: cambian 694 (todas sin dato, 0 sin declarar); con los valores de antes, 0
>   campos distintos; el predictor (variables, selector y columnas) da lo mismo en las 3.766; el bloqueo da 0 y 0.
> - **Sin aplicar:** se **migra la 154**, después se despliega (`--funciones`) y después se recalcula
>   (`recalcular-grupos.mjs --grupos=fuentesIngreso --bloqueo`), con el sí del negocio.

> **estructura-v30 (E7, 2026-11-20: etapa B del grupo 4 de la capa de hechos, parte laboral)**
> - `laboral` (33 campos) sale de la capa de hechos (`hechos/grupos/empleo.ts` y `actividad-con-ruc.ts`,
>   `docs/capa-de-hechos.md`, 4.4): misma regla, una sola implementación. `fuentesIngreso` **no** cambia en esta versión.
> - Con una fuente que no contestó (o apagada), el campo es `null` y el grupo lo lista en `camposSinDato` con lo que
>   escribía la v29. Antes: «sin empleo», 0 empleadores o «sin RUC» de alguien a quien no se pudo mirar. El RUC lee las
>   dos fuentes (`contribuyente` y `establecimientoActEconomica`): con una caída, los 15 campos del RUC quedan sin dato.
> - El modelo, la capacidad de pago, **el predictor de ingresos**, el perfil laboral y los eventos entre consultas leen
>   el valor de antes (`_shared/campos-sin-dato.ts`); el resumen por persona, también (migración 153, `valor_de_antes()`).
> - Medido en seco sobre las 3.766 personas reales: cambian 678 (todas sin dato, 0 sin declarar); con los valores de
>   antes, 0 campos distintos; el predictor (nivel 1) da las mismas variables en las 3.766; el bloqueo da 0 y 0.
> - **Sin aplicar:** se **migra la 153**, después se despliega (`--funciones`) y después se recalcula
>   (`recalcular-grupos.mjs --grupos=laboral --bloqueo`), con el sí del negocio.

> **estructura-v29 (E7, 2026-11-20: etapa B del grupo 2 de la capa de hechos, el historial con la institución)**
> - `comportamientoInterno` sale de la capa de hechos (`hechos/grupos/historial-con-la-institucion.ts`,
>   `docs/capa-de-hechos.md`, 4.2): misma regla (una operación, la vigente de mayor saldo o la cancelada de
>   mayor cuota por plazo; D5), una sola implementación. Las cantidades de operaciones no llegan al perfil.
> - Con la base interna sin respuesta (o apagada), los siete campos son `null` y el grupo los lista en
>   `camposSinDato`. Hasta la v28 se escribía `esClienteInterno: false`, igual que para alguien que la
>   institución no tiene como cliente. Con la fuente contestando y sin operaciones, `false` sigue siendo el valor.
> - El modelo y la capacidad de pago leen lo de antes (`_shared/campos-sin-dato.ts`) hasta la versión mayor del
>   marco; la tarjeta de «Comportamiento Interno» muestra «Base interna: sin dato (la fuente no contestó)».
> - Medido en seco sobre las 3.766 personas reales: cambian 648 (sólo `esClienteInterno`, todas sin dato, 0 sin
>   declarar); el bloqueo da 0 y 0.
> - **Sin aplicar:** se despliega primero y se recalcula después
>   (`recalcular-grupos.mjs --grupos=comportamientoInterno --bloqueo`), con el sí del negocio.

> **estructura-v28 (E7, 2026-11-20: etapa B de los grupos penal y de cumplimiento de la capa de hechos)**
> - `riesgoPenal` y `cumplimiento` salen de la capa de hechos (`hechos/grupos/penal.ts` y `cumplimiento.ts`,
>   `docs/capa-de-hechos.md`, 4.5): misma regla, una sola implementación. El control de bloqueo toma de los
>   mismos hechos **todos** sus hallazgos (fallecido, cédula inconsistente, listas de control, lista negra,
>   homónimos, listas internas, providencias de certificación, PEP y seguridad ciudadana) y ya no lee el crudo.
>   Las listas siguen bloqueando por todas las listas del proveedor (D7).
> - Con una fuente que no contestó (o apagada), el campo es `null` y el grupo lo lista en `camposSinDato` con lo
>   que dicen las que sí contestaron. `denuncias` marca los dos campos de denuncias; `antecedentesPenales`, los de
>   antecedentes (sólo con `error` o `deshabilitado`: su `faltante` es su «no hay»); `listasControl` y
>   `basesInternas`, las listas, las providencias, los homónimos y el PEP; `listaNegra`, la lista negra;
>   `impedimentoCargosPublicos` y `sercop`, los suyos (sólo con `error`).
> - **Arregla la tarjeta de «Riesgo Penal / Fiscalía»:** con la fuente de denuncias caída decía «Sin antecedentes
>   penales ni denuncias registradas» (c-dfeb4f7c); ahora dice «Denuncias: sin dato (la fuente no contestó)».
> - **Una fuente caída no desbloquea a nadie ni bloquea a alguien.** El control lee el parcial. Si el hallazgo
>   sólo tenía su evidencia en la fuente caída, no sale, y la consulta queda incompleta (son fuentes obligatorias).
> - El modelo y la capacidad de pago leen el valor de antes (`_shared/campos-sin-dato.ts`) hasta la versión mayor del
>   marco.
> - Medido en seco sobre las 3.766 personas reales: cambian 753 (5.887 campos, todos sin dato, 0 sin declarar); el
>   control entero da lo mismo que el de la v27 en las 3.766 (79 bloquean antes y ahora).
> - **Sin aplicar:** se despliega primero y se recalcula después
>   (`recalcular-grupos.mjs --grupos=riesgoPenal,cumplimiento --bloqueo`), con el sí del negocio.

> **estructura-v21 (2026-11-09, p6, p3 y p5 de la revisión del análisis,
> aprobadas por el negocio el 2026-11-08)**
> - **p6, préstamos del IESS/BIESS** (`operacionesIessBiess()`): una operación de la
>   base interna y de la fuente de préstamos se une por número o por el mismo monto (a
>   un dólar) con la concesión a 31 días o menos; manda el saldo de la fuente de
>   préstamos (trae `fechaCorte`), con la mora más alta; y de la base interna no se
>   cuentan los «VIGENTE» con el plazo cumplido y sin mora. Medido: 177 hipotecarios
>   contados dos veces en 174 personas (USD 6,6 M de más; c-b9fc9a82) y 1.600
>   préstamos terminados en 651 personas, hace 3,4 años en la mediana (USD 3,6 M; c-40d771e1).
> - **p3, Comportamiento Interno** (`comportamientoInterno`, decisión del negocio del
>   2026-11-09): se leía la primera de las operaciones de la persona con la institución
>   (782 de 2.602 personas tienen varias; en 464 la primera era una cancelada que
>   escondía la vigente, c-5dfb1e00). Son historia de pago, no deuda: se reporta UNA y
>   nada se suma ni entra en un cálculo (`operacionDelComportamientoInterno()`): una
>   vigente antes que una cancelada; entre vigentes, la de mayor saldo; entre
>   canceladas, la de mayor cuota por plazo (la fuente no trae el valor financiado);
>   empate, la de número más alto. Suma `proveedorInfo1EstadoOperacion`. En pantalla la
>   sección pasa a llamarse «Comportamiento Interno».
> - **p10, el colateral de vehículos** (`patrimonio.valorColateralVehiculos`, decisión del
>   negocio del 2026-11-09): el precio de mercado de cada vehículo (el promedio, o el
>   comercial si no hay promedio) y el avalúo del SRI sólo sin precio de mercado. Hasta
>   v20 era el máximo de siete precios, y en los vehículos nuevos el avalúo pasa al
>   mercado (c-0ec2827c: 39.594 contra 17.484): pasaba en más de 25% al promedio en 550
>   de 2.198 personas.
> - **p5** (`riesgoJudicialCrediticio.demandasDeCobro`): de cada demanda de cobro, el
>   año y quién demanda (`quienDemanda()`: institución financiera, empresa o persona).
> - **Seco del 2026-11-09** (`recalcular-grupos.mjs --grupos=comportamientoBancario,
>   comportamientoInterno,riesgoJudicialCrediticio,riesgoSeguridadCiudadana --bloqueo
>   --seco`, sobre los perfiles guardados en v19; repetido con `patrimonio` sobre los de
>   v20): 3.766 perfiles, ninguno deja de reproducirse. Cambian
>   `valorColateralVehiculos` en 1.362, `saldoPrestamosIessBiess` en 767, `tieneCreditoIessBiess` en
>   192 (sólo tenían préstamos terminados), y en Comportamiento Interno, por la operación
>   elegida, `proveedorInfo1SaldoCapitalVigente` en 557, `proveedorInfo1DiasMoraMaxima`
>   en 377, `proveedorInfo1PerfilInterno` en 292, `proveedorInfo1ResultadoHabitoPago` en
>   249 y `proveedorInfo1DiasMoraVigente` en 62. El detector
>   `comportamiento-interno-de-otra-operacion` da 568 de las 782 personas con varias
>   operaciones.
> - **Sin aplicar.** Los campos nuevos (`proveedorInfo1EstadoOperacion`,
>   `demandasDeCobro`) le llegan al modelo (`perfil-del-modelo.ts` deja pasar lo que no
>   esté en `RUTAS_QUE_NO_LLEGAN`): se despliega junto con el marco que los nombra.

## De dónde sale cada cálculo (trazabilidad)

| Campo calculado | Fuente(s) Proveedor_Info_1 | Cómo se calcula/corrige |
|---|---|---|
| `laboral.empleoActual` | `basesInternas.tiess` (prioridad) o `trabajoHistoricos` | El registro más reciente sin `fechaSalida`, o el de fecha más reciente si todos tienen salida |
| `laboral.ingresoPromedioUltimos6Meses` | `trabajoHistoricosMecanizado` | Se suma por mes y se promedian los 6 últimos meses que caen en los 12 que terminan en el corte del IESS (estructura-v43); sin ninguno, null |
| `comportamientoPagoFormal.proveedor_info_1*` | `basesInternas.personasIncumplimientos` | Lectura directa (ya viene calculado por Proveedor_Info_1), solo se parsean strings numéricos a number |
| `peorCalificacionRiesgo` | `centralRiesgoSuper` + `centralRiesgoDiners` | La calificación de peor letra entre todas las operaciones de ambas fuentes |
| `tieneOperacionJudicializada/Castigada` | mismos + `personasIncumplimientos` | `true` si algún registro tiene `judicial`/`castigo` ≠ "0"/vacío |
| `numeroMultas` / `valorAdeudadoTransito` | `deudasAnt` + `deudasAmt` + `deudasEmov` | Suma de registros y de `valorAdeudado` de las 3 fuentes (recategorizadas a tránsito) |
| `tiposDemandasComoDemandado` | `demandas` | `[...new Set(demandas.map(d => d.tipoDemanda.descripcion))]` — únicos, sin el resto del objeto |
| `pensionAlimenticiaEnMora` / `deudaPensionAlimenticia` | `pensionAlimenticia` + `pensionAlimenticiaProveedorInfo1` (combinadas) | `true` si `totalDeuda > 0` en cualquiera de las 2 fuentes; deuda = la mayor de las 2 si se solapan |
| `tieneAntecedentesPenales` | `antecedentesPenales` | `descripcion !== "NO"` (corrección: Proveedor_Info_1 certifica "NO" en vez de campo vacío) |
| `enListaControl` | `listasControl` (4 sub-arrays) + `basesInternas` (tpeps/tofac/tofac2/tconsepvinculados/tconsephomonimos/tprovidencias) | `true` si algún array tiene longitud > 0 |

## Impacto esperado en tamaño

Con una persona "rica" en datos (como la del ejemplo de mora/demandas que probamos), el `ClientContext` crudo actual pesa ~15.7K caracteres. Esta estructura, al ser casi toda escalares, debería quedar en **2-3K caracteres** para el mismo caso — una reducción de ~80% en lo que se le manda al LLM, sin perder las señales que importan para el score.

## Siguiente paso

Si apruebas esta estructura, implemento:
1. `supabase/functions/_shared/process.ts` — nueva capa que toma `RawProveedorInfo1Response` y produce `StandardClientProfile` (reemplaza/extiende `normalize.ts`, que hoy hace un mapeo mucho más liviano).
2. Actualizar `llm-scoring.ts` para recibir `StandardClientProfile` en vez de `ClientContext`.
3. Actualizar `analyze-client/index.ts` para el nuevo orden: ingesta → procesamiento → estructura estándar → guardrails → (scoring LLM, sin probarlo todavía) → persistencia.
4. Mover `deudasAnt/Amt/Emov` a `vehiculos` en `proveedor-info-1-client.ts` (la única recategorización de recursos que falta aplicar en código).

No voy a llamar al LLM para probar nada de esto hasta que me confirmes, como pediste.

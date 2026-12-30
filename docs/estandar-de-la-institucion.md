# El estándar de la institución (diseño)

Tarea C1 de la reestructuración del núcleo. **Es un diseño: no hay código,
migración ni marco nuevo en este documento.** Fecha: 2026-11-16.

CrediScope es un analista con IA. El código calcula tres veredictos (riesgo,
capacidad de pago y controles); **el estándar de la institución** los combina
en una recomendación base; la IA pondera el caso completo dentro del margen que
el estándar le da y lo explica; y decide una persona de la institución. Este
documento define el estándar: qué forma tiene como dato, cómo se calculan los
veredictos que combina, la matriz Base, sus variantes, qué hace con cada
caso conocido y cómo se mide antes de encenderlo.

Cómo leer los valores:

- **Decidido** quiere decir que lo decidió el negocio (2026-11-11 y siguientes).
- **Medido** lleva su fecha y su población. Las cifras del 2026-11-12 y 13 son
  de 444 personas con recomendación (96 aprobar, 322 revisar, 25 negar) y los
  conteos por motivo son por palabras clave: son cotas, no mediciones exactas.
- **Propuesta sin medir** es un valor elegido con un porqué, que la comparación
  en seco de la sección 7 tiene que confirmar o cambiar antes de encender nada.
  Son la mayoría de los umbrales: se dice en cada uno.

Dos diseños hermanos de la ola 2 le dan sus entradas y no se repiten acá: la
**capa de hechos** (cada señal con su fuente, su fecha y su estado: medido, la
fuente dice que no hay, no medido) y la **escalera del ingreso** (cómo se arma
cada peldaño). El estándar sólo dice qué hace con lo que ellas entregan.

---

## 0. El recorrido de un caso

1. **Controles.** Con un control de bloqueo, la salida es Negar, el score es 1
   y no hay margen para la IA. Fin.
2. **Completitud de la consulta** (regla vigente, `FUENTES`): con una
   obligatoria sin respuesta no se analiza; con una secundaria de peso sin
   respuesta la salida no pasa de Revisar. El estándar no la afloja.
3. **Riesgo**: nivel, banda del score, señales y, si hay mal comportamiento,
   los atenuantes calculados.
4. **Ingreso**: el peldaño de evidencia y el ingreso que el estándar acepta.
5. **Capacidad**: el veredicto, la oferta que sí entra (si lo pedido no entra)
   y el ingreso necesario (si no hay con qué medir).
6. **Celda**: evidencia del ingreso por profundidad del historial, con sus
   límites.
7. **Matriz**: riesgo por capacidad da la **salida base**, con su motivo y los
   requisitos que se piden.
8. **Límites**: la salida base no pasa de lo que permiten los controles, la
   completitud y la celda.
9. **La IA** lee el caso completo, mueve la base dentro de su margen (sección
   1.6), pone el score dentro de la banda y explica.
10. **Decide una persona de la institución.** Se guarda la versión del
    estándar, los tres veredictos, la salida base, el movimiento de la IA y su
    motivo.

Las seis salidas, ordenadas en cinco escalones:

| Escalón | Salida | Qué quiere decir |
|---|---|---|
| 4 | Aprobación Directa | Lo pedido se aprueba sin más revisión. Sólo la otorga el código. |
| 3 | Aprobar | Se recomienda aprobar lo pedido; lo confirma la persona de la institución. |
| 2 | Cambio de Condiciones | Lo pedido no entra; otro monto o plazo, calculado, sí. En la v1 **equivale a aprobar** (S3, negocio, 2026-11-18). |
| 2 | Aprobado con Requisitos | Se aprueba al cumplirse un requisito del catálogo. Nombre de pantalla decidido el 2026-11-18 (S5, antes «Condicionado»); la clave interna sigue siendo `condicionado`. |
| 1 | Revisar | El caso pide criterio: hay una tensión que ningún documento ni otro monto resuelve. |
| 0 | Negar | No se recomienda. |

Cambio de Condiciones y Aprobado con Requisitos comparten escalón porque los dos son «sí,
con algo pendiente»; cuál de los dos sale lo decide la causa (la capacidad o un
requisito). Pueden darse juntos: otro monto y además un requisito.

**Decisión S3 (negocio, 2026-11-18): en la versión 1, Cambio de Condiciones
equivale a aprobar** («Aprobado con Cambio de Condiciones»). Al riesgo le
alcanza; lo que no alcanza es la capacidad de pago, y la oferta calculada la
resuelve. Por eso, hacia la API y hacia el banco de casos de oro, la salida
`cambio_de_condiciones` se traduce a `aprobar` (no a `revisar` ni a `negar`).
La recomendación previa (un escalón propio por debajo de Aprobar) queda como
alternativa para una versión posterior.
**Decisión S5 (2026-11-18):** el nombre de pantalla del escalón «con algo
pendiente» es **Aprobado con Requisitos**, no «Condicionado». Es un nombre de
pantalla: la clave `condicionado` del estándar, del contrato y del banco de
casos no cambia.

**El principio que ordena todo el diseño**, y la palanca principal para bajar
«revisar»:

> Lo que se resuelve con un documento es **Aprobado con Requisitos**. Lo que se resuelve
> con otro monto o plazo es **Cambio de Condiciones**. **Revisar** queda sólo
> para lo que pide criterio.

Hoy «revisar» junta las tres cosas. De los 322 «revisar», 282 mencionan una
deuda sin cuota informada y 195 un ingreso «Por confirmar»: son documentos que
faltan, no dudas de criterio.

---

## 1. La forma del estándar como dato

### 1.1 Dónde vive

- Una fila por versión en una tabla de cada base (hay una base por
  institución): `version` (`estandar-v1`, `estandar-v2`...), `plantilla` de
  origen, `contenido` (el JSON de 1.3), `huella` del contenido, `vigente_desde`,
  quién lo pidió y quién lo aplicó. Una sola versión vigente; las anteriores no
  se modifican ni se borran.
- Cada análisis guarda la versión y la huella del estándar con que se calculó,
  igual que hoy guarda la versión del marco: el mismo caso con el mismo estándar
  da la misma salida base.
- **El estándar no lleva texto libre que lea la IA.** Son parámetros, listas
  cerradas y tablas. Lo que la IA lee es el resultado (los veredictos, la salida
  base, su margen, los requisitos disponibles), no el estándar entero. Así, un
  cambio de apetito de una institución no es una versión nueva del marco.
- El código valida el estándar al cargarlo y se niega a calcular con uno
  inválido (una fracción escrita como 40 en vez de 0,40 aprobaba todo en
  `capacidad-de-pago.ts`; la misma lección vale acá).
- **Construido (F14, 2026-11-22; sin conectar).** El código está en
  `supabase/functions/_shared/estandar/`: `estandar.ts` (la forma y las listas
  cerradas), `plantillas.ts` (las tres de la sección 5), `validar-estandar.ts` (el
  validador: devuelve todos los errores juntos y registra el estándar que pasa; la escalera
  se niega a leer uno que no pasó), `configurar-estandar.ts` (una institución nueva es una
  plantilla más cambios en datos, y su huella sha256 canónica) y
  `lectura-de-la-escalera.ts` (lo que lee `evaluarEscalera()`). La tabla es
  `estandares_de_institucion` (migración 155, escrita y probada, **sin aplicar**): una fila
  por versión que sólo se inserta (un disparador impide modificarla o borrarla), RLS de
  lectura para analistas y administradores, y **la vigente no es una marca**: es la de mayor
  `vigente_desde` que ya empezó (`estandar_vigente()`), porque una marca obligaría a
  modificar la fila anterior. Nada la lee todavía; falta que cada análisis guarde la versión y
  la huella (se hace con la versión mayor del marco).

### 1.2 Las subsecciones y qué puede mover la institución

| Subsección | Qué define | Lo mueve la institución | Fijo en CrediScope |
|---|---|---|---|
| `controles` | Qué bloquea, qué pide verificación de identidad, qué es advertencia | El efecto de los controles configurables (OFAC sin identificación, providencias, PEP) | Fallecido, fraude documental, delito de seguridad ciudadana y lista de control con identificación coincidente bloquean siempre |
| `riesgo` | Las señales, sus umbrales, los niveles y la banda del score de cada uno | Los umbrales (calificación, días, ventanas) y, dentro de un rango, las bandas | Que A1 es la única calificación sin atraso; que el Comportamiento Interno no entra |
| `malComportamiento` | La definición y los atenuantes que se calculan | La definición (por señal), la ventana de la demanda de cobro, hasta dónde puede subir la IA | Que la base es Negar; que no hay número mínimo de atenuantes; que un atenuante no medido no cuenta ni a favor ni en contra |
| `ingreso` | Qué fracción del ingreso se acepta por peldaño de evidencia | Las fracciones y el factor de coherencia de lo declarado | El orden de los peldaños; que el predictor sin buró no entra en la capacidad |
| `capacidad` | Carga máxima, margen, carga extendida, cuota estimada de una deuda sin cuota, crédito de referencia | Todos | El aporte personal al IESS; que una deuda sin cuota nunca vale cero |
| `celdas` | Los límites de cada celda (salida máxima, monto, plazo, colateral) | Todos | Las nueve celdas y cómo se entra a cada una |
| `matriz` | Riesgo por capacidad → salida base | Cada casilla, dentro de las salidas que su fila admite | La fila de mal comportamiento (Negar) y el efecto de un bloqueo |
| `aprobacionDirecta` | Los criterios exactos | Apagarla, o endurecer o aflojar cada criterio dentro de un rango | Que la IA no la otorga |
| `margenDeLaIA` | Cuánto puede mover la IA la base | Reducirlo (hasta cero) | Un escalón como máximo fuera del mal comportamiento; nunca sobre un bloqueo |
| `requisitos` | El catálogo de lo que se puede pedir | Qué documentos acepta para cada requisito, y agregar los suyos | Los códigos que usa la matriz Base |

### 1.3 Esquema de ejemplo (plantilla Base, institución sin buró)

Es un ejemplo de la forma, con los valores propuestos en este documento. Las
fracciones van como fracción (0,40 es 40%) y los montos en dólares.

```json
{
  "version": "estandar-v1",
  "plantilla": "base",
  "vigenteDesde": "2026-12-01",
  "conBuroDeLaInstitucion": false,

  "controles": {
    "fijos": [
      "fallecido",
      "fraude_documental",
      "delito_de_seguridad_ciudadana",
      "lista_de_control_con_identificacion"
    ],
    "configurables": {
      "ofac_sin_identificacion": "verificar_identidad",
      "posible_homonimo_en_demanda_penal": "verificar_identidad",
      "cedula_inconsistente": "verificar_identidad",
      "providencia_de_retencion": "bloquea",
      "providencia_de_certificacion": "bloquea",
      "pep": "advertencia",
      "homonimo_en_lista": "informa",
      "lista_de_mal_pagador": "dato_de_comportamiento"
    },
    "efectos": {
      "bloquea": { "salida": "negar", "score": 1 },
      "verificar_identidad": { "salidaMaxima": "condicionado", "requisito": "verificacion_de_identidad" },
      "advertencia": { "salidaMaxima": "aprobar", "requisito": "debida_diligencia_reforzada" },
      "informa": {},
      "dato_de_comportamiento": {}
    },
    "consultaParcial": { "salidaMaxima": "revisar" }
  },

  "riesgo": {
    "bandasDelScore": {
      "bajo": [750, 999],
      "con_observaciones": [600, 749],
      "deteriorado": [400, 599],
      "mal_comportamiento": [1, 399]
    },
    "scoreMaximoSinHistorial": 799,
    "senales": {
      "calificacionEnBancos": {
        "con_observaciones": ["A2", "A3"],
        "deteriorado": ["B1", "B2", "C1", "C2"],
        "mal_comportamiento": ["D", "E"]
      },
      "diasDeMoraEnCooperativas": {
        "con_observaciones": [1, 30],
        "deteriorado": [31, 90],
        "malComportamientoDesde": 91
      },
      "diasDeMoraCreditoIessBiess": {
        "con_observaciones": [1, 30],
        "deteriorado": [31, 90],
        "malComportamientoDesde": 91
      },
      "retailAlCorte": { "deterioradoDesdeDias": 31, "malComportamientoDesdeDias": 91, "valorVencidoMinimo": 50 },
      "operacionCastigadaOEnCobroJudicial": "mal_comportamiento",
      "listaDeMalPagador": "mal_comportamiento",
      "comoGaranteBajaUnNivel": true,
      "pensionAlimenticiaEnMora": "deteriorado",
      "multasDeTransito": { "conObservacionesDesdeSalariosBasicos": 1 },
      "impedimentoParaCargosPublicos": "con_observaciones"
    }
  },

  "malComportamiento": {
    "demandaDeCobro": {
      "ventanaAnios": 2,
      "pesaMenosHastaAnios": 5,
      "nivelMientrasPesaMenos": "deteriorado",
      "cuentaSiDemanda": ["institucion_financiera", "empresa"],
      "deUnaPersonaNatural": "deteriorado",
      "deUnaPersonaNaturalMientrasPesaMenos": "con_observaciones",
      "reiteradas": { "cantidad": 3, "enAnios": 5 }
    },
    "atenuantes": {
      "hoyAlDia": { "calificacionAdmitida": ["A1"], "diasDeMoraAdmitidos": 0 },
      "endeudamientoALaBaja": { "bajaMinima": 0.10, "enMeses": 12, "sinBuro": "no_medido" },
      "estabilidad": { "mesesMinimos": 12 },
      "ingresoAlAlza": { "alzaMinima": 0.05, "compara": "ultimos_6_meses_contra_los_6_anteriores" }
    },
    "minimoDeAtenuantes": 0,
    "salidasQueLaIAPuedeRecomendar": ["negar", "revisar", "aprobar"],
    "bandaDelScoreSiLaIASube": [250, 599]
  },

  "ingreso": {
    "aceptadoPorPeldano": {
      "verificado_por_un_tercero": 1.0,
      "documentado": 1.0,
      "inferido_de_fuentes": 1.0,
      "declarado_coherente": 0.7,
      "declarado_sin_respaldo": 0.0,
      "estimado": 0.0
    },
    "declaradoCoherenteHastaVeces": 1.5,
    "cargaParaLaCotaPorCuotas": 0.75
  },

  "capacidad": {
    "cargaMaxima": 0.40,
    "margenJusto": 0.05,
    "cargaExtendida": {
      "hasta": 0.50,
      "exigeRiesgo": "bajo",
      "exigeHistorial": "probado",
      "exigeEvidencia": "verificado"
    },
    "cuotaEstimadaDeDeudaSinCuota": { "fraccionMensualDelSaldo": 0.035, "paraLaAprobacionDirecta": 0.05 },
    "creditoDeReferencia": { "monto": 5000, "plazoMeses": 36 }
  },

  "celdas": {
    "verificado/probado": { "salidaMaxima": "aprobacion_directa", "montoMaximoSinColateral": 15000 },
    "verificado/corto": { "salidaMaxima": "aprobar", "montoMaximoEnIngresos": 8, "montoMaximoSinColateral": 10000 },
    "verificado/sin_historial": { "salidaMaxima": "aprobar", "montoMaximoEnIngresos": 6, "plazoMaximoMeses": 24, "montoMaximoSinColateral": 5000 },
    "inferido/probado": { "salidaMaxima": "aprobar", "cuotaMaxima": "la_mayor_cuota_pagada_al_dia", "montoMaximoSinColateral": 10000 },
    "inferido/corto": { "salidaMaxima": "aprobar", "montoMaximoEnIngresos": 4, "montoMaximoSinColateral": 5000 },
    "inferido/sin_historial": { "salidaMaxima": "condicionado", "montoMaximoEnIngresos": 3, "plazoMaximoMeses": 24 },
    "sin_evidencia/probado": { "salidaMaxima": "condicionado" },
    "sin_evidencia/corto": { "salidaMaxima": "condicionado" },
    "sin_evidencia/sin_historial": { "salidaMaxima": "condicionado", "montoMaximo": 3000 }
  },

  "matriz": {
    "bajo": {
      "alcanza": "aprobar",
      "justo": "aprobar",
      "extendida": "aprobar",
      "alcanza_con_cambio": "cambio_de_condiciones",
      "no_alcanza": "negar",
      "sin_medir": "condicionado"
    },
    "con_observaciones": {
      "alcanza": "aprobar",
      "justo": "revisar",
      "extendida": "cambio_de_condiciones",
      "alcanza_con_cambio": "cambio_de_condiciones",
      "no_alcanza": "negar",
      "sin_medir": "condicionado"
    },
    "deteriorado": {
      "alcanza": "condicionado",
      "justo": "revisar",
      "extendida": "revisar",
      "alcanza_con_cambio": "revisar",
      "no_alcanza": "negar",
      "sin_medir": "revisar"
    },
    "mal_comportamiento": {
      "alcanza": "negar",
      "justo": "negar",
      "extendida": "negar",
      "alcanza_con_cambio": "negar",
      "no_alcanza": "negar",
      "sin_medir": "negar"
    }
  },

  "aprobacionDirecta": {
    "habilitada": true,
    "exigeControles": "limpio",
    "exigeConsulta": "completa",
    "diasMaximosDeLaConsulta": 30,
    "exigeRiesgo": "bajo",
    "aniosSinDemandaDeCobro": 5,
    "exigeCapacidad": "alcanza",
    "exigePeldano": "verificado_por_un_tercero",
    "exigeHistorial": "probado",
    "mesesMinimosDeEstabilidad": 12,
    "montoMaximo": 5000,
    "montoMaximoEnIngresos": 6,
    "plazoMaximoMeses": 36,
    "scoreMinimo": 750
  },

  "margenDeLaIA": {
    "escalonesHaciaArriba": 1,
    "escalonesHaciaAbajo": 1,
    "puedeOtorgarLaAprobacionDirecta": false,
    "puedeQuitarLaAprobacionDirecta": true,
    "puedeSubirDesdeCambioDeCondiciones": false,
    "exigeMotivoConUnHecho": true
  },

  "requisitos": {
    "sustento_de_ingreso": { "momento": "antes_de_aprobar", "llevaIngresoNecesario": true },
    "confirmacion_del_ingreso": { "momento": "antes_de_aprobar", "llevaIngresoNecesario": true },
    "detalle_de_la_deuda_sin_cuota": { "momento": "antes_de_aprobar" },
    "certificado_de_estar_al_dia": { "momento": "antes_de_aprobar" },
    "certificado_del_juicio": { "momento": "antes_de_aprobar" },
    "certificado_de_pension_alimenticia": { "momento": "antes_de_aprobar" },
    "certificado_laboral_vigente": { "momento": "antes_de_aprobar" },
    "ruc_activo_y_declaraciones": { "momento": "antes_de_aprobar" },
    "aclaracion_entre_fuentes": { "momento": "antes_de_aprobar" },
    "verificacion_de_identidad": { "momento": "antes_de_aprobar" },
    "debida_diligencia_reforzada": { "momento": "antes_de_aprobar" },
    "constitucion_de_colateral": { "momento": "antes_de_desembolsar" },
    "actualizacion_de_datos": { "momento": "antes_de_desembolsar" }
  }
}
```

**La forma que quedó en código** (`_shared/estandar/estandar.ts`) cambia el ejemplo en
esto (F14):

- Los peldaños de `ingreso.aceptadoPorPeldano` llevan los nombres de la escalera en el código
  (`verificado_por_un_tercero`, `verificado_con_documento`, `cota_por_credito_otorgado`,
  `minimo_certificado`, `declarado_coherente`, `declarado_sin_respaldo`).
- `capacidad.cargaMaximaPorRiesgo` (C2; **aceptada por el negocio el 2026-11-23**: 60/50/40 en la Base, 50/45/35 en la Conservadora y 60/55/45 en la Optimista): 60, 50 y 40% para riesgo bajo, con observaciones y
  deteriorado (el mal comportamiento no tiene carga), sobre el ingreso neto. La lee la salida base desde
  el 2026-12-24 (7.10) y, desde `capacidad-v10`, también la pantalla, la solicitud y la API (`parametrosSegunElRiesgo()`; el nivel, del crudo guardado: `riesgo/nivel-de-la-persona.ts`). Sin un nivel rige `cargaMaxima` (40%). La carga extendida queda apagada en las tres plantillas (C2 la reemplaza)
  para no cambiar lo que mide la escalera de hoy.
- `capacidad.cuotaEstimadaDeDeudaSinCuota` es el factor por tramo de saldo de C1 (2,5 a 6,5%) y
  el del hipotecario sin plazo, no el 3,5% parejo. Las tres plantillas lo comparten. **La prueba de
  estrés de la Aprobación Directa** (`fraccionParaLaAprobacionDirecta`) es el tramo más alto de C1, 6,5% del
  saldo, para lo que no es hipotecario (negocio, 2026-11-23); el hipotecario usa su factor propio de 1,07%.
  El validador exige que no sea menor que ningún tramo. El negocio pidió para el hipotecario un factor de 1% a
  1,5% por su plazo largo: el 1,07% ya cae ahí.
- `riesgo.moraVigente` reemplaza a los días de cooperativas e IESS: los umbrales en
  dólares de R2 por sector (`sbs`, `seps`, `comercial`), con `revisionDeLosUmbrales` (cada
  enero; `proximaRevision` tiene que caer en enero). IESS y BIESS siguen por días mientras el
  perfil no traiga lo vencido (decisión 7 de R2 a R4).
- `productos`: el catálogo (monto, plazo, tasas, desgravamen, `pideGarante`, y `colateral`:
  `no_lo_pide`, `lo_pide_siempre` o `lo_pide_segun_la_celda`), por C4.
- `siSeSuperaElMontoSinColateral`: lo que se hace por encima del límite sin colateral de la
  celda (`cambio_de_condiciones` o `condicionado`), que elige cada institución (3.3).
- `aprobacionDirecta.habilitada` (C3) y `historialesAdmitidos` en vez de `exigeHistorial`: la
  Optimista la abre también en el historial corto. Una celda sólo llega a la Aprobación
  Directa si la institución la habilita.
- Un control más, `limita_a_revisar` (R5: la providencia de certificación).
- **Lo que sumaron las 14 decisiones de R2, R3 y R4 (E10, 2026-11-22)**, en `riesgo.moraVigente` (`montoQueSeCompara`,
  `bancosSinBuro`, `variosSectores`, `retailDelProveedor`), en `riesgo.historial` (`decaimientoEnMeses`, `superado`,
  `demandaDeCobroSuperadoBajaUnTramo`, `atrasoLargoDesdeDias` y, desde el 2026-12-24, `atrasosRepetidos`) y en `malComportamiento` (`atenuantesEnOrden`,
  `agravantesEnOrden`, `paraSubirHaceFaltaUnoDeLosPrimeros`, `conMoraDeHoyLaIAPuedeSubirHasta`, y los atenuantes
  `deudaVigenteAlDia` y `mesesAlDiaDesdeElUltimoAtraso`; `ingresoAlAlza` ya no lleva el 5% entre semestres, que se mide contra el SBU; desde el 2026-12-28 suma `subaMinimaEnUnAnio`). Las
  claves `diasDeMoraEnCooperativas` y `diasDeMoraCreditoIessBiess` del ejemplo quedaron en `diasDeMoraIessBiess` (las
  cooperativas van por dólares). Las dos opciones de cada decisión son valores del estándar: la recomendada es la de las
  plantillas y la otra se elige por institución. La sección 2.6 dice qué hace cada una.

Notas del ejemplo:

- Las dos providencias quedan en `bloquea` porque así están hoy y el negocio
  todavía no las reclasificó (decisión 8.7).
- `minimoDeAtenuantes` está en el esquema para que se vea que es 0 y que está
  decidido; no es un parámetro que una plantilla cambie.
- Las claves van sin tildes (son nombres de código) y los valores son códigos
  de listas cerradas: el validador rechaza uno que no conoce.

---

## 2. El veredicto de riesgo

Lo calcula el código desde las señales duras. La IA no lo cambia: lo recibe,
con las señales que lo causaron, y trabaja dentro de su banda.

### 2.1 Qué se ve sin buró y qué no

| Fuente | Qué trae | Qué no trae |
|---|---|---|
| Bancos (central de riesgo del proveedor) | Calificación A1 a E por operación, saldo, si la persona es titular o garante (`riesgo` T, G o C), operación castigada o en cobro judicial | Días de mora, cuota, tipo de crédito, historia |
| Cooperativas | Días de mora al corte, cuota mensual, saldo, castigada o en cobro judicial | Historia |
| Retail | Días de mora y valor vencido **a su corte** (julio de 2025): es un dato histórico | Lo posterior al corte |
| IESS y BIESS | Días de mora de los préstamos | — |
| Función Judicial | Demandas de cobro como demandado, con su año y quién demanda | Si el juicio terminó y cómo |
| Otras | Pensión alimenticia en mora y su monto, multas de tránsito, impedimento para cargos públicos, lista de mal pagador | — |

**El Comportamiento Interno no es una señal** (decidido): el historial con la
institución se resalta como referencia cualitativa y no mueve el nivel, la
banda ni las cuotas. Tiene además una razón medida: en 69 personas el saldo
interno es la misma deuda que una operación de banco, vista dos veces.

La calificación no se traduce a días: en el crédito comercial no sale sólo de
ellos y el buró del proveedor no dice el tipo de crédito. Los umbrales de
bancos son letras; los de cooperativas, días.

### 2.2 Los cuatro niveles

Manda la peor señal. Una operación en la que la persona es **garante** baja un
nivel de gravedad (una D como garante cuenta como deteriorado): el atraso es de
otro, pero la obligación es suya si el otro no paga.

| Nivel | Banda del score | Entra con cualquiera de estas señales |
|---|---|---|
| **Bajo** | 750 a 999 | Ninguna de las de abajo. Todas las operaciones en A1, cooperativas en 0 días, sin demanda de cobro en los últimos 5 años |
| **Con observaciones** | 600 a 749 | A2 o A3 en bancos; 1 a 30 días en cooperativas o en el IESS; multas de tránsito por más de un Salario Básico Unificado; impedimento para cargos públicos sin problema de pago; demanda de cobro de una persona natural de entre 2 y 5 años |
| **Deteriorado** | 400 a 599 | B1 a C2 en bancos; 31 a 90 días en cooperativas o en el IESS; retail con 31 a 90 días a su corte; demanda de cobro de entre 2 y 5 años; demanda de cobro de hasta 2 años puesta por una persona natural; pensión alimenticia en mora; una D o E como garante |
| **Mal comportamiento** | 1 a 399 | La definición de 2.3 |

**Desde el 2026-11-22 los umbrales de atraso de 2.2 y 2.3 son los de R2 y R3 (sección 2.6):** por sector (SBS, SEPS,
comercial), en dólares sobre lo vencido de las operaciones con más de 30 días, y sin buró los bancos por la letra.

Por qué esas bandas: hoy «aprobar» empieza en 745 y «revisar» llega a 800; los
scores se pisan (O-1). Con la banda atada al nivel dejan de pisarse, y 750
conserva el corte que el modelo ya venía usando para aprobar. El ancho mínimo
de una banda es 150 puntos: el mismo perfil analizado dos veces mueve el score
unos 40, así que una banda más angosta mediría ruido. **Propuesta sin medir.**

**Sin historial de crédito** no hay señales en contra, así que el nivel es
Bajo, pero el score no pasa de 799: no hay atraso, y tampoco prueba de pago.
«Sin historial» no es un mal historial (regla vigente del marco).

Dos reglas de lectura que el cálculo aplica siempre:

- **La letra manda sobre el monto.** Una operación B1 a E sin monto en atraso
  (53 menciones en «revisar»; el caso de O-4) vale por su calificación: el
  monto en cero no la desmiente. Lo que la desmiente es un documento
  (`certificado_de_estar_al_dia`).
- **Un atraso mínimo no es un atraso** cuando la fuente trae el monto: un valor
  vencido de menos de USD 50 en retail no sube de nivel. Propuesta sin medir;
  hay que ver cuántas personas mueve.

### 2.3 Qué es «mal comportamiento de pago»: la definición de la plantilla Base

Lo medido marca los dos extremos: con la definición amplia, 166 de 435
personas (38%), de las cuales 116 sólo por una demanda de cobro sin mirar su
antigüedad; con la estricta, 48 (11%). La propuesta queda entre las dos y hay
que medirla (sección 7): la hipótesis es que, de esas 116, sigue contando una
parte menor, porque de las 107 demandas de cobro medidas el 2026-10-07 (son
demandas, no personas, y de otra población: 200 personas) el 70% tenía más de
5 años y sólo 14 tenían menos de 2.

**Vigente** (la persona está hoy en esa situación):

1. Una operación propia en bancos calificada **D o E**.
2. **Más de 90 días** de mora al corte en una cooperativa o en un préstamo del
   IESS o del BIESS.
3. Una operación **castigada o en cobro judicial**, en bancos o cooperativas.
4. Estar en la **lista de mal pagador** del proveedor en etapa prejudicial,
   judicial o extrajudicial (reclasificada desde bloqueo, O-2). Los pagos o
   abonos registrados no la sacan de la definición: van como evidencia para la
   IA.

**Histórico** (pasó y dejó rastro):

5. Una **demanda de cobro** como demandado, puesta por una institución
   financiera o una empresa, con **2 años o menos** de antigüedad.
6. **Tres o más demandas de cobro en los últimos 5 años**, sea quien sea que
   demande: el patrón pesa aunque cada una sea vieja.
7. Retail con **más de 90 días** de mora a su corte y un valor vencido de USD
   50 o más.

Por qué D y 90 días y no antes: es el corte que Monitoreo ya usa para
`calificacion_baja` (más de 90 días; D empieza a los 91), y es el corte
habitual de incumplimiento. Entre B1 y C2 hay un atraso que todavía se puede
regularizar, y el diseño lo trata con un requisito (ponerse al día) en vez de
negar. Una institución Conservadora lo adelanta a C1 y 60 días (sección 5).
**Propuesta sin medir.**

**La antigüedad de la demanda de cobro es un parámetro** con tres tramos
(decidido que después de 2 años pesa menos; los cortes exactos son propuesta):

| Antigüedad | Efecto en la Base | Parámetro |
|---|---|---|
| Hasta 2 años | Mal comportamiento | `ventanaAnios: 2` |
| Más de 2 y hasta 5 años | Pesa menos: nivel Deteriorado, y se pide el certificado del juicio | `pesaMenosHastaAnios: 5` |
| Más de 5 años | Se menciona como antecedente; no mueve el nivel (salvo la regla de las tres demandas) | — |

El perfil hoy lleva sólo el **año** de cada demanda de cobro. Con el año, «2
años» puede ser casi 3: se cuenta dentro de la ventana si el año de la demanda
es el del análisis menos 2 o posterior. La fecha completa está en el crudo
(`demanda.fecha`, completa en todas las medidas) y la capa de hechos tiene que
traerla; hasta entonces la ventana real es más larga que la nominal, y se dice.

Una demanda puesta por una **persona natural** (no una institución ni una
empresa) pesa menos que la de una entidad —puede ser una deuda comercial o un
conflicto entre particulares— y **también decae con los años** (negocio,
2026-11-25: «si deben perder peso, con parámetros más suaves que una empresa o
entidad financiera»). Usa **las mismas ventanas que la entidad en cada plantilla**
(`ventanaAnios` y `pesaMenosHastaAnios`) y un nivel menos:

| Plantilla | Dentro de `ventanaAnios` (`deUnaPersonaNatural`) | Hasta `pesaMenosHastaAnios` (`deUnaPersonaNaturalMientrasPesaMenos`) | Después |
|---|---|---|---|
| Base (2 y 5 años) | Deteriorado | Con observaciones | Sólo se menciona |
| Conservadora (3 y 7) | Deteriorado | Con observaciones | Sólo se menciona |
| Optimista (2 y 3) | Con observaciones | Sólo se menciona (`bajo`: no mueve el nivel) | Sólo se menciona |

Hasta el 2026-11-24 valía lo mismo desde la fecha de la demanda hasta `pesaMenosHastaAnios` (Base deteriorado hasta 5
años, Conservadora mal comportamiento hasta 7, Optimista con observaciones hasta 3): la de una persona natural no decaía
dentro de su ventana, y en la Conservadora pesaba más que la de una entidad de 3 a 7 años. La validación
(`validar-estandar.ts`) exige que nunca pese más que la de una entidad de la misma edad y que con los años no suba.
**Tres o más demandas en 5 años siguen siendo mal comportamiento, la ponga quien la ponga**, y «superado baja un tramo»
se aplica igual (deteriorado y con observaciones pasan a un antecedente). La clave nueva entró en `estandar-forma-v1`
sin subir la forma: la migración 155 no está aplicada y no hay nada guardado con esa forma.
**Quién es la persona natural lo decide `quienDemanda()`** (`demandas.ts`) por el nombre del demandante, y desde el
2026-11-24 (estructura-v32) un fondo, una cooperativa escrita «COOP.», un comité, una agencia pública, una sociedad con
la S.A. pegada a otra palabra o un banco escrito «FILANBANCO» o «BCO.» ya no se leen como persona. Sin buró, con el
cambio 1 persona cambia de nivel con la Base (deteriorado → mal comportamiento), 1 con la Optimista y 3 con la
Conservadora (deteriorado → bajo: ahí la persona natural pesaba más que una entidad de 3 a 7 años; con el decaimiento
de arriba ya no). Un fiscal que figura como
demandante sigue como persona (8 demandas de 5 personas): no cambia ningún nivel y el negocio no lo decidió.

### 2.4 Los atenuantes

**Desde el 2026-11-22 los atenuantes llevan un orden de peso y la IA sólo sube con uno de los tres primeros: ver 2.6.**
La lista de esta sección (los cuatro de 2026-11-11) queda como la recomendación previa.

Se calculan sólo cuando hay mal comportamiento, y se entregan a la IA como
evidencia con su valor y su estado. **No hay número mínimo** (decidido): la IA
evalúa todo y recomienda negar, revisar o aprobar.

| Atenuante | Cómo se calcula | Lo medido sobre los 166 |
|---|---|---|
| **Hoy al día** | Sin días de mora vigentes en ninguna operación (A1 en bancos sin días; 0 días en cooperativas e IESS). **Una operación castigada o en cobro judicial, sin días de mora, es mora histórica y no la desmiente** (negocio, 2026-11-23; antes sí) | 103 |
| **Endeudamiento a la baja** | Con buró: el saldo total baja 10% o más en 12 meses sin operaciones nuevas. **Sin buró: no medido** | No se mide sin buró |
| **Estabilidad** | 12 meses o más de continuidad: en el empleo (dependiente) o con RUC activo (por cuenta propia), con las reglas vigentes de `continuidadLaboral` | 103 |
| **Ingreso al alza** | El ingreso reportado al IESS de los últimos 6 meses supera en 5% o más al de los 6 anteriores | 27 de 104 medibles |

Reglas:

- **Un atenuante no medido no es falso.** Se entrega como «no medido» y la IA
  no lo cuenta en contra. Sin buró, el endeudamiento a la baja siempre llega
  así.
- Además de los cuatro, la IA recibe los hechos del evento: antigüedad, quién
  demanda, cuántas veces, si la lista de mal pagador registra pagos o abonos, y
  si la persona es titular o garante.
- Un mal comportamiento **vigente** es, por definición, no estar al día: en
  esos casos quedan tres atenuantes posibles. Qué puede recomendar la IA ahí es
  la decisión 8.3.
- Cuando la IA sube la salida, el score puede llegar hasta 599
  (`bandaDelScoreSiLaIASube`); si mantiene Negar, queda entre 1 y 399.

### 2.5 Con buró

**Construido el 2026-12-23 (7.9), sin conectar.** Con el buró de la institución cambian las señales,
no la forma: los bancos pasan a medirse en días (1 a 30, 31 a 90, más de 90,
como las cooperativas), aparece la cuota de cada operación (desaparece la cuota
estimada de 4.2), el mal comportamiento histórico se puede medir con la mora
máxima de los últimos 24 meses, y el endeudamiento a la baja pasa a medirse. El
score de Equifax entra como contraste, no como señal que mande. Los niveles,
las bandas y la matriz son los mismos.

### 2.6 Las 14 decisiones de R2, R3 y R4 (negocio, 2026-11-22: todas como se recomendaron)

Construido en `supabase/functions/_shared/riesgo/` (E10; sin conectar): funciones puras sobre la capa de hechos
(`entradaDeRiesgoDesdeHechos()`) y el estándar. La tabla dice dónde vive cada decisión como dato y cómo se prueba (una
prueba por decisión en `riesgo.test.ts`).

| # | Decisión | Dato del estándar | Código |
|---|---|---|---|
| 1 | Se compara lo vencido de las operaciones con más de 30 días, no el saldo en atraso | `moraVigente.montoQueSeCompara` | `mora-vigente.ts` |
| 2 | Bancos sin buró: manda la letra (A2 y A3 Aceptar, B1 a C2 Revisar, D y E Negar); con buró, los dólares | `moraVigente.bancosSinBuro`, `senales.calificacionEnBancos` | `mora-vigente.ts` |
| 3 | Tramo Revisar = Aprobado con Requisitos con `certificado_de_estar_al_dia` si la capacidad alcanza; si no, Revisar | `moraVigente.tramoRevisarConCapacidadQueAlcanza` | `salidaPorLaMora()` |
| 4 | Manda el peor sector, sin sumar; la mora en varios sectores es un agravante | `moraVigente.variosSectores` | `mora-vigente.ts`, `atenuantes.ts` |
| 5 | Más de 90 días, o D o E, con un monto chico: tramo mínimo Revisar | `moraVigente.masDeNoventaDiasConMontoTolerable`, `historial.atrasoLargoDesdeDias` | `mora-vigente.ts` |
| 6 | El retail del proveedor (corte de julio de 2025) es historial, no mora de hoy | `moraVigente.retailDelProveedor` | `historial.ts` |
| 7 | IESS y BIESS en el sector SBS, por días mientras el perfil no traiga lo vencido | `senales.diasDeMoraIessBiess` | `mora-vigente.ts` |
| 8 | Umbrales en dólares, revisados cada enero | `moraVigente.sectores`, `revisionDeLosUmbrales` | `umbralesPorRevisar()` |
| 9 | Con un tramo Negar (mora de hoy), la IA sube como mucho hasta Revisar | `malComportamiento.conMoraDeHoyLaIAPuedeSubirHasta` | `techoDeLaIA()` |
| 10 | Superado = hoy al día y una deuda formal (SBS o SEPS) al día de USD 500 o más; con buró, 6 meses sin mora de más de 30 días | `historial.superado` | `estaSuperado()` |
| 11 | Decaimiento de 6, 12 y 24 meses (la Conservadora, 12, 24 y 48) | `historial.decaimientoEnMeses` | `filaDelDecaimiento()` |
| 12 | Demanda de cobro: superado, baja un tramo de R1, salvo reincidencia | `historial.demandaDeCobroSuperadoBajaUnTramo` | `demandaDeCobro()` |
| 13 | El orden de los atenuantes y los agravantes es el de la propuesta | `malComportamiento.atenuantesEnOrden`, `agravantesEnOrden` | `evaluarAtenuantes()`, `evaluarAgravantes()` |
| 14 | Para que la IA suba hace falta un atenuante de los tres primeros | `malComportamiento.paraSubirHaceFaltaUnoDeLosPrimeros` | `puedeSubirLaIA()` |

**De los tramos al nivel (R3).** Cada sector da un tramo: no cuenta, Aceptar, Revisar o Negar; manda el peor. Aceptar aporta el nivel
con observaciones (llega a Aprobar, sin Aprobación Directa); Revisar, deteriorado (Aprobado con Requisitos con el certificado de estar al
día si la capacidad alcanza; si no, Revisar); Negar, mal comportamiento **vigente**: la base es Negar y la IA sube como mucho hasta
Revisar. Un garante baja un tramo. De 1 a 30 días no es tramo de R2: es atraso corto, con observaciones.

**El historial (R4).** Un evento es un mes con más de 30 días de mora y lo vencido por encima de la tolerancia de Aceptar (con buró),
o el retail con más de 30 días a su corte (si lo vencido llega a USD 50). Según los meses desde el último mes malo:

| Desde el último mes con mora (Base) | Superado | No superado |
|---|---|---|
| 0 a 6 meses | Revisar | el tramo de R2 con lo vencido de entonces (puede ser Negar) |
| 7 a 12 | Aceptar | Revisar |
| 13 a 24 | antecedente: se menciona, no limita | Aceptar |
| más de 24 | no se menciona | antecedente |

Un atraso de más de 90 días empieza una fila más arriba. Un mal comportamiento que sólo viene del historial es **histórico**: con la
persona hoy al día, la IA puede llegar hasta lo más alto que el estándar le deja recomendar.

**Los atrasos repetidos (negocio, 2026-12-24; `riesgo-v4`).** Con 2 meses o más de atrasos de más de 30 días en los últimos 24
(`riesgo.historial.atrasosRepetidos`), el riesgo es como mínimo Con observaciones aunque hoy esté al día. Cuenta el mes que Equifax informa con USD 0
vencidos: son 484 de 1.886 y no son montos chicos (`c-5837b8d9`, dos meses de 52 días, salía como si nunca se hubiera atrasado). No cuentan los montos que
la institución tolera. De 194 personas en Bajo con Equifax, 19 pasan a Con observaciones: con el crédito de referencia ninguna cambia de salida; con
USD 20.000 a 60 meses, 2. No se midió si pagan peor.
Muchos meses de un atraso serio sí son Mal comportamiento: la primera versión se retiró (7.12, punto 2) y la corregida está en 7.13.
**Un atraso ya regularizado no niega (7.14):** con la persona hoy al día y sin castigo ni demanda, estos dos caminos y la letra con USD 0 vencidos van a Revisar.

**Los meses con USD 0 también cuentan en la tabla de decaimiento (negocio, 2026-12-25; `riesgo-v5`).** De las 691 filas de Equifax con
más de 30 días y USD 0 vencidos, en 465 toda la deuda figura «por vencer» (el monto no vino) y en 226 está castigada o en juicio. Se toman como un monto
desconocido: Revisar mientras el atraso es reciente, y en la misma fila de la tabla no tapan a otro mes con monto que pesa más. Sobre 2.997 personas,
con el crédito de referencia: Revisar 116 → 143, Aprobado con Requisitos 1.654 → 1.630, Aprobar 570 → 567, Negar igual (404). El atenuante «atraso
chico» queda sin medir si a algún mes le falta el monto.

**Los atenuantes, de mayor a menor peso:** deuda vigente al día en un banco o el BIESS (USD 500 o más); deuda vigente al día en una
cooperativa (USD 500 o más, sumando las operaciones a 0 días); 12 meses o más al día desde el último atraso (con buró; sin él, no medido); el atraso pasado fue chico (dentro de la
tolerancia de Revisar de su sector); estabilidad de 12 meses; endeudamiento a la baja de 10% en 12 meses (con buró; sin él, no
medido); ingreso al alza (más que el SBU del año y, desde `riesgo-v6`, más de 5% sobre el de hace un año); al día con una casa comercial. **Los agravantes:** reincidencia (dos o más episodios
de más de 30 días en 24 meses, o tres o más demandas de cobro en 5 años); un atraso pasado de más de 90 días; lo vencido de entonces
por encima de la tolerancia de Negar; un atraso en los últimos 6 meses aunque hoy esté al día; garante de una operación en atraso; mora
en más de un sector; pensión alimenticia en mora hasta USD 300 (R6; por encima, Revisar); retail en mora a su corte. Un atenuante no
medido no cuenta ni a favor ni en contra.

**Lo que propuse al construirlo.** El negocio aceptó el 2026-11-23 cuatro: la lista de mal pagador es la lista negra interna del proveedor
(`cum.lista_negra.existe`); una operación en atraso sin monto informado cuenta como Revisar y nunca como Aceptar; con la Conservadora la IA
no sube nada aunque su lista de salidas diga Revisar (el margen hacia arriba es cero); y las multas de tránsito, que no están en la capa de
hechos, salen «sin medir». **Decidido el 2026-11-23:** «hoy al día» es no tener días de mora vigentes en ninguna operación; un castigo o un cobro judicial sin días de mora es
mora histórica (`moraVigente()`, `hoyAlDia`) y lo histórico no desmiente «hoy al día». Y en cooperativas el saldo al día lo da el saldo total
(`coop.saldo.total`), porque las operaciones no interpretan el saldo vigente. **Decidido también el 2026-11-23, con los casos reales medidos** (informe del
seguimiento, fuera de git): el retail con menos de USD 50 vencidos **no es evento** (regla de 2.2; sin ella, 6 de 12 personas con retail a más de 30 días
pasaban de «bajo» a «con observaciones» por una deuda que Equifax ya no ve), y **el atenuante de la deuda al día en una cooperativa pide USD 500, igual que el
de bancos**: se suman los saldos de las operaciones a 0 días (`OperacionDeCredito.saldoTotal`, de `val_saldo_total`), no el total de la cooperativa. El caso
que lo motivó (c-56ba2e4e) tenía una operación en saldo 0 a 0 días y dos en mora, y la regla anterior la daba por «al día». **Sigue abierta una**: una demanda de
cobro sin demandante (85 de 1.259, en 73 personas; nunca hubo una sin año) se lee como de una empresa o de una persona natural.

---

## 3. El ingreso aceptado y las celdas

### 3.1 Los peldaños de evidencia del ingreso

La escalera se diseña en su propio documento; acá va lo que el estándar hace
con cada peldaño. Las fracciones son **propuesta sin medir**: se miden contra
los 28.906 ingresos validados de la originación si esa base trae lo declarado
junto a lo validado; si no lo trae, quedan como propuesta hasta tener casos.

| Peldaño | Qué es | Se acepta | Columna de la celda |
|---|---|---|---|
| **Verificado por un tercero** | Sueldo reportado al IESS por un empleador que no es la propia persona ni un posible negocio familiar, vigente al corte; pensión de jubilación | 100%, menos el aporte personal al IESS | Verificado |
| **Documentado** | Rol de pagos, declaraciones al SRI, certificado, que la persona de la institución marca como recibido (hasta que exista el lector de documentos) | 100% de lo documentado | Verificado |
| **Inferido de fuentes** | Un monto que sale de un cálculo sobre fuentes: la base imponible desde el impuesto a la renta causado; la cota por cuotas pagadas al día (suma de cuotas al día dividida por 0,75) | 100%, como mínimo demostrado y no como ingreso real | Inferido o declarado coherente |
| **Declarado coherente** | El Ingreso declarado, cuando no supera 1,5 veces el mayor monto de los peldaños anteriores | 70% | Inferido o declarado coherente |
| **Declarado sin respaldo** | El Ingreso declarado sin nada con qué compararlo, o por encima de 1,5 veces | 0% para la capacidad; se muestra | Sin evidencia |
| **Estimado** | El predictor de ingresos | 0% sin buró | Sin evidencia |

Notas:

- **Un aporte propio sobre el Ingreso Mínimo SBU no muestra lo que gana la
  persona** (regla vigente): no es «verificado por un tercero». Vale como
  mínimo demostrado (inferido) por el monto del Salario Básico Unificado.
- **La cota por cuotas sirve para probar, no para crear espacio.** Si el
  ingreso es la suma de cuotas dividida por 0,75, la carga actual es 75% por
  construcción y ninguna cuota nueva entra con una carga máxima de 40%. Se usa
  para tres cosas: decir que el ingreso real es mayor que el reportado al IESS
  (cubre el 94,5% de los ingresos validados), dar contra qué comparar lo
  declarado, y habilitar el **reemplazo de cuota** (3.3, celda inferido con
  historial probado).
- **Reemplazado el 2026-12-30** (`docs/capacidad-sobre-el-ingreso-estimado.md`): el ingreso de la capacidad lo pone el predictor. Antes decía:
  **el predictor no entra en la capacidad sin buró** (medido con el anterior: es débil, con un
  mínimo cerca de USD 1.000, y no mejora con lo guardado). Con buró su fracción
  se decide cuando se mida el nivel 2.
- Con un Ingreso declarado y un ingreso verificado a la vez, manda el
  verificado; el declarado que lo supera se anota como diferencia (hoy
  `conIngresoDeclarado()` hace que el declarado reemplace al del IESS: con la
  escalera deja de reemplazarlo).

### 3.2 La profundidad del historial de crédito (sin buró)

Sin buró no hay historia en el tiempo: sólo la foto de hoy. La profundidad se
mide con lo que la foto prueba.

| Profundidad | Entra si | Porqué |
|---|---|---|
| **Probado** | Deuda vigente al día en bancos o cooperativas por USD 5.000 o más, o dos o más operaciones vigentes al día | Otra entidad ya evaluó su capacidad y le prestó (O-5). USD 5.000 es el umbral que el negocio eligió para el detector «capacidad ya probada» (74 casos) |
| **Corto** | Alguna operación de crédito (banco, cooperativa, retail, IESS o BIESS) sin llegar a lo anterior | Hay comportamiento, poco |
| **Sin historial** | Ninguna operación de crédito | No hay nada que leer |

Con buró, la profundidad pasa a medirse en meses de historia (propuesta: 24 o
más, 6 a 24, menos de 6).

### 3.3 Las nueve celdas y su estrategia

Los montos y múltiplos son **propuesta sin medir**: los fija cada institución
según su producto (el de la plantilla va de USD 1.000 a 120.000 y de 6 a 120
meses). «Ingresos» quiere decir veces el ingreso mensual aceptado.

| | **Verificado** | **Inferido o declarado coherente** | **Sin evidencia** |
|---|---|---|---|
| **Probado** | **Núcleo.** Única celda con Aprobación Directa. El monto lo da la capacidad. Sin colateral hasta USD 15.000 | **Paga, y no se ve de qué.** Aprobar si la cuota nueva no supera la mayor cuota que ya paga al día (reemplazo de cuota); para más, Aprobado con Requisitos: sustento de ingreso. Sin colateral hasta USD 10.000 | **Historial sin ingreso.** Aprobado con Requisitos: sustento de ingreso, con el ingreso necesario calculado. Nunca Revisar sólo por el ingreso |
| **Corto** | **Sueldo con poco historial.** Aprobar hasta 8 ingresos; sin Aprobación Directa. Sin colateral hasta USD 10.000 | Aprobar hasta 4 ingresos; para más, Aprobado con Requisitos. Sin colateral hasta USD 5.000 | Aprobado con Requisitos: sustento de ingreso |
| **Sin historial** | **Primer crédito con sueldo.** Aprobar hasta 6 ingresos y 24 meses. Sin colateral hasta USD 5.000 | Aprobado con Requisitos: sustento; hasta 3 ingresos y 24 meses | **Nada que leer.** Aprobado con Requisitos: sustento de ingreso, hasta USD 3.000. Es la celda donde la IA más va a bajar a Revisar |

Cómo actúan los límites de una celda:

- **Salida máxima**: la base no pasa de ahí.
- **Monto o plazo por encima del límite**: la salida es Cambio de Condiciones,
  con el monto y el plazo del límite (calculados con `simularCredito()` y
  `montoMaximoParaCuota()`, nunca escritos por la IA).
- **Monto por encima de lo que se presta sin colateral**: cada institución
  elige en su estándar si eso es Cambio de Condiciones (el monto sin colateral)
  o Aprobado con Requisitos (`constitucion_de_colateral`). **Decisión C4
  (2026-11-18): el garante y el colateral son requisitos de cada institución**,
  no del estándar de CrediScope. El modelo sólo menciona que la persona tiene
  patrimonio que podría apalancar (si un analista de la institución lo
  determina); no pone el garante ni el colateral como condición propia. «Sin colateral» deja de ser un
  motivo para revisar (94 menciones): es un límite con una salida definida. Una
  institución cuyo producto ya trae el colateral (la automotriz) apaga el
  límite.

---

## 4. La matriz Base

### 4.1 El veredicto de capacidad que entra a la matriz

Extiende el de hoy (`alcanza`, `justo`, `no_alcanza`, `sin_ingreso` de
`capacidad-de-pago.ts`) con lo que hace falta para las seis salidas. La carga
es la suma de las cuotas actuales y la nueva sobre el ingreso aceptado.

| Veredicto | Cuándo | Base |
|---|---|---|
| **Alcanza** | La carga con lo pedido no pasa de la carga máxima menos el margen | Hasta 35% |
| **Justo** | Pasa de ahí y no supera la carga máxima | 35% a 40% |
| **Extendida** | Supera la carga máxima y no la extendida, y la persona cumple lo que la extendida exige (riesgo Bajo, historial probado, ingreso verificado) | 40% a 50% (C2, 2026-11-18: la carga va del 40 al 60% según el riesgo; ver abajo) |
| **Alcanza con cambio** | Lo pedido no entra, pero un monto o plazo dentro del producto y de la celda sí | Se entrega la oferta calculada |
| **No alcanza** | Ni el monto mínimo del producto al plazo máximo entra | — |
| **Sin medir** | No hay ingreso aceptado (celdas sin evidencia) | Se entrega el **ingreso necesario** |

Tres piezas nuevas:

- **Cuota estimada de una deuda sin cuota informada.** Hoy esa deuda se lista
  aparte y el caso va a revisar (282 de 322). Propuesta: estimarla en **3,5%
  del saldo por mes**, que es la cuota de un crédito a 36 meses con la Tasa
  máxima del producto (15,6%), y rotularla «estimada». Una deuda sin cuota
  sigue sin valer cero. **Propuesta sin medir**: se mide con las personas que
  tienen las dos fuentes, comparando la cuota real de Equifax con el saldo de
  la misma operación en el proveedor, y se elige el factor que deje por debajo
  a no más de una de cada cuatro.
- **Dependencia de lo estimado.** Si el veredicto cambia al quitar las cuotas
  estimadas (alcanza sin ellas y no con ellas), la salida es Aprobado con Requisitos a
  `detalle_de_la_deuda_sin_cuota` (tabla de amortización o estado de cuenta),
  no Revisar. Si no cambia, la deuda sin cuota se menciona y no mueve nada.
  Desde `salida-base-v7`, para subir desde Negar o Revisar se cuenta la cuarta parte
  de lo estimado y no cero (7.11).
- **Ingreso necesario.** Con «sin medir», el código calcula el ingreso mensual
  que haría entrar lo pedido: cuotas actuales más la nueva, dividido por la
  carga máxima. El requisito sale con el número: «Sustentar un ingreso neto
  mensual de al menos USD X». Así el Aprobado con Requisitos es verificable aunque hoy no
  se sepa nada del ingreso.

Por qué una carga extendida: la carga máxima vigente es 40% (negocio,
2026-10-17), pero una de cada diez personas aprobadas y sin mora paga más del
61% de su ingreso validado, con una mediana cerca de 29%. Un 40% parejo deja
afuera a gente que paga. La extendida no sube el límite para todos: lo sube a
50% sólo donde hay más evidencia (riesgo Bajo, historial probado, ingreso
verificado), y nunca con Aprobación Directa. **Propuesta sin medir** (decisión
8.5).

**Decisión C2 (negocio, 2026-11-18): la carga máxima es variable, del 40 al
60% según el riesgo de la persona** (más riesgo, menos capacidad), y se calcula
sobre el **neto disponible** tal como lo define el negocio: sueldo validado más
ingresos extras (RUC), menos el gasto del hogar, menos los gastos financieros
(las cuotas de todos sus créditos, tarjetas incluidas), menos las pensiones,
menos las cuotas de quirografarios e hipotecarios vigentes del IESS o BIESS,
menos otros gastos identificables en la data. La capacidad de pago es el
porcentaje del neto disponible. Reemplaza al 40% parejo y a la extendida de 50%
de arriba, que quedan como la recomendación previa. **Abierto:** validar que
esos porcentajes se calculan sobre ese neto y no sobre el ingreso bruto, y qué
porcentaje corresponde a cada nivel de riesgo (sin medir contra la cartera).
**Confirmado el 2026-12-30:** sobre ese neto, con el ingreso del predictor y USD 250 de gasto del hogar
por defecto (`docs/capacidad-sobre-el-ingreso-estimado.md`).

**Sin solicitud de crédito** (una consulta de la persona, sin monto ni plazo)
no hay cuota. El veredicto se calcula con el **crédito de referencia** de la
institución (en la Base, USD 5.000 a 36 meses con la Tasa máxima) y se rotula
así. Es también lo que permite medir el estándar sobre las 444 personas, que
no tienen solicitud.

### 4.2 Riesgo por capacidad → salida base

| Riesgo ↓ / Capacidad → | Alcanza | Justo | Extendida | Alcanza con cambio | No alcanza | Sin medir |
|---|---|---|---|---|---|---|
| **Bajo** | Aprobar (Aprobación Directa si cumple 4.4) | Aprobar | Aprobar | Cambio de Condiciones | Negar | Aprobado con Requisitos |
| **Con observaciones** | Aprobar | Revisar | Cambio de Condiciones | Cambio de Condiciones | Negar | Aprobado con Requisitos |
| **Deteriorado** | Aprobado con Requisitos | Revisar | Revisar | Revisar | Negar | Revisar |
| **Mal comportamiento** | Negar | Negar | Negar | Negar | Negar | Negar |

El motivo de cada casilla:

| Casilla | Motivo |
|---|---|
| Bajo, alcanza | No hay señales en contra y lo pedido entra con margen |
| Bajo, justo | Entra dentro de la carga máxima; el margen chico quita la Aprobación Directa, no la aprobación |
| Bajo, extendida | Supera el 40% pero es la población donde se midió que la gente paga con cargas mayores |
| Bajo o con observaciones, con cambio | El problema es el monto, no la persona: se ofrece lo que entra |
| Bajo o con observaciones, sin medir | Falta un documento, no criterio: sustento de ingreso con el ingreso necesario |
| Con observaciones, alcanza | Un atraso de pocos días o una multa no cambian una capacidad holgada |
| Con observaciones, justo | Atraso leve con capacidad apretada: es la tensión entre comportamiento y capacidad que sí pide criterio |
| Con observaciones, extendida | La extendida exige riesgo Bajo: se ofrece lo que entra al 40% |
| Deteriorado, alcanza | El atraso se puede regularizar: se aprueba al ponerse al día (`certificado_de_estar_al_dia`) o, si es una demanda de 2 a 5 años, con el `certificado_del_juicio` |
| Deteriorado, resto | Atraso real con capacidad dudosa o sin medir: criterio |
| Cualquiera, no alcanza | Ni el mínimo del producto entra. Se ajusta abajo según la evidencia del ingreso |
| Mal comportamiento | Decidido: la base es Negar. La IA evalúa los atenuantes |

**Ajuste de «no alcanza» por la evidencia del ingreso.** Negar por capacidad
sólo es honesto cuando el ingreso es de verdad el que se midió:

- Ingreso verificado y cuotas informadas: Negar (motivo: capacidad).
- El resultado depende de cuotas estimadas: Aprobado con Requisitos a
  `detalle_de_la_deuda_sin_cuota`.
- Ingreso inferido o declarado, o la cota por cuotas dice que el ingreso real
  es mayor que el medido: Aprobado con Requisitos: `sustento_de_ingreso`, con el ingreso
  necesario.

### 4.3 Los controles y los límites, por encima de la matriz

Los controles no son una tercera dimensión que multiplique casillas: son un
límite sobre lo que la matriz dio. Se aplica el más restrictivo.

| Veredicto de controles | De dónde sale | Efecto |
|---|---|---|
| **Bloqueo** | Fallecido; fraude documental; delito de seguridad ciudadana (acusada, con su cédula, o demandada con el nombre cotejado); lista de control con identificación coincidente; providencias (hasta la decisión 8.7) | Negar, score 1, sin margen para la IA |
| **Verificación de identidad** | OFAC sin identificación (la coincidencia es sólo por nombre); posible homónimo en una demanda penal; la cédula de la fuente no coincide con la consultada | La salida no pasa de Aprobado con Requisitos, con `verificacion_de_identidad` |
| **Advertencia** | PEP | La salida no pasa de Aprobar (sin Aprobación Directa), con `debida_diligencia_reforzada` |
| **Informa** | Homónimo en una lista (la cédula del registro es otra) | Se muestra; no cambia la salida |
| **Limpio** | Nada de lo anterior | — |

La **lista de mal pagador** deja de ser un control: es una señal de riesgo
(2.3). El **fraude documental** de esa misma lista sigue bloqueando; se
distinguen por el texto de las observaciones, y esa regla se mide sobre el
crudo antes de entrar (son 39 y 1 en lo medido el 2026-10-07).

Otros límites:

- **Consulta parcial** (faltó una secundaria de peso): no pasa de Revisar.
  Regla vigente.
- **La celda**: su salida máxima y sus límites de monto, plazo y colateral.
- **Dos fuentes que no coinciden** (72 menciones): la capa de hechos dice cuál
  vale. Si la diferencia cambia un veredicto, la salida no pasa de Aprobado con Requisitos
  a `aclaracion_entre_fuentes`; si no lo cambia, se anota.

Con un bloqueo se guardan igual los veredictos de riesgo y capacidad (O-2,
opción 3): hoy lo que el modelo habría dicho se pierde y no se puede medir
cuánto cambia cada regla de bloqueo.

### 4.4 Los criterios exactos de la Aprobación Directa

La otorga sólo el código, cuando se cumplen **todos**. La IA puede quitarla
(pasa a Aprobar) y nunca otorgarla (decidido).

1. **Controles**: limpio. Ni bloqueo, ni verificación de identidad, ni PEP.
2. **Consulta**: completa (las 20 obligatorias y las 7 secundarias de peso
   contestaron) y con 30 días o menos.
3. **Riesgo**: Bajo, sin ninguna demanda de cobro como demandado en los
   últimos 5 años y sin operaciones como garante en atraso.
4. **Ingreso**: verificado por un tercero, vigente al corte del IESS, con 12
   meses o más de estabilidad. No vale un aporte propio ni un Ingreso declarado.
5. **Historial**: probado.
6. **Capacidad**: alcanza (carga de 35% o menos con lo pedido), **y sigue
   alcanzando** si cada deuda sin cuota informada que no es hipotecaria se estima en 6,5% del
   saldo (el tramo más alto de C1; negocio, 2026-11-23) en vez de su tramo; el hipotecario, con su factor propio. Sin buró la cuota de los bancos no consta: la Aprobación
   Directa sólo sale donde esa incertidumbre no cambia el resultado.
7. **Monto y plazo**: hasta USD 5.000 o 6 ingresos (lo menor) y hasta 36 meses.
8. **Fuentes**: ninguna diferencia entre fuentes que toque el ingreso, el
   empleo o la deuda.
9. **Score**: la IA lo puso en 750 o más y no quitó la Aprobación Directa.
10. **Solicitud**: hay una, con monto y plazo. Con el crédito de referencia no
    hay Aprobación Directa.

Todos los valores son **propuesta sin medir**. Lo que se espera de la medición
en seco es saber cuántas personas llegan (la hipótesis es que pocas: es a
propósito angosta sin buró) y que ninguna de las que llegan tenga hoy una
recomendación de negar.

### 4.5 El margen de la IA, exacto

| Base | La IA puede | La IA no puede |
|---|---|---|
| Aprobación Directa | Quitarla (queda Aprobar), nombrando el hecho | — |
| Aprobar | Bajar a Aprobado con Requisitos, eligiendo un requisito del catálogo | Otorgar la Aprobación Directa; bajar a Revisar o a Negar de un salto |
| Aprobado con Requisitos | Bajar a Revisar; subir a Aprobar sólo si el hecho que el requisito pedía ya está en el caso | Inventar un requisito fuera del catálogo |
| Cambio de Condiciones | Bajar a Revisar | Cambiar el monto o el plazo de la oferta. Subir a Aprobar ya no hace falta: en la v1 equivale a aprobar (S3) |
| Revisar | Subir a Aprobado con Requisitos, nombrando el requisito que resuelve la duda; bajar a Negar | Subir a Aprobar de un salto |
| Negar por capacidad | Subir a Revisar | — |
| Negar por mal comportamiento | Mantener Negar, o recomendar Revisar o Aprobar según los atenuantes y el caso completo | Otorgar la Aprobación Directa |
| Negar por un control de bloqueo | Explicarlo en términos de política de crédito | Moverlo |

En todos los casos:

- La salida final no pasa de los límites de 4.3, tampoco cuando la IA sube
  desde un mal comportamiento: si lo pedido no entra, lo más que sale es Cambio
  de Condiciones.
- Cada movimiento lleva un motivo atado a un hecho de la capa de hechos. Un
  movimiento sin hecho se descarta y queda la base.
- La mora que muestra el buró de la institución ya está en el nivel de riesgo (7.9): no hace falta un margen aparte para ella.
- El score que la IA pone fuera de la banda se recorta a la banda y se anota.
- Se mide por institución qué porcentaje de casos mueve la IA y en qué
  dirección: si mueve casi todos hacia el mismo lado, lo que está mal es la
  matriz y se corrige ahí.

---

## 5. La plantilla Base y dos variantes de apetito

**Nombres decididos por el negocio (2026-11-23):** la plantilla «por defecto» se llama **Base**, la «expansiva» se llama **Optimista** y la «Conservadora» se queda. Las claves de código son `base`, `conservadora` y `optimista`.

Las tres comparten la forma, las reglas fijas y el catálogo de requisitos.
Cambian estos parámetros (todos **propuesta sin medir**):

| Parámetro | Conservadora | Base | Optimista |
|---|---|---|---|
| Mal comportamiento en bancos, desde | C1 | D | D |
| Mal comportamiento en cooperativas e IESS, desde | Más de 60 días | Más de 90 días | Más de 90 días |
| Deteriorado en bancos | B1 y B2 | B1 a C2 | C1 y C2 (B1 y B2 pasan a con observaciones) |
| Demanda de cobro: ventana de mal comportamiento | 3 años | 2 años | 2 años |
| Demanda de cobro: pesa menos hasta | 7 años | 5 años | 3 años |
| Demanda puesta por una persona natural | Deteriorado hasta 3 años, con observaciones hasta 7 (decaimiento, 2026-11-25) | Deteriorado hasta 2 años, con observaciones hasta 5 (decaimiento, 2026-11-25) | Con observaciones hasta 2 años, hasta 3 sólo se menciona (decaimiento, 2026-11-25) |
| Pensión alimenticia en mora | Mal comportamiento | Tolerancia USD 300; por encima, Revisar; agravante menor (R6, 2026-11-18) | Igual que la Base |
| Con mal comportamiento, la IA puede recomendar | Negar o Revisar | Negar, Revisar o Aprobar | Negar, Revisar o Aprobar |
| Carga máxima | 35% | 40% | 45% |
| Carga extendida | No hay | Hasta 50% | Hasta 60% |
| Cuota estimada de una deuda sin cuota | 5% del saldo | 3,5% | 3% |
| Ingreso declarado coherente: se acepta | 50% | 70% | 85% |
| Declarado coherente: hasta cuántas veces | 1,25 | 1,5 | 2 |
| Historial probado: deuda al día desde | USD 8.000 | USD 5.000 | USD 3.000 |
| Con observaciones y capacidad justa | Revisar | Revisar | Aprobar |
| Deteriorado y alcanza | Revisar | Aprobado con Requisitos | Aprobado con Requisitos |
| Aprobación Directa | Apagada sin buró | Sin buró, activable por institución (C3, 2026-11-18); monto hasta USD 5.000, 36 meses | Monto hasta USD 10.000, 48 meses; también en verificado con historial corto |
| Primer crédito con sueldo (verificado, sin historial) | Hasta 4 ingresos, 18 meses | Hasta 6 ingresos, 24 meses | Hasta 8 ingresos, 36 meses |
| Sin evidencia y sin historial | Revisar | Aprobado con Requisitos, hasta USD 3.000 | Aprobado con Requisitos, hasta USD 5.000 |
| Monto sin colateral (celda núcleo) | USD 10.000 | USD 15.000 | USD 20.000 |
| Margen de la IA | Sólo hacia abajo | Un escalón, en las dos direcciones | Un escalón, en las dos direcciones |
| Bandas del score | Las mismas | Las mismas | Las mismas |

En código (F14, `_shared/estandar/plantillas.ts`) la tabla quedó así: los umbrales en dólares
y los bancos sin buró por la letra son los de la tabla de R2 (los demás valores de mora de esta tabla,
los días de cooperativas, los reemplaza R2); la carga máxima por riesgo es C2 (60, 50 y 40% en la Base; 50, 45 y 35% en la Conservadora; 60, 55 y 45% en la Optimista; aceptados por el negocio el 2026-11-23); la carga
extendida queda apagada en las tres, y la cuota estimada de una deuda sin cuota es la de C1 en las tres
(la fila de 5%, 3,5% y 3% quedó vieja).

Las variantes de R2 a R4 (2026-11-22): la tabla de decaimiento de la Conservadora dura el doble (12, 24 y 48 meses; la Base y
la Optimista, 6, 12 y 24); más de 90 días con un monto tolerable es Revisar en la Base y la Optimista y Negar en la Conservadora;
el resto de los valores de R2 de las tres están en `plantillas.ts`.

Qué cambia en la práctica:

- **Conservadora**: más gente en mal comportamiento (el corte se adelanta y la
  ventana de la demanda se alarga), la IA no sube nada, y lo que la plantilla
  Base resuelve con un requisito (deteriorado que alcanza, sin
  evidencia) vuelve a Revisar. Se espera más Negar y más Revisar.
- **Optimista**: mismo corte de mal comportamiento (no se relaja lo grave),
  pero el atraso leve pesa menos, la capacidad admite más carga y más ingreso
  declarado, y la Aprobación Directa se abre. Se espera más Aprobar y menos
  Revisar, con más riesgo en capacidad: es la variante que más necesita el
  contraste con lo que pasó (7.4).
- **Las bandas del score no cambian entre variantes**: el score mide el riesgo
  y tiene que querer decir lo mismo en todas las instituciones; lo que cambia
  con el apetito es qué se hace con ese riesgo.

---

## 6. Inventario de casos

Salida base con la plantilla Base. «Menciones» son las de los 322
«revisar» (cotas por palabras clave, 2026-11-12 y 13); una persona puede estar
en varias filas, y entonces manda la salida más restrictiva.

### 6.1 Los motivos medidos en «revisar»

| Caso | Menciones | Salida base | Qué se pide |
|---|---|---|---|
| Deuda sin cuota informada | 282 | La que dé la matriz con la cuota estimada. Aprobado con Requisitos sólo si el veredicto depende de la estimación | `detalle_de_la_deuda_sin_cuota`: tabla de amortización o estado de cuenta de esa deuda |
| Ingreso «Por confirmar» | 195 | Aprobado con Requisitos. Con historial probado y cuota nueva dentro del reemplazo de cuota: Aprobar | `sustento_de_ingreso`, con el ingreso necesario en dólares |
| Demanda de cobro | 108 | Hasta 2 años: Negar (mal comportamiento). De 2 a 5: Aprobado con Requisitos si alcanza, Revisar si no. Más de 5: no mueve | `certificado_del_juicio`: estado del proceso, o constancia de pago de la obligación |
| Dejó de aparecer en el IESS | 97 | El ingreso deja de ser verificado (no está vigente): Aprobado con Requisitos | `certificado_laboral_vigente`, o `sustento_de_ingreso` de la actividad actual |
| Sin colateral | 94 | No es un motivo. Monto dentro del límite sin colateral: sin efecto. Por encima: Cambio de Condiciones o Aprobado con Requisitos, según eligió la institución | `constitucion_de_colateral` |
| Dos fuentes no coinciden | 72 | Si la diferencia cambia un veredicto: Aprobado con Requisitos. Si no: se anota | `aclaracion_entre_fuentes`: el documento que dice cuál vale |
| Capacidad que no entra | 60 | Cambio de Condiciones si hay una oferta que entra; Aprobar si cae en la carga extendida; si no, el ajuste de 4.2 | La oferta calculada, o `sustento_de_ingreso` |
| Calificación en atraso sin monto | 53 | Manda la letra. A2 y A3: Aprobar si alcanza. B1 a C2: Aprobado con Requisitos. D y E: Negar | `certificado_de_estar_al_dia` de esa entidad |

### 6.2 Los motivos nuevos

| Caso | Menciones | Salida base | Qué se pide |
|---|---|---|---|
| Negocio propio con RUC activo, sin monto de ingreso | 148 | Aprobado con Requisitos. Con base imponible calculable desde el impuesto causado, pasa a inferido y sigue la matriz | `sustento_de_ingreso`: declaraciones del IVA de 6 meses o la de renta |
| Dirección o teléfono sin actualizar | 100 | No cambia la salida | `actualizacion_de_datos`, antes de desembolsar |
| Multas de tránsito | 84 | Hasta un Salario Básico Unificado: no mueve. Por encima: con observaciones | Nada |
| RUC suspendido o reactivado | 53 | Depurado por el SRI: neutro (regla vigente). Suspendido: no cuenta en el riesgo (negocio, 2026-12-24; 7.10). Reactivado hace menos de 12 meses: no hay estabilidad; no mueve la salida | `ruc_activo_y_declaraciones` |
| Pensión alimenticia en mora | 47 | R6 (2026-11-18): tolerancia de USD 300, por encima Revisar; agravante menor si la persona está al día, estable y con capacidad aceptable (ni Deteriorado ni mal comportamiento directo); casos del banco `c-0ec2827c` y `c-659ed9c8` por revisar | `certificado_de_pension_alimenticia` al día |

### 6.3 Las observaciones del negocio

| Caso | Referencia | Salida base | Qué se pide |
|---|---|---|---|
| Riesgo bajo e historial excelente que hoy va a revisar (52; 63 sólo por el ingreso) | O-1 | Aprobar, o Aprobado con Requisitos si el ingreso no está evidenciado. Nunca Revisar sólo por el ingreso | `sustento_de_ingreso` |
| Por cuenta propia con créditos pagados al día (74 con deuda al día de USD 5.000 o más) | O-1, O-5 | Historial probado. Aprobar dentro del reemplazo de cuota; para más, Aprobado con Requisitos | `sustento_de_ingreso` |
| Afiliación voluntaria con el Ingreso Mínimo SBU | O-5 | El aporte no muestra lo que gana: ingreso inferido por el SBU o por la cota por cuotas. Igual que la fila anterior | `sustento_de_ingreso` |
| OFAC sin identificación (10 personas) | O-2 | Aprobado con Requisitos como máximo | `verificacion_de_identidad` contra el registro de la lista |
| Lista de mal pagador (39) | O-2 | Negar (mal comportamiento vigente). Los pagos o abonos van como evidencia para la IA | — |
| Fraude documental (1) | O-2 | Negar por bloqueo | — |
| Delito de seguridad ciudadana (24); fallecido (4) | O-2 | Negar por bloqueo | — |
| Providencias (5; 4 serían sólo certificación) | O-2 | Negar por bloqueo, hasta la decisión 8.7 | — |
| PEP (39) | O-2 | La de la matriz, sin Aprobación Directa | `debida_diligencia_reforzada` |
| Homónimo en una lista (49) | O-2 | No cambia | Nada; se muestra |
| Demanda vieja que pesa como nueva (56 de más de 2 años) | O-3 | La fila de la demanda de cobro de 6.1 | `certificado_del_juicio` |
| B2 leída como «sin atraso» | O-4 | La fila de la calificación sin monto de 6.1: Deteriorado | `certificado_de_estar_al_dia` |
| Saldo interno igual a una operación de banco (69) | Detectores | El Comportamiento Interno no entra en la deuda ni en las cuotas: no se cuenta dos veces | Nada |

### 6.4 Otros casos que la matriz tiene que contestar

| Caso | Salida base | Qué se pide |
|---|---|---|
| Dependiente con sueldo verificado y sin historial de crédito | Aprobar hasta 6 ingresos y 24 meses; por encima, Cambio de Condiciones | Nada |
| Garante de una operación en atraso | El atraso baja un nivel de gravedad; sin Aprobación Directa | `certificado_de_estar_al_dia` de la operación garantizada |
| Retail en mora a su corte (julio de 2025) | 31 a 90 días: Deteriorado. Más de 90 con USD 50 o más vencidos: Negar (mal comportamiento histórico) | `certificado_de_estar_al_dia` de la casa comercial, como evidencia de hoy al día |
| Impedimento para cargos públicos por deuda con el Estado, sin problemas de pago | Con observaciones (regla vigente del marco: no alcanza para negar) | Constancia de la deuda, dentro de `certificado_de_estar_al_dia` |
| Mal comportamiento histórico, hoy al día, con estabilidad | Negar de base; es el caso donde la IA tiene más evidencia para subir | Lo que la IA nombre del catálogo |
| Consulta parcial | Revisar como máximo (regla vigente) | Repetir la consulta |
| Consulta incompleta | No se analiza (regla vigente) | — |
| Sin ingreso evidenciado y sin historial | Aprobado con Requisitos, hasta USD 3.000 | `sustento_de_ingreso` |

---

## 7. Cómo se mide antes de encenderlo

Nada de esto se enciende sin medir. El orden va de lo que no cuesta a lo que
cuesta, y cada etapa tiene una condición para pasar a la siguiente.

### 7.1 Las etapas

| Etapa | Qué se hace | Costo | Condición para seguir |
|---|---|---|---|
| **0. Detectores sobre el crudo** | Cada regla que une, elige o descarta registros (antigüedad de la demanda, quién demanda, mal pagador contra fraude documental, titular contra garante, la cuota estimada) se mide con un detector sobre el crudo antes de entrar, y se cuenta cuántas filas trae cada persona | Ninguno | Ningún detector marca más de lo esperado sin explicación |
| **1. Seco sin modelo** | Un guion de sólo lectura calcula, para las 444 personas con recomendación y con el crédito de referencia, los tres veredictos, la celda y la salida base. Se corre con las tres plantillas | Ninguno | Las condiciones de 7.3 |
| **2. Casos de oro** | El banco de 25 casos de oro (PR #159) con su salida esperada por el negocio, contra la salida base | Ninguno | Coinciden, o cada diferencia tiene dueño: la matriz o el caso |
| **3. Muestra con la IA** | Sobre una muestra elegida por celda y por nivel de riesgo, la IA recibe los veredictos y su margen. Se mide cuánto y hacia dónde mueve | **Con autorización explícita y el costo estimado antes** (el lote de 200 costó USD 3,55) | La IA mueve una minoría de casos y no siempre hacia el mismo lado |
| **4. Revisión a ciegas** | La habilidad `revision-del-analisis` (el jefe de crédito) dictamina a ciegas los casos que cambian de salida y los que salen con Aprobación Directa | El de la revisión | Ningún error de criterio grave sin corregir |
| **5. En sombra** | El estándar corre junto a la recomendación vigente y se guarda sin mostrarse | Ninguno adicional sin la IA | Dos semanas sin sorpresas en las cifras de 7.2 |

### 7.2 Qué se compara

1. **Contra la recomendación vigente**: una tabla de la recomendación de hoy
   (aprobar, revisar, negar) por la salida base nueva (las seis), con el motivo
   de cada salto. Las casillas que importan:
   - de **negar** a Aprobar o Aprobación Directa: tiene que ser cero, o cada
     caso explicado (por ejemplo, un bloqueo reclasificado);
   - de **aprobar** a Negar o Revisar: cada caso, a la revisión a ciegas;
   - de **revisar** a cada salida: es la cifra que se busca mover.
2. **Contra la referencia 61 / 36 / 2** de la originación automotriz. Con seis
   salidas hay dos lecturas, y se informan las dos:
   - **estricta**: «aprobar» es Aprobación Directa más Aprobar;
   - **amplia**: se suman Cambio de Condiciones y Aprobado con Requisitos, que la persona
     de la institución cierra sin tener que formarse un criterio.

   Hoy CrediScope está en 21,6 / 72,5 / 5,6. La referencia es un norte, no una
   meta a forzar: es de una institución con buró y con el vehículo como
   colateral, y de otra población. Lo que sí se exige es que **Revisar baje**,
   y que lo que salga de Revisar vaya a una salida con una acción concreta.
3. **Por celda y por nivel de riesgo**: cuántas personas hay en cada una. Una
   celda vacía o una con la mitad de la cartera dicen que los cortes están mal
   puestos.

### 7.3 Condiciones del seco (etapa 1)

- Ninguna persona con un control de bloqueo vigente sale con otra cosa que
  Negar.
- Ninguna de las 25 que hoy son negar llega a Aprobar o Aprobación Directa sin
  explicación caso por caso.
- Las personas que salen con Aprobación Directa se revisan todas a mano: se
  esperan pocas, y es la única salida que nadie más mira.
- Revisar queda por debajo del 72,5% de hoy en las tres plantillas, y por
  debajo de 50% en la Base. **El 50% es una propuesta de umbral, sin
  medir**: si no se llega, se mira qué motivo retiene más casos y se discute
  ese parámetro, no se fuerza la cifra.
- Cada salida Aprobado con Requisitos tiene al menos un requisito del catálogo, y cada
  Cambio de Condiciones, una oferta calculada.
- Lo que no se pudo medir se informa como no medido, no como cero: sin crudo,
  sin año de la demanda, sin cuota, atenuante no medido.

### 7.4 Contraste con lo que pasó

Donde se conoce el resultado (la decisión real de la institución sobre la
solicitud; la cartera con Comportamiento Interno), se compara la salida base
con lo que pasó: la proporción de «Mal pagador» interno por salida tiene que
crecer de Aprobación Directa a Negar. Es indicativo y se dice: el perfil es
posterior a parte de ese comportamiento, y el Comportamiento Interno no entra
en el cálculo justamente para que este contraste no se conteste solo. Las 240
personas sintéticas quedan afuera.

### 7.5 Qué cifra debería mover cada parámetro

Las cifras de partida son las medidas; el efecto es la hipótesis que el seco
confirma o desmiente.

| Parámetro | Cifra que mueve | Partida | Efecto esperado |
|---|---|---|---|
| Ventana de la demanda de cobro (2 años) y tramo que pesa menos (5) | Personas en mal comportamiento | 166 de 435 (amplia), 116 sólo por demanda; 48 (estricta) | Baja hacia la estricta; las de 2 a 5 años pasan a Deteriorado |
| Corte de mal comportamiento vigente (D, 90 días) | Personas en mal comportamiento y en Deteriorado | Sin medir con este corte (entre 48 y 166) | Con C1 y 60 días, suben los Negar |
| Cuota estimada de la deuda sin cuota (3,5%) | «Revisar» por deuda sin cuota | 282 menciones | Pasan a tener un veredicto de capacidad; a Aprobado con Requisitos sólo las que dependen de la estimación |
| Aprobado con Requisitos: sustento con ingreso necesario | «Revisar» por ingreso «Por confirmar» y por negocio propio sin monto | 195 y 148 menciones | Pasan de Revisar a Aprobado con Requisitos |
| Reemplazo de cuota y celda de historial probado | Por cuenta propia aprobados | 1 de cada 55 independientes (2026-10-07); 74 con capacidad ya probada | Una parte pasa a Aprobar |
| Monto que se presta sin colateral | «Revisar» por falta de colateral | 94 menciones | Sale de Revisar: sin efecto, Cambio de Condiciones o Aprobado con Requisitos |
| Carga máxima y carga extendida | «Revisar» por capacidad que no entra | 60 menciones | Parte a Cambio de Condiciones, parte a Aprobar por la extendida |
| La letra manda sobre el monto | Calificación en atraso sin monto | 53 menciones | A2 y A3 salen de Revisar; B1 a C2 van a Aprobado con Requisitos |
| Certificado laboral vigente | Dejó de aparecer en el IESS | 97 menciones | A Aprobado con Requisitos |
| Aclaración entre fuentes | Dos fuentes no coinciden | 72 menciones | A Aprobado con Requisitos sólo las que cambian un veredicto |
| Pensión alimenticia en mora (R6: tolerancia USD 300) | Pensión en mora | 47 menciones | Hasta USD 300, agravante menor; por encima, Revisar |
| OFAC sin identificación a verificación; lista de mal pagador a comportamiento | Bloqueos | 10 y 39 personas (2026-10-07) | 10 salen de Negar a Aprobado con Requisitos; 39 siguen en Negar, ahora con atenuantes y con su análisis guardado |
| Criterios de la Aprobación Directa | Personas con Aprobación Directa | 0 hoy | Pocas; se cuenta cuántas quita cada criterio |
| Margen de la IA | Casos movidos y dirección | Sin medir | Una minoría, en las dos direcciones |

### 7.6 Lo que este diseño no resuelve

- **El proveedor sigue caído** (7 de 52 fuentes en la prueba del 2026-11-12):
  con consultas incompletas ningún estándar baja «revisar».
- **Sin buró, el endeudamiento a la baja no se mide** y la cuota de los bancos
  es una estimación: la capacidad sin buró es menos firme que con él, y por eso
  la Aprobación Directa es angosta.
- **Los umbrales son propuestas.** Con 444 personas, varias celdas van a tener
  pocas decenas de casos: lo que se mida ahí es una señal, no una calibración.
- **Las seis salidas cambian lo que se entrega.** La especificación de la API
  (`api/openapi.yaml`), la bandeja, el estado de la persona y el esquema de la
  respuesta del modelo hablan hoy de aprobar, revisar y negar: adaptarlos es
  trabajo aparte, y este documento no lo diseña.

### 7.7 El seco de la salida base (2026-12-23)

`calcularSalidaBase()` (`_shared/estandar/salida-base.ts`, sin conectar) y `node scripts/medir-salida-base.mjs`: sin buró, con el
crédito de referencia y sin el modelo. Las 444 personas con recomendación; 15 tienen hoy una obligatoria sin respuesta y quedan 429.

| Salida base | Conservadora | Base | Optimista |
|---|---|---|---|
| Aprobar | 24 (5,6%) | 119 (27,7%) | 181 (42,2%) |
| Cambio de Condiciones | 10 (2,3%) | 46 (10,7%) | 20 (4,7%) |
| Aprobado con Requisitos | 289 (67,4%) | 177 (41,3%) | 161 (37,5%) |
| Revisar | 43 (10,0%) | 45 (10,5%) | 25 (5,8%) |
| Negar | 63 (14,7%) | 42 (9,8%) | 42 (9,8%) |

**La cartera entera** (3.766; 2.995 se pueden analizar y a 771 les falta una obligatoria) da lo mismo. Con la Base: Aprobar 857 (28,6%), Cambio
de Condiciones 291 (9,7%), Aprobado con Requisitos 1.328 (44,3%), Revisar 222 (7,4%) y Negar 297 (9,9%). **En 1.063 (35%) el resultado depende
de una cuota que estimamos**: es el motivo más común de Aprobado con Requisitos (990), y se resuelve con el buró o el estado de cuenta.

**Las condiciones de 7.3 se cumplen:** todo bloqueo niega; ninguna de las 25 que hoy son negar llega a Aprobar (20 siguen en Negar, 3 en
Revisar y 2 en Aprobado con Requisitos: `c-14f9ee80`, que es lo que fijó el negocio, y `c-7b3313ad`); Revisar baja del 72,5% a 10,5%;
cada requisito y cada oferta están. De las 96 que hoy son aprobar, 3 bajan a Revisar o Negar: `c-039e70bb`, `c-18dc74e9` y `c-9b5b569a`.

**La Aprobación Directa** (apagada, V4) le llegaría a 15 personas de la cartera con la Base y a 34 con la Optimista, si pidieran el crédito de referencia.

**Los casos de oro** (los 17 reales): 4 coinciden, a 6 llega la IA con su escalón y a 7 no. De esos 7, dos tienen hoy la consulta
incompleta (`c-40d771e1` y `c-659ed9c8`). Los otros cinco muestran dos huecos del estándar, no del cálculo:

1. **Lo que sólo ve el buró de la institución.** `c-3cec8b5f` y `c-b9fc9a82` tienen que ser Negar por la mora que trae Equifax. El riesgo se
   calcula sin buró (V6), así que salen Aprobar y Aprobado con Requisitos, y con un escalón la IA no llega a Negar aunque lea esa mora.
   `c-9f697868` es parecido: su tensión está en los atrasos con la institución, que no entran al riesgo (P67).
2. **El 3a con margen en quien ya paga demasiado.** Quien paga al día una cuota mayor que su sueldo «prueba» un ingreso mayor, y siempre
   queda lugar para algo más. `c-e464c766` (Ingreso Mínimo SBU y una deuda de muchas veces su ingreso) sale Cambio de Condiciones, que
   equivale a aprobar, y el negocio fijó Negar. En `c-96d58626` la cuota alta tampoco se ve sin buró.

**V13, `c-b03f091d`:** Revisar en la Base y en la Conservadora (la IA puede bajar a Negar); Aprobado con Requisitos en la Optimista (no llega).

**Lo que se resolvió al construirla**, donde el diseño no lo decía o decía dos cosas:

- «No alcanza» con un ingreso sin verificar vale lo mismo que «sin medir» en la matriz: con riesgo deteriorado es Revisar, no un requisito.
- Pasar los ingresos que permite la celda es Aprobado con Requisitos si el ingreso es inferido (la tabla de 3.3) y Cambio de Condiciones si
  está verificado (la regla de abajo de la tabla).
- El resultado depende de una cuota estimada cuando cambia de escalón al quitarla, para mejor o para peor. Si mejora sin ella no se ofrece
  un monto: saldría de una cuenta sin esa deuda.
- Lo que hoy bloquea sigue bloqueando entero: la capa de hechos no separa el mal pagador del fraude documental. El OFAC sí se separa desde
  estructura-v38: sólo bloquea si el registro es de la persona, y la coincidencia por nombre pide verificar la identidad.
- Las casas comerciales no cuentan para el historial probado (su dato es de julio de 2025).
- **Sin construir:** `aclaracion_entre_fuentes` (no se mide si una diferencia cambia un veredicto), las multas de tránsito y
  `certificado_laboral_vigente`, que hoy se pide como sustento de ingreso.

### 7.8 Las dos decisiones del 2026-12-23, aplicadas (salida-base-v2)

El negocio aceptó cerrar los dos huecos de 7.7 como se recomendaron. Las dos son datos del estándar, con su prueba, y siguen sin conectar.

**1. La mora que sólo ve el buró. Reemplazada el mismo día por 7.9:** el nivel de riesgo mira Equifax y esta excepción se retiró del código. Cómo era: La IA puede bajar hasta
Negar si la cita. Es grave con más de 30 días de atraso y lo vencido sobre el umbral de Negar de R2 para el sector que la reporta, hoy o en un
mes pasado. El mes pasado se mide con lo que se debía entonces y el decaimiento de R4: pesa como hoy hasta 6 meses atrás, o hasta 12 si pasó de 90
días, y no cuenta si la persona ya lo superó. Sólo vale un reporte de menos de 6 meses. De las 429 analizables, 265 tienen un reporte y en 16
se abre el margen (2 en Aprobar, 9 en Aprobado con Requisitos y 5 en Revisar). En la cartera, 24 de 419 con reporte: 15 por la mora de hoy y 9 por la
pasada.

- **Corregido el mismo día, por la observación del negocio:** la primera versión no miraba la tolerancia en los reincidentes, y 11 de 18 entraban
  por una deuda con una casa comercial de USD 0 a 95, que R2 tolera hasta USD 100.
- **La mora pasada, con el monto y el sector de entonces (decidido y construido el 2026-12-23):** contar meses dejaba afuera a `c-3cec8b5f`, que hoy debe
  USD 95 a 31 días a una casa comercial (tolerable) y en 2026-02 debía USD 608 a 152 días. Ahora entra citando ese mes.
  La estructura de Equifax guarda esos meses en `mesesConMoraPorSistema` (`equifax-estructura-v3`), fuera de `conductaDePago`, que viaja entera al
  modelo: el mensaje de marco-v36 no cambia. **Al desplegar hay que rehacer las estructuras guardadas** (`cargar-tablas-equifax.mjs`, sin volver a pagar):
  en una anterior la historia queda sin medir y sólo cuenta la mora de hoy.
- **Cambió el mismo día (construido el 2026-12-24, `salida-base-v3`):** a quien ya paga más que lo verificado no se le exige un documento. El requisito
  pasa de `sustento_de_ingreso` a `confirmacion_del_ingreso`: la institución confirma el ingreso como lo haga siempre
  (`docs/especificacion-predictor-de-ingresos.md`, 11.1). La salida, el score y el margen no cambian: medido en 800 personas con las tres
  plantillas. El ingreso estimado se muestra al lado y no entra en la capacidad.
- **Los sectores:** el reporte separa bancos (SBS), cooperativas y mutualistas (SEPS) y comercial (casas comerciales, empresas de cobranza y demás). No
  dice el segmento de la cooperativa: todas usan el umbral SEPS. Entre SBS y SEPS sólo cambia el de Negar (USD 150 y 200).

**2. Quien ya paga demasiado** (`ingreso.margenSinSustentoHastaVecesLoVerificado`, 1 en las tres plantillas). Si lo que paga por mes supera
todo su ingreso verificado, el margen del 3a no crea espacio: sale Aprobado con Requisitos con el sustento de ingreso, sin oferta. No se le
niega por eso, y nunca queda mejor que antes. Sin un ingreso verificado con qué comparar (un independiente) nada cambia.

| 429 personas | Conservadora | Base | Optimista |
|---|---|---|---|
| Aprobar | 23 (5,4%) | 81 (18,9%) | 119 (27,7%) |
| Cambio de Condiciones | 10 (2,3%) | 38 (8,9%) | 18 (4,2%) |
| Aprobado con Requisitos | 290 (67,6%) | 222 (51,7%) | 225 (52,4%) |
| Revisar | 43 (10,0%) | 46 (10,7%) | 25 (5,8%) |
| Negar | 63 (14,7%) | 42 (9,8%) | 42 (9,8%) |

Con la Base cambian 47 personas y todas bajan: 38 de Aprobar y 8 de Cambio de Condiciones pasan a Aprobado con Requisitos, y 1 a Revisar.
Con un límite más estricto cambia poco más: a 0,6 veces lo verificado quedan 74 en Aprobar, y a 0,4 veces, 68.

**La cartera entera** (2.995 analizables), con la Base: Aprobar 568 (19,0%), Cambio de Condiciones 263 (8,8%), Aprobado con Requisitos 1.644
(54,9%), Revisar 223 (7,4%) y Negar 297 (9,9%). Cambian 318 personas y todas bajan; 289 venían de Aprobar. De 419 con reporte de Equifax, en 22 se
abre el margen hasta Negar. Pagan más que lo verificado 790; 2 siguen en Aprobar porque otra evidencia de ingreso las sostiene.

**Los casos de oro:** 4 coinciden, a 6 llega la IA y a 7 no. Dos son consultas incompletas y uno es `c-3cec8b5f` (arriba). Los otros cuatro:

- `c-e464c766` ya no sale con una oferta, pero queda en Aprobado con Requisitos: la IA llega a Revisar y no a Negar. Su Equifax muestra 1 día
  de atraso y, en 24 meses, 27 como máximo.
- `c-b9fc9a82`: 31 días y USD 141, bajo el umbral de USD 150, y ningún mes de más de 90 días. No es grave con esta definición.
- `c-96d58626` y `c-9f697868`: Equifax los muestra al día. Lo que pesó fue la cuota real y los atrasos con la institución (P67).

**Qué es «lo verificado» en la regla 2:** el sueldo que reporta al IESS un empleador que es un tercero, neto del aporte personal (peldaño 1). El
peldaño 2 (un documento) no está construido. No entran el predictor, el ingreso máximo informativo ni lo declarado. **Estos secos se midieron
sin el predictor:** `medir-salida-base.mjs` no le pasa la estimación, y en producción `estimaciones_de_ingreso` tiene 0 filas (2026-12-23).

**La regla 2 vive en `capacidadVigente()` desde `capacidad-v10`** (2026-12-24): la pantalla, la solicitud, la API y la salida
base salen de la misma cuenta. Con el crédito de referencia y sin buró, sobre 3.766 personas: 1.358 tienen un sueldo de un tercero y 806 pagan
más que él; de esas, 453 pasan a «no alcanza» con la plantilla Base, 2 con la Conservadora y 541 con la Optimista. A nadie le mejora la
capacidad y a las demás no les cambia nada. La salida base de 800 personas con las tres plantillas quedó idéntica.

---

### 7.9 El riesgo mira Equifax (negocio, 2026-12-23; sin conectar)

«La información es integral»: con un reporte de Equifax, el nivel de riesgo lo cuenta, y con él la banda del score y la salida base. Reemplaza a V6
y a la excepción de 7.8, que dejaba salir un Negar con un score de hasta 999. Las reglas son las de R2, R3 y R4; `riesgo/con-el-buro.ts` sólo arma
su entrada. Qué fuente manda, después de contrastarlas en las 419 personas con reporte:

| Qué | Quién manda | Por qué |
|---|---|---|
| Bancos, Diners y cooperativas, hoy | El corte más reciente; en el empate, Equifax | Trae días y dólares; el proveedor, una letra. Nunca se suman |
| BIESS, hoy | Equifax, en dólares | Los días del proveedor son de un corte viejo y no coinciden: a 243 y 549 días en 2025-02, Equifax muestra 0 días en ese mismo mes |
| Bancos como garante | El proveedor | De 41 personas que son garantes, Equifax no trajo la deuda de ninguna |
| Sector comercial | Los dos: Equifax como mora de hoy, el retail del proveedor como historial | Son empresas distintas, y el del proveedor es de julio de 2025 |
| Los últimos 24 meses y el endeudamiento a la baja | Equifax | El proveedor no los tiene |

- **Una operación castigada trae USD 1 de vencido** y el resto en su columna. La regla de 7.8 comparaba sólo lo vencido y no la veía; ahora cuenta
  como castigo, que es mal comportamiento. Para eso la estructura guarda las operaciones (`operacionesParaElRiesgo`, `equifax-estructura-v4`), sin la
  institución y sin mandarlas al modelo. **Al desplegar hay que rehacer las guardadas** (`cargar-tablas-equifax.mjs`): con una vieja el riesgo corta.
- Un reporte de seis meses o más no se usa: no dice cómo está hoy la persona. `riesgo.miraElBuroDeLaInstitucion` le dice a la IA si entró.
- El motivo del riesgo le llega a la IA con su hecho: sector, dólares, días y mes.
- **Todas las cooperativas usan el límite de la SEPS** (Negar desde USD 200), también las de segmento 1 (negocio, 2026-12-23): el reporte no dice el segmento.

**La cartera, con la Base.** De las 419, 93 suben de riesgo, 44 bajan y 282 quedan igual. De 401 analizables, 28 pasan a Negar y 5 salen de Negar.
Las 24 que tenían una mora grave en el buró quedan todas en Negar. Sin reporte no cambia nadie. Total de 2.995: Aprobar 560 (18,7%), Cambio de
Condiciones 261 (8,7%), Aprobado con Requisitos 1.638 (54,7%), Revisar 216 (7,2%) y Negar 320 (10,7%).

**Los casos de oro:** 5 coinciden (entra `c-3cec8b5f`), a 6 llega la IA y a 6 no. `c-b9fc9a82` pasa a riesgo deteriorado por USD 141 a 31 días, que R2
manda a Revisar y no a Negar; con su capacidad sale Aprobado con Requisitos y la IA llega hasta Revisar.

### 7.10 Las dos decisiones del 2026-12-24 (salida-base-v4; sin conectar)

**Las cifras de 7.7 a 7.9 no usaban las cuotas de Equifax en la capacidad** (sí en el riesgo): `medir-salida-base.mjs` se corrigió el 2026-12-24 y desde
entonces coincide con el pedido real en los 40 casos comparados; antes difería en 104 de las 419 personas con reporte. Corregido, con la Base y sobre 2.997:
Aprobar 515 (17,2%), Cambio de Condiciones 257 (8,6%), Aprobado con Requisitos 1.662 (55,5%), Revisar 231 (7,7%) y Negar 332 (11,1%).

**1. Una deuda que crece sin un ingreso verificado** (`ingreso.confirmarSiLaDeudaCrece`). Quien sale Aprobar con un ingreso que sólo prueba lo que
paga al día pasa a Aprobado con Requisitos (`confirmacion_del_ingreso`) si su deuda subió en 12 meses 50% o más y USD 2.000 o más, o si Equifax da un
sobreendeudamiento alto. El criterio es del negocio; los dos números los puso CrediScope y cada institución los cambia. Sin reporte no se mide y no
cuenta en contra. En la cartera, con la Base, 56 personas pasan de Aprobar a Aprobado con Requisitos y no cambia nadie más. La regla va después de resolver
las cuotas estimadas: adentro del núcleo, 4 personas cambiaban un requisito por una oferta.

**2. Deteriorado con un problema de pago de hoy.** La IA niega si no se cumple ninguno de cuatro atenuantes, que le llegan calculados
(`riesgo.atenuantesDelDeteriorado`): hoy al día, 12 meses de estabilidad, deuda a la baja, ingreso al alza. Quien debe una pensión alimenticia no
está «al día». Una pensión en mora y un impedimento le llegan ahora como de hoy: antes decían «de antes».

**La estabilidad sola no alcanza (negocio, 2026-12-24; `riesgo.evitanNegarElDeteriorado`).** Le llega a la IA como un punto a favor, con
`alcanzaSolo=false`. Frenaba casi todos los Negar: con la Base, 163 personas en Revisar con riesgo deteriorado tienen un
problema de pago de hoy (mora, pensión, o demanda de cobro de este año o del anterior; sin contar el Comportamiento Interno). 10 no tienen ningún
atenuante y 122 tienen sólo la estabilidad. En el mal comportamiento la estabilidad ya no alcanza sola para subir (decisión 14).

**Ese Negar lo decide la regla, no la IA (negocio, 2026-12-24; `salida-base-v5`, `riesgo.problemaDePagoDeHoy`).** La IA lo aplicaba leyendo su
instrucción, y en la muestra negó a `c-0da029c8` por un atraso de 12 días. Ahora, con riesgo deteriorado, lo que iba a quedar en Revisar es Negar si
hay un problema de pago de hoy y ningún atenuante de la lista se cumple:
- **Problema de hoy:** la mora vigente, la pensión alimenticia por encima de la tolerancia, una demanda de cobro de este año o del anterior que pese
  como deteriorado, o más de 30 días de mora con la institución (`diasDeMoraConLaInstitucion`, que la regla no miraba).
- Un atenuante no medido no compensa. La IA conserva su margen: puede volver a Revisar si cita un hecho.
- Medido: 132 personas con la Base, 73 con la Conservadora y 103 con la Optimista pasan de Revisar a Negar, y no cambia nadie más. Con la Base quedan
  Aprobar 515, Cambio de Condiciones 257, Aprobado con Requisitos 1.662, Revisar 99 y Negar 464.
- Sólo toca lo que era Revisar. Con la capacidad que alcanza, la matriz da Aprobado con Requisitos (el certificado de estar al día) aunque haya
  mora de hoy: con la Base son 21 personas sin un atenuante. **Por decidir** si también se niegan. El 2026-12-26 se decidió para las que habían
  subido por una cuota estimada (7.11).

**Cuatro cambios antes de publicar (negocio, 2026-12-24; `salida-base-v6`, `riesgo-v3`).** Con el crédito de referencia, antes de la IA, sobre las
2.997 personas que se pueden analizar:
- **La carga máxima según el riesgo rige** (`capacidad.cargaMaximaPorRiesgo`: 60/50/40 en la Base), para aprobar más. Se calcula sobre el ingreso
  neto aceptado y no sobre lo que queda después de los gastos del hogar, que ninguna fuente trae. `cargaMaxima` queda como su mínimo y para quien no
  tiene un nivel. Cómo pagan quienes ya la tienen, abajo.
- **Cómo pagó quien pidió con más carga (2026-12-24, sin costo).** 677 créditos de la cartera de la institución, con el ingreso que ella validó y las cuotas
  de Equifax a la fecha de la solicitud; el crédito se reconoce por plazo, cuota y meses, y lleva seis cuotas o más. Carga = (esas cuotas + la del crédito) / ingreso.

  | Carga con el crédito | Créditos | Más de 30 días de atraso alguna vez | Más de 60 días |
  |---|---|---|---|
  | Hasta 40% | 177 | 11,3% | 4,5% |
  | 40 a 50% | 94 | 7,4% | 3,2% |
  | 50 a 60% | 104 | 7,7% | 1,0% |
  | Más de 60% | 302 | 6,0% | 2,0% |

  No aparece que una carga de 50 a 60% pague peor: contra la de 40 a 50%, +0,2 puntos (entre −7,1 y +7,5). **No prueba que suba sin riesgo:** son
  créditos que la institución ya aprobó (con más carga pudo pedir mejor perfil), con prenda, ingreso validado y una mediana de 7 cuotas. Con
  ingreso menor a USD 1.500 hay sólo 97. Se repite con más meses. Guion, fuera de git: `c2_carga_y_pago.py`.
- **Una pensión alimenticia impaga de hasta USD 5.000, con todos sus créditos al día, no hace negar** (`problemaDePagoDeHoy.pensionSolaHastaUsd`): 37
  personas quedan en Revisar. El monto sale de los seis casos de la revisión a ciegas, no de cómo pagaron. Sin saber si está al día, niega.
- **La mora como garante tampoco** (`cuentaLaMoraComoGarante`): 8 personas. Si además tiene una mora propia que pesa lo mismo, niega.
- **Alcanzar justo con un ingreso sin verificar no sale peor que no alcanzar**: con observaciones era Revisar contra Aprobado con Requisitos. Con la
  carga de 40% eran 24 personas. Con el ingreso verificado sigue en Revisar, salvo que dependa de una cuota estimada: ahí se pide el detalle de esa deuda.

| Salida | Base, antes | Base | Conservadora, antes | Conservadora | Optimista, antes | Optimista |
|---|---|---|---|---|---|---|
| Aprobar | 515 | 592 | 99 | 155 | 731 | 767 |
| Cambio de Condiciones | 257 | 228 | 124 | 107 | 153 | 138 |
| Aprobado con Requisitos | 1.662 | 1.650 | 2.070 | 2.052 | 1.639 | 1.624 |
| Revisar | 99 | 116 | 164 | 162 | 54 | 96 |
| Negar | 464 | 411 | 540 | 521 | 420 | 372 |

**El RUC suspendido sale del riesgo (negocio, 2026-12-24; `riesgo-v2`).** La regla buscaba «suspendido» en un estado que nunca lo dice, así que no se
cumplía. Arreglarla ponía Con observaciones a 419 personas que cerraron un negocio, 294 hace dos años o más. Cerrar un negocio no muestra que pague
mal, y el ingreso perdido ya se ve en la capacidad. El requisito `ruc_activo_y_declaraciones` sigue en el catálogo: lo puede pedir la IA.

### 7.11 Las dos decisiones del 2026-12-26 (salida-base-v7; en producción desde el 2026-12-26)

Salen de la revisión a ciegas de los análisis de marco-v37 (`revision-del-analisis`, propuestas 1 y 2). Medido con el crédito de referencia, antes de la
IA, sobre las 3.585 personas que se pueden analizar, con las mismas entradas para la regla vieja y la nueva.

**1. Subir por una cuota estimada no esquiva un problema de pago de hoy.** La regla de `riesgo.problemaDePagoDeHoy` miraba sólo lo que quedaba en
Revisar, y quien antes había subido a Aprobado con Requisitos por una cuota estimada no pasaba por ella. El estado de cuenta de esa deuda no resuelve
un problema de pago. Con la Base son 20 personas (`c-f17c6d0b`), y las 20 quedan en Negar. No toca a quien le alcanza y sale Aprobado con Requisitos
por su riesgo deteriorado: a ése se le pide el certificado de estar al día.

**2. Lo que no se sabe es cuánto paga, no si debe** (`capacidad.cuotaEstimadaDeDeudaSinCuota.parteQueSeCuentaAlProbar`, 0,25). Para ver si la salida
dependía de una cuota estimada se la borraba de la cuenta, y subía quien necesitaba que su deuda no existiera: con la Base, 114 personas pasaban de Negar (90) o
Revisar (24) a Aprobado con Requisitos, y a 69 no les alcanzaba ni con la cuarta parte. Ahora, para subir, tiene que salir mejor contando esa parte.
- **Por qué la cuarta parte.** De 391 personas con la cuota estimada y la de Equifax, la de Equifax es 1,04 veces la estimada en la mediana; menos de
  la mitad en 38 (10%) y menos de la cuarta parte en 10 (2,6%). La referencia también es una estimación de Equifax, y son personas que llegaron a evaluación.
- **Sólo para subir desde Negar o Revisar.** A quien ya sale Aprobado con Requisitos o Cambio de Condiciones se lo sigue midiendo sin la cuota: ahí
  sólo se decide qué documento se pide. Con la cuarta parte también ahí, 37 personas pasarían a Cambio de Condiciones y a 288 se les pediría confirmar
  el ingreso en vez del detalle de la deuda. **No se decidió.**

| Salida | Base, antes | Base | Conservadora, antes | Conservadora | Optimista, antes | Optimista |
|---|---|---|---|---|---|---|
| Aprobar | 653 | 653 | 168 | 168 | 848 | 848 |
| Cambio de Condiciones | 306 | 306 | 128 | 128 | 192 | 192 |
| Aprobado con Requisitos | 1.891 | 1.820 | 2.357 | 2.090 | 1.885 | 1.821 |
| Revisar | 190 | 196 | 257 | 246 | 166 | 171 |
| Negar | 545 | 610 | 675 | 953 | 494 | 553 |

Con la Base cambian 73 personas, y ninguna que no subiera por una cuota estimada: 63 de Aprobado con Requisitos a Negar, 8 a Revisar y 2 de Revisar a
Negar. Ninguna tiene reporte de Equifax. **En la Conservadora el efecto es mayor (278 personas)**: su carga máxima es menor y una cuota
estimada no le prueba un ingreso a nadie, así que más gente dependía de borrarla.

### 7.12 Dos decisiones más de esa revisión, y una retirada (riesgo-v6, capacidad-v11 y estructura-v41; en producción desde el 2026-12-28)

Son las propuestas 3, 7 y 9 de la misma revisión, aprobadas entre el 2026-12-26 y el 2026-12-28. Medido como en 7.11, con el crédito de referencia y antes
de la IA, sobre las 3.585 personas que se pueden analizar. Con las reglas apagadas, el código nuevo da lo mismo que el anterior en todas.

**1. «Ingreso al alza» pide ganar más que hace un año** (`malComportamiento.atenuantes.ingresoAlAlza.subaMinimaEnUnAnio`, 0,05). La regla comparaba sólo
los últimos seis meses con los seis anteriores: después de un semestre flojo, volver al mismo sueldo parecía un alza. `c-55e8fce1` la cumplía ganando 5%
menos que un año antes, y era lo único que le compensaba una mora de hoy. Ahora el ingreso de hoy tiene que superar además en más de 5% al del mismo mes del
año anterior. De las 43 personas de riesgo deteriorado que la cumplían, 14 dejan de cumplirla. A 10 era lo único que las compensaba: 4 ya salían en
Negar por otro motivo y **6 pasan a Negar** (4 desde Revisar y 2 desde Aprobado con Requisitos). A quien no tiene un aporte de hace un año se la mide como antes.

**2. Muchos meses de atraso, retirada antes de desplegarla** (negocio, 2026-12-28). Decía que 6 meses o más con atraso en los últimos 24, y uno de más de 180
días, es Mal comportamiento: `c-204aef1a` tuvo 13 meses, llegó a 451 días y salía Deteriorado. Pasaban a Negar 22 personas, y al mirar en el reporte quién
informaba cada mes:
- **En 15 son una o dos deudas chicas o viejas** con una telefónica, un comercio, un servicio público o una recaudadora. Se informan todos los meses, y la
  regla las contaba como muchos atrasos. `c-6ea69b2d` pasaba a Negar por USD 1.
- **En 7 el atraso es serio.** Cinco tienen de 8 a 13 meses en un banco o una cooperativa. En las otras dos (`c-24116956` y `c-2d84079e`) lo informa una
  empresa de cobranza, con deudas castigadas de años: contar sólo bancos y cooperativas las dejaría afuera.
- **Al resumen mensual le falta lo castigado.** `mesesConMoraPorSistema` lleva sólo `vencido_usd`: un mes castigado llega a las reglas con USD 0 o 1
  (`equifax-estructura.ts`). También pasa con lo que hoy está en producción.

**Para volver a proponerla:** sumar lo castigado al monto del mes, distinguir una deuda de banco vendida a una empresa de cobranza de una cuenta de
teléfono, medir quién informa cada mes y revisar hasta dónde puede subir la IA a quien tiene castigos grandes. Mientras tanto esas personas quedan con
la regla de 2.6, salvo `c-c2771292`, que pasa a Negar por el punto 1: su problema de pago de hoy es un castigo de menos de USD 20 con una telefónica.

**3. Una cooperativa con la cuota en cero se estima** (`capacidad-v11`), con el mismo factor por tramo que los bancos y cada operación con su propio saldo.
Sólo sin Equifax, que informa la cuota. Son 111 operaciones al día en 81 personas; 6 tienen Equifax y no les cambia nada. De las otras, **17 cambian de
salida**: 9 de Aprobar y 5 de Cambio de Condiciones a Aprobado con Requisitos, 2 de Aprobado con Requisitos a Cambio de Condiciones y 1 a Negar.
- **No prueba un ingreso**, a diferencia de la de bancos (V16): la cuota informada de las demás operaciones ya lo prueba, y ésta es una estimación nuestra.
- **Qué tan cerca está.** 52 de esas operaciones traen el capital que vence en 30 días. La estimada es 1,14 veces ese capital más un interés de 15,5% anual, en la
  mediana, y va de 0,12 a 1,95 entre los percentiles 10 y 90: sirve para no contar cero, no para saber la cuota de una persona. Por eso, si la salida
  depende de ella, se pide el detalle de la deuda.
- **A quien ya fue consultado le llegó al recalcular su perfil** (estructura-v41, 2026-12-28).

**Las dos juntas:**

| Salida | Base, antes | Base | Conservadora, antes | Conservadora | Optimista, antes | Optimista |
|---|---|---|---|---|---|---|
| Aprobar | 653 | 644 | 168 | 168 | 848 | 840 |
| Cambio de Condiciones | 306 | 303 | 128 | 129 | 192 | 190 |
| Aprobado con Requisitos | 1.820 | 1.829 | 2.090 | 2.087 | 1.821 | 1.830 |
| Revisar | 196 | 192 | 246 | 243 | 171 | 168 |
| Negar | 610 | 617 | 953 | 958 | 553 | 557 |

Cambian de salida 23 personas con la Base, 8 con la Conservadora y 17 con la Optimista. Una sola queda en Aprobar por deber más (`c-e8b3dffe`, sólo con la
Conservadora): con su sueldo le alcanzaba justo, y al no alcanzarle pasa a sostenerla un crédito que ya le otorgaron. Es como elige la escalera el peldaño,
no estas reglas.

### 7.13 Las deudas castigadas y los muchos meses de atraso (riesgo-v7 y equifax-estructura-v5; en producción desde el 2026-12-29)

Rehace el punto 2 de 7.12. Aprobado por el negocio el 2026-12-29. Medido con el crédito de referencia y antes de la IA sobre las 3.580 personas que se
pueden analizar, 424 con reporte de Equifax, comparando el código de producción con el nuevo persona por persona.

**1. Lo castigado se suma al monto del mes.** `mesesConMoraPorSistema` lleva `castigadoUsd`, aparte de lo vencido. Antes un castigo grande llegaba como un
monto desconocido, y uno de USD 1 también (`c-6ea69b2d`). Cambian de salida 5 personas: 2 pasan a Negar y 3 mejoran.

**2. Muchos meses de atraso** (`riesgo.historial.atrasosRepetidos.malComportamiento`). Con 6 meses o más de atrasos **serios** en los últimos 24, y uno de
más de 180 días, el riesgo es Mal comportamiento. Es serio el mes de un banco o una cooperativa, o el de otra empresa con USD 500 o más castigados
(`castigoComercialDesdeUsd`): así llega la deuda de un banco vendida a una empresa de cobranza, y no hace falta una lista de empresas. Pasan a Negar 6
personas más. De las 22 que movía la versión retirada, quedan en Negar las 7 de atraso serio y ninguna de las otras 15 llega por esta regla. Se
suma `c-130bdf97`, con seis meses de una deuda de USD 2.407 castigada en una cooperativa.

**3. Las deudas comerciales de Equifax de menos de USD 50 no cuentan como mora de hoy**, igual que las que informa Proveedor_Info_1 (2.2), y a las demás se les
suma lo castigado. Siete personas salían en Negar por deudas de USD 3 a 44 y mejoran; `c-567858ba` llega a Aprobar. Una deuda sin ningún monto
sigue en Revisar.

**4. Con un castigo de USD 500 o más, la IA sube como máximo a Revisar** (`malComportamiento.castigoDejaLaIAEnRevisarDesdeUsd`), aunque la persona hoy esté al día.
`c-7a42d903`, con USD 27.655 castigados, podía llegar a Aprobar. Cuenta el castigo más grande, no la suma: el banco y la empresa de cobranza informan la
misma deuda. No se probó con el modelo.

| Salida | Base, antes | Base | Conservadora, antes | Conservadora | Optimista, antes | Optimista |
|---|---|---|---|---|---|---|
| Aprobar | 644 | 645 | 168 | 168 | 839 | 840 |
| Cambio de Condiciones | 303 | 304 | 129 | 129 | 190 | 191 |
| Aprobado con Requisitos | 1.826 | 1.829 | 2.085 | 2.090 | 1.825 | 1.827 |
| Revisar | 193 | 187 | 244 | 239 | 170 | 166 |
| Negar | 614 | 615 | 954 | 954 | 556 | 556 |

Cambian de salida 18 personas con la Base, 16 con la Conservadora y 20 con la Optimista. El monto del atraso pasado que lee la IA (`vencidoUsd` del motivo
`historial`) pasa a incluir lo castigado; la forma del mensaje no cambia. Las 310
estructuras guardadas se rehicieron al desplegar; las consultas migradas de AWS se derivan del crudo al evaluar, ya con la v5.

### 7.14 Un atraso ya regularizado va a Revisar (riesgo-v8, salida-base-v8 y equifax-estructura-v6; en producción desde el 2026-12-29)

Decidido por el negocio el 2026-12-29: quien se atrasó y ya se puso al día no va directo a Negar; va a Revisar y la institución decide. La excepción es la
cartera que estuvo en demanda o castigada. Cambia tres reglas que negaban por un atraso pasado (`riesgo.atrasoRegularizado`: «revisar» en las tres
plantillas; con «negar» el código da lo mismo que antes en las 3.580 personas).

**1. La letra del banco, sin Equifax.** Una letra B1 a E sin nada vencido, sin devengar, en demanda ni castigado es un atraso que hubo, no uno de hoy
(`letraRegularizada()`; `observaciones-del-negocio.md`, O-4). El motivo pasa de `mora_vigente` a `atraso_regularizado`, no cuenta como problema de pago de
hoy, y D y E dejan de ser Mal comportamiento. Con un monto vencido, o sin el monto, manda la letra como antes. No hace falta un corte por saldo.

**2. El historial y los muchos meses de atraso, con Equifax.** Donde daban Mal comportamiento dan Deteriorado si hoy no hay ningún atraso y ninguna deuda
estuvo castigada ni en demanda en los 24 meses (`historiaRegularizada()`). Para eso el resumen mensual lleva `demandaJudicialUsd` (equifax-estructura-v6);
una estructura que no lo trae no permite afirmarlo y sigue negando. Una cuenta comercial de menos de USD 50 no es un atraso de hoy (`c-116aaabc`).

**Lo que negaba por esto no pasa de Revisar**, tampoco por una cuota estimada ni con la IA. A quien ya salía Aprobado con Requisitos no se le cambia nada.
Siguen negando por su cuenta la demanda de cobro reciente, la lista de mal pagador, la pensión alimenticia, un bloqueo y la capacidad que no alcanza.

Medido con el crédito de referencia y antes de la IA, contra el código de producción, persona por persona:

| Salida | Base, antes | Base | Conservadora, antes | Conservadora | Optimista, antes | Optimista |
|---|---|---|---|---|---|---|
| Aprobar | 645 | 645 | 168 | 168 | 840 | 840 |
| Cambio de Condiciones | 304 | 304 | 129 | 129 | 191 | 191 |
| Aprobado con Requisitos | 1.829 | 1.829 | 2.090 | 2.090 | 1.827 | 1.827 |
| Revisar | 187 | 234 | 239 | 291 | 166 | 190 |
| Negar | 615 | 568 | 954 | 902 | 556 | 532 |

Con la Base cambian 47 personas, todas de Negar a Revisar: 35 sin Equifax y 12 con Equifax. No se probó con el modelo.

**Hasta 30 días con USD 0 vencidos cuenta como estar al día** (negocio, 2026-12-29; `riesgo.moraVigente.masDeDias`), sólo para esta regla: el atraso corto sigue
dejando el riesgo en Con observaciones. Son 5 de las 47 personas de la Base (`c-55e8fce1` es una), 7 de la Conservadora y 3 de la Optimista.

**El motivo que ve el analista**: «Con atraso histórico y hoy está regularizado.» (negocio, 2026-12-30). No habla del monto: con la Base les aparecería a 14
personas de la cartera, y en 13, sin Equifax, sólo consta la letra del banco y no cuánto estuvo vencido.

### 7.15 Un atraso de hoy por un monto chico va como mucho a Revisar (riesgo-v9 y salida-base-v9; en producción desde el 2026-12-29)

Decidido por el negocio el 2026-12-29, por `c-cbc82344`: 55 días de atraso en un banco, con USD 57 vencidos y USD 24 que no devengan intereses. Los
umbrales de la mora (2.6, decisión 1) ya le daban Revisar. Lo mandaba a Negar la regla del problema de pago de hoy (7.10), que no miraba el monto.

**La regla** (`riesgo.problemaDePagoDeHoy.cuentaLaMoraDeMontoChico`: «no» en las tres plantillas; `esMoraDeMontoChico()`): si en cada sector con mora
propia lo impago no pasa del tope de Revisar de ese sector (Base: USD 150 en bancos, IESS y BIESS, 200 en cooperativas, 300 en el comercial), ese atraso
no es causa para negar. Queda en Revisar, y no sube de ahí por una cuota estimada ni con la IA.

- **Suma lo vencido y lo que no devenga intereses.** Sólo con lo vencido entraban 7 personas más, con créditos enteros parados de hasta USD 14.236.
- **No es chico** lo castigado o en demanda, sea cuanto sea, ni lo que no se sabe cuánto es: sin el monto, o con días de atraso y USD 0. Esto último pasa
  en el IESS y el BIESS, donde los días y el monto vienen de fuentes con cortes distintos: 4 personas siguen en Negar por eso.
- **No cambia** a quien le alcanza la capacidad (Aprobado con Requisitos, con el certificado de estar al día), al garante (ya no negaba), ni a quien tiene
  otro problema de hoy, como una pensión alimenticia o una demanda de cobro. Una D o E sin Equifax sigue siendo Mal comportamiento (1 persona, USD 124).

Medido sobre las 3.580 personas con salida, con el crédito de referencia y antes de la IA: pasan de Negar a Revisar **8 con la Base** (5 con
Equifax), 6 con la Conservadora y 11 con la Optimista. Nadie más cambia, tampoco en los requisitos ni en el margen. Con la Base, sobre la tabla de
7.14: Revisar 242 y Negar 560. No se probó con el modelo.

**El motivo que ve el analista**: «Hoy tiene un atraso, por un monto menor.» (negocio, 2026-12-30: «menor» y no «chico»).

## 8. Decisiones que quedan para el negocio

Cada una con la recomendación de este diseño y, en **Decisión**, lo que
respondió el negocio el 2026-11-18 (las de la capa de hechos y las de la
escalera del ingreso están en sus propios documentos).

1. **Los tramos de la demanda de cobro**: hasta 2 años es mal comportamiento;
   de 2 a 5 pesa menos (Deteriorado, con certificado del juicio); más de 5 sólo
   se menciona, salvo tres o más en 5 años. **Recomendación: sí**, y medir con
   la fecha completa del crudo, no con el año.
2. **El corte del mal comportamiento vigente**: D o más de 90 días, contra C1
   o más de 60. **Recomendación: D y 90 días** en la plantilla Base,
   que es el corte de Monitoreo; C1 y 60 queda para la Conservadora.
3. **Con un mal comportamiento que sigue vigente, ¿la IA puede llegar a
   Aprobar?** Lo decidido dice que puede recomendar negar, revisar o aprobar, y
   así está la plantilla. **Recomendación: que con la mora todavía vigente lo
   más que pueda recomendar sea Revisar**, y que Aprobar quede para el
   histórico con la persona hoy al día. Aprobar a quien hoy no paga es difícil
   de sostener ante la institución, y «hoy al día» es el atenuante que más
   pesa.
4. **Estimar la cuota de una deuda sin cuota informada** (3,5% del saldo) en
   vez de mandar el caso a revisar. **Recomendación: sí**, después de medir el
   factor contra las cuotas de Equifax de quienes tienen las dos fuentes. Es el
   parámetro que más «revisar» toca (282 menciones).
5. **Carga extendida hasta 50%** para riesgo Bajo con historial probado e
   ingreso verificado. **Recomendación: sí**, sin Aprobación Directa: lo
   medido dice que el 40% parejo deja afuera a gente que paga.
6. **Aprobación Directa sin buró**: permitirla o no. **Recomendación:
   permitirla angosta** (los diez criterios de 4.4, hasta USD 5.000 y 36
   meses) y abrirla con datos; apagada en la Conservadora.
7. **Providencias**: hoy bloquean todas. **Recomendación: la de certificación
   (un pedido de información) pasa a advertencia con la salida en Revisar como
   máximo; la de retención sigue bloqueando.** Pide distinguirlas por el texto
   y confirmar que la persona es la implicada, medido sobre el crudo.
8. **Pensión alimenticia en mora**: Deteriorado (se aprueba al presentar el
   certificado al día) o mal comportamiento. **Recomendación: Deteriorado**: es
   una obligación familiar con su propio apremio, no un crédito impago; la
   Conservadora la sube.
9. **Quién cambia el estándar de una institución.** **Recomendación: en la
   primera versión lo cambia CrediScope a pedido escrito de la institución**,
   con versión nueva y la comparación en seco de ese cambio como constancia;
   la pantalla para que la institución lo edite, después.

### Lo que decidió el negocio (2026-11-22): R2, R3 y R4

Aceptó como se recomendaron las 14 decisiones de la propuesta «R2, R3 y R4» (sección 2.6). **Cierra el punto 3 de esta lista**: con un tramo
Negar (mora de hoy), la IA sube como mucho hasta Revisar, nunca a Aprobar; Aprobar queda para el mal comportamiento histórico con la persona
hoy al día. Cierra también R2, R3 y R4 de «Abiertas». Queda abierto de R4 lo que no se midió: los días de bancos sin buró y lo vencido de
una B o C (el proveedor no los trae), lo vencido de los préstamos del IESS y el BIESS, el tiempo al día sin buró y más de 24 meses de historia.

### Lo que decidió el negocio (2026-11-18)

Aceptadas como se recomendaron: la 4 (estimar la cuota, 3,5% del saldo, tras medir
el factor; C1), la 7 (providencias; R5: la de certificación pasa a advertencia con
salida máxima Revisar, la de retención bloquea) y la 9 (el estándar lo cambia
CrediScope a pedido escrito, con versión nueva y comparación en seco; O1). También
S1 (un escalón; la Aprobación Directa queda fuera del alcance de la IA), S2 (el
score con banda), S4 (Básico sin capacidad ni oferta; Pro y Plus completos) y S6
(la salida que ya figura se deja; una salida aceptable cuenta como pasada).

Decididas distinto de lo recomendado:

- **S3**: en la v1, Cambio de Condiciones equivale a aprobar (ver el escalón 2).
- **S5**: «Aprobado con Requisitos» en lugar de «Condicionado» como nombre de pantalla.
- **C2** (punto 5): carga del 40 al 60% según el riesgo, sobre el neto disponible
  del negocio (ver 4.1).
- **C3** (punto 6): Aprobación Directa sin buró **permitida**, y activable por
  institución según su apetito al riesgo (la variante angosta es un parámetro).
- **C4**: garante y colateral son requisitos de cada institución; el modelo sólo
  menciona el patrimonio que podría apalancar (ver 3.3).
- **R6** (punto 8): pensión alimenticia en mora con tolerancia de USD 300; por
  encima, Revisar; agravante menor si la persona está al día, estable y con
  capacidad aceptable. Ni Deteriorado ni mal comportamiento directo.

Abiertas, el negocio pidió una propuesta (no se inventa la respuesta):

- **R1** (punto 1, demanda de cobro): combinar la antigüedad con si el proceso
  terminó, con una lista de términos de cierre (créditos: abandono, archivo de la
  causa, extinción de la obligación, desistimiento, retiro de la demanda; penales:
  sobreseimiento, archivo de la investigación). Validar si sale del crudo o si hay
  que consultar la página pública de la Función Judicial (autorizado a consultar a
  la persona analizada; sin evadir barreras contra robots).
- **R2 y R3** (puntos 2 y 3, mora vigente): umbrales de tolerancia en dólares por
  sector que reporta, desde calificación B y más de 30 días (SBS: hasta USD 30
  aceptar, hasta 150 revisar, más de 150 negar; SEPS: 30 y 200; comercial: 100 y
  300), **parametrizados por institución según su apetito al riesgo, como tarea
  adicional**, y R3 define Aprobar, Revisar o Negar a partir de ellos. Falta la
  propuesta de cómo organizarlos y cómo los lee el modelo.
- **R4** (atenuantes y agravantes): propuesta parecida a R2, con umbrales de monto
  y de tiempo; un mal comportamiento pierde relevancia si el vigente lo superó;
  los atenuantes y agravantes se ordenan por importancia. Los umbrales de la
  recomendación previa (30 días, 10%, SBU) quedan sin decidir hasta esa propuesta.
- **I5** (la c de la cota por cuotas): 0,75 provisional, pero el negocio pidió una
  explicación más larga, en otra sesión, para entender la decisión.
- **D4** (bancos sin buró): decidido, con ese alcance, el 2026-11-18: cuando el modelo
  responde, nombra el atraso como «en atraso», sin los días de cada operación.
  Es lo recomendado. El negocio dijo además que «los días son importantes» (25
  días no es 300); no pidió leer la calificación como un rango de días. Se
  mantiene la regla de hoy.
- **I2** (qué entra al peldaño 3): el negocio escribió «A y B»; se lee como la
  opción (b), que ya incluye las cuotas al día. Falta confirmarlo.

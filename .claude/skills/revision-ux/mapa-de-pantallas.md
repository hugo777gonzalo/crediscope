# Mapa de pantallas

Cada ruta de `src/App.jsx`, agrupada como el menú (`src/lib/navegacion.js`, que es
la lista que manda). «Admin» = sólo administración: lo exige la ruta (`RequireAdmin`)
**y** la política de la base. Las pestañas internas del Laboratorio están en
`docs/laboratorio-pantallas.md`.

La columna **Se tiene que parecer a** es lo que más se rompe: dos pantallas que
cuentan lo mismo y dicen cosas distintas.

## Inicio y evaluación de una persona

| Ruta | Archivo | Quién | Qué hace | Se tiene que parecer a |
|---|---|---|---|---|
| `/` | `ClientSearch.jsx` | todos | «Buscar persona»: una cédula (valida el dígito verificador, acepta el RUC de persona natural) y **abre el Expediente**, también el de quien nunca se consultó. Es el «Inicio» | Expediente |
| `/perfil/:cedula` | `PerfilCliente.jsx` | todos | Perfil de la Persona: lo recopilado, por grupos plegables; botón Consultar/Reconsultar | Expediente › Perfil del Cliente (la misma información en una sola página) |
| `/analisis/:cedula` | (redirige a `/personas/:cedula`) | todos | **Se retiró el 2026-12-25**: el análisis es la pestaña Resumen del Expediente, y reconsultar y volver a analizar están en su cabecera | — |
| `/ingresos/:cedula` | `IngresosCliente.jsx` | todos | Fuentes de Ingreso de la persona: segmento, estabilidad, fuentes vigentes, indicios | Expediente › Con qué paga; Panorama (mismo vocabulario) |
| `/aval/:cedula` | `PerfilAval.jsx` | todos | Reporte de la fuente Aval (buró). **No está en el Expediente** | — |
| `/equifax/:cedula` | `PerfilEquifax.jsx`, `components/equifax/`, `lib/equifaxPantalla.js` | todos | Reporte de Equifax (buró): cuatro indicadores (Score de Equifax, deuda, atraso y cuota como titular, que son los totales), la deuda por sistema sin fila de total, 24 meses de pagos, operaciones separadas en «Como titular» y «Lo que respalda de otras personas»; el resto plegado, sin repetir lo de arriba (revisión del 2026-10-18); «Descargar reporte (PDF)» imprime la pantalla; «Consultar a Equifax» (sólo admin, sin consulta vigente, con confirmación porque se cobra; `ConsultarEquifax.jsx`). **No está en el Expediente** (F1). La pestaña aparece cuando el buró de la institución es Equifax | Aval |
| `/buro/:cedula` | `BuroDeLaPersona.jsx` | todos | «Buró» del menú: lleva a la pestaña del buró de la institución (129), o dice que no hay uno elegido | — |
| `/simulador` | `SimuladorCredito.jsx`, `_shared/simulador-credito.ts` | todos | Simulador de crédito: monto (con deslizador), plazo (12 a 60 de un toque), tasa (de 0% a 15,6%; vacía, la máxima), cómo se paga y el seguro plegado; la cuota grande con su reparto (capital, interés, seguro), los totales y la tabla plegada. No necesita una persona | Capacidad de pago y Solicitud (la misma cuota) |
| `/capacidad/:cedula` | `CapacidadDePago.jsx`, `components/credito/`, `_shared/capacidad-vigente.ts` | todos | Capacidad de pago: las condiciones del simulador y el veredicto con «de cada $100», el medidor y el tope, que sale del nivel de riesgo de la persona (capacidad-v10); hasta cuánto le alcanza y de qué evidencia sale; el Ingreso Estimado Máximo; **De dónde sale el ingreso** (la escalera: cada evidencia por separado, sin sumarlas; el Ingreso declarado es una más y no reemplaza al sueldo) y lo que ya paga, con las deudas sin cuota aparte. No consulta fuentes; le pide al servicio el nivel de riesgo | Simulador (la misma cuota); Solicitud (el mismo veredicto); Análisis (la misma capacidad, si el crédito es el mismo) |

Las de la persona (Perfil de la Persona, Fuentes de Ingreso, Capacidad de pago y el buró)
llevan la tira de pestañas `PestanasCliente.jsx`, que empieza por el Expediente (la cédula
es la de la última persona vista: `ultimaCedula.js`). El menú las lleva a `/` si todavía no hay
ninguno. Simulador y Solicitud no la llevan.

## Solicitudes y Personas

La bandeja y la solicitud de crédito están en «Solicitudes»; la lista de personas y el
Expediente, en «Personas» (2026-12-29).

| Ruta | Archivo | Quién | Qué hace | Se tiene que parecer a |
|---|---|---|---|---|
| `/solicitud/nueva` | `NuevaSolicitud.jsx`, `_shared/modalidades.ts` | todos | Nueva solicitud: cédula, la modalidad en tarjetas (Básico / Pro / Plus, con sus pasos; Plus apagada si el buró no es Equifax), las condiciones y el Ingreso declarado (Pro y Plus), «Evaluar» o «Guardar sin analizar», las Ingresadas sin analizar (si hay) y las solicitudes recientes. Con la cédula completa avisa si la persona ya tiene otras (`OtrasSolicitudes`); desde el Seguimiento llega con `?vieneDe=` y continúa a la anterior (169) | Simulador de crédito (el mismo formulario) |
| `/solicitud/:id` | `Solicitud.jsx`, función `evaluar-solicitud` | todos | La solicitud mientras se evalúa: los pasos con su estado (avanza sola mientras está abierta; Reintentar si uno falla). La que se guardó sin analizar espera «Empezar el análisis», y en Plus confirma el cobro. Lleva la Respuesta de la institución y el Seguimiento (`RespuestaYSeguimiento`; 169). Terminada y sin fallas, redirige al Expediente con esa solicitud elegida | Expediente (las mismas piezas) |
| `/solicitudes` | `Solicitudes.jsx`, `components/lista/`, `lib/listas.js` | todos | **La bandeja**: una fila por solicitud. Arriba, en qué está cada una con su cantidad, que es el filtro principal; abre en «Por decidir» con lo que vence antes. Los demás filtros van en la URL. Si no entra la tabla, cada fila es una ficha | Expediente (el mismo estado, respuesta y seguimiento), Personas (la misma cantidad por persona) |
| `/personas` | `Personas.jsx`, `components/lista/`, `lib/listas.js` | todos | **Personas**: una fila por persona con su estado de calificación y sus solicitudes. Al entrar, sólo las ya consultadas; al buscar, todas | Expediente (cabecera), bandeja (las solicitudes), Personas por segmento (segmento e ingreso) |
| `/solicitudes/:cedula` | (redirige a `/personas/:cedula`) | todos | La dirección que tuvo el Expediente hasta el 2026-12-29 | — |
| `/personas/:cedula` | `Expediente.jsx`, `components/persona/`, `lib/solicitudDeLaPersona.js` | todos | **El expediente**, la pantalla principal del analista (2026-12-25): las solicitudes de la persona, la recomendación de la elegida siempre a la vista y siete pestañas. De la solicitud: Resumen, Capacidad de pago y Requisitos (se marcan los recibidos, 162, y cómo quedó en cada política de crédito). De la persona: Fuentes de Ingreso, Deudas, Perfil de la Persona y Cronología. La dirección guarda `?solicitud=` y `?tab=`; sin solicitudes muestra el crédito de referencia. La recomendación es la salida de marco-v37 (seis) con su motivo, el score con el rango de su nivel de riesgo, la oferta y los requisitos; un análisis anterior se ve como antes (`salida` en null) | Fuentes de Ingreso (`PanelDeIngresos`), Solicitud (`CapacidadDeLaSolicitud`, `PasosDeLaEvaluacion`) y Equifax (sólo el resumen, con enlace al reporte) |
| `/historial` | (redirige a `/`) | todos | **Se retiró el 2026-10-12**: el Expediente ya trae la línea de tiempo y la búsqueda del Inicio lleva a él | — |
| `/historial/perfil/:id`, `/historial/analisis/:id` | `HistorialPerfilDetalle.jsx`, `HistorialAnalisisDetalle.jsx` | todos | Cómo quedó un perfil o un análisis ese día (sólo lectura). Se llega desde la línea de tiempo del Expediente y, el análisis, desde su solicitud | Perfil y Análisis |

## Fuentes de Ingreso (módulo sobre toda la cartera)

| Ruta | Archivo | Quién | Qué hace |
|---|---|---|---|
| `/fuentes` | `FuentesIngreso.jsx` | todos | Panorama: de qué vive la cartera, qué tan firme es cada clasificación, perfil laboral, indicios, quiénes necesitan respaldo |
| `/fuentes/clientes` | `FuentesClientes.jsx` | todos | «Personas por segmento»: la lista por segmento / estado / indicio (filtros en la URL; las barras del Panorama enlazan acá) |
| `/fuentes/reglas` | `FuentesReglas.jsx` | todos | **Documentación embebida** de la clasificación, escrita para Riesgos. Compara su versión con la del código y avisa si se desfasó (`VERSION_DOCUMENTADA`). Al cambiar una regla en `fuentes-ingreso.ts` hay que actualizarla acá |
| `/fuentes/parametros` | `FuentesParametros.jsx` | admin | Corte vigente del IESS, SBU y fracción básica; cuántas personas quedaron con un corte anterior |

## Monitoreo (antes Reportes; la ruta sigue siendo `/reportes`)

| Ruta | Archivo | Quién | Qué hace | Se tiene que parecer a |
|---|---|---|---|---|
| `/reportes` | `Reportes.jsx` | todos | «Monitoreo › Panorama»: tablero para jefatura (KPI, estado de calificación, distribución del score, consultas por mes, recomendación, riesgo, actividad, tiempos, explorador por grupo) | Bandeja (recomendaciones), Panorama (cantidad de personas) |
| `/reportes/descargas` | `Descargas.jsx` | admin | Exportar planos (análisis por rango de fechas) | Registra `exportacion.solicitudes` |

## Consultas por lote (admin)

| Ruta | Archivo | Qué hace |
|---|---|---|
| `/lotes` | `Lotes.jsx` | Lista de lotes con su estado, errores y minutos |
| `/lotes/nuevo` | `LoteNuevo.jsx` | Cargar un archivo de cédulas (Excel/CSV) y arrancar la consulta. Declara la base legal |
| `/lotes/:id` | `LoteDetalle.jsx` | Avance en vivo (se actualiza solo cada diez segundos) y exportación |

## Costos (admin)

Siete pantallas sobre `llm_costos`. Regla del módulo: **una llamada sin medir vale
«desconocido», no cero**. Todos los números salen con `formatos.js`.

| Ruta | Archivo | Qué hace |
|---|---|---|
| `/costos` | `Costos.jsx` | Panorama: gasto medido, llamadas, costo por análisis, en qué se gastó, qué tan confiable, día a día |
| `/costos/consultas` | `CostosConsultas.jsx` | Costo por consulta y simulador de tarifa |
| `/costos/corridas` | `CostosCorridas.jsx` | Corridas masivas (acciones que disparan muchas llamadas) |
| `/costos/llamadas` | `CostosLlamadas.jsx` | Detalle de cada llamada (con descarga CSV) |
| `/costos/incidentes` | `CostosIncidentes.jsx` | Estado ahora, incidentes, causas, quién responde |
| `/costos/equifax` | `CostosEquifax.jsx`, `lib/costoEquifax.js` | Lo que se le paga a Equifax a USD 0,40 por consulta (tarifa del 17/10/2026, constante en `costoEquifax.js`): hoy, este mes, el mes anterior y, aparte, las que pudieron cobrarse; la tabla mes a mes aparece con dos meses o más, con «Desde ...» como total |
| `/costos/avisos` | `CostosAvisos.jsx` | Canal de avisos, presupuesto mensual, avisos emitidos |
| `/costos/tarifas` | `CostosTarifas.jsx` | Tarifas por modelo y por millón de tokens |

## Laboratorio (admin)

`/laboratorio` (Inicio) · `/laboratorio/instituciones` · `/laboratorio/datos` (+ cargas y cortes:
`/laboratorio/cargas/nueva`, `/cargas/:id`, `/cortes/nuevo`, `/cortes/:id`) ·
`/laboratorio/desempeno` (Prueba retrospectiva) · `/laboratorio/estadistica` ·
`/laboratorio/profundo` · `/laboratorio/caso?corte=&id=` (un caso, se abre desde Descubrimiento
profundo) · `/laboratorio/propuestas`. Los tres módulos de análisis usan `ModuloDelCorte`
(el corte y la pestaña van en la URL). Todo lo sintético lleva `FranjaSintetica`.

Las direcciones viejas `/retroalimentacion/*` y `/laboratorio/criterio` redirigen.

## Configuración (admin)

| Ruta | Archivo | Qué hace |
|---|---|---|
| `/admin/modelo-de-riesgo` | `ModeloDeRiesgo.jsx` y `src/components/modelo/` | Las reglas que deciden, por paso, y la comparación de plantillas. Sólo consulta. Los textos salen de las fichas de `_shared/reglas/`. Explica cada regla a propósito: lo pidió el negocio (2026-12-24) |
| `/admin/parametros` | `ConfigParametros.jsx`, `ParametroDeOperacion.jsx` | Lo que decide la institución sobre su proceso: cuántos días vale una calificación (de 1 a 30; el límite también está en la base) |
| `/admin/fuentes/proveedor-info-1`, `/aval`, `/equifax` | `ConfigFuentes.jsx`, `ConfigFuentesAval.jsx`, `ConfigFuentesEquifax.jsx` (con el selector «Buró», `SelectorDeBuro.jsx`) | Qué fuentes se consultan (apagar una deja de consultar el dato) |
| `/admin/campos/proveedor-info-1`, `/aval` | `ConfigCampos.jsx`, `ConfigCamposAval.jsx` | Qué campos entran al Análisis con IA (apagar uno lo guarda pero lo saca del criterio) |
| `/admin/segmentos` | `ConfigSegmentos.jsx` | Qué segmentos ve el analista (ocultar sólo cambia lo que se ve) |
| `/explorar` | `ProveedorInfo1Explorer.jsx` | Consulta en vivo a las 52 fuentes, con usuario y contraseña de la fuente. No guarda nada |

Los tres interruptores de Configuración son pantallas distintas **a propósito**: se
parecen y tienen consecuencias distintas. No fundirlas.

## Lo que tiene que decir lo mismo en todas partes

| Dato | Dónde sale | Comprobar que coincide |
|---|---|---|
| Personas en cartera | Personas («Todas» al entrar) · Monitoreo («Personas en cartera») · Panorama («Personas clasificadas») · Personas por segmento (total) | Sin filtros, los cuatro son el mismo número. Si no, hay un filtro (sintéticos, sin clasificar) que una pantalla aplica y otra no |
| Estado de calificación | Monitoreo (la tarjeta) · Personas (los estados de arriba y la lista que abre cada barra) | La misma cantidad: las dos cuentan sólo las consultadas (`personas_por_estado()`) |
| Solicitudes de una persona | «Otras N» de la bandeja · «Ver las N» de Personas · la lista que abren | La misma cantidad, anuladas incluidas |
| La salida, sus requisitos y la oferta | Bandeja · Expediente · Análisis de ese día (`/historial/analisis/:id`) | La misma salida y los mismos requisitos del mismo análisis. Monitoreo usa la de tres valores: Cambio de Condiciones figura ahí como Aprobar, y Aprobado con Requisitos como Revisar (`RECOMENDACION_DE_LA_SALIDA`) |
| Capacidad | Capacidad de pago · Expediente (Resumen y su pestaña) | El mismo veredicto **con el mismo crédito**: el Expediente dice con cuál se midió |
| Parámetros de una regla | Modelo de riesgo · lo que se aplica en Capacidad y Análisis | La plantilla que rige y su carga máxima |
| Segmentos | Filtro de Personas · Panorama · Personas por segmento · Sello del Expediente | Mismos nombres (`ETIQUETA_SEGMENTO`) |
| Perfil laboral | Sólo Panorama (Monitoreo lo enlaza) | No reinstalar una segunda tabla con otra clasificación |
| Una persona | Expediente (cabecera y pestañas) · Perfil · Fuentes de Ingreso | Score, recomendación, segmento e ingreso son los mismos |
| Gasto de modelo | Panorama de Costos · Detalle de llamadas · Corridas | El total medido coincide |
| Menú y barra superior | `navegacion.js` | Un solo origen |

## Dónde mirar cuando algo no coincide

1. ¿Un filtro que una pantalla aplica y otra no? (`es_sintetico`, fecha, estado.)
2. ¿Dos consultas distintas a la misma vista? Mirar `src/lib/api.js` y la función SQL.
3. ¿Un texto guardado en el perfil (por la clasificación) y mostrado sin `humanizarTexto`?
4. ¿Una pieza copiada en lugar de la compartida (`ui/`)?

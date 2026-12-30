// El glosario del negocio como reglas: qué palabra no va en una pantalla, por qué y qué se escribe en su lugar.
//
// Lo leen el control de textos (scripts/revisar-textos.mjs, sobre el código) y el verificador de la habilidad revision-ux
// (verificar-pantalla.js, sobre lo dibujado), que lo importa desde el navegador: por eso este archivo no importa nada.
// Hasta el 2026-12-24 el verificador llevaba una copia de 20 términos, y le faltaban los que el negocio retiró después
// («Condicionado», «Sueldo más alto», «Operaciones propias en buró», «Empleos registrados», «Perfil del Cliente»).

// nivel: "error" corta; "aviso" se mira.
// El orden importa sólo para la lectura del informe.
export const REGLAS = [
  // ---- Palabras que el negocio retiró (CLAUDE.md, "Cómo se escribe")
  // El nombre anterior del proveedor se arma partido: el control no puede ser quien lo vuelva a escribir en el repositorio.
  { id: "proveedor-anterior", nivel: "error", patron: new RegExp("nova" + "data", "i"), motivo: "El proveedor se llama Proveedor_Info_1 (contrato, 2026-10-31); el nombre anterior no vuelve a ninguna pantalla.", cambiar: "Proveedor_Info_1" },
  { id: "condicionado", nivel: "error", patron: /\bCondicionado\b/, motivo: "La salida «Condicionado» se llama «Aprobado con Requisitos» (negocio, 2026-11-18). La clave interna `condicionado` no es texto de pantalla y no cambia.", cambiar: "Aprobado con Requisitos" },
  { id: "asalariado", nivel: "error", patron: /\basalariad[oa]s?\b/i, motivo: "En el negocio se dice «dependiente» (relación de dependencia). El negocio lo corrigió el 2026-09-25.", cambiar: "dependiente" },
  { id: "piso", nivel: "error", patron: /\bpisos?\b/i, motivo: "«Piso» no se usa en Ecuador. Es «ingreso reportado al IESS» y, si es el SBU o está a ±5%, «Ingreso Mínimo SBU» (esIngresoMinimoSbu).", cambiar: "ingreso reportado al IESS / mínimo" },
  { id: "retroalimentacion", nivel: "error", patron: /\bretroalimentaci[oó]n\b/i, permitir: /retirad[oa]|anterior/i, motivo: "El Laboratorio reemplazó a Retroalimentación el 2026-10-03.", cambiar: "Laboratorio / prueba retrospectiva" },
  { id: "backtest", nivel: "error", patron: /\bbacktest\w*\b/i, permitir: /retirad[oa]|anterior/i, motivo: "Anglicismo. En el Laboratorio se llama «Prueba retrospectiva».", cambiar: "prueba retrospectiva" },
  { id: "default", nivel: "error", patron: /\bdefault\b/i, motivo: "Anglicismo. El impago es un parámetro del negocio (lab_definicion_default).", cambiar: "impago" },
  { id: "estado-viejo", nivel: "error", patron: /^(Confirmada|Provisional|Indeterminada)$|\bprovisionales\b|\bindeterminad[oa]s\b/, motivo: "Los estados se renombraron el 2026-09-26.", cambiar: "Confirmado por un tercero / Por confirmar / Sin determinar" },
  { id: "senales-de-escala", nivel: "error", patron: /\bSe[ñn]ales de escala\b/i, motivo: "Se llama «Tamaño del negocio».", cambiar: "Tamaño del negocio" },
  { id: "autodeclarada", nivel: "error", patron: /\bautodeclarad[oa]s?\b/i, permitir: /autodeclarada_/, motivo: "Se llama «Empresa propia» o «Afiliación voluntaria».", cambiar: "Empresa propia / Afiliación voluntaria" },
  { id: "como-puede-fallar", nivel: "error", patron: /\bC[oó]mo puede fallar\b/i, motivo: "Se sacó de todas las pantallas: era una generalidad, no un hecho de la persona.", cambiar: "(quitar)" },
  { id: "corte-del-iess", nivel: "aviso", patron: /\bcorte del IESS\b/i, motivo: "En pantalla se dice «Información IESS» (con el mes: «Ago 2026»).", cambiar: "información IESS" },
  { id: "puntaje", nivel: "error", patron: /\bpuntajes?\b/i, motivo: "El negocio unificó «Puntaje» y «score» en «Score» el 2026-10-12. Una columna de datos que se llama puntaje (plantilla que llenan las instituciones) se marca como excepción.", cambiar: "Score" },
  { id: "lotes-corridos", nivel: "error", patron: /\bLotes corridos\b/i, motivo: "Se llama «Lotes consultados» (decisión del negocio, 2026-10-12): «corridos» era jerga de ejecución.", cambiar: "Lotes consultados" },
  { id: "historial-por-cedula", nivel: "error", patron: /\bHistorial por c[eé]dula\b/i, motivo: "Se retiró el 2026-10-12: la búsqueda abre el Expediente, que ya trae la línea de tiempo.", cambiar: "Expediente" },
  { id: "explorador-de-fuentes", nivel: "error", patron: /\bExplorador de Fuentes\b/, motivo: "Se llama «Explorador de la fuente de datos» (2026-10-12): «fuentes» ya es de dónde viene el ingreso en otro módulo.", cambiar: "Explorador de la fuente de datos" },
  { id: "operaciones-propias-buro", nivel: "error", patron: /\bOperaciones propias en bur[oó] de cr[eé]dito\b/, motivo: "Cuenta filas agrupadas por entidad, tipo y calificación, no operaciones: 12 contra 15 en un caso con el mismo saldo (negocio, 2026-10-31).", cambiar: "Líneas de deuda propias en buró de crédito" },
  { id: "empleos-registrados", nivel: "error", patron: /\bEmpleos (registrados en total|en el historial)\b/, motivo: "Desde estructura-v16 cuenta empleadores distintos, no empleos (negocio, 2026-10-31).", cambiar: "Empleadores registrados en el IESS" },
  { id: "sueldo-mas-alto", nivel: "error", patron: /\bSueldo m[aá]s alto\b/, motivo: "El mismo dato tenía dos nombres, uno por pantalla (negocio, 2026-10-31).", cambiar: "Salario más alto registrado" },
  { id: "reportes-menu", nivel: "error", patron: /^Reportes$/, motivo: "El menú «Reportes» pasó a «Monitoreo» el 2026-10-12.", cambiar: "Monitoreo" },
  { id: "inteligencia-de-negocios", nivel: "error", patron: /\bInteligencia de Negocios\b/, motivo: "Era la página de Reportes, hoy «Monitoreo › Panorama». «Inteligencia de Negocio» (singular) es del Laboratorio.", cambiar: "Monitoreo / Panorama" },
  { id: "cliente-generico", nivel: "aviso", patron: /(?<![Pp]erfil del )\b[Cc]lientes?\b(?! (activo|activa|inactivo|inactiva|interno)\b)/, motivo: "«Cliente» es quien tiene un crédito (Cliente activo, Cliente inactivo); antes es una persona (docs/modelo-de-la-persona.md, decisión del 2026-10-12).", cambiar: "persona" },
  { id: "fuente-de-ingreso-segmento", nivel: "aviso", patron: /^Fuente de ingreso$/i, motivo: "Cuando el valor es Independiente / Dependiente privado / ..., eso es el «Segmento» (el negocio lo dejó con ese nombre).", cambiar: "Segmento" },

  // ---- Un estado no es una respuesta (docs/definiciones-estados-y-respuestas.md, negocio, 2026-12-29)
  { id: "estados-viejos-de-la-persona", nivel: "error", patron: /\bPreaprobad[oa]s?\b|\bNo aprobad[oa]s?\b|\bEstado de la persona\b/, motivo: "La persona tiene un Estado de calificación; aprobar o negar es la respuesta a una solicitud (negocio, 2026-12-28 y 2026-12-29).", cambiar: "Estado de calificación: Sin analizar / En análisis / Analizado / Calificado" },
  { id: "sin-decidir", nivel: "error", patron: /\bSin decidir\b/, motivo: "La solicitud evaluada que la institución todavía no contestó está «Por decidir» (negocio, 2026-12-29).", cambiar: "Por decidir" },
  { id: "rechazado", nivel: "error", patron: /^Rechazado$/, motivo: "La respuesta de la institución es «Negada», y es de la solicitud (negocio, 2026-12-29). La clave guardada `rechazado` no es texto de pantalla.", cambiar: "Negada" },
  { id: "decision-de-la-solicitud", nivel: "error", patron: /\b(anotar|cambiar) la decisi[oó]n\b|^decisi[oó]n: /i, motivo: "Lo que contesta la institución se llama «Respuesta», y lo que decide quien pidió el crédito, «Seguimiento» (negocio, 2026-12-29).", cambiar: "Respuesta / Seguimiento" },
  { id: "buenos-rechazados", nivel: "error", patron: /\b(buenos|malos|entre los) rechazados\b/i, motivo: "La respuesta negativa tiene un solo verbo: negar (negocio, 2026-12-29).", cambiar: "negados" },
  { id: "negado-por-bloqueo", nivel: "error", patron: /\bnegad[oa]s? por bloqueo\b/i, motivo: "Es la recomendación Negar, con su motivo (negocio, 2026-12-29).", cambiar: "Negar, por un control" },
  { id: "dictamen", nivel: "error", patron: /\bdict[aá]men(es)?\b/i, motivo: "Lo que da CrediScope se llama «Recomendación» en todas las pantallas (negocio, 2026-12-25 y 2026-12-29).", cambiar: "recomendación" },
  { id: "recomendacion-del-modelo", nivel: "error", patron: /\brecomendaci[oó]n del modelo\b/i, motivo: "Desde marco-v37 la dan las reglas y la IA sólo la mueve: es «Recomendación» a secas (negocio, 2026-12-25).", cambiar: "Recomendación" },
  { id: "informacion-de-solicitudes", nivel: "error", patron: /\bInformaci[oó]n de Solicitudes\b/i, motivo: "El archivo trae una fila por análisis: de 542, sólo 4 salieron de una solicitud (2026-12-28).", cambiar: "Información de los Análisis" },

  // ---- Jerga y anglicismos (sólo «score» y «colateral» son del negocio)
  { id: "llm", nivel: "error", patron: /\bLLM\b/, motivo: "Jerga de proveedor. Para el analista es «el modelo» o «Análisis con IA».", cambiar: "el modelo / Análisis con IA" },
  { id: "ingesta", nivel: "aviso", patron: /\bingesta\b/i, motivo: "Anglicismo de datos. Es «consulta a la fuente».", cambiar: "consulta a la fuente de datos" },
  { id: "anglicismo", nivel: "error", patron: /\b(dashboard|ranking|feedback|scoring|batch|insights?|workflow|mouse|click|clicks|login|logout|e-?mail|backup|upload|download|ticket|tickets)\b/i, motivo: "Anglicismo: el negocio pidió castellano de Ecuador salvo «score» y «colateral».", cambiar: "(en castellano: tablero, score, lote, hallazgo, puntero, clic, ingreso, correo, respaldo, subir, descargar)" },
  { id: "link", nivel: "aviso", patron: /\blinks?\b/i, motivo: "Anglicismo.", cambiar: "enlace" },

  // ---- Reglas de escritura de la casa
  { id: "plural-con-parentesis", nivel: "error", patron: /[a-zñáéíóú]\(s\)/i, motivo: "El «(s)» es no decidir. Con formatos.js: plural(n, «cliente»).", cambiar: "plural()" },
  { id: "puntos-suspensivos", nivel: "aviso", patron: /…/, motivo: "La casa escribe tres puntos («Cargando...», 67 textos). El carácter «…» mezcla.", cambiar: "..." },
  { id: "tuteo", nivel: "aviso", patron: /\b(tienes|puedes|quieres|necesitas|debes|sabes)\b|\b(haz|pulsa) (el|la|los|las|un|una)\b/i, motivo: "La casa tutea con voseo («podés», «ingresá»), no con «tú».", cambiar: "voseo" },
  { id: "usted", nivel: "aviso", patron: /\b(ingrese|haga|seleccione|escriba|revise|consulte|presione|verifique|intente)\b/i, permitir: /\bque (la |lo |las |los |se |le |les )?(ingrese|haga|seleccione|escriba|revise|consulte|presione|verifique|intente)\b/i, motivo: "La casa tutea con voseo, no con «usted».", cambiar: "voseo" },
  { id: "solo-sin-tilde", nivel: "aviso", patron: /\b[Ss]olo (no|si|el|la|las|los|para|hay|score|cargar)\b/, motivo: "La casa escribe «sólo» (adverbio) con tilde: 40 textos contra 13. El adjetivo («un solo incidente», «de solo lectura») no la lleva.", cambiar: "sólo" },
  { id: "doble-espacio", nivel: "aviso", patron: /\S {2,}\S/, motivo: "Dos espacios seguidos.", cambiar: "un espacio" },
  { id: "tilde-como", nivel: "error", patron: /\bVer como (quedó|se)\b/, motivo: "Interrogativo indirecto: «cómo».", cambiar: "Ver cómo quedó" },
  { id: "cedula-sin-tilde", nivel: "aviso", patron: /\bCedula\b|\bcedula\b(?= (o|del|de la|del cliente|válida))/, motivo: "Se escribe «cédula».", cambiar: "cédula" },

  // ---- Nombres de producto: mayúsculas como las usa el negocio
  { id: "nombre-fuentes-de-ingreso", nivel: "aviso", patron: /\bFuentes de ingreso\b/, motivo: "Nombre de módulo y pestaña: «Fuentes de Ingreso» (mayúscula en Ingreso). Si es un sustantivo común en medio de una frase, va en minúscula.", cambiar: "Fuentes de Ingreso" },
  { id: "perfil-del-cliente", nivel: "error", patron: /\b[Pp]erfil del [Cc]liente\b/, motivo: "El negocio lo renombró «Perfil de la Persona» el 2026-10-18: cliente es sólo quien tiene un crédito (docs/modelo-de-la-persona.md, 5).", cambiar: "Perfil de la Persona" },
  { id: "nombre-perfil", nivel: "aviso", patron: /\bPerfil de la persona\b|\bperfil de la Persona\b/, motivo: "Nombre de producto: «Perfil de la Persona».", cambiar: "Perfil de la Persona" },
  { id: "nombre-analisis", nivel: "aviso", patron: /\bAnálisis con ia\b|\bAnálisis IA\b|\bAnalisis con IA\b/, motivo: "Nombre de producto: «Análisis con IA».", cambiar: "Análisis con IA" },
];

// Sólo sobre lo dibujado. En el código estas palabras son también claves, y ahí el control las busca de otra manera.
export const REGLAS_DE_LO_DIBUJADO = [
  { id: "provisional", patron: /\bprovisional(es)?\b/i, motivo: "Ahora «Por confirmar».", cambiar: "Por confirmar" },
  { id: "indeterminado", patron: /\bindeterminad[oa]s?\b/i, motivo: "Ahora «Sin determinar».", cambiar: "Sin determinar" },
  { id: "clientes-por-segmento", patron: /\bClientes por segmento\b/, motivo: "«Cliente» es sólo quien tiene un crédito.", cambiar: "Personas por segmento" },
];

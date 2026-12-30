# Pantalla

Se carga al trabajar en `src/`: cómo se escribe lo que ve el analista, las
piezas y lo que costó caro aprender. La pestaña y el botón de Equifax:
`docs/equifax.md`. El Laboratorio: `docs/laboratorio-guia.md`, «Cómo está
construido».

## Lo que ve el analista pasa por la revisión de UX

Habilidad `revision-ux` (`.claude/skills/revision-ux/`); el porqué de cada
regla, `docs/revision-ux.md`.
- Números, moneda, porcentajes y duraciones sólo con `src/lib/formatos.js`
  ("2.812", "37,0 s", "$1.784") y las fechas con `fechas.js`. Nunca `${n}`
  ni `.toFixed()` en un texto: la misma cifra salía de cuatro maneras.
- Tres puntos ("Cargando..."), plurales con `plural()` (no "cliente(s)").
- Nombres comerciales en Title Case y el resto como oración. Un nombre que
  eligió el negocio no se cambia por gusto: se propone con opciones
  (`terminologia.md` de la habilidad). Los de Fuentes de ingreso salen de
  `src/lib/fuentesIngresoConsolidado.js` (`quienDeclara()`, `ETIQUETA_ESTADO`,
  `ETIQUETA_SENAL`, `DOCUMENTOS_DE_CONFIRMACION`): no inventar otros.
  «Empleador externo» es sólo para organismos internacionales: el código 29
  del IESS junta embajadas y organismos, y se separan por el nombre del
  empleador (`ES_MISION_DIPLOMATICA`). «Cómo puede fallar» no va en ninguna pantalla ni
  en la exportación.
- Piezas compartidas antes que copias: `src/components/ui/` (`Kpi`, `Barra`,
  `Cargando`, `Aviso`, `AvisoDeError`, `LimiteDeError`). Un error nunca se
  muestra con `error.message` crudo.
- Una versión (`marco-v28`), un código o un JSON no van en una tarjeta
  principal.
- **Las pantallas son para personal de crédito capacitado** (negocio,
  2026-10-20). El título nombra la pantalla, sin una frase que diga qué hace,
  y no se explican conceptos de crédito. Lo propio de CrediScope que un
  analista no puede saber (de dónde sale una cifra, que está sin verificar,
  que una consulta se cobra, el Ingreso Mínimo SBU) va en una etiqueta corta
  junto al dato o en una ayuda ⓘ. Los estados vacíos, los errores y la
  confirmación de lo que se cobra siguen diciendo qué pasa y qué hacer.
  `revisar-textos.mjs --explicativos --archivo=` lista lo que explica algo en
  una pantalla.
- La identificación y los datos de la persona van completos en pantalla: no
  se tapan ni se propone taparlos.
- Un nombre que cambia el negocio se cambia con
  `node scripts/renombrar-textos.mjs` (primero en seco) y con una regla nueva
  en el control, para que el nombre viejo no vuelva.
- `node scripts/probar-formatos.mjs` después de tocar `formatos.js`,
  `mensajesDeError.js`, `navegacion.js` o `destinoDeIngreso.js`.
- Una pantalla tocada se revisa con la habilidad: el control de textos, el
  verificador en el navegador de QA y una captura a 1280 (y a 768 y 414 si
  tiene tablas). Lint y build no prueban una pantalla.

## Dónde está cada cosa

- `src/lib/fechas.js` — el único lugar donde se formatean fechas.
  Ecuador es UTC-5 sin horario de verano; a las 20:00 de Ecuador la
  fecha UTC ya es la de mañana.
- `src/lib/paginar.js` → `traerTodas()` — la forma de leer más de 1.000
  filas desde el navegador. PostgREST corta ahí sin avisar: Costos sumó
  1.000 de 1.006 llamadas hasta el 2026-09-24. Pagina hasta el conteo de
  la primera página, no hasta una página corta, y pide un orden total
  (desempate por id) en el que lo insertado durante la lectura caiga al
  final. Una lista de ids en `.in()` va en tandas de 200: la URL se corta
  (`docs/lecciones.md`).
- `src/lib/navegacion.js` — la estructura de la aplicación: de ahí salen el
  menú lateral y la ubicación "Sección › Página" de la barra superior. Un
  nombre del menú se cambia ahí, no en dos listas.
- `src/lib/formatos.js`, `src/lib/mensajesDeError.js` y
  `src/components/ui/` — cómo se escribe un número, qué se le dice a la
  persona cuando algo falla y las piezas que comparten las pantallas.
- `src/components/credito/` — la capacidad de pago (`VeredictoDeCapacidad`) y la
  escalera del ingreso (`EscaleraDelIngreso`), compartidas por la pantalla y la
  solicitud. Una solicitud vieja trae el resultado sin `ingreso` y se dibuja como
  se calculó. `src/lib/capacidad.js` lee el estándar vigente y la estimación con
  las mismas funciones que el servicio, aparte de `api.js` para que la escalera
  no entre en el paquete principal. `RespuestaYSeguimiento` son las dos tarjetas de lo que se anota sobre
  una solicitud; en qué está se escribe sólo con `textoDeLaSolicitud()` (`_shared/respuesta-de-la-solicitud.ts`).
- `src/pages/Solicitudes.jsx` y `Personas.jsx` — la bandeja (una fila por solicitud) y las personas. Comparten `src/components/lista/`,
  `useLista.js` (los filtros van en la dirección) y `listasDeLaBase.js`; lo que decide sin React está en `src/lib/listas.js` y se prueba con
  `probar-persona.mjs`. La tabla pasa a fichas por el lugar que tiene (`@container`), no por el ancho de la pantalla.
- `src/pages/Expediente.jsx` y `src/components/persona/` — la pantalla principal del
  analista: una persona, sus solicitudes y siete pestañas. Lo que decide sin React
  (qué solicitud se muestra, la recomendación de arriba, la cronología) está en
  `src/lib/solicitudDeLaPersona.js` y se prueba con `node scripts/probar-persona.mjs`.
  Una solicitud vieja se muestra con los datos de su análisis, no con los de hoy.
- `.claude/skills/revision-ux/` — la revisión de UX: flujo, glosario con el
  porqué, mapa de pantallas, criterios, un verificador para el navegador y la
  QA con cinco usuarios (`cinco-usuarios.md`). Se corre al cambiar una pantalla.

## Lo que costó caro aprender

**Interfaz** (revisión del 2026-10-10, `docs/revision-ux.md`)
- Una pantalla que espera la sesión no es una pantalla sin sesión:
  `App.jsx` espera `loading`; si no, un enlace directo cae en
  `*` → /login → "/" y el expediente no sobrevive a una recarga.
- El perfil de acceso se pide una vez (`useProfile`). Una guardia de ruta no
  devuelve `null` mientras carga: una pantalla de administración quedaba en
  blanco de 4 a 10 s.
- Una franja de totales suma, y una barra mide lo que dice su título.
- Un texto que la clasificación guardó con formato de JavaScript ("el corte
  2026-08", "$1084") se muestra con `humanizarTexto()`; no se reescriben
  miles de perfiles por un problema de presentación.
- Las pantallas que documentan reglas (Reglas de clasificación) se desfasan
  en silencio: la nuestra decía fuentes-v9 con el código en v10.
- Vite puede servir un módulo viejo tras ediciones seguidas del mismo archivo
  (`Link is not defined` con el import presente): `touch` y recargar.
- Una pantalla que pide varias cosas pesadas no depende de la más lenta: lo
  liviano decide si se dibuja, lo pesado llega después y cada tarjeta dice qué
  le falta (Laboratorio › Inicio, `lab_centro_de_datos`: unos 6 s sola
  hasta la 121, 28 ms desde la 125).
- El tamaño de la aplicación se mide con el `.env`: sin las variables de
  Supabase, `supabaseClient.js` exporta `null` y el compilador deja afuera el
  cliente (~200 KB). Una carpeta sin `.env` (un worktree) y la integración
  continua miden 273 KB donde lo publicado pesa 476 KB.
- Debajo de 860 px las tarjetas desplazan lo que les sobra (`overflow-x: auto`)
  y recortan lo que sale de ellas: `InfoTooltip` dibuja la burbuja en el body,
  con posición fija. Hasta el 2026-10-17, en una tableta o un teléfono no se
  leía ninguna ayuda de la pestaña Equifax. Algo que flota (menú, aviso) va igual.
- `.oxlintrc.json` activa `no-undef` en `src/` (2026-10-17): ni el lint sin
  configuración ni el build ven una variable sin definir, y una que quedó suelta
  tras un renombre tumbó el reporte de Equifax en producción con los cuatro
  controles en verde.
- **Una escritura nueva a la base con la sesión del usuario** se suma a
  `scripts/_comun/escrituras-de-la-pantalla.mjs`, que la prueba como analista y como admin (170).

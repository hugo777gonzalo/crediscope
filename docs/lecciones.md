# Lecciones

El detalle de las lecciones de los CLAUDE.md (el de la raíz, `supabase/`,
`src/` y `scripts/`) y de las guías de Equifax y del Laboratorio: qué pasó,
cuándo y con qué números. El CLAUDE.md de cada área tiene la regla en una o
dos líneas; acá está el caso. Una lección nueva va con su regla al CLAUDE.md
que le corresponde y con su caso acá, bajo el título de su área.

## Todo el repositorio

Las de seguridad y de la auditoría externa del 2026-10-09 están acá; el detalle de la remediación está en `docs/remediacion-auditoria-externa.md`.

- **Borrar la rama remota antes de que el PR esté fusionado lo cierra.**
  `gh pr merge` falla si `main` avanzó desde el último commit del PR (los
  controles tienen que ser de ese commit); el 2026-10-20 se borró la rama
  del #65 sin confirmar MERGED y el PR quedó cerrado. Confirmar el estado
  del PR antes de borrar la rama.
- **Un PR apilado se cierra cuando se fusiona su base con `--delete-branch`.** El 2026-11-22 el #205 (F10) se fusionó
  y se borró su rama; el #206 (F11), que la tenía de base, quedó cerrado sin fusionar y GitHub no deja reabrirlo ni
  cambiarle la base: hubo que abrir el #207 desde la misma rama. Reapuntar el PR de arriba a `main` antes de
  fusionar su base.
- **Con squash, una rama fusionada nunca es ancestro de `main`, así que eso no dice si quedó
  trabajo afuera.** El 2026-10-28 había más de 60 ramas locales y 34 remotas, todas «sin fusionar» para
  git. Contra la cabeza de su PR (`git fetch origin refs/pull/N/head`, `merge-base --is-ancestor`)
  casi todas estaban adentro. La excepción fue `claude/base-aws-segunda-ronda`, con un commit del
  2026-10-21 posterior a su PR (#80): la aclaración de las observaciones «RECUPERADO PROVEEDOR_INFO_1 MENOS
  IESS» nunca había llegado a `docs/base-aws-originacion.md`. Borrar una rama sólo después de
  compararla así.
- **Un archivo de secretos guardado desde el Bloc de notas queda como `.env.txt` y git
  no lo ignora.** El 2026-10-20 las credenciales de la base de AWS aparecieron como archivo
  nuevo, sin ignorar, en `clientes/` de un repositorio público (la regla es `clientes/*.env`).
  Un `git add -A` las habría subido. Antes de leer un archivo de secretos, `git check-ignore -v
  <archivo>` y renombrarlo si no sale ignorado.
- **PostgREST corta en 1.000 filas y no avisa.** Un `.limit(5000)`
  devuelve 1.000 sin error. El panorama de Fuentes de ingreso contó así
  ~840 clientes de 2.807 hasta la 081 (decía 290 dependientes privados
  donde había 950). Lo que agrega sobre la cartera se cuenta en la base
  (una función `security invoker`, como `metricas_gerenciales()` o
  `resumen_fuentes_ingreso()`); lo que lista, se pagina con
  `traerTodas()` (ver arriba).
- **Una actualización bloqueada por RLS devuelve 0 filas, no un error.**
  Hay que pedir `.select()` y contar.
- **Al reclamar trabajo en un proceso concurrente, trabajar sobre las
  filas que la actualización DEVOLVIÓ**, no sobre las que se leyeron.
- **Lo que no pasa por `lint` ni `build` se rompe en silencio.**
  `scripts/reprocess-sample.mjs` quedó leyendo una forma de crudo que ya
  no existía y habría dado 389 perfiles vacíos sin lanzar una sola
  excepción — un perfil vacío sale con todo en null y parece una persona
  sin historial. Los scripts sueltos necesitan su propio aviso adentro
  (ese ahora avisa si un perfil sale sin nombre).
- **Un error de PostgREST no es un `Error`: es un objeto plano.**
  `String(err)` lo aplasta a `"[object Object]"` y el motivo guardado no
  sirve para nada. Hay que leer `message`/`details`/`hint`/`code`.
- **Un inventario que lista valores filtra datos personales.** El primer
  inventario de las respuestas de Equifax (2026-10-12) listaba los valores de
  los campos con pocos valores distintos: salieron montos y, por no mirar el
  contenido, tres teléfonos y un número de tarjeta parcial (el teléfono viene
  dentro de `sujeto_al_dia.institucion`). Ahora sólo lista texto, y nada que
  tenga 6 o más dígitos seguidos. El filtro es por el contenido, no por el
  nombre del campo.
- **El portón de Supabase deja pasar la clave pública.** Con
  `verify_jwt = true`, una función recibe igual el pedido de quien manda
  la clave publicable, que va en el JavaScript de la página: el portón
  verifica que el token sea válido, no que haya un usuario. Así,
  `structure-client` (que sólo anotaba al usuario "para la auditoría")
  atendía a cualquiera en internet: consultaba el buró, la Función
  Judicial y el IESS de cualquier cédula y devolvía el perfil entero. Se
  probó desde afuera con la clave pública (400 de la validación propia de
  la función: había pasado el portón). Toda función que atiende a la
  pantalla llama a `exigirRol()` antes de leer el cuerpo.
- **Un registro de cuentas abierto más políticas "cualquier autenticado"
  es una puerta.** `disable_signup` estaba en false y todo registrado
  entraba como analista, que leía 8.590 perfiles. Se cerró en el panel.
- **Revocar un privilegio por defecto en un esquema no alcanza.**
  Postgres suma los privilegios por defecto de un esquema a los globales,
  no los resta, y el EXECUTE para PUBLIC es global. La 113 lo revocó por
  esquema y la función que creó en la misma migración quedó ejecutable
  por el anónimo; lo encontró el control. La 114 lo revocó de forma
  global.
- **"sb_secret_" en el JavaScript publicado no es una fuga.** supabase-js
  trae ese texto para avisar si alguien pone una clave secreta en el
  navegador. El control busca la clave con su cuerpo.
- **Las cédulas se colaban por los comentarios.** Con la regla "no
  escribir cédulas en docs/" igual había 31 reales en 121 menciones, 78 de
  ellas en comentarios del código y de migraciones ("caso real: cédula
  ..."). Se citan como `c-xxxxxxxx` y el control mensual cruza los números
  de 10 dígitos del repositorio con `clients`. Los casos son el
  desarrollo mismo y no se pierden: `scripts/registrar-casos-reales.mjs`
  arma en `research/casos-reales/` (fuera de git) qué cédula es cada
  referencia y dónde se cita. Validado ese día: las 31 cédulas resuelven a
  su referencia, y 120 de las 121 menciones originales están en el
  registro (la que falta es el ejemplo del buscador, que se eliminó).
- **El sello del despliegue cayó en un comentario.**
  - El corredor reemplazaba la primera aparición de `"sin-sello"` en
    `version-despliegue.ts`, y esa aparición estaba en un comentario. El
    despliegue "terminó bien" y las seis funciones contestaban sin sellar.
  - Lo vio sólo la comprobación posterior, que pregunta a cada función qué
    versión tiene. Un reemplazo de texto se ancla a la línea, y un
    despliegue no se da por hecho hasta que la función lo confirma.
  - El commit que lo arregló a medias (`52a4e41`) le echó la culpa al
    despliegue de todas juntas: el diagnóstico estaba mal hasta que se
    reprodujo paso a paso.
- **Una cédula "sintética" de Aval era de una persona real.**
  - Para probar el plazo por fuente en producción se consultó una de las
    240. La memoria del proyecto decía que Proveedor_Info_1 no las conocía, y trajo
    nombre y 4 fuentes con datos.
  - Se borraron el perfil y el crudo con constancia, por decisión del
    negocio.
  - "Sintética" describía los datos de Aval, no el número. Una prueba en
    producción va con una identificación inválida.
- **"El modelo no recibe cédula ni nombre" estaba en siete documentos y era
  falso** (E27).
  - Lo afirmó una auditoría como verificado, y los demás documentos lo
    copiaron. La auditoría externa lo repitió como fortaleza.
  - Medido en `analysis_results.mensaje_al_modelo`, no se cumplía en
    ninguno de los 205 análisis.
  - Lo que lee el modelo se mide en lo que leyó, no en el código ni en un
    documento.
- **`create or replace view` reemplaza las opciones de la vista.**
  - Sin `with (security_invoker = true)` la vista vuelve a leer con los
    permisos de su dueño y saltea la RLS. La 118 recrea tres vistas con la
    opción explícita.
  - Las definiciones se tomaron de la base viva y no de la última migración
    que las tocó: entre las dos pudo haber cambios.
- **Sacar una población de los totales es buscar también a quien lee la
  vista que la conserva.**
  - La 118 marcó a las 240 sintéticas y las sacó de los totales que leen
    `clients` y `client_profiles`. La vista `bandeja_solicitudes` las
    conserva con la marca, y `bandeja_conteos`, que la lee, quedó afuera:
    la franja de la bandeja dijo 2.812 con la lista en 2.572 hasta la 120
    (2026-10-10).
  - Lo vio otra sesión, mirando la pantalla. Un total y su lista se
    comprueban juntos, y la migración que los toca trae la comprobación
    adentro.
- **Dos sesiones, la misma 122.**
  - Una sesión aplicó su `122_consultas_equifax.sql` a la base desde su
    rama, sin subirla a `main`. Otra fusionó en `main` una 122 distinta sin
    mirar antes en qué número estaba la base, sólo las ramas.
  - El corredor vio la base en la 122, la dio por al día y la segunda no
    corrió: lo mostró el `--seco` posterior, que decía "al día" antes de
    aplicar nada.
  - Se renumeró a 123. Una migración se escribe mirando la base y se aplica
    recién fusionada.
- **GitHub Pages se apaga si el repositorio pasa a privado sin plan pago**
  (2026-10-04). Desde el 2026-10-03 el despliegue fallaba con "Ensure GitHub
  Pages has been enabled" y la aplicación daba 404 en todas las páginas; el
  código y el build estaban bien. Ante un 404 general, mirar primero el paso
  `deploy` del flujo (`gh run view <id> --log-failed`) y la visibilidad del
  repositorio. El negocio lo volvió público el 2026-10-04, y eso solo no
  alcanzó: Pages seguía apagado (la API contestaba 404) y hubo que
  habilitarlo otra vez con el origen "GitHub Actions" y volver a correr el
  flujo.
- **Un documento se fecha con la hora de Ecuador, no con la UTC** (2026-10-21).
  La regla ya estaba («Ecuador es UTC-5»), y aun así la investigación del
  predictor, su especificación y `docs/pendientes.md` salieron con 13 líneas
  fechadas 2026-10-22: el trabajo de la noche ocurrió el 21, pero desde las
  19:00 de Ecuador la fecha UTC ya es la del día siguiente. Se corrigieron en
  el PR 83. Al fechar, mirar la hora local de la máquina (`date` sin `-u`).

- **Lo que el CLAUDE.md de la raíz contaba y pasó acá en el recorte del
  2026-12-12** (el archivo se lee en cada vuelta de cada sesión):
  - El CLAUDE.md de la raíz llegó a 63 KB y a dar cuatro conteos distintos
    del mismo control. El 2026-12-12 medía 26,7 KB (~7.500 tokens por vuelta)
    y `supabase/CLAUDE.md` 48 KB (~13.000): se dejó una o dos líneas por regla
    y el detalle de las funciones pasó a `docs/funciones-y-base.md`.
  - Los guiones se reconocían en `structure-client` por el rol
    `service_role` leído del token sin verificar la firma: con `verify_jwt`
    apagado, un token armado a mano lo abría (E4, cerrado la noche del
    2026-10-09). Desde entonces entran con `GUIONES_CLAVE`.
  - El 2026-09-23 la 078 se aplicó antes de desplegar el código que dejaba
    de escribir la columna: el trabajador de lotes (cada minuto) y una
    consulta desde la pantalla fallaban en el insert hasta el despliegue.
  - Por qué «Ingreso Mínimo SBU»: mucha gente gana el SBU (sube entre 8 y 25
    dólares por año), y los afiliados voluntarios y unipersonales, que
    aportan aunque no tengan un trabajo fijo, casi siempre aportan sobre él.
    «Piso» no se usa en Ecuador.
  - Los nombres de Fuentes de ingreso se cambiaron el 2026-09-26: los
    anteriores no se entendían sin haber estado en el diseño.
  - El repositorio es público desde el 2026-10-04 (decisión del negocio); el
    árbol se limpió de cédulas el 2026-10-09, el historial no.
  - Las sesiones extendían a las pantallas la regla de lo que sale y tapaban
    datos de la persona (la última vez, la cédula de «Solicitudes
    recientes»): el negocio lo cortó el 2026-10-20.
  - Las 240 cédulas sintéticas de Aval son datos de prueba de Aval, no
    números inexistentes: una trajo nombre en Proveedor_Info_1 el 2026-10-09.
  - Consultar Proveedor_Info_1 no le cuesta al negocio desde el 2026-10-03.

## Funciones y base

### Consultas y disponibilidad

- **La regla del tercer dígito de la cédula es falsa.** "De 0 a 5 es
  persona natural" se repite en todos lados y no resiste los datos: hay
  30 cédulas en la cartera con tercer dígito 6 y son personas reales.
  Solo se valida el dígito verificador.
- **Una consulta que no contestó ningún eje no se guarda.** Guardarla
  produce una ficha en blanco indistinguible de la de alguien sin
  historial. El 2026-09-15 eso convirtió una caída de red de una hora en
  un juicio sobre 373 personas, que quedaron clasificadas como
  "informal o sin actividad" — la rama por defecto de la clasificación.
- **Que una consulta sirva para guardarse no quiere decir que sirva para
  calificar.** El 2026-10-31 Proveedor_Info_1 contestó error 500 en 41 de 52 fuentes
  para c-79e1ac23. Las seis que contestaron bastaron para guardar el perfil, y
  el modelo dio un score leyendo menos de la cuarta parte de su deuda: el
  hipotecario del BIESS estaba en una fuente caída. Desde ese día el modelo no
  corre sin las fuentes obligatorias (`FUENTES`; negocio). El corte va en el
  paso del perfil y no en el del análisis: en Plus el buró va en el medio y se
  cobra. Y un perfil incompleto no se reutiliza, o reintentar lee siempre el
  mismo.
- **Una lista que frena se mide contra lo que puede esconder, no contra cuántas
  consultas frena.** Las 5 primeras fuentes frenaban bien una caída, pero si
  contestaban sólo ellas se perdían 68 de 73 bloqueos: no miraban lista negra,
  listas de control, demandas ni denuncias. Con 21 no se pierde ninguno, y en un
  día sano frenan 67 de 2.567 consultas (2,6%), 62 de ellas por denuncias. Y
  había dos listas: `FUENTES_QUE_DECIDEN` frenaba y `TEMAS_CRITICOS` sólo impedía
  «aprobar», con `faltante` leído al revés en cada una. Quedó una sola tabla.
- **"La fuente dice que no hay" y "la fuente no contestó" son cosas
  distintas.** El catálogo tiene que poder decir las dos. `faltante` junta las
  dos: el 2026-10-03, sin un error marcado, 62 personas figuraban sin denuncias
  por una falla de la fuente, y 15 de ellas tenían denuncias ocho días antes. La
  forma de decir «no hay» es de cada fuente: se mide cuáles nunca contestan vacío.
- **Dos formas del mismo dato conviven.** Los perfiles anteriores a
  marco-v20 traen `laboral.empleoActual` (objeto); los nuevos,
  `empleosActuales` (arreglo). Leer solo una forma cuenta de menos y no
  avisa.
- **Los 9 bloques se retiraron en la 078; quedan 52 fuentes planas.** El
  bloque exageraba: figuraba "ok" si contestaba UNA de sus catorce
  fuentes, y medido con las dos reglas "9 de 9 ejes" era 14 a 25 de 52.
  `ejes_ok` ya no se escribe pero **no se borró**: es la única prueba de
  calidad de 2.681 perfiles buenos y no se puede reconstruir. Para
  preguntar si un perfil sirve, `elPerfilSirve()` — mira `fuentes_ok` y
  cae a `ejes_ok` sólo cuando es null.
- **`metaConsulta` tiene tres estados, y la del medio es la que importa.**
  `fuentesConDatos` / `fuentesSinDatos` / `fuentesNoMedidas`. "La fuente
  dijo que no hay" ES evidencia; "la fuente no contestó" es un hueco.
  Mezclarlas es lo que costó los 373 perfiles del 2026-09-15. Ver
  `docs/declaracion-de-disponibilidad.md`.
- **"La fuente trajo datos" no es "la persona tiene registros".** El
  certificado de antecedentes penales responde "NO" y figura con datos,
  igual que SERCOP vacío. Por eso la disponibilidad que lee el modelo
  (marco-v25) dice sólo consultado / no consultado, por tema.
- **Proveedor_Info_1 cambia formatos sin avisar** (2026-10-03, estructura-v13). En
  la reconsulta de la cartera el estado de algunos establecimientos del SRI
  llegó abreviado ("ABI", "CER") y mezclado con el de siempre. La regla
  buscaba "ABIERTO" exacto: 67 de 2.567 personas tenían mal el perfil, con
  la regla vieja el RUC activo daba 1.715 en vez de 1.774, y 9 tenían mal el
  segmento. Nadie lo
  vio en las pantallas: lo encontró el detector de eventos del Laboratorio
  como "19 negocios cerrados en una semana". Comparar dos consultas de la
  misma persona es un control de calidad de la fuente; una comparación de
  texto con un valor de Proveedor_Info_1 va en una sola función
  (`establecimientoAbierto()` en `ruc.ts`).
- **La cola larga de la ingesta no es la del uso normal.**
  - En los días de uso normal el p95 diario fue de 11 a 57 s. El 15/09, en
    una reconsulta masiva, fue de 143,7 s.
  - Un plazo calculado con el p95 global (118 s) habría parecido justo y
    era el de otra situación. Por eso el plazo quedó en 120 s y la duración
    de cada fuente se guarda: el ajuste se hace con esos números.
- **52 inicios de sesión al mismo tiempo.** Cada fuente pedía su token, y con
  el token vencido eran 52 logins simultáneos contra el mismo usuario.
  Ahora hay un pedido por consulta, compartido entre consultas simultáneas.

### Base y procesos

- **Un análisis corre aunque la consulta casi no haya traído nada.** El 2026-10-30 Proveedor_Info_1 contestó
  HTTP 500 en 41 de 52 fuentes para c-79e1ac23, y el modelo igual dio 560, «revisar», con el perfil en
  «sin datos». La pantalla lo avisa, pero el score queda en el expediente como cualquier otro. Falta que
  el negocio decida si un análisis así se hace.
- **Una agenda nueva repitió lo que la 114 había sacado de las otras.** La 139 (2026-10-30)
  escribió la clave del vigía en texto plano en `cron.job`, y pg_cron la copió además en
  `cron.job_run_details` en cada corrida. Las 18 comprobaciones de la 139 en PGlite no tocaban la
  agenda, y `auditar-seguridad.mjs` lo marcó recién con la migración aplicada. Lo arregla la 140.
  Las migraciones que crean una agenda se revisan contra la 114 antes de fusionar.
- **Una lista de ids en `.in()` revienta la URL.** Medido: 350 uuid andan,
  400 (15,7 KB) fallan y 700 dan "Bad Request"; las cédulas, de 10
  caracteres, aguantan ~1.000. Las listas van en tandas de 200.
- **Una prueba con la hora fija no puede mezclarse con la hora real.** La
  base simulada de `equifax-persistencia.test.ts` usaba por referencia la
  lista que recibía, y la prueba del freno armaba dos bases con la misma
  lista de auditoría: el fallo que insertaba la primera, con
  `new Date()`, lo veía la segunda. Mientras la hora real fue anterior a
  `AHORA` menos 10 minutos, el fallo quedaba viejo y la prueba pasaba; desde
  las 14:50 UTC del 2026-10-20 quedó después de `AHORA`, cerró el freno y el
  control `funciones` salió en rojo en todo PR, incluido uno que sólo tocaba
  documentos (#72). `baseFalsa()` copia ahora lo que recibe (#73).
- **pg_net publica en el esquema `net`, no `extensions`.** Y una tarea
  programada se verifica contra `cron.job_run_details`, nunca contra
  `cron.job`: `cron.job` dice que está activa aunque lleve horas
  fallando.
- **Reencolar ítems de un lote `terminado` no lo reabre**: el trabajador
  solo mira los `en_proceso`.
- **Una subconsulta a una tabla que no existe falla aunque el `case` no la
  alcance**: Postgres la analiza antes de evaluar. El corredor lee la
  versión con `query_to_xml`, que sólo corre si se llega a evaluar. Y el
  CLI pide `--linked` junto con `--project-ref`.
- **El primer chequeo de tipos de las funciones dio cero errores** en 11.019
  líneas. El TypeScript estaba sano, pero nada lo garantizaba. Desde ese día
  lo garantiza la integración continua.
- **El corte del IESS abría el perfil entero de cada consulta de 90 días.**
  - `corte_iess_vigente()` lee una marca de adentro de `standard_profile`, y
    eso descomprime el perfil entero de cada fila. Con 8.590 perfiles tardaba
    3,5 s antes de cada consulta y cada análisis, y crecía con cada perfil
    guardado.
  - Nadie lo había medido. Apareció el 2026-10-12, cuando el centro de datos
    del Laboratorio, que también lo llama, se pasó del límite de 8 s.
  - Un índice parcial que repite la condición evita abrir el perfil (121).
  - En la misma función, un resumen por semana usado dentro de una
    subconsulta se recalculaba una vez por fuente, 52 veces. `as materialized`
    lo calcula una sola.
- **La bandeja abría los 8.590 perfiles para mostrar 50 personas.**
  - La vista sacaba nombre, edad y provincia de adentro de `standard_profile`
    antes de elegir el último perfil de cada persona: descomprimía todos los
    perfiles para quedarse con 2.812. La primera página tardaba 5,3 s y la
    franja, con la base fría, 8,6 s.
  - Eligiendo primero el último perfil por persona y fecha, y leyendo el JSON
    sólo de ése: 0,18 s, con las mismas filas (123).
  - Es la misma falla que la del corte del IESS, en otro lugar. Apareció al
    medir todas las funciones de la pantalla, no leyendo el SQL.
- **En una cola con un paso que se cobra, el intento se cuenta al TOMAR el paso, no
  al fallar.** La cola de la API (137) contaba sólo los fallos que el paso anotaba. Un
  trabajador que muere a los 150 s no anota nada: el reclamo vencía, el paso se
  retomaba y el buró se pagaba otra vez, hasta el plazo (24 h en una diferida). La
  revisión adversaria del 2026-10-21 lo encontró leyendo el código, no con una
  prueba. Ahora el trabajador suma el intento antes de correr el paso, el buró tiene
  3 intentos (el resto, 5) y un paso «en curso» ya tomado todas las veces cierra la
  evaluación en vez de retomarse (`despuesDeUnPasoCortadoDemasiadasVeces`).
- **Una consulta cobrada que no quedó guardada no se reintenta.** Equifax contestó
  por otra identificación, o se cobró y falló el guardado: el reintento no reutiliza
  nada (no hay nada guardado) y paga de nuevo. El detalle del propio paso decía
  «reintentar vuelve a cobrar» y la cola lo reintentaba igual hasta 3 veces. Un fallo
  lleva `noReintentar` cuando reintentar sólo gasta plata (`FalloDeUnPaso`).
- **Dos evaluaciones de la misma persona a la vez no pueden cederse la una a la otra.**
  Cada una marcaba su buró «en curso» antes de mirar a la otra, así que cada una veía a
  la otra y volvía con la misma espera: se reclamaban juntas de nuevo y a los 6 o 9
  minutos las dos fallaban sin haber consultado a nadie. Cede la que empezó después
  (o, a igual hora, la de id mayor).
- **Un índice único puede contradecir lo que el contrato promete.** La 135 hizo única
  la referencia de la institución y el 409 decía «usá `reemplazaA`», pero un reemplazo
  vuelve a mandar la misma referencia y chocaba con el mismo índice. El contrato (un
  reanálisis deja varias evaluaciones con esa referencia) y la base no se habían
  puesto a prueba juntos hasta la 137: el índice es único sólo donde `reemplaza_a` es nulo.

### Crudo de Proveedor_Info_1

- **Una regla entre fuentes se mide contra el crudo, no con su propio criterio.** La
  revisión del análisis del 2026-11-06 (habilidad `revision-del-analisis`) encontró
  cuatro errores de la estructura que ningún control veía, porque el perfil guardado ya
  los traía mezclados. Ninguno era de programación: cada regla hacía lo que se diseñó, y
  el diseño suponía algo de la fuente que nadie midió.
  - **El bloqueo por la demanda penal de otro.** En estructura-v9 (2026-09-28) se
    decidió que las demandas no necesitaban cotejar al demandado porque «en las 35 de
    delitos graves figura su nombre completo». Esa medición buscaba las palabras del
    nombre en cualquier lugar del texto, que era lo que había que probar: en c-14f9ee80
    salían de tres personas, una de ellas el abogado. 12 de 36 bloqueados no eran los
    demandados, y una era la abogada defensora (estructura-v20).
  - **El BIESS contado dos veces.** estructura-v16 (2026-10-31) unió la base interna y la
    fuente de préstamos «sin contar dos veces» y midió que ninguna operación tenía el
    mismo número ni la misma fecha y monto; lo leyó como que no se pisaban. Cada fuente
    numera y fecha el mismo préstamo a su manera (primer desembolso y concesión, a 2 días
    en c-b9fc9a82): 177 hipotecarios en 174 personas, USD 6,6 M de más. Y sumó el saldo de
    la base interna, una foto vieja: 1.600 préstamos «VIGENTE» terminados hace 3,4 años
    en la mediana (c-40d771e1).
  - **La primera operación de la institución.** Desde el primer commit (2026-09-03) el
    comportamiento interno leía la primera fila de `personasIncumplimientos`, como si
    fuera una por persona. Es una por operación: en 464 personas la primera era una
    cancelada que escondía la vigente (c-5dfb1e00).
  - **El colateral de vehículos.** Toma el precio más alto de siete (2026-09-10)
    suponiendo que el avalúo nunca es el mayor, cierto en los vehículos viejos que se
    revisaron. En los nuevos lo es (301 vehículos), y el colateral pasa en más de 25% al
    precio promedio en 550 de 2.198 personas (p10, sin decidir).

- **El crudo de Proveedor_Info_1 no se guarda en la base, pero hay respaldo
  local.** En la base va el perfil estandarizado. El crudo está en
  `research/` (fuera del repo, datos personales):
  `proveedor-info-1-raw/` = 389 personas en la forma vieja de 9 bloques, la
  muestra fija para comparar reglas (no se pisa);
  `proveedor-info-1-raw-2026-09-25/` = la cartera real completa (2.567 al
  2026-09-26, incluidas las 389 de la muestra reconsultadas), en la forma
  plana de 52 fuentes, `{ cedula, capturadoEl, perfilId, raw }`. Con el
  crudo del último perfil de cada cliente, una regla nueva se aplica a
  toda la cartera con `scripts/recalcular-fuentes-ingreso.mjs`, sin
  reconsultar. Para sumar: `node scripts/consultar-lote.mjs <archivo>
  <uuid-responsable> 20 --crudo=research/<carpeta>` (la función
  devuelve el crudo sólo a la clave de servicio). Reproducir un perfil
  desde el crudo: `buildStandardProfile(raw, cedula, corte)` con el
  corte VIGENTE de ese día, no con `fuente_corte`.

  **Desde el 2026-10-03 (090) el crudo SÍ se guarda**, en Storage y no en
  la base: pesa ~150 KB por persona contra ~4 KB del perfil y del crudo de
  Aval, y la base entera pesaba 96 MB. Comprimido queda en ~8 KB; los
  2.567 del respaldo local se subieron con
  `scripts/subir-crudo-guardado.mjs` (20 MB). Lo decidió el negocio para
  el Laboratorio de Inteligencia de Negocio (`docs/laboratorio-de-riesgo.md`),
  que necesita seguir un dato desde la fuente hasta la respuesta del
  modelo. Por lo mismo se guarda `analysis_results.mensaje_al_modelo`.

  **Pero hasta el 2026-10-04 ninguna consulta lo guardó.** Con un `Blob`,
  supabase-js arma un formulario, ignora `contentType` y el archivo llega
  como `application/octet-stream`; el depósito sólo acepta
  `application/gzip` y lo rechazaba. La función no corta la consulta si el
  crudo falla (a propósito), así que el error quedó en los registros: 0 de
  los 2.567 perfiles de la reconsulta del 03/10 tenían crudo, y nadie lo vio
  porque los 2.567 de septiembre sí estaban (los había subido el guion, con
  bytes). Se encontró al ir a borrar duplicados. Se sube como bytes
  (`Uint8Array`) y los del 03/10 se subieron desde `research/`. **Una
  función que no lanza a propósito se verifica mirando el efecto en la base
  después de desplegar**, no la respuesta.
- **Una fuente caída se escribía como «no tiene».** `arr()` devuelve una lista vacía
  tanto si la fuente dijo «no hay» como si no contestó, y el perfil sumaba sobre eso: 0
  préstamos del BIESS, 0 deudas con casas comerciales, «no figura» en el registro de
  deudores. Con el proveedor rechazando 41 de 52 fuentes (2026-11-18), el seco de
  estructura-v25 (2026-11-19) lo encontró en 672 de 3.766 personas: el BIESS en 672 y el
  retail y el registro de deudores en 658. Nadie lo veía porque un 0 es un valor
  verosímil y la disponibilidad por tema lo decía en otro bloque. Lo hizo visible la capa
  de hechos, que separa «sin respuesta» de «no hay» en cada hecho. Desde la v25 el campo
  es `null`, marcado en `camposSinDato`; el modelo sigue leyendo el valor de antes hasta la
  versión mayor del marco.
  La v27 hizo lo mismo con el riesgo judicial (demandas, pensiones alimenticias y seguridad
  ciudadana), y el bloqueo de seguridad ciudadana dejó de leer el crudo por su cuenta:
  desde ahí es una sola lectura, la de los hechos.

### IESS, ingresos y fuentes de ingreso

- **Un campo leído de una sola fuente se contradice con las otras y el modelo lo
  toma por una inconsistencia.** El 2026-10-31, revisando casos reales, el negocio
  vio que c-5ee429cc llegó al modelo con «cargo vigente PASANTE», «constituido hace
  56 años» y un salario máximo bajo el ingreso reportado: `trabajoHistoricos` traía
  una pasantía de 2019 con la salida en 1900-01-01 (fecha centinela de «sigue
  empleado») y `sinFechaDeSalida()` la leía como vigente. En c-82cc2afc, un solo
  empleo de 2018 contra 6 empleadores en el mecanizado y los aportes, y 9 préstamos
  del BIESS vigentes con `tieneCreditoIessBiess: false` (se leía sólo la base
  interna). Medido sobre 3.765 personas: el salario más alto bajo un sueldo ya
  reportado en 1.068 de 1.682, el cargo vigente que no era el de ningún empleo actual
  en 1.356 de 1.857 y 308 de 918 con créditos formales sin crédito del IESS/BIESS.
  Regla: estructura-v16 lee las tres fuentes del IESS y las dos de los préstamos, y
  usa el historial sólo para el empleador de un empleo actual (por RUC).

- **El corte del IESS lo deciden 20 clientes, no uno.** Proveedor_Info_1
  actualiza el IESS más o menos cada dos meses y no avisa: el
  2026-09-25 se esperaba que siguiera en 2026-07 y durante la
  reconsulta de la cartera publicó 2026-08 (403 clientes con aporte de
  agosto, 6 con su último aporte en julio). Algunos aportes llegan
  antes: el 2026-09-23 dos de agosto movieron el corte a 2026-08 para
  todos, y cualquier asalariado con su último aporte en julio habría
  quedado "fuera del corte" -- la familia de error del 2026-09-15. Desde
  la 083 el corte es `corte_iess_vigente()`: el mes más reciente con al
  menos 20 clientes distintos consultados en 90 días. Quien trae un mes
  posterior se clasifica con el suyo.
- **Empleo actual e ingresos leen el mismo registro del IESS.** Hasta
  estructura-v4, `laboral.empleosActuales` salía sólo del mecanizado
  (contra hoy) y la clasificación de los aportes (contra el corte): 374
  perfiles tenían aporte vigente y "sin empleo actual". Ahora el empleo
  cae a los aportes cuando el mecanizado no trae nada, y los guardados
  se corrigieron con `scripts/corregir-empleo-actual.mjs`.
- **El historial del IESS tiene meses que Proveedor_Info_1 no publicó para
  nadie**: 2018-02, 2019-09 a 2019-11, 2020-01 a 2020-03, 2020-05,
  2020-06, 2020-08 y 2020-11 (0 de 315 historias los traen). No son
  meses sin trabajo: contarlos cortaba la continuidad de casi todos en
  2019-2020. Y el historial mensual empieza en 2018-2019; para saber
  desde cuándo trabaja alguien, la fuente es la fecha de ingreso que
  declara el IESS (`fecIng`), no el primer mes con aporte. Las dos cosas
  las usa `continuidadLaboral` (fuentes-v5).
- **Aportar por cuenta propia no prueba trabajo; aportar con RUC activo,
  sí.** Un afiliado voluntario o unipersonal puede estar pagando sólo
  para no perder la seguridad social. Para la continuidad laboral
  (fuentes-v6) el aporte propio cuenta en los meses con RUC activo,
  reconstruidos del SRI (inicio, cese más reciente, reinicio más
  reciente, los mismos casos que `estadoActividadEconomica`); el RISE
  cuenta siempre por ser un régimen del SRI. En la muestra, 28 de 137
  personas aportan por su cuenta sin RUC activo en ninguno de esos meses.
- **"Es su propio patrono" es una sola regla: `_shared/patrono.ts`.** El
  RUC del patrono de cada aporte (`tiess.rucEmp`, `rucEmpresa` del
  mecanizado) es la cédula + 001/002/003; el nombre sólo si no hay RUC.
  Desde marco-v17 el negocio lo tenía decidido (propio patrono = cuenta
  propia, nunca empleo), pero la clasificación leía el código de tipo de
  empleador, que para el patrono persona natural es el SECTOR de su
  negocio: 40 personas figuraban dependientes de sí mismas (fuentes-v8). Y
  el dueño se afilia en su propia nómina: contarlo hacía "empleador" a 166
  personas que sólo se pagan a sí mismas. Una regla nueva sobre aportes o
  nómina tiene que pasar por ahí.
- **No se especula sobre el ingreso.** "El ingreso real puede ser mayor"
  se decía de todos y es falso para quien gana el SBU. Un ingreso mayor se
  afirma sólo con un indicio que lo sostenga (`indiciosDeIngresoMayor()`
  en `fuentes-ingreso.ts`: paga una nómina mayor que lo que declara,
  obligado a llevar contabilidad, o, desde fuentes-v9, un impuesto a la
  renta de los dos últimos años que lo declarado al IESS no alcanza a
  generar). Tampoco se muestra "cómo puede fallar"
  un segmento: son generalidades, no hechos de la persona.
- **Los nombres de Fuentes de ingreso los decidió el negocio** (ver
  "Nombres de pantalla" arriba). No inventar otros.
- **"RUC activo" es una sola regla: `_shared/ruc.ts`.** Había dos
  (process.ts miraba el reinicio, fuentes-ingreso.ts no) y 77 personas
  con el RUC reactivado quedaron "informal o sin actividad" mientras el
  perfil las veía activas. Cuenta el cese temporal (solicitud de
  suspensión) y exige un establecimiento abierto. Cualquier lectura
  nueva del RUC tiene que importar esa, no escribir otra.
- **Segmento y perfil laboral responden cosas distintas.** El segmento:
  de qué fuente MEDIBLE depende el ingreso (sólo la dependencia trae
  monto). El perfil laboral (`_shared/perfil-laboral.ts`): ¿trabaja para
  un tercero? ¿tiene actividad propia? El 26% de la cartera es las dos
  cosas. Se calcula desde el perfil guardado, vive en la columna
  `client_profiles.perfil_laboral` (085) y NO está dentro de
  `standard_profile`: al modelo le llega calculado igual que en la
  pantalla, dentro del perfil del modelo (desde marco-v23).
- **ISSFAC e ISSPOL listan también a los familiares** ("Esposa de Militar
  en Servicio Activo"). Militar o policía es sólo el titular
  (`_shared/fuerzas-armadas-policia.ts`). No aportan al IESS: sin leerlos,
  un militar retirado con pensión quedaba "Informal o sin actividad".
- **Parámetros que cambian cada año:** el SBU (`SBU_POR_ANIO`) y la
  fracción básica exenta del impuesto a la renta (`FRACCION_BASICA_RENTA`),
  los dos en `fuentes-ingreso.ts`. Un año que falta en la tabla de renta
  no da indicio; hay que agregarlo cuando el SRI la publique, y después
  correr `scripts/calcular-columnas-del-perfil.mjs`.
- **Una variable de entrenamiento sale de la misma función que la sirve, o se
  mide su paridad antes de usarla** (predictor de ingresos, 2026-10-21 y 22).
  AWS toma la actividad y la fecha de inicio del flujo de ingreso (declaradas
  o escritas por el analista): la sección del CIIU coincidía con el SRI en el
  58% de 1.368 casos y la fecha de inicio en el 19%, y servirlas con el SRI
  habría metido ruido. Otros tres casos del mismo tema: el SRI de Equifax solo
  está en las respuestas JSON (desde diciembre de 2025), no en las XML de 2021
  a 2025; el «patrimonio» de AWS trae la entrada del crédito, que es una
  condición de la operación y no un bien; y la paridad de los datos de la
  persona (edad, sexo, estado civil, provincia y cantón) entre AWS y Proveedor_Info_1
  sigue sin medirse. El caso completo, en `docs/investigacion-predictor-de-ingresos.md`
  (12.23 a 12.25).
- **Una regla «que no se encuentra» puede ser un tipo de dato** (predictor de ingresos,
  2026-11-06). Desde el 2026-10-22 la mora máxima del extracto de AWS no salía de las listas de
  `interconnectResponse` en el 1,3% de las consultas, y se buscaba una fila de más o de menos. Era el
  máximo de los días vencidos comparados como texto: «65» le gana a «259». Como texto coincide en
  3.766 de 3.766; con el máximo de verdad, en 3.717. `max_dias_t` salió de otra tabla, con el máximo
  como texto por sistema y tipo de crédito y como número entre ellos (3.935 de 3.935). El modelo
  aprendió esos valores: `variables-de-ingreso.ts` los reproduce (12.35). Antes de dar una paridad por
  imposible, probar el valor del otro lado como texto, como número y por grupo.
- **La población de entrenamiento tiene que ser la del producto** (predictor de
  ingresos, 2026-10-26). Se dio por hecho que la base de AWS mezclaba crédito de
  vehículos y de consumo (lo sugería una marca del catálogo de respuestas), y se
  calibró el mínimo certificado con ella. El tipo de producto del extracto dice
  que 54.906 de 57.061 independientes son crédito automotriz y 68 son de consumo.
  El negocio decidió el 2026-10-28 que automotriz y consumo son lo mismo (lo
  comparable es el valor financiado: la entrada no se financia) y que no hay
  calibración por producto; la propuesta de rotular el mínimo «sin calibrar para
  consumo» se retiró. Antes de entrenar o calibrar, contar la población por
  producto con el campo que lo dice, no con una marca que lo sugiere, y después
  preguntar al negocio si el producto separa algo que importe.

### Buró, Aval y Función Judicial

- **En Aval, nosotros estamos en la lista de consultas.** Las consultas de
  NOVACREDIT aparecen como cualquier otra entidad: `consultas12m` y
  `entidadesDistintas12m` incluyen nuestro propio tráfico, y una persona que
  miramos cuatro veces parece buscar crédito por todos lados. Se cuentan
  sin la entidad propia (con Equifax, NovaCredit ya no cuenta).
- **El ambiente de prueba de Aval contesta por otra persona.** Medido el
  2026-09-23 con 200 consultas a `api-test`: 73 (37%) volvieron con el
  nombre de alguien que no era la cédula pedida, y 143 con el archivo
  financiero entero en cero. Son A200 legítimos con sus 34 segmentos, así
  que `laConsultaAvalSirve` no los puede distinguir de una consulta buena
  — el filtro mira si Aval contestó, no si contestó de quién. Por eso
  existe `consultas_aval.ambiente` (079): se deriva del host de
  `AVAL_BASE_URL`, no se declara a mano, y defaultea a `prueba` porque un
  olvido que degrada el dato se nota y uno que lo asciende se descubre
  cuando ya se aprobó un crédito. **Una fila con `ambiente = 'prueba'` no
  sirve para calificar a nadie.**
- **Aval mezcla filas de totales con los datos, y cada segmento las marca
  distinto.** `operacionesVigentes*` traen una fila con identidad `"-"` o
  fecha `"TOTAL"`; `deudaVigenteTotal` trae una con
  `sistemaCrediticio: "TOTAL"`. Sumar el segmento entero duplica: eso
  tuvo los cuatro totales de deuda de la estructura al doble en 129 de
  129 personas hasta aval-estructura-v4 (2026-09-24). Antes de sumar un
  segmento de Aval nuevo, buscarle la fila de totales.
- **El buró de Proveedor_Info_1 mezcla roles y esconde el atraso** (estructura-v8,
  2026-09-27).
  - **Roles:** la columna `riesgo` dice si la persona es titular (T),
    garante (G) o codeudora (C). Sumado todo como propio, 319 personas
    cargaban $73,8 M ajenos, y en 125 la peor calificación era de otra
    persona. Lo propio y lo garantizado van separados, como en Aval
    (080).
  - **Atraso:** una operación en atraso puede tener su monto en
    `noDevengaInteres`, que no se leía: 56 personas con $626.743
    figuraban con $0 en mora.
  - **Tramos:** `saldo0_1..mas_36` son proporciones que suman 1,00 sólo en
    filas que traen `mora`. **Con `mora` y `saldomora` en cero son dólares**, y
    ahí está lo vencido. Se creyó que nunca eran montos por haber mirado sólo
    las primeras (16 filas): 99 deudas, USD 164.538, figuraban con $0 vencido
    hasta estructura-v42 (2026-12-29). Cruzadas con Equifax al mismo corte,
    17 de 17 iguales.
  - **La letra con $0 en todo no es un error del proveedor**: Equifax da el
    mismo saldo y tampoco tiene nada vencido ese mes. En consumo la letra
    cuenta un atraso de los meses anteriores (`observaciones-del-negocio.md`, O-4).
  - **"AL":** es una calificación al día.
  - **Días de mora y cuota:** el buró de bancos no trae días por
    operación ni cuota; la calificación es el indicador de días, y la
    cuota conocida es sólo la de cooperativas.
- **Las palabras clave se buscan como palabras completas, no subcadenas.**
  "Daño moral" entraba como crediticia porque MORAL contiene MORA, y
  "abuso de confianza" porque CONFIANZA contiene FIANZA. Al pasar a
  palabras completas hay que agregar los plurales a mano ("FACTURAS",
  "CHEQUES"): una S opcional vuelve a traer "PRENDAS DE VESTIR".
- **En una denuncia, el papel de la persona es lo que decide**
  (`_shared/denuncias.ts`, estructura-v9). La Fiscalía lista a todas las
  partes con su cédula. Hasta v8 el bloqueo por delitos de seguridad
  ciudadana no miraba el papel: 42 de 59 bloqueados eran quienes habían
  denunciado o sufrido una extorsión, testigos, un policía, un abogado.
  Y una denuncia sin la cédula de la persona no es suya: Proveedor_Info_1 asocia
  por nombre, y en una el homónimo era el fallecido. Toda lectura nueva de
  denuncias usa esa regla.
- **Las demandas se leen por categoría** (`_shared/demandas.ts`,
  estructura-v11). El texto de la Función Judicial es libre: 615 variantes
  en 4.602 demandas, con artículos del COIP, tildes rotas ("TR��NSITO") y a
  veces espacios dobles. Toda comparación normaliza las tres cosas antes
  de buscar palabras. Una investigación archivada o un trámite no es una
  demanda: tienen su categoría y no penalizan. Desde estructura-v12 también
  decide quién demanda, pero sólo cuando el tipo no dice el tema ("OTROS",
  "ESPECIAL"): si es un banco, una cooperativa de ahorro y crédito, una
  financiera o una emisora de tarjetas, es cobro. Quien demanda es
  `demanda.ofendido` (texto libre, con los abogados adentro).
- **La lista de delitos de seguridad ciudadana es una sola**
  (`_shared/delitos-seguridad.ts`). Hasta estructura-v10 estaba copiada en
  el perfil y en el bloqueo; agregar una palabra en una sola habría dejado
  al perfil diciendo una cosa y al bloqueo otra.
- **Aval es dos órdenes de magnitud más rápido que Proveedor_Info_1.** Una
  consulta a Aval tarda 890 ms de mediana (p95 1,3 s) contra los 41 s de
  Proveedor_Info_1: es UNA llamada, no 52. Las 200 salieron en 1 minuto a 197 por
  minuto con concurrencia 6, sin un solo reintento. Las cuentas de
  capacidad que se hicieron pensando en Proveedor_Info_1 no aplican acá.

### El modelo

- **El modelo lee SOLO el perfil del modelo** (`_shared/perfil-del-modelo.ts`,
  desde marco-v23). Todos los caminos al LLM (hoy: análisis, lote y
  comparación de razonamiento; hasta el 2026-10-03 también el backtest y el
  informe de retroalimentación) pasan por `armarPerfilDelModelo()` /
  `mensajeParaElModelo()`: ingresos con los nombres de la pantalla, perfil
  laboral, indicios, estabilidad y tamaño del negocio; campos
  deshabilitados en null; sin aportes mes a mes, sin textos del SRI, sin
  renta por año; y desde marco-v25, qué temas se consultaron
  (`disponibilidad`) en lugar de los nombres de las 52 fuentes. Un camino
  nuevo tiene que usar esa misma puerta, y cualquier
  cambio en lo que arma es una versión nueva del marco (con su fila en
  `scoring_rules_versions`).
- **`fuentesIngreso.detalle` no va entero al modelo.** Desde fuentes-v4 trae el
  historial de aportes, la actividad económica y la renta por año, para
  el analista. Al modelo llega sólo un resumen (continuidad, meses con
  aporte, promedio, variación), armado por el perfil del modelo; la
  renta nunca.
- **Sonnet 5.5 desde marco-v28, y el ruido del modelo medido** (2026-10-03).
  En los 14 casos de validación, la configuración de producción corrida dos
  veces dio la misma recomendación 12 de 13 y movió el score 39 puntos en
  promedio: ese es el piso para decir que un cambio cambió algo. Sonnet 5.5
  con marco-v28 quedó dentro del ruido (12 de 13, ±42), a USD 0,067 contra
  0,101 y 22 s contra 55, razonando ~1.400 tokens contra ~4.500. Sonnet 5 se
  cortó en c-2a50c228 dos de cuatro veces, gastando los 10.000 tokens en
  razonar. El único cambio que no fue ruido: c-64955685 (ingreso "Por
  confirmar") pasó de aprobar a revisar con v28 en los dos modelos, y el
  negocio confirmó que revisar es lo correcto. Excel en
  `research/comparacion-marco-v28-2026-10-03/`.
- **El análisis lo escribe Sonnet, sin cascada** (marco-v24). La cascada
  con Haiku se validó por coincidencia de scores, no por el texto, y en
  los casos claros el texto lo escribía Haiku: en inglés, con nombres de
  campos y con los positivos que el marco prohíbe.
- **Lo que encarece el análisis es el razonamiento del modelo**, no el
  marco ni la respuesta. Medido el 2026-09-27:
  - la respuesta visible se mantuvo entre 950 y 1.700 tokens desde
    framework-v0;
  - el razonamiento pasó de ~900 tokens a 5.000 de promedio, y a 9.300
    en un caso, y se factura como salida.
  - **`max_tokens` es también un techo de tiempo.** Supabase corta la
    función a los 150 s y Sonnet escribe ~85-90 tokens por segundo: con
    6.000 el análisis de c-2a50c228 salió sin texto, y con 10.000 se
    cortó el JSON a los 110 s.
  - **La caché del marco no se leyó nunca**: 12 escrituras y 0 lecturas.
    Dura 5 minutos y entre dos análisis pasan 26 de mediana, así que se
    retiró.
  - Para comparar configuraciones: `scripts/comparar-razonamiento.mjs`,
    que arma un Excel.
- **La reutilización del análisis por huella vale sólo dentro de una misma
  consulta** (2026-10-13, E1). Se intentó con c-a1b2684a y no reutilizó, y no
  podía: su análisis anterior era del lote del 07/10, anterior a la 119 y sin
  huella, y el de ese día salió de una consulta nueva a Proveedor_Info_1. La fecha de
  consulta (`perfilDelModelo.consultadoEn`) va en lo que lee el modelo, así que
  una consulta nueva siempre da otra huella aunque los datos sean iguales, y esa
  vez además un tema no contestó. La prueba que vale es volver a analizar sobre
  el MISMO perfil, sin consultar de nuevo: la fila nueva trae
  `reutiliza_analisis_id` y `duracion_llm_ms` nulo.

- **Una coincidencia en una lista no es la persona hasta compararla** (2026-12-24). El proveedor busca en OFAC por parecido y el
  control contaba registros sin mirar el nombre: de 10 personas negadas con score 1, 9 tenían otro apellido que el registro. La regla
  que el negocio había aceptado sin ver los registros (sin cédula, verificar la identidad) le habría sacado el bloqueo de OFAC a la única
  que coincide en nombre y fecha de nacimiento, porque OFAC no informa la cédula de nadie.

## Pantalla

- **Una consulta que falló no es un campo sin datos.**
  - El Explorador por grupo de Monitoreo pedía cada campo por separado, todos a la vez, y cada pedido leía el perfil
    entero de la cartera. Los últimos pasaban los 8 segundos de `authenticated`, y el `catch` los escribía como «Sin
    datos»: Causal la tenían 131 personas, y 48 el detalle PEP. Se vio el 2026-12-30, al recorrer la pantalla mirando
    los estados de cada pedido: en la pantalla no había ningún error.
  - Desde la 172 el grupo se calcula en una lectura (de 0,2 a 0,6 s; 4,4 s en frío) y una falla se dice como falla.
  - Lo mismo escondía otro error: elegir «Situación Laboral e Ingresos» tiraba abajo la pantalla, porque un empleo
    llega de la base como texto JSON. La prueba escribe ahora todos los valores de los 16 grupos.
- **Una pantalla que espera la sesión no es una pantalla sin sesión.**
  - `App.jsx` ignoraba `loading` de `useSession`: mientras Supabase leía la
    sesión guardada, `session` era null y cualquier enlace directo o recarga
    caía en `*` → `/login` → `/`.
  - El expediente, que tiene ruta propia "para compartirse por enlace y
    sobrevivir a una recarga", volvía siempre al inicio. Se vio al revisar con
    la sesión de QA, donde `navigate` a una ruta profunda terminaba siempre en
    la raíz y se había tomado por una rareza del panel de vista previa.
- **Lo que cada componente pide por su cuenta se pide muchas veces.**
  - El perfil de acceso lo pedían el menú, la barra y cada guardia de ruta. Con
    un enlace directo a una pantalla de administración, la guardia devolvía
    `null` hasta que llegaba su pedido: de 4 a 10 s de pantalla en blanco, sin
    un "Cargando".
- **Una cifra, cuatro maneras de escribirla.**
  - "2.812" en la bandeja, "2812" en el Panorama y en Reportes; "37.0 s" y "37,0
    s"; "4.3¢" junto a "$15,36". Había ocho `Intl.NumberFormat` copiados y
    números interpolados sin formato. Ahora todo pasa por `formatos.js`.
- **Una franja de totales tiene que sumar.**
  - La de la bandeja decía 2.812 y sus ocho tarjetas daban 2.789: faltaban 3
    análisis que no se completaron y 20 análisis antiguos sin recomendación.
- **Un porcentaje contra el mayor no es un porcentaje.** Reportes mostraba
  "100% (5.937)" y "45% (2.642)" en la actividad por analista.
- **Una barra tiene que medir lo que dice su título.** "En qué se gastó"
  dibujaba el porcentaje de llamadas (96%) y no de dinero (79%).
- **Un error técnico no es un mensaje.** Treinta y nueve pantallas mostraban
  `error.message` tal cual: *column bandeja_solicitudes.es_sintetico does not
  exist* (la migración 118 todavía no estaba aplicada), *invalid input syntax for
  type uuid: "null"* y un JSON de la API del modelo con su identificador de pedido.
- **«Cliente» no era una palabra de estilo: era un estado.**
  - La revisión encontró 99 «persona» y 71 «cliente» mezclados y propuso tres
    reglas de escritura. El negocio no eligió ninguna: contestó con el ciclo de
    una persona (Persona → Solicitud → Evaluación → Aprobado o Rechazado →
    Cliente) y sus estados. «Cliente» es quien tiene un crédito.
  - Cuando dos palabras se mezclan en una pantalla, preguntar qué cosa distinta
    nombra cada una antes de elegir una (`docs/modelo-de-la-persona.md`).
- **Un reemplazo masivo sobre el código toca lo que no debe.** «Puntaje» a
  «Score» en 31 archivos habría cambiado `puntaje` y `fuente_puntaje`, las
  columnas de la plantilla que llenan las instituciones. `renombrar-textos.mjs`
  usa las posiciones que da el analizador de JSX y reemplaza sólo dentro de los
  textos de pantalla; no concuerda género ni número, y eso se lee y se edita.
- **Una pantalla que junta ocho consultas se cae con la más lenta.**
  - Laboratorio › Inicio pedía todo a la vez y, si una se pasaba del límite de la
    base, mostraba un solo mensaje de error: no abrió el 10 ni el 12 de octubre.
  - La culpable era `lab_centro_de_datos`: unos 6 s sola con 60 días (6,4 s medidos), contra
    menos de 1 s de cada una de las otras siete. Se midió una por una desde la
    página antes de tocar nada.
  - Lo liviano decide si se dibuja; lo pesado llega después y cada tarjeta dice
    qué le falta. Sin el dato no se escribe «Ninguno» ni «0»: se dice que no se
    pudo mirar.
- **Las pantallas que documentan se desfasan en silencio.**
  - Reglas de clasificación documentaba fuentes-v9 con el código en v10 (se
    avisaba a sí misma, pero nadie la había reescrito).
  - Corridas masivas advertía de un backtest que ya no existe.
  - Fallas e incidentes llevaba la bitácora de lo que faltaba construir: "Listo"
    y "Nada de esto está construido todavía" en la misma tarjeta.
- **Un archivo de 1,7 MB para entrar al login.** Todo viajaba junto (Laboratorio,
  estadística, lectura de Excel). Con una pantalla por archivo el principal quedó
  en 476 KB (139 KB comprimidos).
  - El tamaño se mide con el `.env` de la aplicación. Sin `VITE_SUPABASE_URL` y
    `VITE_SUPABASE_ANON_KEY`, `supabaseClient.js` exporta `null` y el compilador
    deja afuera el cliente de Supabase (~200 KB): el mismo código sale en 273 KB.
  - El control `pantalla` de la integración continua compila así, sin las
    variables: sirve para ver que compila, no para medir lo que se publica.
- **El menú y los títulos eran dos listas.** Todo el Laboratorio decía "CrediScope"
  arriba y quedaba una entrada para Retroalimentación. Ahora los dos salen de
  `navegacion.js`.
- **Vite sirvió un módulo viejo.** Tras varias ediciones seguidas del mismo archivo,
  el servidor de desarrollo entregó una transformación anterior (`Link is not
  defined` con el import presente). `touch` del archivo y recargar; el build
  compilaba bien.

- **Las pantallas se escribían para alguien que no conoce de crédito**
  (negocio, 2026-10-20): el Simulador decía «Cuánto pagaría por mes un
  crédito de consumo, con el seguro de desgravamen incluido», y unas 30 de 53
  páginas llevaban una frase así bajo el título. `revisar-textos.mjs` corta
  desde entonces con un párrafo explicativo bajo un `<h2>`
  (`subtitulo-de-pagina`).

## Guiones

- **La revisión del análisis juzgaba con un pedido que el modelo ya no recibe** (2026-12-21). Desde el
  2026-11-09 el análisis lee la última consulta de Equifax, vigente o no, pero `armar-carpetas.mjs`
  seguía pidiendo la vigente. Con los 15 casos de la corrida del 2026-11-09, el pedido «de hoy» salía con
  Equifax en 0; con la función de producción (`buroDeLaPersonaParaElAnalisis()`), en 15. Además buscaba
  `buroEquifax` en la raíz del mensaje y no en `perfilDelModelo`. Cuando cambia qué lee el análisis, se
  buscan también los guiones que arman el pedido sin enviarlo.
- **Un grupo que pasa a la capa de hechos deja a los detectores leyendo un null** (2026-11-27).
  Desde estructura-v31, con una fuente sin contestar, `fuentesIngreso.fuentes` se guarda en null y lo que
  dijeron las demás va en `camposSinDato`. El modelo y la capacidad lo leen con `conLosValoresDeAntes()`,
  pero `revisar-datos.mjs` leía el null. La capa de ingresos cortaba entera con «cannot extract elements
  from a scalar», con 694 perfiles así, y `cargo-vigente-sin-aporte-vigente` «volvió» con 7 personas cuyos
  empleos vigentes estaban en la marca. El error se vio recién después de un recálculo, porque nadie había
  corrido la revisión desde la v31. Desde entonces, `BASE` arma `sp` con los valores de antes, con los
  grupos importados de `campos-sin-dato.ts`.
- **pandas no relee exacto el decimal que escribió JavaScript** (predictor de ingresos, 2026-11-06).
  La matriz del nivel 2 armada en Node desde el crudo coincidía con el extracto dentro de la tolerancia, pero
  sus cuantiles diferían hasta 0,06 en logaritmo en el nivel 1, que no usa Equifax: `read_csv` dejó la
  antigüedad del SRI y los cocientes a un bit de distancia en 634 y 722 de 3.935 consultas, y un bit
  alcanza para cambiar de rama en un árbol. Con `float_precision="round_trip"` la diferencia es 0. Un
  archivo que pasa números entre Node y Python se lee con «round_trip» y se compara con igualdad exacta.
- **Una versión nueva de la CLI parecía una base caída** (2026-11-04). `npx --yes supabase@latest`
  pasó a la 3.0.0, que no corre `db query` contra una base alojada sin confirmar. El corredor tomó la
  negativa por un error de la base, y el control de seguridad marcó tres fallas que no existían: con
  la confirmación dio 81 de 81. `@latest` trae una versión nueva sin aviso, y seis guiones armaban el
  comando cada uno a su manera. Desde el PR 128, un solo lugar lo arma (`_comun/consulta-sql.mjs`).
- **Renombrar lo guardado no renombra el crudo** (2026-10-31). El cambio de nombre
  del proveedor reescribió las claves de los perfiles, pero el respaldo sigue con la
  clave anterior de una fuente de pensión alimenticia. El seco de estructura-v17 frenó
  los 3.765 perfiles, y `--forzar` le habría borrado esa pensión a quien la tiene. El
  freno de `recalcular-grupos.mjs` hizo su trabajo. `leerCrudo()` traduce la clave al
  leer, conservando su posición, y el crudo no se toca.
- **Un guion que consulta a nombre del usuario pasa su `actorId`, y
  `audit_log` no se corrige después.** La cuenta del usuario en CrediScope
  usa un correo distinto del de Claude, así que buscarla por el de Claude no
  la encuentra. Corregir `requested_by` o `audit_log` a posteriori es
  alterar la auditoría (el disparador lo impide, con razón).
  `analyze-client` no acepta la clave de servicio: exige un usuario con rol.
- **Recalcular desde el crudo: `scripts/recalcular-fuentes-ingreso.mjs`.**
  Sólo el último perfil y sólo si el crudo es de ese perfil (perfilId).
  Arma con el reloj en la fecha de captura (process.ts mide contra hoy) y
  compara con las claves ordenadas (jsonb las reordena): sin esas dos
  cosas, 1.429 perfiles idénticos parecían distintos.
- **`reprocess-sample.mjs` quedó atrás de `process.ts`** (sigue en la
  forma vieja de `empleoActual`). `process.ts` corre directo bajo Node:
  para validar un cambio del perfil, comparar la versión vieja contra la
  nueva de `process.ts` sobre `research/proveedor-info-1-raw/` con el perfil
  entero, no contra el espejo.
- **Para recalcular grupos enteros desde el crudo:**
  `scripts/recalcular-grupos.mjs --grupos=a,b`. Tiene las mismas
  protecciones que el de fuentes de ingreso. Si cambian a la vez la
  estructura y fuentes de ingreso, cada script ve al otro como "el crudo no
  reproduce el perfil": primero `recalcular-grupos.mjs ... --ignorar=fuentesIngreso`
  (con `--bloqueo` si cambió el control de bloqueo) y después
  `recalcular-fuentes-ingreso.mjs`.
- **Las columnas copiadas del perfil se escriben en un solo lugar:**
  `columnasDelPerfil()` (`_shared/columnas-del-perfil.ts`) arma
  `fuente_segmento`, `fuente_estado`, `fuente_version`, `fuente_corte`,
  `fuente_piso_ingreso`, `perfil_laboral` e `indicios_ingreso`, que existen
  para que la base cuente y filtre (Panorama, Bandeja, lista de clientes).
  Todo lo que escribe `standard_profile` las escribe con esa función. Hasta
  el 2026-09-28 `recalcular-fuentes-ingreso.mjs` reescribía el perfil sin
  tocarlas, y el Panorama contó a 65 personas en el segmento anterior (12
  militares y policías retirados como "informal o sin actividad") mientras
  la ficha mostraba el nuevo. Si cambia la regla de una columna sin cambiar
  el perfil (un indicio, la tabla de renta, el perfil laboral), correr
  `scripts/calcular-columnas-del-perfil.mjs` (con `--seco` primero).
- **El evento "exit" de Node no espera nada asíncrono.** Para cerrar la
  constancia de un guion al salir, el aviso a la base sale por un proceso
  hijo sincrónico, con la clave pasada por el entorno y no en la línea de
  comandos.
- **Al cruzar dos consultas a Postgres en memoria, la misma clave puede salir como
  número en una y como texto en la otra.** `node-pg` devuelve `integer` como número y
  `numeric` o `bigint` como texto. El 2026-10-20, en la extracción del predictor de
  Equifax, un `Map` por `id_persona_requerimiento` no calzó nunca: las seis columnas del
  IESS salieron 100% vacías en 389.012 filas y ningún error lo avisó. Se vio al revisar la
  cobertura por columna antes de entregar. Unificar las claves con `String()` y medir el
  porcentaje de vacíos de cada columna antes de dar un archivo por bueno.
- **Un resumen por año esconde los cambios de comportamiento.** El 2026-10-20 se escribió
  «el máximo del predictor de Equifax es 20.000 en todos los años» y se concluyó que no había
  cambiado el techo; la otra sesión midió por fecha y encontró cinco regímenes en 2026 (el tope
  bajó a 10.000 del 2 de marzo al 12 de abril). Antes de afirmar que algo no cambió, partir por
  fecha de consulta y mirar la distribución y los valores repetidos, no solo el máximo.
- **Un valor con nombre parecido en otra tabla no es el mismo dato.** En la base de AWS hay
  dos «predictores de ingreso» (`resultado_segmentacion.income_predicator`, que es el
  `IncomePredictor` crudo de Equifax, e `indicador_covid.income_predictor`, un estimador por
  escenarios que solo coincide en el 76%). Se confirmó cuál es cuál comparando con la
  respuesta cruda en 10.000 consultas. Ver `docs/base-aws-originacion.md`.
- **PowerShell 5.1 lee UTF-8 sin BOM como ANSI** (2026-10-30). Para probar que
  las pruebas detectaban una regla rota, un guion leyó un archivo con
  `Get-Content -Raw`, lo cambió y lo volvió a escribir: 25 líneas quedaron con los
  acentos rotos, y `git status` fue lo único que lo mostró. Se restauró con git.
  El mismo día, un heredoc de 190 líneas con comillas y acentos no llegó a correr
  en Git Bash. Un archivo se cambia con las herramientas de edición, o con un
  guion que abra el archivo con `encoding="utf-8"` y `newline=""`.
- **Una descarga de horas se cae si la computadora se suspende** (2026-11-24). La descarga del
  crudo de Equifax desde AWS se detuvo cerca de la medianoche en el lote 73: la computadora se
  suspendió en la pausa entre lotes y, al despertar tres horas después, la conexión estaba muerta.
  `pg` lo avisa con un evento `error` del cliente; sin quien lo escuche, Node cierra el proceso. El
  pedido de la app para mantener despierta la computadora se suelta a los 5 minutos de sesión quieta
  y no cubre una tarea de fondo. El guion ahora escucha el evento, se reconecta y le pide a Windows
  `SetThreadExecutionState` mientras corre (en PowerShell 5.1 el parámetro va como `int`: `0x80000001`
  no entra en `uint`).

- **El primer paso del recorrido de la salida no es la salida anterior** (2026-12-26). Para contar quién subía por una cuota estimada se comparó la
  salida final con `recorrido[0]`: dio 675 personas que subían de Negar o Revisar, y son 114. En las otras 561, otra regla ya las había llevado a
  Aprobado con Requisitos antes de ese paso (el ingreso sin verificar). Lo mostró el cambio construido: se esperaban 117 y no daba. Para medir una
  regla se compara con el paso inmediatamente anterior o, mejor, con la misma persona calculada sin esa regla.
- **Una guarda que busca lo malo conocido no ve lo malo nuevo** (2026-12-25). La revisión del análisis cortaba si la fase a ciegas traía
  una de 9 claves, ninguna de marco-v37. Ese marco sumó al mensaje la salida, el riesgo y la capacidad de las reglas con otros nombres, y
  la guarda daba verde con la respuesta a la vista. Ahora también corta con un bloque que nadie clasificó, y corre en cada PR contra el
  mensaje que arma el código.

## Equifax

- **La cuota de un crédito en Equifax es una anualidad calculada al 9,0%, y la fuente de préstamos trae el saldo de un solo corte**
  (2026-11-27, estructura-v33). El negocio decidió que la verdad de la cuota es la que informa Equifax. Medido sobre las 2.394
  cuotas de créditos del BIESS en los crudos de AWS: la tasa implícita de `reporteCrediticio.cuota_mensual` tiene mediana 9,02% y el
  94% queda a menos de un punto de 9,0% (el bloque `interconnect`, 10,45%); reproducida con el saldo y el vencimiento de Equifax da
  ±10% en el 99%. Con el saldo de Proveedor_Info_1 y su fecha de fin, la misma fórmula daba 77%: el `fechaCorte` de la fuente de
  préstamos es el mismo (2026-02-01) en las 384 operaciones de la cartera, su saldo coincide con el de Equifax del fin de febrero
  (interpolado en 105 créditos: siete meses antes de los perfiles de octubre en todos), y la anualidad de un saldo de siete meses
  atrás con el plazo de hoy sobreestima. Llevar el saldo a hoy con el plan del contrato lo sube a 97% (112 pares, mediana 0,999). La
  tasa del contrato casi no pesa (6,99%, 8,69% o la declarada: 97% las tres) y el 1,064 del seguro sobra: la cuota estimada de la base
  interna (que lo lleva) sólo sirve donde el saldo es una foto vieja y sin fecha. Antes se estimaba con el 2,99% del Credicasa
  (23% por debajo de la real) y, con el fin cerca, la anualidad del saldo entero (en 13 operaciones la cuota sumaba 7,6 veces la de la regla nueva).
- **La cuota de un quirografario del BIESS en Equifax es una anualidad al 11,0% con meses de calendario y un corte de dos meses atrás, y la fecha de corte de su
  fuente está un año corrida** (2026-11-28). Sobre 22.585 cuotas de créditos al día del BIESS que no son de vivienda (todos «Consumo» en Equifax) la tasa implícita
  tiene mediana 10,99% (la del hipotecario es 9,0%); con el saldo y el vencimiento de Equifax se reproduce a ±1% en el 99% a 100% con 7 meses o más. Con los datos de
  Proveedor_Info_1 la primera medida salió mal por tres causas, las tres descubiertas con los pares: (1) el `fechaCorte` de la fuente de préstamos del quirografario dice
  2025-02-01 en las 1.621 operaciones y se leyó como «el saldo tiene 21 meses»; al interpolar el saldo en la serie de Equifax de 499 créditos salió el cierre de febrero de
  2026 (483), igual que el del hipotecario: la fecha está un año atrás. Con la fecha tal cual, la regla sub-estimaba un 30%. (2) El fin de Proveedor_Info_1 (la concesión
  más el plazo) cae en el día de la concesión y el vencimiento de Equifax, a fin de mes: en días redondeados 91% a ±10%, en meses de calendario 99%. (3) Equifax informa con
  un corte de uno o dos meses antes de la consulta (dos en el 71% de 8.327 consultas de AWS; uno desde el día 22 en 65% a 75%): sin ese rezago, 90%; con él, 99% de los 379
  créditos que Equifax sigue listando (la tasa del plan en 11%, igual que la de Equifax). Lo que la foto de febrero no ve: 52 de 431 con el fin posterior se pagaron antes de
  tiempo y Equifax ya no los lista (el 12%): con ellos y con los 39 vencidos (que cuentan la cuota del contrato, decisión del negocio del 2026-11-29, igual que el hipotecario),
  «exactos» el 80%; el negocio decidió medir sobre los que Equifax sigue listando. En la cartera el código de hoy contaba el saldo de febrero con el plazo de hoy (la cuota total de
  los quirografarios queda en 0,62 de la de antes). **El mismo cambio a meses de calendario y al corte de dos meses atrás en el hipotecario no subió su cobertura** (97% y 98%, igual
  que con días redondeados): con 200 meses o más por delante un mes de diferencia mueve la cuota menos de 1%; el cuidado de los meses sólo importa con pocos por delante.
- **Una respuesta «completed» de Equifax puede no traer reporte de crédito** (2026-10-30). Al pasar
  por nuestro código 20.560 respuestas de AWS, 585 de otro tipo de consulta (`id_tipo_consulta` 2,
  con `personalInformation` y `VariablesOfertaTotal`) daban «alcanza», sin deudas y sin un aviso:
  la estructura existía, sin ningún sistema medido, y `datosDeCapacidad()` la leía como «no debe».
  Ninguna de las 97 consultas de CrediScope es así, y las 19.826 con reporte traen los tres sistemas.
  Lo cierra `elBuroTraeDetalle()`: la capacidad sigue con Proveedor_Info_1 y Plus falla con
  `buro_no_disponible`.
- **Equifax cobra cada consulta y no tiene tope: la protección es
  nuestra** (2026-10-12). El conector se diseñó desde ahí y no del patrón
  de Aval, que es gratis en prueba: un timeout no se repite (pudo
  cobrarse), se reutiliza lo ya pagado hasta el 17 del mes, el tope
  diario cuenta también las fallas que pudieron cobrarse, el guion
  simula por defecto y la respuesta cobrada se escribe a disco antes de
  interpretarla. Con Aval, el guion local tuvo su propia copia del
  recorrido; acá el recorrido es uno solo (`equifax-persistencia.ts`).
  Para saber si Equifax deja pasar a las Edge Functions sin gastar una
  consulta existe `probarConexion()`, que sólo pide un token: con Aval el
  bloqueo de la IP se descubrió consultando personas.
- **Equifax entrega la misma deuda dos veces y no cuadra** (2026-10-12, 22
  respuestas reales). El detalle de bancos de `reporteCrediticio` coincide con
  su propio resumen en 22 de 22 personas, pero con el bloque
  `interconnectResponse` sólo en 9 de 22; el detalle comercial coincide con su
  resumen en 16 de 22 y el de `interconnectResponse` en 20 de 22; el «riesgo
  directo» de Equifax no coincide con ninguna suma (0 de 22). Quien suma los dos
  bloques duplica deuda, como la fila fantasma de Aval. Por eso la deuda sale de
  un solo bloque, el resumen por sistema es el total de referencia y cada
  persona queda marcada si no concilia. `scripts/conciliar-equifax.mjs` lo
  repite sin volver a consultar. El rol, además, viene como `TITULAR` y
  `Titular`, y 15 de 22 personas tienen operaciones donde no son titulares.
- **Equifax: lo que las 22 respuestas desmintieron antes de escribir una línea**
  (2026-10-13, al descomponer el crudo en tablas, 126).
  - **El resumen de Equifax cuenta también al codeudor y al garante.** El
    detalle de bancos lo reproducía sumando todos los roles (22/22) y no
    sumando sólo al titular. Lo mismo los impagos, las morosidades y la cuota
    estimada. Atribuirle a la persona lo que dice el resumen habría sido
    atribuirle deuda ajena: es la mezcla que inflaba la deuda con Aval.
  - **La lista de «garantías personales» era la misma deuda que las
    operaciones de rol codeudor** (22/22, cantidad y monto). Una tabla propia
    habría invitado a sumarla. Y en Ecuador «garantía» es el colateral (un
    auto, una casa, un pagaré): el negocio pidió el 2026-10-13 que la tabla se
    llamara `equifax_codeudor_garante`.
  - **Una operación no se puede seguir de un mes al siguiente.** Se armó una
    «huella» (institución, apertura, vencimiento y cupo) para contar
    operaciones que tuvieron mora; salían de 20 a 295 operaciones distintas por
    persona en la historia contra 8 a 38 operaciones vigentes. El cupo cambia entre meses en 191 grupos y 788 pares de
    filas de un mismo mes comparten institución y apertura. Se quitó la huella
    y se cuenta por mes. Lo midió una pasada de conteos antes de commitear.
  - **Los nombres de campo de un tercero prometen lo que no cumplen.**
    `score_min` y `score_max` no son el rango del score sino la banda de la
    persona (de 1 a 973 y de 414 a 999 según la persona). `porcentaje_uso_tarjeta`
    es el saldo promedio de 6 meses sobre el cupo (136/136), no el saldo de
    hoy, y llega a 7.192. El nombre propuesto («score mínimo») también
    prometía de más. Se mide antes de nombrar; lo dudoso va al pedido de
    diccionario (`docs/equifax-pedido-de-diccionario.md`).
  - **Los tramos de mora salen de los días**: con cortes en 30, 60, 90, 180,
    270, 360, 720 y 1.080 días se reproducen los tramos de Equifax en bancos
    (20/22), y son del titular, que los de Equifax no separan.
  - **El corredor desplegó 7 de 7 y no pudo anotarlo** (2026-10-13): el rol
    temporal que el CLI crea para conectarse falló una vez (`password
    authentication failed for user "cli_login_postgres"`, 28P01), justo en el
    `insert` a `despliegues`. Las funciones quedaron selladas y confirmadas; el
    registro se escribió a mano con el mismo `insert` que arma el corredor. Antes
    de repetir un despliegue por esto, mirar `despliegues`.
  - **Una columna copiada en silencio.** `jsonb_populate_recordset` ignora las
    claves que no son columnas: un error de tipeo dejaría el dato en null sin
    avisar. Las filas se arman con una función que corta ante una clave
    desconocida, la lista de columnas es única (de ahí salen los tipos y la
    comprobación contra la base) y el guion de carga la verifica antes de
    escribir.
  - **El reporte completo de Equifax se caía en producción con los cuatro
    controles en verde** (2026-10-16 al 17). Para esquivar un falso positivo de
    gitleaks se renombró la variable `s` a `scores`, y una referencia quedó suelta
    (`datos={s}`): «s is not defined» al abrir el reporte completo o al
    descargar el PDF. Ni `oxlint` sin configuración ni `vite build` miran
    variables sin definir. Desde ese día `.oxlintrc.json` activa `no-undef` en
    `src/` con las globales del navegador (el resto del lint queda igual: los
    mismos 7 avisos). Lo encontró la prueba del PDF en el navegador, no un
    control: una pantalla se prueba abriendo cada parte, también lo plegado.
  - **Una ayuda emergente dentro de una tarjeta no se veía en teléfonos ni
    tabletas** (2026-10-17). Debajo de 860 px las tarjetas tienen
    `overflow-x: auto` (para que nada desborde la página), y eso recorta lo
    que sale de ellas: medido a 768 en la pestaña Equifax, ninguna de las 11
    ayudas se leía al abrirla. `InfoTooltip` dibuja la burbuja en el body, con
    posición fija, dentro de la pantalla; a 375, 768 y 1280 se leen las 24 de
    la pestaña con el reporte abierto. Se prueba abriéndola, no mirando que el
    ícono esté.
  - **La lista de «garantías personales» trae codeudores y garantes, y sólo
    los codeudores son la misma deuda que el detalle** (2026-10-17). Comparada
    entera contra el rol codeudor coincidía en 60 de 62: las 2 que no son las
    únicas con tipo `GARANTE` en la lista. Por tipo, codeudor 62 de 62; los
    garantes no coinciden en ninguna de las 6 personas que tienen alguno.
  - **Adelantar el reloj de la página cierra la sesión en todos lados**
    (2026-10-17). Para ver el botón de una consulta vencida sin esperar al 18,
    se reemplazó `Date` en el navegador de QA por uno dos días adelante: la
    caducidad de la sesión (12 horas, `caducidadSesion.js`) la dio por vencida y
    llamó a `signOut()`, que en Supabase cierra por defecto todas las sesiones
    de la cuenta. Para probar un estado que depende de la fecha: datos que ya
    estén en ese estado o una prueba en Node, no el reloj de la página.
  - **Una columna con el mismo nombre no es el mismo campo de la respuesta** (2026-10-22). Las
    cuotas, saldos y conteos por tipo del extracto de AWS (`equifax_deuda_por_tipo`) salieron de
    las listas `DetalleDeudaActualReportada*` de `interconnectResponse`, no de
    `reporteCrediticio.detalle_deuda_actual_*`; la especificación del predictor suponía lo
    segundo y sólo la prueba de paridad sobre las 5.001 respuestas crudas lo mostró: con las
    operaciones de `reporteCrediticio` coinciden entre el 49% y el 100% de las consultas según la
    variable. Antes de servir un modelo, armar sus variables con el código del producto sobre la
    respuesta cruda y compararlas con las del entrenamiento (`scripts/probar-paridad-variables-de-ingreso.mjs`).
  - **Una fecha dd/mm/yyyy leída como mes/día, o convertida con `try_cast`, no avisa**
    (2026-10-22). La investigación del predictor (12.22) dio por hecho que había créditos con
    concesión «posterior a la consulta» (mínimo de −8,7 meses): era una fecha leída al revés. Con
    el formato correcto hay 0 de 4.499, y en el entrenamiento la regla del crédito posterior nunca
    corrió porque `try_cast` de DuckDB dio nulas las 116.673 fechas. Una regla que filtra por
    fecha se comprueba contando cuántas filas toca; si toca cero, o todas, la fecha está mal leída.
- **El plan Free de Supabase tiene un techo de 500 MB y la base queda en solo lectura al
  pasarlo** (2026-10-31). Migrar de una vez las consultas de AWS (15.700 crudos de ~20 KB y 4,7
  millones de filas de tablas derivadas) llevó la base a 1.629 MB: sin espacio en disco, sin
  escrituras y con el CLI sin poder entrar (crea su rol con un GRANT, que es una escritura). Se
  recuperó desde el SQL Editor con `set transaction read write;` como primera sentencia (el
  `set default_transaction_read_only` no afecta a la transacción ya abierta), vaciando las tablas
  derivadas, borrando las filas migradas y compactando con `CLUSTER` (el editor no deja `VACUUM
  FULL`). Reglas: medir el espacio libre y migrar una muestra de 500 antes del total; las tablas
  derivadas (`equifax_*`) se derivan al evaluar a la persona, no se migran; un `TRUNCATE` sin
  `CASCADE` es la protección (`solicitudes` referencia a `consultas_equifax`); las personas
  creadas por error no se pueden borrar porque `audit_log` es inmutable y las referencia.

- **Un mes con atraso no es un atraso nuevo: la misma deuda se informa todos los meses, y un castigo llega con USD 0** (2026-12-28, 7.12 de
  `estandar-de-la-institucion.md`). Una regla que contaba meses de atraso mandaba a Negar a 22 personas; en 15 eran una o dos deudas chicas o viejas con una
  telefónica, un comercio o una recaudadora, en un caso de USD 1. La medición contó meses, días y salidas, y no quién informaba ni cuánto: se fusionó así
  y se retiró antes de desplegarla. Además, al castigar una deuda el monto pasa de `vencido_usd` a `cartera_castigada_usd`, que el resumen mensual
  (`mesesConMoraPorSistema`) no lleva, y una deuda de banco vendida a una empresa de cobranza aparece como «comercial».

## Laboratorio

- **Dos consultas de la misma persona difieren aunque no le haya pasado
  nada** (2026-09-25 contra 2026-10-03, 707 personas reales). El buró pasó
  del corte de julio al de agosto (104 "créditos nuevos" en 300 personas);
  cuatro cooperativas aparecieron de golpe para personas que antes no
  tenían nada con ellas (empezaron a reportar); un banco sumó 45 personas en
  un mes; el SRI agregó ceses de RUC con fecha de 2010 a 2024; y el IESS
  completó agosto después de la primera consulta (81 empleadores que
  "aparecían"). Todo lo que compare dos fotos tiene que separar esto de lo
  que pasó de verdad: `_shared/eventos-entre-consultas.ts` lo hace, y el
  procesamiento marca las entidades que empiezan a reportar mirando la carga
  entera.
- **Reconsultar la cartera entera tarda más que una tarea en segundo
  plano** (2026-10-03). 2.567 personas con concurrencia 20 son ~2 h 10 min
  (~19 por minuto) y el tope de una tarea en segundo plano es 2 h: se cortó
  con 2.353 hechas. `consultar-lote.mjs` retoma donde quedó; las que estaban
  en vuelo al corte se consultan dos veces (20 perfiles de más, sin daño).
- **Una simulación puede fabricar su propio problema** (2026-10-03). La
  primera corrida del ciclo simulado eligió al azar la entidad de cada
  crédito inventado: juntó créditos en entidades que nadie tenía (una, un
  banco en liquidación) y el procesamiento, con razón, las descontó como
  entidades que empezaban a reportar (288 créditos plantados perdidos).
  Antes de culpar al cálculo, mirar si lo plantado es realista; la carga
  quedó anulada, no borrada.
- **Que la segunda prueba no salga significativa no quiere decir que el
  efecto desaparezca** (2026-10-04). El explorador del crudo pregunta si el
  modelo ya tenía un campo comparando dentro de cada recomendación. Con una
  segunda corrección por comparaciones múltiples sobre 853 condiciones, la
  licencia vencida plantada (razón de momios 1,80 cruda y 1,68 dentro de
  cada recomendación: casi intacta) salía como "el modelo la tenía", y lo
  mismo todo menos la calificación E. Lo que decide es cuánto del efecto
  sobrevive (la mitad o más: el modelo no lo tenía), no si una segunda prueba
  alcanza con los casos que hay.
- **Unos tramos por posición parten los empates y fabrican señal**
  (2026-10-04). `lab_calcular_variables` cortaba los cuartiles con `ntile`,
  que reparte las filas por posición: las 1.384 personas con 24 meses de
  aporte (el mismo valor) quedaban en tres tramos "24" según el orden en
  que salían las filas. Con las 296 operaciones del ciclo esos tres tramos
  daban 11,7%, 1,7% y 1,7% de malos y el IV de la variable subía a 0,459
  sin ninguna señal real. Se vio al comparar el IV del navegador con el de
  la base. Un valor nunca va en dos tramos (106), y la base y el navegador
  usan la misma regla: el IV tiene que coincidir, y un guion lo controla.
- **Una curva de supervivencia sin las fechas de una parte de los eventos
  miente** (2026-10-04). En las solicitudes del ciclo, 191 de 211 malos no
  tienen fecha del impago (el buró no la da). Sacarlos y dejar a todos los
  buenos daba una caída acumulada de 0,9% en vez de ~8%. Con más del 10%
  de los malos sin fecha, la pantalla de cosechas no dibuja y dice por qué.
- **Comparar dos consultas sin mirar si la fuente contestó inventa eventos**
  (2026-10-06, revisión del Laboratorio). El detector de eventos comparaba
  t0 con t1 sin leer el estado de cada fuente. En el primer ciclo simulado,
  147 personas tenían el retail en error o faltante en t0 y de ellas salieron
  44 de los 239 "créditos nuevos en retail" (30 por cada 100, contra 8 en el
  resto): eran deudas que ya tenían. Con el IESS caído en t1, todo el que
  aportaba "perdía el trabajo" (y pasaba a ser el motivo principal del
  impago, por ser la primera causa con fecha); con el SRI caído, todo RUC
  activo "cerraba". En septiembre el IESS falló en ~9% de las consultas. Y
  la calificación de la simulación lo escondía: el artefacto aparecía igual
  al comparar t0 con la reconsulta real, y se contaba como "cambio real de
  la semana". Desde entonces una fuente cuenta sólo si contestó en las dos
  consultas, y `scripts/probar-detector.mjs` lo prueba con fuentes caídas.
- **Cruzar una configuración con miles de perfiles en JSON se corta por
  tiempo** (2026-10-04). La cobertura de la estructura cruzaba los 180
  campos con 2.567 perfiles y abría el perfil entero 460 mil veces: la base
  cortó la consulta. Recorrer cada perfil una vez (`jsonb_each`) y juntar
  después tarda segundos.
- **El nombre de un campo es parte de lo que escribe el modelo** (2026-10-31,
  c-79e1ac23). Con 41 de 52 fuentes caídas, el análisis decía «no se consultaron»
  y «no se aprueba por lo que nadie miró»: las dos frases salían de la lista
  `temasNoConsultados` y del marco. Se intentó y falló, y el analista leía que
  nadie había pedido el dato. El contrato de la API conserva el nombre; en el
  mensaje al modelo la lista pasa a `temasSinRespuesta`.
- **Un cero de monto no desmiente una calificación** (2026-10-31, c-82cc2afc). El
  marco no definía A2 y el modelo escribía «A1 a A2, sin atraso»: en el buró, 2 de
  425 operaciones A2 y 0 de 222 A3 traen monto vencido (A1, 0 de 11.097). Son 365
  personas con A2 o A3 de peor calificación, de 3.530.

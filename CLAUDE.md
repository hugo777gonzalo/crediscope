# CrediScope

Calificación crediticia para Ecuador. Una persona se consulta contra
Proveedor_Info_1, se arma un Perfil de la Persona estandarizado, se clasifica su
fuente de ingreso, y un modelo guiado por un marco interpretativo en
lenguaje natural produce un score de 1 a 999 y una recomendación. Sobre eso
están la solicitud de crédito (simulador, capacidad de pago y evaluación
Básico, Pro o Plus) y la API para las instituciones.

Frontend Vite + React 19 en JavaScript (sin TypeScript, sin Tailwind).
Backend: Supabase — Postgres con RLS, Auth y Edge Functions en Deno.

Este archivo se lee en cada vuelta de cada sesión: tiene sólo lo que vale en
todo el repositorio, en una o dos líneas por regla.
- **El detalle vive al lado de su código** y se carga solo al trabajar ahí:
  `supabase/CLAUDE.md`, `src/CLAUDE.md` y `scripts/CLAUDE.md`.
- **El caso, la fecha y los números** de cada regla, en `docs/lecciones.md`.
- **El estado vigente** (última migración, sello de las funciones,
  versiones) y lo abierto, en `docs/pendientes.md`. Un número que cambia con
  cada PR no va acá.
- Si algo de acá resulta falso, corregirlo acá mismo.

## Cómo se escribe

**Todo en castellano**: variables, comentarios, errores, textos de pantalla,
migraciones y commits. Sin anglicismos salvo `score` y `colateral`. Adaptado
a Ecuador: cédula, IESS, SRI, RUC, voseo.

- **En ingresos no se dice "piso"**: "ingreso reportado al IESS" y, cuando
  es el SBU del año o está a ±5%, **"Ingreso Mínimo SBU"** (regla:
  `esIngresoMinimoSbu()` de `fuentes-ingreso.ts`). Los nombres internos que
  dicen piso (`pisoIngresoMensualReportado`, `fuente_piso_ingreso`) se quedan. Quien trabaja para un tercero es **"dependiente"**,
  no "asalariado".
- La IFI es **la institución**: «cliente» es quien tiene un crédito.
  **Persona**, no «cliente»; **Score**, no «puntaje»; **Monitoreo**, no
  Reportes (`docs/modelo-de-la-persona.md`). Los nombres de código que dicen
  cliente (`clientes/`, `migrar-clientes.mjs`) se quedan.
- **Los nombres de pantalla los decide el negocio** y viven en
  `.claude/skills/revision-ux/terminologia.md`, con el anterior y el porqué.
- **Los comentarios explican el porqué, no el qué**: ante una decisión
  contraintuitiva, el caso real, el número medido o el error que la motivó.
- **Lo que ve el analista pasa por la revisión de UX**: las reglas, en
  `src/CLAUDE.md` y la habilidad `revision-ux`.
  `node scripts/revisar-textos.mjs` corta con los términos que el negocio
  retiró (piso, asalariado, default, backtest, LLM, puntaje...).

## Reglas duras

Romper cualquiera de estas rompe algo real. Las que se pueden frenar con una
regla de permisos están además en `.claude/settings.json` (`db push`,
`functions deploy` a mano, push forzado, leer los archivos de secretos): si
una bloquea algo, no se busca otra vía, se le pide al usuario.

1. **Nunca `supabase db push`.** Una migración se aplica con el corredor:
   `node scripts/migrar-clientes.mjs --seco` y después `--aplicar` (todas las
   bases de `clientes/directorio.json`, cada una en una transacción con su
   fila en `esquema_version`, con los marcadores rellenados). Una migración no
   abre su propia transacción.
   - **El número se toma al aplicarla, no se reserva**: el corredor aplica
     sólo números mayores que el último; uno salteado no se aplica nunca.
     Antes de escribirla, mirar el número de cada base (el corredor sin
     banderas) y las ramas abiertas, y avisar a las otras sesiones.
   - **Se aplica recién fusionada en `main`**, nunca desde una rama.
   - Si una función empieza a depender de ella, subir `ESQUEMA_MINIMO`
     (`_shared/version-esquema.ts`): primero se migra, después se despliega.
   - Consultas sueltas: `npx --yes supabase@latest db query --remote
     --read-only --file <archivo>`; una escritura pide `SUPABASE_YES=1` en
     ese shell (los guiones usan `scripts/_comun/consulta-sql.mjs`).
   - **Las funciones se despliegan sólo con `--funciones`, desde una copia
     limpia de `origin/main`** (`git worktree add --detach`, copiando
     `supabase/.temp`). El corredor despliega de a una, sella el commit
     (`x-crediscope-version`), lo confirma y lo anota en `despliegues`. A mano
     queda "sin-sello". Pasos: `docs/remediacion-auditoria-externa.md`, 5.
2. **El CLI no está en el PATH**: `npx --yes supabase@latest`. Desde un
   worktree, `--linked` falla: agregar `--workdir` con la carpeta principal.
3. **Las migraciones con secretos llevan marcadores** (`<<PROYECTO_URL>>`,
   `<<VIGIA_CLAVE>>`), que el corredor rellena fuera del repositorio
   (`.env.functions` para la plantilla, `clientes/<clave>.env` para las demás).
4. **Los secretos viven en `.env.functions`** y en las secrets de Supabase.
   Se leen del archivo, nunca se imprimen ni se pegan en el chat.
5. **`create or replace view` no inserta una columna en el medio**: las
   nuevas van al final. Y REEMPLAZA las opciones: sin
   `with (security_invoker = true)` saltea la RLS. La definición vieja se
   toma de la base viva (`pg_get_viewdef` / `pg_get_functiondef`).
6. **Las funciones se despliegan sin `--no-verify-jwt`**; van sin JWT
   sólo las que se autentican solas antes de leer el cuerpo: `vigia`,
   `procesar-lote` y `procesar-evaluaciones` (clave propia con
   `clavesIguales()`) y `api-v1` (`identificarActor()`).
   **Toda función que atiende a la pantalla llama a `exigirRol()` antes de
   leer el cuerpo**: el portón de Supabase deja pasar la clave pública. Los
   guiones entran a `structure-client` con `GUIONES_CLAVE` y ahí se exige
   `actorId` y `baseLegal`. Nunca confiar en un dato del token que no se
   verificó acá.
7. **Windows + Git Bash.** Los heredocs mutilan acentos y comillas: usar las
   herramientas de escritura y edición. En PowerShell 5.1, `Get-Content` lee
   UTF-8 sin BOM como ANSI: volver a escribir eso rompe los acentos.
8. **Si una migración borra una columna que el código desplegado escribe,
   desplegar PRIMERO y borrar después.** Al revés no hay ventana rota.
9. **El rol anónimo no tiene permisos en `public`** (113). Una tabla nueva
   lleva RLS y políticas por rol. `audit_log` no se modifica ni se borra: la
   pantalla registra con `registrar_evento()`. El registro público de cuentas
   está cerrado: las da de alta el admin.
10. **`main` está protegida**: todo entra por PR con los cuatro controles de
    `.github/workflows/controles.yml` en verde (`pantalla`, `funciones`,
    `guiones`, `secretos`; si cambia un nombre, cambia la regla de la rama).
    - Se abre con `gh pr create` y se fusiona con
      `gh pr merge --squash --delete-branch` cuando pasan los controles.
    - `gh pr merge` falla si `main` avanzó, y **borrar la rama remota antes
      de confirmar MERGED cierra el PR**.
    - Sin empujes forzados, tampoco el admin. Acciones fijadas por SHA;
      Dependabot propone las actualizaciones como PR.
    - El build de `pantalla` compila sin las variables de Supabase: sirve
      para ver que compila, no para medir lo que se publica.
11. **Un guion que escribe en la base abre su registro** con
    `abrirEjecucion()` (`scripts/_comun/ejecucion.mjs`): sin constancia no
    corre, y con cambios sin commitear tampoco, salvo `--sin-commit`.

## Dónde empezar

| Para | Leer |
|---|---|
| Retomar, o saber el estado vigente | `docs/pendientes.md`; borrar de ahí lo que se cierre |
| Funciones, `_shared/`, migraciones y base | `supabase/CLAUDE.md` (se carga solo) y el detalle, `docs/funciones-y-base.md` |
| Las reglas de negocio, y agregar o cambiar una | `docs/levantamiento-de-reglas.md` (se escribe solo, desde `_shared/reglas/`) |
| Pantallas | `src/CLAUDE.md` (se carga solo) y la habilidad `revision-ux` |
| Guiones | `scripts/CLAUDE.md` (se carga solo) |
| Equifax (y su autorización para reutilizar consultas pagadas) | `docs/equifax.md` |
| La base de originación en AWS | `docs/base-aws-originacion.md` |
| El predictor de ingresos | `docs/especificacion-predictor-de-ingresos.md`, `docs/investigacion-predictor-de-ingresos.md` y el punto 18 de `docs/pendientes.md` |
| El Laboratorio | `docs/laboratorio-guia.md` |
| Ponerle nombre a una pantalla o a una tabla | `docs/modelo-de-la-persona.md` |
| La demo para una institución | `docs/plan-demo-ifi.md` |
| Cambios de estructura del producto | `docs/arquitectura-fabrica-de-credito.md` (en pausa) |
| Lo que el negocio observa en los análisis | `docs/observaciones-del-negocio.md` (en pausa); atípicos, `scripts/detectar-atipicos.mjs` |
| Revisar los datos o seguir un dato raro hasta su causa | habilidad `revision-de-datos` y `node scripts/revisar-datos.mjs` |
| Revisar los análisis del modelo como un jefe de crédito | habilidad `revision-del-analisis` |
| La auditoría externa del 2026-10-09 | `docs/remediacion-auditoria-externa.md`; informe en `auditoria/` y ficha en `docs/cumplimiento/`, fuera de git; `docs/tarjeta-de-puntaje.md` |
| Dar de alta la base de una institución | `docs/alta-de-una-institucion.md` |
| La API para instituciones | `api/openapi.yaml` y la sección de la API en `docs/funciones-y-base.md` |
| Cuidar el límite de uso | `docs/uso-de-claude.md` |
| El caso, la fecha y los números de una lección | `docs/lecciones.md` |

## Lo que cruza todo el producto

- **API para IFI**: la especificación es `api/openapi.yaml` (OpenAPI 3.1),
  la única fuente de la validación, las pruebas y el sandbox. Con el negocio
  se dice «especificación de la API», no «contrato». Se valida con
  `npx --yes @redocly/cli@latest lint api/openapi.yaml --extends=recommended-strict`.
  Sus ejemplos no llevan nada con forma de JWT (gitleaks). A la institución
  le devuelve los datos de la persona completos según su configuración (es
  la responsable del tratamiento). Lo que viene de una fuente se entrega si
  el contrato con esa fuente lo permite: el de Proveedor_Info_1 espera su
  respuesta por escrito. La propuesta vive en `docs/cumplimiento/api/`, fuera
  de git; lo que falta, en `docs/pendientes.md`.
- **Una base por institución**: `clientes/directorio.json` (sólo referencia y
  URL), `scripts/migrar-clientes.mjs` y `_shared/version-esquema.ts`. La base de una
  institución nueva se arma con la línea base: `docs/alta-de-una-institucion.md`.
- **Seguridad y cumplimiento**: `scripts/auditar-seguridad.mjs` es el control
  (correrlo después de tocar permisos, políticas, funciones, migraciones o la
  publicación; otra base, con `--cliente=<clave>`). `scripts/derechos-del-titular.mjs` atiende acceso,
  portabilidad y supresión (`suprimir_titular()`): **una tabla nueva con
  datos de la persona se suma a los dos**. La IFI es la responsable del
  tratamiento y CrediScope su encargado; un lote declara su base legal. A una
  institución se le muestra la ficha de seguridad publicada, nunca el
  informe de `auditoria/`. Los documentos del SGSI, LOPDP e ISO 9001 viven en
  `docs/cumplimiento/`, fuera de git. Las fallas se reportan en privado
  (`SECURITY.md`).
- **Publicación**: GitHub Pages desde `.github/workflows/deploy.yml` en cada
  push a `main` (https://hugo777gonzalo.github.io/crediscope/; si todo da 404,
  mirar el paso `deploy`). Mudanza en curso a Cloudflare Pages (`CF_PAGES=1`
  pone la base en `/`; CSP en `public/_headers`, que `npm run preview` sirve): un servicio externo nuevo va a la CSP, y un dominio
  nuevo a `ORIGENES_PERMITIDOS` y a las URL de Auth. **El repositorio es
  público** hasta terminar la mudanza: su historial ya tiene cédulas reales;
  no se suman más.

## Lo que vale en todo el repositorio

Cada una salió de un error real (el caso, en `docs/lecciones.md`).

- PostgREST corta en 1.000 filas sin avisar: agregar en la base (función
  `security invoker`), listar con `traerTodas()`.
- Una actualización bloqueada por RLS devuelve 0 filas, no error:
  `.select()` y contar.
- Un error de PostgREST es un objeto plano: leer
  `message`/`details`/`hint`/`code`, no `String(err)`.
- Al reclamar trabajo concurrente, usar las filas que DEVOLVIÓ la actualización.
- Lo que no pasa por `lint` ni `build` se rompe en silencio: los scripts
  sueltos llevan su propio aviso adentro.
- Un reemplazo de texto en un archivo con comentarios se ancla a la línea.
- **Personas sintéticas** (`clients.es_sintetico`, las 240 de Aval): todo
  total sobre la cartera las filtra, también si lee `bandeja_solicitudes`
  (la vista las conserva). Las listas de la pantalla filtran
  `es_sintetico = false`.
- Ecuador es UTC-5 sin horario de verano: las fechas sólo con `src/lib/fechas.js`.
- Con squash, una rama fusionada nunca es ancestro de `main`: antes de
  borrarla, comparar su punta con `refs/pull/N/head`.

## Cómo se trabaja

- **La clave de servicio nunca llega a `src/`.** Lo que necesita más
  permisos va por una Edge Function.
- **Dentro de CrediScope los datos de la persona van completos**: pantallas,
  PDF, Excel, auditoría, y el chat con Claude y sus capturas. Lo que se
  controla es lo que sale: al modelo, sólo el perfil del modelo sin
  identificadores; a la institución, lo que habilite su contrato; a una
  fuente, sólo lo que pide la consulta.
- **Lo que queda escrito fuera de la base no lleva datos de personas
  reales** (logs, commits, `docs/`, código, pruebas, avisos): el repositorio
  es público. **Un caso real se cita como `c-xxxxxxxx`** (8 primeros
  caracteres de `clients.id`) y se registra con
  `node scripts/registrar-casos-reales.mjs` (`research/casos-reales/`, fuera
  de git; las notas a mano, en `notas.md`).
- **Pedir confirmación antes de borrar datos, columnas o tablas.** Un push
  forzado lo hace el usuario.
- **Pruebas masivas con el modelo, sólo con autorización explícita** y el
  costo estimado: elegir opciones de un diseño no es autorizar el gasto. El
  guion que llama al modelo pasa por `exigirConfirmoCosto()`
  (`scripts/_comun/costo-del-modelo.mjs`). Una
  llamada suelta para comprobar un despliegue está aceptada. Consultar
  Proveedor_Info_1 no le cuesta al negocio por ahora: reconsultar es sólo tiempo.
- **Una prueba en producción no consulta a personas**: va con una
  identificación inválida o con una persona autorizada por el negocio. Las
  240 sintéticas de Aval no sirven.
- **Verificar contra la base, no suponer**, y **los huecos se dicen**: un
  dato no medido se marca como no medido, no se rellena con cero.
- `npm run lint` y `npm run build` antes de commitear; si se tocaron las
  funciones, también `deno check` y `deno test`.
- **Cuánto probar**: lo que cambió, una vez, y los controles completos una
  sola vez al final; no repetir lo que ya pasó. En el perfil, el marco, las
  migraciones y lo que se cobra, todo lo que haga falta.
- **Hacer lo pedido**; lo demás que aparezca, en una lista al final.
- Commits en castellano, explicando el porqué y qué se midió.
- **Al terminar, decir** qué cambió, qué se decidió y por qué, qué se
  verificó (y qué no) y qué quedó pendiente.

## Para no quemar el límite de uso

El contexto de una sesión se reenvía entero en cada vuelta: a 700k tokens,
cada mensaje cuesta diez veces lo que costaba al empezar.

- **Una sesión por frente de trabajo.**
- **No sondear**: para esperar algo, una espera en segundo plano.
- **Agrupar las consultas de verificación** en una sola con `union all`.
- **No releer archivos** que ya se mostraron en la conversación.
- Este archivo y los CLAUDE.md de cada área se pagan en cada vuelta: lo
  nuevo entra en una o dos líneas, y el caso va a `docs/lecciones.md`.

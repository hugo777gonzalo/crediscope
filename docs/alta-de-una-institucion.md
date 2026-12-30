# Alta de la base de una institución

Cómo se arma la base de una institución nueva (una por institución,
`docs/plan-segundo-cliente.md`) con guiones y no a mano. Lo comercial, los
contratos y la inducción están en `docs/cumplimiento/alta-de-un-cliente-nuevo.md`,
fuera de git.

**Estado (2026-12-29):** los pasos 1 a 7 y 9 se probaron de punta a punta en un proyecto
vacío de Supabase (sección 5). **Sin probar:** el primer usuario (10), los modelos de ingreso (8) y
el sitio (12).

## 1. Cómo se arma el esquema

Las migraciones 001 a 115 se aplicaron a mano en la plantilla y algunas llevan
datos de esa base, así que no se repiten en una vacía. Se aplica una **línea base**
(`supabase/linea-base/linea-base.sql`), hoy en la 168, y el corredor sigue desde ahí.

| Opción | A favor | En contra |
|---|---|---|
| `supabase db dump` | Herramienta conocida (`pg_dump`) | Necesita Docker, que este equipo no tiene. No trae las tareas de `pg_cron`, los depósitos, la clave de Vault ni elige las filas del producto: habría que leer el catálogo igual |
| Repetir las 163 migraciones | Nada nuevo que mantener | Hay que corregir migraciones viejas ya aplicadas y las 001 a 144 dejan sus tablas sin permisos desde el 2026-10-30 (146) |
| **Leer el catálogo (elegida)** | Sólo lectura, sin instalar nada, cubre todo y se comprueba sola | El generador es nuestro: si aparece una clase de objeto nueva hay que sumársela (corta y lo dice) |

- `scripts/generar-linea-base.mjs` la escribe desde la plantilla; `--comprobar` dice si
  la plantilla cambió por fuera del corredor.
- Qué filas lleva lo dice `scripts/_comun/filas-del-producto.mjs`: toda tabla está
  clasificada, y una sin clasificar corta la generación. Sin personas, usuarios, autores ni la
  ruta de la cuenta del proveedor. Los burós nacen apagados y el presupuesto del modelo, sin definir.
- `scripts/probar-linea-base.mjs` la arma en memoria (Postgres 17, PGlite) en cada PR, le
  aplica las migraciones que siguen y compara objeto por objeto con lo leído de la plantilla.

## 2. Paso a paso

`<clave>` es el nombre corto de la institución en el directorio. Los pasos 1, 4 a 7 y 10
escriben afuera del repositorio: cada uno se hace con el sí del negocio.

1. **Crear el proyecto** de Supabase: Postgres 17, región acordada en el contrato. En
   Auth: registro público cerrado, URL del sitio y reglas de contraseña.
2. **Sumarlo a `clientes/directorio.json`** por PR: clave, nombre, `proyecto`, `url` y
   `"secretos": "clientes/<clave>.env"`. `sitio`, cuando esté publicado. Una base de prueba no va
   ahí sino en `clientes/directorio.local.json`, fuera de git: sólo se la toca nombrándola con `--cliente`.
3. **Crear `clientes/<clave>.env`** en la carpeta principal (fuera de git):
   - generadas al azar para esta base, nunca las de otra: `VIGIA_CLAVE`, `GUIONES_CLAVE`;
   - del proyecto: `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`;
   - de las funciones: `PROVEEDOR_INFO_1_*`, `ANTHROPIC_API_KEY`, `ANTHROPIC_WORKSPACE_ID`,
     `ORIGENES_PERMITIDOS` y, si contrata el buró, `AVAL_*` o `EQUIFAX_TOPE_DIARIO`;
   - de los avisos del vigía: `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`. Sin las dos, una caída queda registrada
     en `alertas` (`sin_canal`) pero no le llega a nadie: así quedó en la prueba del 2026-12-29.
4. **Armar el esquema.** Primero sin `--aplicar`: dice si la base está vacía y qué falta.

   ```powershell
   node scripts/armar-base-nueva.mjs --cliente=<clave>
   ```

   ```powershell
   $env:SUPABASE_YES = "1"; node scripts/armar-base-nueva.mjs --cliente=<clave> --aplicar; Remove-Item Env:SUPABASE_YES
   ```

   Es una transacción: si falla, la base queda vacía. Al terminar relee el catálogo y
   corta si algo difiere.
5. **Aplicar las migraciones que siguen**: `migrar-clientes.mjs --seco --cliente=<clave>` y
   después `--aplicar`. Luego, `armar-base-nueva.mjs --cliente=<clave> --comparar` tiene que
   decir «el mismo esquema que la plantilla».
6. **Cargar las secrets** de las funciones con `supabase secrets set --env-file <temporal>
   --remote=<proyecto> --yes`. El temporal lleva sólo las de las funciones (las `SUPABASE_*` las
   pone la plataforma) y se borra.
7. **Desplegar las funciones** desde una copia limpia de `origin/main`:
   `migrar-clientes.mjs --funciones --cliente=<clave>`.
8. **Publicar los modelos de ingreso vigentes** con `publicar-modelo-de-ingreso.mjs
   --cliente=<clave> --vigente` (`--seco` primero). Sin ellos no hay ingreso estimado.
9. **Control de seguridad**: `node scripts/auditar-seguridad.mjs --cliente=<clave>`. Todo en
   OK antes del primer usuario.
10. **Primer administrador**: se lo invita desde Auth (nace analista) y se le cambia el rol en
    `profiles`. Los demás, por invitación.
11. **Con la institución**: presupuesto del modelo y tope por usuario (Configuración), qué buró
    enciende, y su estándar en `estandares_de_institucion` (sin fila rige la Base).
12. **Publicar su sitio** y sumar el dominio a `ORIGENES_PERMITIDOS` y a `sitio`; repetir el paso 9.

## 3. Permisos de `authenticated` y `service_role` (revisión del 2026-12-28)

- **En una base nueva no falta ninguno.** La línea base quita todo y da, objeto por objeto, lo
  que tiene la plantilla: no depende de lo que la plataforma dé por omisión. `anon` no tiene nada.
- **En la plantilla, `authenticated` tenía de más** hasta la 170, heredado de los permisos que Supabase daba:
  - en 45 de 66 tablas tenía todos, también `TRUNCATE`, que la RLS no frena. En la prueba,
    una sesión vacía `lab_eventos`; `audit_log` lo rechaza por su disparador, y `clients` y `profiles`,
    porque arrastran una tabla protegida. No hay camino desde afuera: PostgREST no expone `TRUNCATE`;
  - en 33 tablas podía insertar, cambiar o borrar sin que hubiera una política para eso. La RLS lo
    dejaba en 0 filas, pero sin una segunda barrera si alguien sumaba una política por error.
- **Lo corrigió la migración 170** (aplicada el 2026-12-29): `authenticated` queda con lo que sus
  políticas usan, calculado desde las políticas de cada base, y sin `TRUNCATE`, `TRIGGER`, `REFERENCES` ni
  `MAINTAIN`, tampoco por omisión. La lectura, `service_role` y `anon` no cambian. Llega sola a las bases
  nuevas por el corredor.
- **Lo vigilan** `auditar-seguridad.mjs`, en la base viva, y `probar-linea-base.mjs`, en cada PR, con la misma
  consulta (`scripts/_comun/permisos-de-authenticated.mjs`). El segundo prueba además, como analista y como
  admin, las escrituras de la pantalla (`scripts/_comun/escrituras-de-la-pantalla.mjs`).

## 4. El 503 de una base atrasada

- `version-esquema.test.ts` prueba `exigirEsquema()`: atrasada, sin control, al día, y migrada con la
  función ya levantada.
- `scripts/probar-base-atrasada.mjs --cliente=<clave>` lo prueba en una base desplegada: baja por un momento
  el número de `esquema_version`, llama a tres funciones (esperan 503), lo repone y vuelve a llamarlas. No
  corre en la plantilla ni en una base con personas. No llama a ninguna fuente ni al modelo.

## 5. La prueba en un proyecto vacío

El negocio la autorizó el 2026-12-28 y se hizo el 2026-12-29:

- La línea base entró en un solo pedido de 424 KB, en 10 segundos, con el rol `postgres` de Supabase, y
  los 786 objetos quedaron iguales a la plantilla (`--comparar`, las dos en la 163).
- El corredor le aplicó después las 164 a 168.
- Un proyecto nuevo trae abierto el registro público de cuentas (paso 1). Se cierra con `supabase config push
  --remote=<proyecto>` desde una carpeta aparte cuyo `config.toml` declare sólo `[auth] enable_signup = false`:
  no cambia lo que el archivo no declara.
- El corredor desplegó las 13 funciones con su sello. Se había frenado porque `--funciones` pide un commit de
  `main` sin cambios y la entrada de una prueba no se fusiona: de eso salió el directorio local.
- Base atrasada: las tres funciones dieron 503 y, al día, volvieron a atender.
- Control de seguridad: 86 de 86. `--comparar`, con las dos en la 168: el mismo esquema.
- No se cargaron las claves del modelo ni de las fuentes: no se consultó a nadie ni se analizó un caso.

Cómo se planteó:

- **Qué proyecto:** uno nuevo, `crediscope-prueba-alta`, en la misma organización y región que la
  plantilla (`us-west-2`). No una rama de Supabase: las ramas piden plan pago y copian de la
  plantilla, y lo que hay que probar es una base vacía.
- **Qué cuesta:** USD 0 si la organización está en el plan Free, que admite dos proyectos activos por
  dueño, contando todas sus organizaciones (hoy ésta tiene uno). El plan no se pudo leer desde la CLI:
  se ve en Billing. En un plan pago cada proyecto suma unos USD 10 al mes, cobrados por hora: borrado el
  mismo día, centavos. Modelo, Equifax y Proveedor_Info_1: USD 0, no se cargan sus claves.
- **Qué se corre:** los pasos 2 a 7 y 9, `--comparar`, el 503 y el alta de un usuario de prueba. Toma menos de
  una hora.
- **Qué dice que salió bien:** `--comparar` sin diferencias, el control sin fallas y las tres funciones en 503 y
  después atendiendo.
- **Qué puede fallar ahí y no en la simulación:** que el rol `postgres` de Supabase no pueda algún paso (no es
  superusuario), que la API no acepte 423 KB en un solo pedido, y las extensiones `pg_cron`, `pg_net` y Vault
  de verdad.
- **Qué se borra después:** el proyecto entero, `clientes/prueba-alta.env` y su entrada de
  `clientes/directorio.local.json`. La plantilla no se toca.

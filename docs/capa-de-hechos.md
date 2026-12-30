# Capa de hechos: diseño

Tarea E1 de la reestructuración del núcleo (ola 2). Es un diseño: no cambia código de
producto. Parte del mapa de `process.ts` hecho en la ola 1 (campo por campo, sobre
estructura-v21) y de dos mediciones del 2026-11-16 que están en la sección 2.

**Qué es medido y qué es propuesta.** Lo que dice «medido» se midió el 2026-11-16 contra
la base (sólo lectura) o contra el respaldo local del crudo. Lo que dice «propuesta» o
«sin medir» no se probó: es lo que se propone construir y cómo se va a medir antes.

## 0. Resumen

- **El problema.** El perfil estandarizado guarda la mezcla ya hecha: 163 campos en 16
  grupos (175 con los de `fuentesIngreso` sin su detalle) armados desde 52 fuentes, y
  ninguno dice de qué registro salió ni con qué regla. Tres errores de mezcla llegaron a
  producción (`docs/lecciones.md`, «Crudo de Proveedor_Info_1») y cada uno costó una versión
  de la estructura y un recálculo de 3.766 perfiles.
- **Qué se propone.** Una función pura, `derivarHechos(crudo, contexto)`, que devuelve
  hechos (cada dato con su código, su fuente, sus fechas, los registros que usó, la regla
  y su calidad), entidades (operaciones, empleos, demandas y establecimientos con clave
  propia), diferencias (lo que dos fuentes dicen distinto de lo mismo) y señales (lo que
  se calcula sólo desde hechos).
- **Dónde viven.** En ningún lado: se derivan al vuelo del crudo que ya está en Storage.
  La base no crece. Lo citado por el modelo queda en `analysis_results.mensaje_al_modelo`,
  que ya se guarda.
- **Cómo se llega.** Grupo por grupo, sin reescribir `process.ts` de una vez: primero el
  grupo emite hechos en paralelo y se compara en seco contra el perfil; cuando da cero
  diferencias, el bloque de `process.ts` pasa a armarse desde los hechos.
- **Orden.** Paso 0 (cimientos), comportamiento bancario y BIESS, historial con la
  institución, riesgo judicial, laboral e ingresos.

## 1. La forma de un hecho, una entidad, una diferencia y una señal

### 1.1 Códigos estables

Un código nombra un dato, no un campo del perfil ni una fuente.

- Forma: `<dominio>.<objeto>.<medida>[.<calificador>]`, en minúsculas, sin tildes ni eñes
  (el modelo los copia letra por letra), con `_` dentro de un segmento.
  Expresión: `^[a-z]{2,5}(\.[a-z0-9_]+){1,3}$`.
- Dominios: `ide` identidad, `con` contacto, `fam` familia, `lab` empleo, `ruc` actividad
  con RUC, `ing` ingresos, `tri` tributario, `ss` seguridad social, `pat` patrimonio,
  `ban` bancos y Diners, `coop` cooperativas, `ret` casas comerciales, `biess` préstamos
  del IESS/BIESS, `inst` historial con la institución, `tra` tránsito, `jud` demandas,
  `pen` penal, `seg` seguridad ciudadana, `cum` cumplimiento, `buro` el contrato neutro
  del buró, `end` endeudamiento (lo que junta `ban`, `coop`, `ret` y `buro`), `dif`
  diferencias, `sen` señales, `lec` lecturas.
- **Un código no cambia de significado.** Si cambia la regla, sube la versión de la regla
  y el código queda. Si cambia lo que el dato quiere decir (de «todas las filas» a «sólo
  como titular»), es un código nuevo y el anterior se retira con su fecha; un código
  retirado no se reutiliza nunca. Es la misma lección que el `id` de un detector.
- El catálogo de cada grupo vive en el archivo del grupo (sección 3) y dice, por código:
  la unidad, una descripción en castellano para la pantalla, el campo del perfil al que
  equivale (si tiene), si llega al modelo y si es un identificador (nombre de un
  empleador, de quien demanda): un identificador no llega al modelo, igual que hoy
  (`IDENTIFICADORES_QUE_NO_LLEGAN`).
- Una entidad se nombra `<tipo>-<huella>`: `op-7c1e2a`, `emp-03b9d1`, `dem-a41f07`,
  `est-5e2c90`. La huella son los seis primeros caracteres hexadecimales de un resumen de
  lo que la identifica (ver 1.3). Un atributo de una entidad se cita `op-7c1e2a.saldo`.

### 1.2 Tipos

```ts
// supabase/functions/_shared/hechos/tipos.ts (ejemplo del diseño)

export type Calidad =
  | "confirmado_por_tercero" // lo informa alguien que no es la persona: el banco, el empleador, el juzgado
  | "declarado"              // lo dice la persona, o ella misma ante la fuente (su RUC, su aporte como propio patrono)
  | "calculado"              // no lo dice ninguna fuente: sale de una regla nuestra sobre otros hechos
  | "no_disponible";         // no se pudo saber; `valor` es null y `motivo` dice por qué

export type MotivoDeNoDisponible =
  | "fuente_sin_respuesta"    // error o faltante: no es «no hay»
  | "fuente_deshabilitada"
  | "la_fuente_no_lo_informa" // contestó, pero ese dato no viene (los días de mora de un banco)
  | "sin_buro_contratado"
  | "no_se_puede_atribuir"    // hay registros, pero no se pudo decir que son de la persona
  | "no_aplica";

// Un registro del crudo. `consulta` es el perfil de `client_profiles` cuyo crudo se leyó;
// con un buró, `equifax/<consulta>`. `lista` e `indice` faltan si el dato es de un objeto
// suelto (general.personaNatural).
export interface RefDeRegistro {
  consulta: string;
  fuente: string;          // clave de FUENTES (calidad-de-la-consulta.ts): "creditoHipotecario"
  lista?: string;          // "prestamos"
  indice?: number;
  campo?: string;          // el campo leído, cuando la regla lee uno solo: "valorPorVencer"
}

export interface Descarte {
  registro: RefDeRegistro;
  motivo: string;          // código corto: "terminado_en_la_base_interna", "rol_garante", "otro_demandado"
}

interface Base {
  codigo: string;
  regla: string;                   // "biess.union@2": id de la regla y su versión
  fechaDeLaConsulta: string;       // ISO; el reloj de toda regla (nunca `new Date()`)
}

export interface Hecho<V = string | number | boolean | null | string[]> extends Base {
  clase: "hecho";
  valor: V | null;                 // null sólo con calidad "no_disponible"
  unidad: "usd" | "dias" | "meses" | "anios" | "cantidad" | "fecha" | "si_no" | "texto" | "lista";
  calidad: Calidad;
  motivo?: MotivoDeNoDisponible;
  fuentes: string[];               // todas las que la regla leyó, hayan aportado o no
  fechaDelDato: string | null;     // el corte que dice la fuente; null = la fuente no lo dice
  registros: RefDeRegistro[];      // los que la regla USÓ para el valor
  descartados?: Descarte[];        // los que miró y dejó afuera, con el motivo
  entidades?: string[];            // claves de las entidades de las que sale
}

// Lo mismo visto por una fuente: una entidad junta las vistas.
export interface VistaDeFuente<A> {
  registro: RefDeRegistro;
  fechaDelDato: string | null;
  atributos: Partial<A>;           // tal como lo dice esa fuente, ya normalizado (número, fecha ISO)
}

export interface Entidad<T extends "operacion" | "empleo" | "demanda" | "establecimiento", A> {
  clave: `${"op" | "emp" | "dem" | "est"}-${string}`;
  tipo: T;
  atributos: A;                    // el valor conciliado de cada atributo (null = ninguna fuente lo dice)
  vistas: VistaDeFuente<A>[];      // una por fuente que la vio; con una sola, no hubo unión
  union: { regla: string; criterio: "numero" | "monto_y_fecha" | "ruc" | "nombre" | "proceso" } | null;
  // ¿Es de la persona? Lo decide una sola regla por tipo de entidad, y todo hecho filtra por acá.
  atribucion: {
    deLaPersona: "si" | "no" | "sin_cotejo";
    metodo: "identificacion" | "nombre" | "la_fuente_busca_por_identificacion";
    detalle?: string;              // "apellidos_invertidos", "sin_demandado"...
  };
}

export interface OperacionDeCredito {
  sistema: "bancos" | "tarjeta_diners" | "cooperativas" | "comercial" | "iess_biess" | "institucion";
  acreedor: string | null;         // identificador: no llega al modelo
  rol: "titular" | "codeudor" | "garante";
  estado: "vigente" | "cancelada" | "terminada_sin_cierre" | null;
  fechaDeConcesion: string | null;
  montoOriginal: number | null;
  saldoPorVencer: number | null;
  saldoVencido: number | null;
  saldoNoDevenga: number | null;
  saldoEnDemanda: number | null;
  saldoCastigado: number | null;
  diasDeMora: number | null;       // null en bancos sin buró: la fuente no los informa
  calificacion: string | null;     // A1 a E o "AL"; no se traduce a días
  cuotaMensual: number | null;     // sin buró, sólo en cooperativas
}

// La diferencia es un hecho más: se cita y se abre igual.
export interface Diferencia extends Base {
  clase: "diferencia";
  sobre: string;                   // el hecho o el atributo de la entidad: "op-7c1e2a.saldoPorVencer"
  manda: { fuente: string; valor: number | string | null; registro: RefDeRegistro };
  cede: Array<{ fuente: string; valor: number | string | null; registro: RefDeRegistro }>;
  magnitud: { absoluta: number | null; relativa: number | null };
  lectura: "esperada" | "revisar"; // esperada: una foto vieja contra el saldo de hoy; revisar: pasa el umbral de la regla
}

// Una señal sólo lee hechos: su procedencia son los códigos de los que sale.
export interface Senal extends Base {
  clase: "senal";
  tipo: "recencia" | "tendencia" | "razon" | "estabilidad" | "atenuante" | "lectura";
  valor: number | boolean | string | null;
  estado: "se_cumple" | "no_se_cumple" | "no_se_puede_medir";
  derivaDe: string[];              // códigos de hechos, diferencias u otras señales
  ventana?: { desde: string; hasta: string };
  texto?: string;                  // la lectura ya resuelta: "atraso corto (hasta 30 días)"
}

export interface Contexto {
  cedula: string;
  consulta: string;                // id del perfil
  fechaDeLaConsulta: string;       // `capturadoEl` del crudo; es el reloj
  corteIess: string;               // el corte vigente de ese día, el mismo argumento de buildStandardProfile
  persona: { nombre: string | null; fechaDeNacimiento: string | null }; // lo que cruza grupos
}

export interface HechosDeLaPersona {
  version: string;                 // "hechos-v1"
  contexto: Contexto;
  hechos: Hecho[];
  entidades: Array<Entidad<"operacion" | "empleo" | "demanda" | "establecimiento", unknown>>;
  diferencias: Diferencia[];
  senales: Senal[];
}
```

Reglas de la forma:

- **Un hecho con valor tiene al menos un registro.** Un hecho sin valor tiene su motivo.
  Una señal tiene al menos un código en `derivaDe`. Lo comprueba el emisor al armarlos y
  el control del PR (sección 5).
- **«La fuente dice que no hay» es un hecho con valor** (0, `false`, lista vacía), con
  calidad `confirmado_por_tercero` y el registro de la respuesta. «La fuente no contestó»
  es `no_disponible`. Es la distinción de `metaConsulta`, llevada a cada dato.
- **La calidad de un agregado es la más débil de sus insumos.** Sumar, contar, tomar el
  máximo o elegir un registro no la baja: la regla queda en `regla`. `calculado` es para lo
  que ninguna fuente afirma (una antigüedad, un estado derivado, una señal).
- **Dos fechas distintas.** `fechaDelDato` es el corte de la fuente (el retail trae julio
  de 2025 en las 490 personas que lo tienen); `fechaDeLaConsulta` es cuándo se preguntó.
  Un dato sin corte lleva `null`, no la fecha de la consulta.
- **`descartados` es tan importante como `registros`.** Los tres errores de mezcla fueron
  registros que una regla usó o dejó afuera sin que quedara dicho.

### 1.3 La clave de una entidad

| Entidad | Qué la identifica (en este orden) | Atribución |
|---|---|---|
| Operación | el número de operación sin ceros a la izquierda; si no hay, acreedor + fecha de concesión + monto original; si tampoco, fuente + posición | por identificación: la fuente se consulta con la cédula |
| Empleo | RUC del empleador + fecha de ingreso; sin RUC, nombre normalizado + fecha de ingreso | por identificación |
| Demanda | número de proceso; si no hay, delito + fecha + texto de las partes | **por nombre del demandado** (la fuente busca por nombre) |
| Establecimiento | RUC + número de establecimiento | por identificación (RUC = cédula + 001) |

La clave es estable dentro de una consulta. Entre dos consultas de la misma persona lo es
sólo cuando la fuente trae un número: una operación de bancos no trae uno que se pueda
seguir de un mes al siguiente (lo mismo se midió en Equifax el 2026-10-13). Queda dicho en
la sección 8.

### 1.4 Señales y lecturas

Todas viven en `hechos/senales/` y ninguna lee el crudo. Las 27 primeras lecturas, sacadas de
marco-v36, están en `hechos/senales/lecturas.ts` (E11, sección 11). Se diseñan primero para la
institución sin buró: lo que sin buró no se puede medir sale `no_se_puede_medir`, nunca
`no_se_cumple`.

| Código | Qué dice | Sin buró, de dónde sale | Estado |
|---|---|---|---|
| `sen.recencia.atraso` | meses desde el último atraso conocido | la fecha del dato de cada hecho en atraso | propuesta |
| `sen.recencia.demanda_de_cobro` | años desde la demanda de cobro más reciente | `dem-*.fecha` de las demandas de cobro de la persona | hecha como `lec.jud.cobro.mas_reciente`, por año (E11); hoy 116 de 166 personas con mal comportamiento lo son sólo por una demanda de cobro, sin distinguir su antigüedad |
| `sen.tendencia.endeudamiento` | deuda de hoy contra la de la consulta anterior de la persona | `end.deuda.total` de esta consulta y de la anterior (se deriva de su crudo) | propuesta; sin consulta anterior, no se puede medir |
| `sen.razon.atraso_sobre_deuda` | deuda en atraso sobre deuda total | `end.deuda.en_atraso`, `end.deuda.total` | propuesta |
| `sen.razon.cuota_sobre_ingreso` | cuota conocida sobre ingreso reportado | `end.cuota.conocida`, `ing.reportado.mensual` | hecha como `lec.end.cuota_sobre_ingreso` (E11); sin buró la cuota es sólo la de cooperativas |
| `sen.estabilidad.meses` | meses seguidos con trabajo | la continuidad laboral y la antigüedad del RUC activo | propuesta (grupo 4) |
| `sen.atenuante.hoy_al_dia` | hoy no tiene nada en atraso | `ban.saldo.en_atraso` = 0, `ban.operaciones.en_atraso_sin_monto` = 0, `coop.mora.dias_max` = 0, `biess.mora.dias_max` = 0, `inst.mora.dias_vigente` = 0; el retail sólo si su corte tiene 90 días o menos | propuesta |
| `sen.atenuante.endeudamiento_a_la_baja` | debe menos que antes | `sen.tendencia.endeudamiento` por debajo del umbral | propuesta; umbral a decidir |
| `sen.atenuante.estabilidad_12_meses` | 12 meses o más de estabilidad | `sen.estabilidad.meses` ≥ 12 | propuesta |
| `sen.atenuante.ingreso_al_alza` | el ingreso reportado sube más que el SBU | promedio de los últimos 6 meses de aportes contra los 6 anteriores, descontada la variación del SBU | propuesta; umbral a decidir |
| `lec.atraso.corto` | «atraso corto» | días de mora de hoy entre 1 y el umbral, donde la fuente los informa (cooperativas, retail, BIESS, institución) | propuesta; en bancos sin buró no se puede medir. El «atraso corto» de bancos (A2 y A3) ya es `lec.ban.calificacion.tramo` (E11, sección 11) |
| `lec.atraso.sin_dias` | «en atraso, sin días informados» | operaciones de bancos con calificación en atraso | hecha como `lec.ban.calificacion.tramo` (E11) |
| `lec.deuda_vencida_sin_monto` | «deuda vencida sin monto informado» | `ban.operaciones.en_atraso_sin_monto` > 0 | hecha como `lec.ban.atraso_sin_monto` (E11) |
| `lec.deuda_sin_cuota_informada` | «deuda sin cuota informada» | operaciones con saldo y `cuotaMensual` null | hecha como `lec.end.cuota_incompleta`, por sistema (E11); 282 de los 322 «revisar» la mencionan |

### 1.5 Cómo cita el modelo y cómo se verifica

Queda para la versión mayor del marco; acá sólo lo que la capa garantiza.

- El mensaje al modelo lleva cada dato con su código. El modelo escribe la cifra y el
  código entre corchetes: «debe USD 12.400 `[end.deuda.total]`».
- La cita se verifica sola, sin modelo: (1) el código existe en el mensaje que leyó ese
  análisis, (2) la cifra escrita es el valor del hecho con el formato de `formatos.js`,
  (3) un hecho `no_disponible` no se cita como cifra. El mensaje ya se guarda en
  `analysis_results.mensaje_al_modelo`: no hace falta guardar nada más.
- La verificación prueba que la cifra existe y es la del hecho. No prueba que el
  razonamiento sea bueno.

## 2. Dónde viven y cuánto pesan

### 2.1 Lo medido (2026-11-16)

Contra la base, en una consulta de sólo lectura:

| Qué | Valor |
|---|---|
| Tamaño de la base | 399 MB de 500 |
| `client_profiles` | 9.818 filas, 98 MB con índices y TOAST; `standard_profile` guardado ocupa 4.499 bytes en promedio |
| Perfiles con el crudo en Storage (`crudo_ruta`) | 6.367 de 9.818 |
| Último perfil de cada persona real sin crudo | 0 de 3.766 |
| Crudo en Storage | 6.367 objetos, 45,2 MB, 7.445 bytes en promedio |
| `storage.objects` dentro de la base | 55,5 MB para 32.115 objetos: **1,73 KB de base por cada objeto de Storage** |
| `analysis_results` | 538 filas, 9,1 MB (unos 17 KB por análisis, con el mensaje al modelo) |

Contra el respaldo local del crudo (`research/proveedor-info-1-raw-2026-10-03`, 642
personas, una de cada cuatro), armando el perfil con el código vigente y un documento de
hechos **con la forma de la sección 1 y contenido simulado**: un hecho por cada campo del
perfil, con hasta 40 referencias a los registros de las fuentes de su grupo, y una entidad
por cada operación, demanda, establecimiento y empleo.

| Por persona | Media | Mediana | p90 | p99 | Máximo |
|---|---|---|---|---|---|
| Crudo, JSON | 144 KB | 173 KB | 218 KB | 342 KB | 420 KB |
| Crudo, gzip | 8,5 KB | 8,6 KB | 11,6 KB | 16,3 KB | 29,5 KB |
| Perfil, JSON | 8,1 KB | 8,0 KB | 9,0 KB | 10,6 KB | 12,5 KB |
| **Hechos completos, JSON** | 133 KB | 145 KB | 158 KB | 179 KB | 201 KB |
| **Hechos completos, gzip** | **6,8 KB** | 6,9 KB | 8,0 KB | 9,3 KB | 12,2 KB |
| Sólo código, valor, calidad y fecha, gzip | 2,5 KB | 2,5 KB | 2,8 KB | 3,0 KB | 3,3 KB |
| Sólo bancos, cooperativas, BIESS e institución, gzip | 1,6 KB | 1,5 KB | 2,0 KB | 2,6 KB | 3,5 KB |
| Hechos | 175 | 175 | 175 | 178 | 178 |
| Entidades | 22 | 18 | 34 | 86 | 222 |
| Operaciones de crédito | 7 | 7 | 13 | 22 | 46 |
| Demandas, denuncias y pensiones | 6 | 2 | 14 | 60 | 205 |
| Registros en listas del crudo | 167 | 199 | 251 | 412 | 733 |

Lo que la simulación no mide: las referencias reales pueden ser más o menos que 40 por
hecho (un promedio de aportes cita hasta 655 filas), las diferencias y las señales no
están, y los `descartados` tampoco. Es una cota del orden de magnitud, no el número final.

### 2.2 La decisión: derivados al vuelo, sin guardar

`derivarHechos(crudo, contexto)` es una función pura y el crudo ya está guardado. Los
hechos no se guardan: se calculan cuando alguien los pide.

| Alternativa | Qué ocupa en la base | Qué ocupa en Storage | Por qué sí o por qué no |
|---|---|---|---|
| **A. Derivar al vuelo del crudo (elegida)** | 0 | 0 (el crudo ya está: 45 MB de 1 GB) | No hay nada que migrar, recalcular ni borrar en la supresión de un titular. Cuesta una bajada de ~7 KB y el cálculo cada vez que se abre un dato (sin medir; se mide en el paso 0). |
| B. Una columna `jsonb` en `client_profiles` | de 38 a 75 MB para los 3.766 últimos perfiles; de 98 a 196 MB para los 9.818 (estimación: el perfil se guarda en 4,5 KB contra 3,1 KB de su gzip, y los hechos pesarían entre 10 y 20 KB; sin medir) | 0 | No entra en los 101 MB que quedan, y cada versión de una regla obligaría a recalcular lo guardado. |
| C. Un objeto por perfil en Storage, al lado del crudo | 6,5 MB para 3.766 objetos (1,73 KB cada uno); 17 MB para 9.818 | 26 MB y 67 MB | Entra, pero guarda algo que se puede recalcular, y la base crece igual por los metadatos. Queda como caché si la apertura resulta lenta. |
| D. Dentro del perfil, sólo código, valor, calidad y fecha | unos 35 MB para los 9.818 (2,5 KB de gzip, más lo que pierde la compresión de la base) | 0 | Guarda lo que el perfil ya tiene (el valor) y deja afuera lo que falta (los registros). |
| E. Dentro del análisis, sólo lo citado | 0: ya está | 0 | No es una alternativa a A sino su complemento: el mensaje que leyó el modelo ya queda en `mensaje_al_modelo`, con cada hecho y su código. |

Lo que sí se guarda, y cuánto:

- Nada nuevo en tablas. El perfil sigue guardándose igual durante toda la transición
  (las pantallas, la bandeja, Monitoreo y `resumen_por_persona` leen de él).
- El contexto con que se derivó (reloj y corte del IESS, unos 80 bytes) dentro de
  `standard_profile.metaConsulta`, para poder repetir la derivación. Propuesta: antes hay
  que comprobar con `validar-perfil-del-modelo.mjs` que no le llega al modelo.
- La versión de los hechos va en cada respuesta, no en la base.

Consecuencias que hay que aceptar:

- **Un perfil sin crudo no se puede abrir hasta su registro.** Son 3.451 perfiles viejos
  (ninguno es el último de una persona real). Cuántos análisis guardados se hicieron sobre
  uno de ésos no se midió.
- **Un perfil nuevo que no pudo subir su crudo queda sin hechos.** Hoy `crudo_ruta` en
  null es «no se guardó» y la consulta sigue. Propuesta: que la subida fallida se
  reintente y que el perfil quede marcado.
- **Los hechos de un análisis viejo se derivan con el código de hoy.** Si una regla cambió
  desde entonces, el valor de hoy puede no ser el que leyó el modelo. La pantalla compara
  contra `mensaje_al_modelo` y lo dice («la regla cambió desde este análisis»); el valor
  exacto de entonces se reproduce con el commit del sello de ese despliegue.
- **No hay SQL sobre hechos.** Un total de cartera sigue saliendo del perfil y de
  `resumen_por_persona`. Medir una regla en toda la cartera sigue siendo un guion sobre el
  crudo, como `revisar-crudo.mjs` (unos 2 minutos para 3.766 personas).

### 2.3 Cómo se mide en seco antes de construir

1. **Paso 0, con el emisor de verdad y un solo grupo.** `scripts/comparar-hechos.mjs
   --medir` (sección 5) reporta por persona los bytes en JSON y en gzip de hechos,
   entidades, diferencias y señales, y el tiempo de derivar, con media, p90, p99 y máximo.
   Sólo lee el respaldo local y el depósito.
2. **Presupuesto.** p99 del documento completo por debajo de 16 KB en gzip y derivación
   por debajo de 50 ms por persona. Si un grupo se pasa, se discute antes de seguir. El
   número es una propuesta, puesta al doble de lo simulado.
3. **La apertura desde la pantalla.** Una función de prueba que baja un crudo del depósito
   y deriva, con una identificación del sandbox: se mide el tiempo de punta a punta antes
   de diseñar la pantalla. Si pasa de 1 segundo, se enciende la alternativa C para el
   último perfil de cada persona.
4. **Si alguna vez se guarda en la base (B o D),** el tamaño real se mide en una base
   local (`supabase start`) con 200 documentos, nunca en producción.

## 3. Organización del código

### 3.1 Archivos

```
supabase/functions/_shared/hechos/
  tipos.ts                      los tipos de la sección 1
  lectura-del-crudo.ts          arr, obj, estadoRecurso, num, redondear, textoDe, parseFecha y ref():
                                se MUEVEN de process.ts, que pasa a importarlos de acá
  reloj.ts                      mesesEntre(), edadEn(), dentroDe12Meses(): todas reciben el contexto
  emisor.ts                     crearEmisor(contexto): hecho(), entidad(), diferencia(), senal();
                                valida el código contra el catálogo y exige registros o derivaDe
  grupos/
    comportamiento-bancario.ts  ban, ret, biess y el registro de deudores   (grupo 1)
    cooperativas.ts             coop                                         (grupo 1)
    historial-con-la-institucion.ts  inst                                    (grupo 2)
    riesgo-judicial.ts          jud, seg y las pensiones                     (grupo 3)
    empleo.ts                   lab                                          (grupo 4)
    actividad-con-ruc.ts        ruc                                          (grupo 4)
    ingresos.ts                 ing                                          (grupo 4)
    identidad.ts, contacto.ts, familia.ts, tributario.ts, seguridad-social.ts,
    patrimonio.ts, transito.ts, penal.ts, cumplimiento.ts                   (después)
    conciliacion.ts             dif.* cuyo grupo todavía no existe (E9; se mudan al llenarlo)
  conciliacion-con-el-buro.ts   dif.end.bancos: necesita el buró, que derivarHechos no recibe (E9)
  calificacion.ts               la escala del buró de bancos: la leen el grupo 1 y las lecturas (E11)
  senales/
    endeudamiento.ts            end.*: junta ban, coop, ret, biess y buro
    atenuantes.ts               los cuatro
    lecturas.ts                 lec.*: las 30 de marco-v36 (E11 y lecturas-v3, sección 11)
    marco-v37.ts                los tramos de marco-v36 que la v37 sacaría, con sus marcas (E11)
    recencia-y-tendencia.ts
  buro/
    contrato.ts                 BuroNeutro (sección 7)
    equifax.ts                  de EstructuraEquifax al contrato y a hechos buro.*
    sin-buro.ts                 los hechos buro.* como no_disponible
  controles.ts                  controlesDesdeHechos(): los hallazgos de bloqueo, cada uno con sus códigos
  perfil-desde-hechos.ts        arma un grupo del perfil desde los hechos, con el catálogo
  indice.ts                     derivarHechos(), HECHOS_VERSION, GRUPOS_EN_PARIDAD
  grupos/<grupo>.test.ts        una prueba de Deno por grupo
```

Cada archivo de `grupos/` exporta tres cosas: `CATALOGO` (sus códigos), `REGLAS_QUE_MEZCLAN`
(las reglas que unen, eligen o descartan registros; el control del PR exige un caso para
cada una) y `emitir(crudo, contexto, emisor)`.

### 3.2 Qué importa qué

- Un grupo importa `tipos`, `lectura-del-crudo`, `reloj`, `emisor` y los módulos de reglas
  que ya existen (`ruc.ts`, `patrono.ts`, `demandas.ts`, `denuncias.ts`,
  `delitos-seguridad.ts`, `fuerzas-armadas-policia.ts`). **Un grupo no importa otro
  grupo.** Lo que hoy cruza grupos por variables de `buildStandardProfile` (el nombre de
  la persona, el corte del IESS) va en el `contexto`, que arma `indice.ts`.
- Una señal importa `tipos` y lee hechos por código. No importa un grupo ni
  `lectura-del-crudo`.
- `indice.ts` es el único que conoce todos los grupos. **En el paso 0 se crea con los
  quince archivos de grupo ya nombrados, cada uno vacío**: así nadie vuelve a tocarlo al
  sumar su grupo, y dos personas en dos grupos no tocan nunca el mismo archivo. El
  catálogo no es un archivo aparte por la misma razón.
- Ningún archivo de `hechos/` llama a `new Date()` ni a `Date.now()`: una prueba lee los
  fuentes y corta si aparece. El reloj del perfil (edades y antigüedades con la hora de
  armado, punto 15 del mapa) desaparece grupo por grupo.
- Nada de `hechos/` escribe en la base ni llama a una fuente.

### 3.3 Cómo convive con `process.ts`

Cada grupo pasa por dos etapas, y `process.ts` no cambia de comportamiento en ninguna.

**Etapa A, en paralelo.** `grupos/<grupo>.ts` emite los hechos del grupo. `process.ts`
sigue armando el perfil como hoy. Los hechos corren sólo en guiones y en pruebas: nada de
producción los llama, así que un error ahí no llega a nadie.

- Una regla que ya es una función exportada se **mueve** a `hechos/` y `process.ts` la
  importa de ahí (`operacionesIessBiess`, `operacionDelComportamientoInterno`): una sola
  implementación.
- Una regla que hoy está escrita dentro de `buildStandardProfile` (las sumas de bancos,
  líneas 1284 a 1316) queda escrita dos veces mientras dure la etapa A. Es una copia, y
  `supabase/CLAUDE.md` dice que las copias es como aparecen las diferencias silenciosas:
  por eso la comparación en seco y la paridad sobre los crudos inventados corren en cada
  PR, y la etapa A de un grupo no se deja abierta: termina en la B o se saca.

**Etapa B, la inversión.** Cuando el grupo está «listo» (sección 5), su bloque en
`process.ts` se reemplaza por `perfilDesdeHechos(hechos, "<grupo>")`. El perfil guardado
no cambia (la comparación dio cero), así que no hay versión nueva de la estructura ni
recálculo; el seco de `recalcular-grupos.mjs --grupos=<grupo>` tiene que dar 0 cambios.
Desde ahí hay otra vez una sola implementación, y `process.ts` pierde las líneas de ese
grupo. Recién en esta etapa el camino de producción deriva hechos.

**Las correcciones van aparte.** Una regla que el diseño propone cambiar (sección 6) no
entra con la paridad: se declara como diferencia esperada, con su detector y su conteo, la
aprueba el negocio, y va con su versión de la estructura y su recálculo, como hoy. Mezclar
«reproduce el perfil» con «lo corrige» en un mismo PR es lo que no deja medir ninguna de
las dos cosas.

**Versiones.** `HECHOS_VERSION` cambia con la forma (sección 1). Cada regla lleva su
versión en `regla`. `PROCESS_VERSION` sigue siendo la del perfil guardado mientras el
perfil se guarde, y `FUENTES_INGRESO_VERSION` queda hasta el grupo 4.

## 4. Plan por grupo

### 4.0 Paso 0: cimientos (antes de cualquier grupo)

1. `tipos.ts`, `emisor.ts`, `reloj.ts`, e `indice.ts` con los grupos vacíos.
2. `lectura-del-crudo.ts`: mover los ayudantes de `process.ts` (29 a 199 y 270 a 280) sin
   cambiar una línea de su cuerpo.
3. `scripts/comparar-hechos.mjs` y la extensión de `probar-crudos-sinteticos.mjs`
   (sección 5), que con cero grupos pasan en verde.
4. La medición de tamaño y de tiempo (2.3).

Es un PR chico, de una persona, y es lo único que todos los grupos comparten.

### 4.1 Grupo 1: comportamiento bancario y BIESS (detalle)

Fuentes: `buroCreditoSuper` y `buroCreditoDiners` (`datosSuper`), `retails`, `deudores`,
`creditoQuirografario` y `creditoHipotecario` (`prestamos`), y `basesInternas`
(`tcredQuirografarios`, `tcredHipotecarios`). Con él va `cooperativas.ts`
(`buroCreditoCoop`, 7 campos, una sola fuente), porque comparte la entidad.

**Entidades.** Una `OperacionDeCredito` por fila de cada fuente. Las del IESS/BIESS se
unen entre los dos caminos con la regla de hoy (`biess.union`, sección 6): la entidad
unida tiene dos vistas. Desde estructura-v26 (D6), una fila de Diners que es la misma operación
que una de Super se une a ella (`ban.union@1`, sección 6, punto 1).

**Campo por campo.** «Propias» son las filas de Super y Diners con `riesgo` distinto de G
y C; «garantías», las de G o C.

| Campo del perfil | Código | Registros que cita | Regla | Lo que queda explícito |
|---|---|---|---|---|
| `figuraEnRegistroDeudores` | `ban.registro_deudores.figura` | las filas de `deudores` | `deu.figura@2`: hay al menos una que no sea sólo por primas de seguro | sin filas es `false` con la respuesta como registro; las primas van en `descartados` con `prima_de_seguro`; sin respuesta, `no_disponible` |
| `numeroOperacionesBuroCredito` | `ban.operaciones.cantidad` | las propias | `ban.propias@1`: Super ++ Diners, sin G ni C | las garantías van en `descartados` con `rol_garante_o_codeudor`; nuevo: `ban.operaciones.sin_rol.cantidad`, las filas sin la columna `riesgo` que se leen como titular |
| `peorCalificacionRiesgo` | `ban.calificacion.peor` | la operación con la peor | `ban.calificacion@1`: máximo en A1..E; «AL» no cuenta | cita UNA operación; si la única es «AL», el valor es «AL» |
| `mejorCalificacionRiesgo` | `ban.calificacion.mejor` | la operación con la mejor | igual, mínimo | |
| `tieneOperacionConDemanda` | `ban.operaciones.con_demanda` | las propias con `judicial` > 0 | `ban.con_demanda@1` | nuevo: `ban.saldo.en_demanda`, el monto, que hoy no sale |
| `tieneOperacionCastigada` | `ban.operaciones.castigadas` | las propias con `castigo` > 0 | `ban.castigadas@1` | nuevo: `ban.saldo.castigado` |
| `saldoTotalVigente` | `ban.saldo.por_vencer` | `saldoVigente` de cada propia | `ban.suma@1` | el nombre dice lo que es: lo por vencer, no la deuda total |
| `saldoEnMoraBuroCredito` | `ban.saldo.vencido` | `saldomora` si es mayor que 0; si no, `mora`; con los dos en cero, la suma de los ocho tramos por antigüedad (estructura-v42) | `ban.vencido@2` | cada registro dice qué campo se leyó (`campo`) |
| `saldoNoDevengaIntereses` | `ban.saldo.no_devenga` | `noDevengaInteres` de cada propia | `ban.suma@1` | |
| `deudaEnAtraso` | `ban.saldo.en_atraso` | no cita registros: sale de cuatro hechos | `ban.en_atraso@1`: vencido + no devenga + en demanda + castigado | es el único del grupo que es suma de hechos; `derivaDe` en vez de registros |
| `operacionesEnAtrasoSinMonto` | `ban.operaciones.en_atraso_sin_monto` | las propias con calificación en atraso y deuda 0 | `ban.sin_monto@1` | de acá sale `lec.deuda_vencida_sin_monto` |
| `deudaEnDiners` | `ban.saldo.diners` | las propias que vienen en la lista de Diners | `ban.suma@1` sobre por vencer + en atraso | estructura-v37: la parte de Diners de los totales, sólo para la capacidad de pago; no llega al modelo |
| `numeroOperacionesComoGaranteOCodeudor` | `ban.garante.operaciones.cantidad` | las garantías | `ban.garantias@1` | |
| `deudaComoGaranteOCodeudor` | `ban.garante.deuda` | las garantías | `ban.suma@1` sobre por vencer + en atraso | |
| `peorCalificacionComoGaranteOCodeudor` | `ban.garante.calificacion.peor` | la garantía con la peor | `ban.calificacion@1` | |
| `numeroCreditosFormales` | `biess.prestamos.en_la_fuente.cantidad` | las filas de `creditoHipotecario` y `creditoQuirografario` | `biess.en_la_fuente@1`: conteo de las dos | **no es la cantidad de préstamos de la persona**: no mira la base interna. La cantidad conciliada es un hecho nuevo, `biess.operaciones.cantidad`, y la resta de los dos es `dif.biess.cantidad` |
| `numeroDeudasRetail` | `ret.deudas.cantidad` | las filas de `retails` | `ret.conteo@1` | |
| `diasMoraMaximaRetail` | `ret.mora.dias_max` | la fila con más días | `ret.max@1` | cita UNA fila; `fechaDelDato` es el corte de esa fila |
| `totalDeudaRetail` | `ret.deuda.total` | `totalDeuda` de cada fila | `ret.suma@1` | `fechaDelDato` es el corte más antiguo de las filas |
| `valorVencidoRetail` | `ret.deuda.vencida` | `valorVencido` de cada fila | `ret.suma@1` | |
| `fechaCorteRetail` | `ret.corte` | la fila con el corte más antiguo | `ret.corte@1`: mínimo | nuevo: `ret.corte.mas_reciente`, para saber si las filas traen cortes distintos |
| `tieneCreditoIessBiess` | `biess.tiene` | las operaciones que quedan después de unir y descartar | `biess.union@2` | `descartados` lleva cada préstamo terminado de la base interna (`terminado_en_la_base_interna`) |
| `diasMoraCreditoIessBiess` | `biess.mora.dias_max` | la operación con más días y, si está unida, la vista que los trae | `biess.mora@1`: máximo; en una unida, el mayor de las dos vistas | |
| `saldoPrestamosIessBiess` | `biess.saldo` | por operación: `valorPorVencer` + `valorVencido` de la fuente de préstamos, o `saldoTotalCredito` de la base interna si sólo está ahí | `biess.saldo@1` | por cada operación unida, `dif.biess.saldo` con el saldo de la base interna que no se usó |

Cooperativas (`coop.operaciones.cantidad`, `coop.mora.dias_max`, `coop.saldo.total`,
`coop.saldo.en_mora`, `coop.operaciones.con_demanda`, `coop.operaciones.castigadas`,
`coop.cuota.mensual`): una fuente, sumas y máximos, sin unión. `coop.saldo.en_mora` cita
los once campos `val_venc_1` a `val_venc_11` de cada operación. Desde estructura-v41,
`coop.operaciones.sin_cuota` lista el saldo de cada operación al día cuya cuota llega en
cero (o en menos de 0,2% del saldo), para estimarla en la capacidad de pago. No llega al
modelo.

**Fechas del dato.** El retail trae su corte. Los préstamos del IESS/BIESS traen
`fechaCorte` en la fuente de préstamos. Si las filas de bancos y de cooperativas traen un
corte no se comprobó: se mira en `docs/proveedor-info-1-fields-catalog.md` antes de
empezar, y si no lo traen el hecho lleva `fechaDelDato: null`.

**El reloj.** `operacionesIessBiess` decide «terminado» con `Date.now()`. Con hechos usa
la fecha de la consulta. En la comparación en seco las dos corren con el mismo reloj
(`recalcular-grupos.mjs` ya lo fija); contra el perfil guardado puede haber diferencias
en quien terminó de pagar entre la consulta y hoy, y se reportan aparte.

**Lo que el grupo habilita.** `end.deuda.total`, `end.deuda.en_atraso` y
`end.cuota.conocida` (sin buró), `sen.atenuante.hoy_al_dia` (la parte de deuda),
`lec.deuda_vencida_sin_monto` y `lec.deuda_sin_cuota_informada`.

**Casos inventados que hacen falta** (además de los seis del BIESS y del comportamiento
que ya están en `scripts/crudos-sinteticos/`): una operación como garante, una con el
atraso sólo en `noDevengaInteres`, una con `saldomora` en 0 y `mora` con monto, una «AL»
sola, una misma operación en Super y en Diners, y un retail con dos cortes.

**Riesgos del grupo.** (1) Super y Diners se concatenaban sin unir; medido el 2026-11-20, ninguna
operación viene en las dos, y desde la v26 se unen si llegara a pasar (sección 6, punto 1). (2)
`numeroCreditosFormales` y `tieneCreditoIessBiess` no cuadran entre sí por construcción:
la paridad los reproduce tal cual y la diferencia queda como hecho. (3) Con un buró, la
mitad de estos campos deja de llegar al modelo (`CAMPOS_DEL_BURO_DE_PROVEEDOR_INFO_1`):
los hechos se emiten igual, y lo que llega lo decide el catálogo (sección 7).

**Etapa B, hecha en estructura-v25 (2026-11-19, E4).** `process.ts` arma
`comportamientoBancario` y `comportamientoCooperativas` con `perfilDesdeHechos`; la unión del
BIESS (con el tipo y la fecha de fin de la v22 y, desde la v33, el monto, la concesión, la tasa, la cuota estimada y la fuente y el corte del saldo) se mudó a `grupos/comportamiento-bancario.ts`
como `biess.operaciones.detalle`, y `process.ts` perdió sus copias. Con eso entró la única
diferencia que la inversión admite, el **«sin dato»**:

- **El hallazgo.** Con una fuente caída, el perfil escribía lo que trajeron las demás, o 0,
  como si fuera el total («0 operaciones en bancos» de alguien cuyo buró no respondió). Con
  el proveedor rechazando 41 de 52 fuentes, 740 de 3.766 personas estaban en consulta
  incompleta (2026-11-18).
- **La forma.** Un hecho cuya fuente no contestó (o está apagada) no tiene valor y lleva
  `parcial`: lo que dice la regla con las fuentes que sí contestaron (hechos-v2). En el perfil,
  el campo es `null` y el grupo lo lista en `camposSinDato` con ese parcial; sin fuentes
  caídas, la clave no está y el perfil es el mismo de la v24.
- **Quién lee qué.** El modelo y la capacidad de pago leen el valor de antes
  (`conLosValoresDeAntes()`, `_shared/campos-sin-dato.ts`): el mensaje al modelo es el mismo
  byte a byte hasta la versión mayor del marco. La pantalla muestra una fila por fuente sin
  respuesta. El predictor de ingresos no lee el grupo 1. Lo que lee el perfil en SQL lee el
  `null`: en la bandeja y Monitoreo (`refrescar_resumen_por_persona()`, 152) la marca de mora
  pasa por `coalesce` y queda en falso, y la de calificación baja queda en null; las variables
  del Laboratorio (095) y el promedio del Reporte Gerencial (070) lo cuentan como dato
  faltante y no como 0. Las marcas de la bandeja leen bancos y cooperativas, que en el seco
  no faltaron a nadie: no cambian.
- **El seco (2026-11-19, 3.766 personas reales, contra estructura-v24 con el mismo reloj;
  contra la v23 dio lo mismo).**
  Paridad 117.418 de 117.418 campos; 0 registros que no resuelven; 75.414 recuentos, 0 que no
  cuadran. Cambian **672 personas y 4.654 campos**, todos «sin dato» declarados (0 sin
  declarar); con los valores de antes, 0 campos distintos. Por fuente: el BIESS en 672
  (`numeroCreditosFormales`, `tieneCreditoIessBiess`, `operacionesIessBiess`; saldo y mora en
  3: antes ya eran null en las demás), el retail y el registro de
  deudores en 658; bancos, Diners y cooperativas, en nadie. En 3 personas el parcial traía un
  valor (préstamos del BIESS de una fuente, sin la otra); en las demás era 0, false o vacío.
  `recalcular-grupos.mjs --seco` da lo mismo: 3.766 reproducidos, 672 con cambios, todos sin
  dato. Y el detector, con su criterio (el contenido de la fuente), encuentra a las mismas
  672 personas en los perfiles guardados: el `status` y el contenido coinciden en todas.
  Hasta el recálculo, `revisar-crudo.mjs` lo informa como regresión que volvió. Presupuesto:
  p99 2,4 KB en gzip y 1,03 ms.
- **Para la versión mayor del marco.** Que el modelo lea el `null` y la marca en vez del
  valor de antes (sacar la llamada de `armarPerfilDelModelo()`), con su texto en el marco:
  «no se pudo obtener», nunca «no tiene». Y decidir si la capacidad de pago avisa también
  una fuente `faltante` (hoy `fuentesSinConsultar` sólo cuenta `error` y `deshabilitado`).
- **Cómo se mide.** `comparar-hechos.mjs --contra=origin/main` arma cada perfil con el
  `process.ts` anterior y con el de ahora, con el mismo reloj: con los valores de antes
  tiene que dar igual, y sin ellos la única diferencia admitida es la declarada en
  `DIFERENCIAS_ESPERADAS` (`cuando: "sin_dato"`). El detector del crudo
  `dato-de-fuente-sin-respuesta-escrito-como-total` mira el contenido de la fuente (si trae su
  lista), no su `status` como la regla.

### 4.2 Grupo 2: historial con la institución (resumen)

- **Qué es.** Los 7 campos de `comportamientoInterno`, de `basesInternas.personasIncumplimientos`,
  una fila por operación. Hoy se elige UNA (`operacionDelComportamientoInterno`) y las
  demás se pierden.
- **Con hechos.** Todas las operaciones son entidades (`sistema: "institucion"`). Los 7
  campos citan la elegida y llevan las otras en `descartados` con el motivo
  (`cancelada_con_una_vigente`, `vigente_de_menor_saldo`). Códigos: `inst.operacion.estado`,
  `inst.operacion.saldo`, `inst.mora.dias_vigente`, `inst.mora.dias_max`,
  `inst.habito_de_pago`, `inst.perfil_interno`, `inst.es_cliente`.
- **Hechos nuevos que salen solos:** `inst.operaciones.cantidad`, `inst.operaciones.vigentes`,
  `inst.mora.dias_max_entre_todas`.
- **Etapa A hecha (2026-11-20).** `grupos/historial-con-la-institucion.ts`: los 7 campos citan la
  operación elegida y llevan las otras en `descartados` (`cancelada_con_una_vigente`,
  `vigente_de_menor_saldo`, `cancelada_de_menor_tamano`, `empate_gana_el_numero_de_operacion_mas_alto`,
  `empate_total_gana_la_primera`). **D5 (negocio, 2026-11-18): se sigue con UNA sola operación.** Los tres
  hechos nuevos existen, pero no tienen campo del perfil, no llegan al modelo ni a pantalla, y nada los suma.
  Paridad completa contra el perfil sobre las 3.766 personas (26.362 campos, 0 diferencias).
- **Etapa B, hecha en estructura-v29 (2026-11-20, E7).** `process.ts` arma `comportamientoInterno` con
  `perfilDesdeHechos` y perdió su copia de `operacionDelComportamientoInterno`: la regla de la operación elegida
  es `elegirOperacion()` de este grupo, la única implementación. Se sigue con UNA operación (D5): los hechos de
  cantidad y de vigentes no llegan al perfil. El grupo entra a `GRUPOS_EN_ETAPA_B` y a `GRUPOS_CON_SIN_DATO`.
  - **El «sin dato».** Con `basesInternas` caída el perfil escribía `esClienteInterno: false` y el resto en
    null, igual que para alguien que la institución no tiene como cliente, y la tarjeta decía «No es cliente
    interno». Ahora los siete campos son null y el grupo los lista en `camposSinDato` (`esClienteInterno` con
    `false` de parcial); la tarjeta muestra «Base interna: sin dato (la fuente no contestó)». Con la fuente
    contestando y sin operaciones, «no es cliente» sigue siendo un valor.
  - **Quién lee qué.** El modelo y la capacidad de pago leen lo de antes (`conLosValoresDeAntes()`), y el modelo
    sigue sin ver el grupo de quien no es cliente (`perfil-del-modelo.ts`): con la marca, esa persona queda
    igual que antes.
  - **El detector del crudo** (`dato-de-la-institucion-de-fuente-sin-respuesta-escrito-como-total`) mira el
    contenido de la fuente y no su `status`; el de la regla de la operación
    (`comportamiento-interno-de-otra-operacion`) dejó de importar la función de `process.ts` y trae su propia
    puntuación.
  - **El seco (3.766 personas reales, contra estructura-v28).** Paridad 27.010 de 27.010 campos; 0 campos sin
    procedencia, 0 registros que no resuelven y 0 recuentos que no cuadran. Cambian 648 personas, todas por el
    «sin dato» (sólo `esClienteInterno`: los otros seis campos ya eran null), 0 sin declarar; con los valores de
    antes, 0 campos distintos. `recalcular-grupos.mjs --grupos=comportamientoInterno --bloqueo --seco`: 648
    cambian, el crudo reproduce los 3.766 perfiles, el bloqueo da 0 y 0.
- **Riesgos.** El negocio decidió el 2026-11-09 que estas operaciones son historia de pago
  y no deuda, y que se reporta una sola: los hechos nuevos no se suman a nada y no llegan
  al modelo sin su decisión (sección 8). 782 de 2.602 personas tienen más de una
  operación, así que la regla de elección se prueba con casos de dos vigentes, dos
  canceladas y empate. Si la institución también reporta esa operación al sistema, puede
  estar además en bancos: no se une ni se resta, se mide.

### 4.3 Grupo 3: riesgo judicial (resumen)

- **Qué es.** `riesgoJudicialCrediticio` (3), `riesgoJudicialCivil` (11),
  `riesgoSeguridadCiudadana` (2) y la parte de `controles-bloqueo.ts` que lee demandas y
  denuncias. Fuentes: `demandas`, `demandasOfendido`, `denuncias`, `antecedentesPenales`,
  `pensionAlimenticia` y `pensionAlimenticiaProveedorInfo1`.
- **Con hechos.** Cada demanda es una entidad con su `atribucion`, calculada UNA vez con
  el cotejo que hoy usa sólo `delitosDeSeguridadEnDemandas` (estructura-v20). Las
  demandas de cobro, las civiles y las de seguridad ciudadana filtran por ella. Hoy
  `esDemandaDeCobro` y `demandasPorCategoria` no cotejan: dan por propia toda demanda que
  trae la fuente, que busca por nombre.
- **Paridad primero, corrección después.** La etapa A reproduce el perfil de hoy (las de
  cobro sin cotejo) y emite además `jud.cobro.de_otro_demandado.cantidad` y
  `jud.cobro.sin_cotejo.cantidad`. La corrección (no contar las de otro demandado) es una
  diferencia esperada, con su detector del crudo, y la decide el negocio (sección 8).
- **El bloqueo.** `controlesDesdeHechos()` arma el hallazgo de seguridad ciudadana desde
  los mismos hechos, con sus códigos; se compara en seco contra
  `evaluarControlesBloqueo(raw, cedula)` y, cuando da cero, ése pasa a llamarlo. Así deja
  de haber dos lecturas del mismo crudo que coinciden por disciplina.
- **Pensiones.** Dos fuentes unidas por número de proceso; `mismoNombre` queda en un solo
  lugar (hoy está en `process.ts` y repetida en `fuentes-ingreso.ts`).
- **Etapa A hecha (2026-11-20, E6).** `grupos/riesgo-judicial.ts` y `controles.ts`. Reproduce la regla
  vigente, **estructura-v24 (D2)**, y no la de «las de cobro sin cotejo» que describe el punto de arriba, que
  ya se corrigió: una demanda de cobro o civil de otro demandado, o con los apellidos invertidos, no cuenta;
  sin demandado o sin nombre cuenta como «sin cotejo».
  - **Una atribución por demanda.** `atribuirDemandas()` (demandas.ts) devuelve ahora el cotejo de cada
    una (`cotejos`) y es lo único que lo calcula: cada demanda es una entidad `dem-*` con `atribucion`
    (`si`, `no` o `sin_cotejo`, con el cotejo en `detalle`), y las de cobro, las civiles y las de seguridad
    ciudadana filtran por ella. También son entidades las demandas que presentó la persona (`sin_cotejo`: el
    perfil las cuenta todas), las denuncias (por identificación: su cédula entre las partes) y las pensiones.
  - **Códigos.** 22 en `jud.*`, `seg.*` y `dif.jud.pension.deuda`: los 20 campos de los tres grupos del
    perfil más `seg.demandas.posible_homonimo.cantidad` y la diferencia. Los avisos de la v24
    (`jud.cobro|civil.de_otro_demandado.cantidad` y `.sin_cotejo.cantidad`) no llegan al modelo. Cada hecho
    cita las demandas que usó y descarta las otras con su motivo (`demandado_es_otra_persona`,
    `demandado_con_los_apellidos_invertidos`, `figura_con_otro_papel_que_el_de_acusada`,
    `su_cedula_no_figura_en_la_denuncia`...).
  - **Pensiones.** Las dos fuentes se unen por número de proceso y manda el registro de mayor deuda, como en
    process.ts; el que pierde queda en `descartados` y, si su deuda difiere, en `dif.jud.pension.deuda`
    (lectura «revisar»: no hay umbral medido). Medido sobre las 2.567 del respaldo: 209 personas con una
    pensión a su cargo, 190 con alguna que descarta por no ser la obligada, 1 con la misma pensión en las dos
    fuentes con deudas distintas. `pensionAlimenticia` nunca trae al obligado, así que ninguno de sus
    registros cuenta (es la regla de hoy). `mismoNombre()` quedó en un solo lugar, `_shared/mismo-nombre.ts`
    (la copia de `fuentes-ingreso.ts` se sacó; la de process.ts sale en la etapa B).
  - **Fuente caída.** Un hecho cuyas fuentes no contestaron todas no tiene valor y lleva el `parcial` (lo que
    dicen las filas que llegaron). En etapa A `perfilDesdeHechos()` escribe ese parcial, que es lo que process.ts
    escribía en la etapa A; el «sin dato» llegó con la etapa B (abajo). `antecedentesPenales` dice
    «no hay» con `faltante`: no es una falla.
  - **El bloqueo.** `controlesDesdeHechos()` arma los dos hallazgos de seguridad ciudadana
    (`delito_seguridad_ciudadana` y `posible_homonimo_en_demanda_penal`) desde `seg.delito.categorias` y las
    entidades, cada uno con sus códigos en `derivaDe`; los textos los arman los mismos
    `mensajeDelDelitoDeSeguridad()` y `mensajeDelPosibleHomonimo()` (delitos-seguridad.ts). **Desde la etapa B
    lo llama `evaluarControlesBloqueo()`.** Una fuente caída no desbloquea a quien tiene un delito en otra: se lee el parcial.
  - **El seco (2026-11-20, 3.766 personas reales).** Paridad 75.320 de 75.320 campos; 0 campos sin procedencia;
    434.008 registros citados, 0 que no resuelven; 129.416 recuentos, 0 que no cuadran. Bloqueo: **las 3.766
    dan los mismos hallazgos de las dos maneras** (24 con delito propio, que bloquean, y 16 con aviso de posible
    homónimo). Contra lo guardado: 0 perfiles distintos. Peso y tiempo (todos los grupos): p99 5,3 KB en gzip y
    3,4 ms por persona; la que más tiene, 212 entidades, 11,8 KB en gzip y 11 ms.
  - **Etapa B, hecha en estructura-v27 (2026-11-20, E6).** `process.ts` arma `riesgoJudicialCrediticio`,
    `riesgoJudicialCivil` y `riesgoSeguridadCiudadana` con `perfilDesdeHechos` y perdió sus copias del crudo
    (también la de `mismoNombre()` y `esClienteObligadoSupa()`). `evaluarControlesBloqueo()` toma de
    `controlesDesdeHechos()` el hallazgo de seguridad ciudadana y el aviso de homónimo
    (`hallazgosDeSeguridadCiudadana()`, sin `derivaDe`, para que el hallazgo que guarda el análisis y lee el
    modelo sea el mismo de siempre): ya no hay dos lecturas del mismo crudo. Los tres grupos entran a
    `GRUPOS_CON_SIN_DATO`: con una fuente caída el campo es `null` y el grupo lo lista en `camposSinDato` con
    el parcial; el modelo y la capacidad de pago leen lo de antes (`conLosValoresDeAntes()`).
  - **Qué pasa con el control cuando una fuente judicial no contestó (decisión de la etapa B).** Una fuente
    caída no desbloquea a nadie ni bloquea a alguien: el control lee el `parcial` de `seg.delito.categorias`
    y el aviso de homónimo, que es lo que hacía con las filas que llegaban.
    - Con un delito en una fuente que contestó (una demanda propia, una denuncia en que es la acusada, un
      antecedente), **bloquea** aunque otra fuente esté caída: la caída no lo borra.
    - Sin delito en las que contestaron y con demandas o denuncias caídas, **no sale hallazgo**: no se
      bloquea por lo que no se pudo mirar, y tampoco queda «limpia». `demandas`, `denuncias` y
      `antecedentesPenales` son obligatorias (`calidad-de-la-consulta.ts`), así que la consulta queda
      incompleta, el modelo no corre y, si luego otro hallazgo bloquea, se niega por control sin modelo.
      Reconsultar la fuente es lo que lo resuelve.
    - La pantalla no esconde un delito parcial tras el «sin dato»: muestra «Categorías (según las fuentes que
      contestaron)». Por eso, con la denuncia caída y un antecedente por extorsión, el analista ve el
      «sin dato» y la categoría que sí consta.
    - Qué fuente marca qué: `demandas` marca los cinco campos de cobro, los cinco de demandas civiles y los
      dos de seguridad; `demandasOfendido`, `numeroDemandasComoOfendido`; `pensionAlimenticiaProveedorInfo1`, los
      siete campos de pensión; `denuncias`, los dos de seguridad. `antecedentesPenales` dice «no hay» con
      `faltante` y no es una falla. **Una fuente cuyos registros nunca cuentan no deja un campo sin dato:**
      `pensionAlimenticia` (pn_supa) no trae al obligado y `esClienteObligadoSupa()` sólo cuenta un registro con
      `obligadoPrincipal`; en las 3.766 personas reales trae 668 registros en 488 personas, **ninguno con
      obligado**, así que ninguno cuenta. Que caiga no cambia lo que se sabe: sus registros se siguen leyendo
      y descartando con su motivo (`FUENTES_QUE_NUNCA_CUENTAN`, `riesgo-judicial.ts`), pero las pensiones
      quedan «sin dato» sólo si cae `pensionAlimenticiaProveedorInfo1` (o las dos). Si algún día pn_supa trae
      `obligadoPrincipal`, sale de esa lista.
  - **El seco de la etapa B (2026-11-20, 3.766 personas reales, contra estructura-v26).** Paridad de los
    hechos contra el perfil nuevo: 221.204 de 221.204 campos (todos los grupos con códigos); 0 campos sin
    procedencia; 441.999 registros citados, 0 que no resuelven; 133.332 recuentos, 0 que no cuadran.
    **Bloqueo:** el resultado entero del control (hallazgos, si bloquea y el tope de la salida) de ahora contra
    el de origin/main da lo mismo en 3.766 de 3.766 (24 bloquean y 16 llevan el aviso de homónimo): 0 y 0.
    **El «sin dato»:** cambian 768 personas y 12.721 campos, todos declarados como «sin dato»; 0 sin declarar;
    con los valores de antes, 0 campos distintos (lo que leen el modelo y la capacidad). Por campo: seguridad
    ciudadana 745 personas, pensiones **668** (705 antes de la regla de pn_supa: 37 personas sólo tenían caída
    esa fuente), demandas que presentó 663, demandas (cobro y civiles) 656. `deudaPensionAlimenticia` ya era
    `null` sin pensiones: se marca en 668 y no cambia en ninguna. El parcial judicial no trae nada en ninguna
    persona (el único que traía algo era la pensión de pn_supa): el bloqueo no se mueve.
- **Riesgos.** El cotejo por nombre tiene falsos negativos (apellidos invertidos, nombres
  abreviados): lo que no se puede atribuir va como `sin_cotejo`, nunca como «no es de
  ella». Hay personas con hasta 205 registros entre demandas y denuncias: la respuesta a
  la pantalla va paginada. Una demanda de cobro de hace quince años pesa hoy igual que una
  de este año: `sen.recencia.demanda_de_cobro` lo hace medible, pero qué se hace con eso
  es del marco.

### 4.4 Grupo 4: laboral e ingresos (resumen)

- **Qué es.** `laboral` (33 campos), `fuentesIngreso` (13 y su detalle) y lo que comparten
  con `tributario`. Es el grupo más acoplado: ocho fuentes, tres de ellas del IESS
  hablando de los mismos empleos, y `fuentes-ingreso.ts` (1.386 líneas) lee el crudo por
  rutas propias y tiene su versión.
- **Con hechos.** Tres archivos: `empleo.ts` (el empleo actual, la antigüedad, el
  historial), `actividad-con-ruc.ts` (el RUC, los establecimientos, el estado de la
  actividad) e `ingresos.ts`. Entidades: `empleo` (una por empleador y fecha de ingreso,
  con una vista por cada fuente que lo vio) y `establecimiento`.
- **Lo que queda dicho por primera vez.** De qué fuente salió el empleo actual
  (`lab.empleo_actual.fuente`: mecanizado o aportes); hoy el perfil no lo guarda y de eso
  dependen el cargo vigente y los datos del empleador. Cuál es el RUC de referencia cuando
  hay más de uno. Qué registros sostienen el salario más alto.
- **La calidad importa acá más que en ningún otro grupo.** Un aporte que paga un empleador
  es `confirmado_por_tercero`; el de quien es su propio patrono o afiliado voluntario es
  `declarado`; el ingreso de un RUC sale de lo que la persona declaró al SRI. Es la base de
  la escalera del ingreso, que tiene su propio diseño en la ola 2: `ingresos.ts` espera a
  ese diseño.
- **Riesgos.** (1) Los subcampos de `fuentesIngreso.detalle` no están mapeados línea por
  línea: hay que terminar el mapa antes de empezar. (2) El predictor de ingresos arma sus
  variables desde el perfil (`variables-de-ingreso.ts`): la paridad del perfil tiene que
  ser exacta, o el predictor cambia sin que nadie lo decida. (3) `obligado` se compara con
  «SI» en `fuentes-ingreso.ts` y con «S», «SI», «N» y «NO» en `ruc.ts`: unificarlo es un
  cambio de regla y se mide. (4) La antigüedad a propósito no cruza aportes con mecanizado;
  el diseño lo respeta y lo deja como regla con nombre. (5) Es el grupo donde más pesa el
  reloj.

#### 4.4.1 El mapa del grupo (2026-11-20, antes de escribir código)

El riesgo (1) está cerrado: abajo está cada campo de `laboral`, de `fuentesIngreso` con su
`detalle` y de `tributario`, con la fuente que lee, la regla y de dónde sale hoy. Se hizo
leyendo `process.ts` (532 a 1022) y `fuentes-ingreso.ts` línea por línea, sin medir nada nuevo.

**Cómo se parte.** El grupo no entra en un solo PR razonable: `laboral` son 33 campos y
`fuentesIngreso` otros 12 más diez del `detalle`, con 1.386 líneas de reglas y textos que
arman un segmento. Etapa A en dos PR, en este orden:

1. **Empleo y actividad con RUC** (`empleo.ts` y `actividad-con-ruc.ts`): los 33 campos de
   `laboral`.
2. **Ingresos** (`ingresos.ts`): `fuentesIngreso` y su `detalle`. Va después porque lee las
   mismas filas del IESS con un lector propio (abajo, «Dos lectores del mismo crudo»), y su
   paridad es sobre textos (`motivoSegmento`, `paraConfirmar`) además de cifras.

**Las fuentes** (clave de `FUENTES`, lista, cuántas filas y qué dice «no hay»; en todas «no
hay» es la lista vacía con `status: "ok"`):

| Fuente | Lista | Qué es una fila | Quién la lee hoy |
|---|---|---|---|
| `basesInternas` | `tiess` | un aporte mensual al IESS por empleo (`anio`, `mes`, `rucEmp`, `nomEmp`, `tipEmp`, `salario`, `fecIng`, `fecSal`, `ocupacion`) | `laboral`, `fuentesIngreso` |
| `trabajoHistoricosMecanizado` | `mecanizadoEmpleados` | un registro por mes y empleo (`baseDate` «aaaa-mm», `rucEmpresa`, `nombreEmpresa`, `personaIngreso.valor`, `cargo.nombre`) | `laboral` |
| `trabajoHistoricos` | `trabajosHistoricos` | un empleo, casi siempre viejo (`personaTrabajo.fechaIngreso` en ms, `personaPatrono.identificacion`, `situacionLegal`, `tipoCompania`, `fechaConstitucion`) | `laboral` |
| `empleados` | `empleados` | la nómina que paga la persona (`ci`, `nomAfi`, `salario`, `anio`, `mes`) | `laboral`, `fuentesIngreso` |
| `contribuyente` | `datosContribuyente` | un registro de RUC (`ruc`, fechas de inicio, cese, reinicio, `obligado`, `observ_solicitud_suspension`) | `laboral`, `tributario`, `fuentesIngreso` |
| `establecimientoActEconomica` | `datosEstablecimientoActEco` | un establecimiento (`num_establecimiento`, `estado_establecimiento`, `fech_cierre`, `act_economica`) | `laboral`, `fuentesIngreso` |
| `cumplimientoPatronal` | `afiliaciones` | una afiliación patronal (`obligaciones`) | `laboral` |
| `administraciones` | `administraciones` | un cargo de administrador de una compañía | `laboral` (sólo `esEmpleadorOAdministrador`) |
| `sriImpuestoRenta` | `data[0].impuestosISD` y `.impuestosRenta` | un año fiscal | `tributario`, `fuentesIngreso.detalle` |
| `jubilados` y `servicioMilitarOPolicial` | `trabajos` y las afiliaciones ISSFAC/ISSPOL | una jubilación o una afiliación | sólo `fuentesIngreso` |
| `pensionAlimenticia` (y la del proveedor) | `supas` | un proceso | sólo `fuentesIngreso` (la que **percibe**) |
| `general` | `personaNatural.nombre` | el nombre, para el cotejo de apellidos y del propio patrono | `laboral`, `fuentesIngreso` |

**Dos lectores del mismo crudo** (medidos al leer; la paridad los reproduce tal cual y no se
unifican en esta etapa, cada uno es una diferencia que el negocio no ha decidido):

- Los aportes: `process.ts` lee `basesInternas.data.tiess`; `fuentes-ingreso.ts`, `basesInternas.data.data ?? basesInternas.data`.
- Los establecimientos: `process.ts` lee sólo `datosEstablecimientoActEco`; `fuentes-ingreso.ts`
  junta **todas** las listas de `data`. Como `reglaDeTrabajo()` (que usa la antigüedad en el empleo
  actual de `laboral`) es de `fuentes-ingreso.ts`, esa antigüedad depende del segundo lector.
- Los registros de RUC: `process.ts` mira todos y toma `[0]` de referencia aunque sea un cascarón
  (sin `ruc`); `fuentes-ingreso.ts` descarta los cascarones antes.
- Un «empleo» se agrupa de **tres maneras**: la antigüedad por `nomEmp|fecIng`, la continuidad por
  `rucEmp|fecIng|inicio posible` y los vínculos del detalle por `rucEmp ?? nomEmp|fecIng`. La entidad
  `empleo` (RUC comparable o nombre normalizado, más la fecha de ingreso) es una cuarta y no
  reemplaza a ninguna: las reglas conservan la suya, con nombre.
- «Obligado a llevar contabilidad»: `ruc.ts` entiende «SI», «S», «NO» y «N»; el indicio de ingreso mayor y el
  tamaño del negocio de `fuentes-ingreso.ts`, sólo «SI» hasta fuentes-v12. Desde la v13 (F16, 2026-12-23) usan la misma función.

**El reloj.** En `laboral` mandan seis lugares: `ahoraActividad` (antigüedad de la actividad y del empleo),
`dentroUltimos3Meses` (el empleo actual confiable), `mesesDesdeUltimaEvidenciaActiva`, `aniosDesdeMs` (con
`Date.now()`) y dos más dentro de esos. Con hechos los seis toman `contexto.fechaDeLaConsulta`. `fuentes-ingreso.ts`
no usa reloj: su corte es un parámetro (`contexto.corteIess`, el argumento de `buildStandardProfile`; vacío, el
`CORTE_IESS_CONOCIDO`) y el último mes del propio cliente.

**La calidad.** Un aporte que paga un empleador (código de empleador público, privado, doméstico, agrícola o
diplomático, y el patrono distinto de la persona) es `confirmado_por_tercero`; el de quien es su propio patrono
(su RUC es su cédula más 001) o aporta por cuenta propia (códigos 3, 8, 24, 30, 31, 32, 34: afiliado voluntario,
artesano, RISE, sin relación de dependencia) es `declarado`. Un hecho que junta filas de las dos clases toma la más
débil (`declarado`). La nómina que paga la persona y su tipo de empleador son `declarado`: los reporta ella como
empleadora. El RUC, sus fechas, sus establecimientos y su obligación de contabilidad los informa el SRI
(`confirmado_por_tercero`); lo que sale de una regla nuestra (la antigüedad, si el RUC está activo, el estado de la
actividad, de qué fuente salió el empleo actual) es `calculado`.

##### `laboral` (33 campos), campo por campo

«Reloj» marca los que hoy leen `new Date()`. `r` es el registro que cita el hecho. Las fuentes que no
contestaron dejan el hecho sin valor, con el `parcial` que el perfil escribe hoy.

| Campo del perfil | Código | Fuentes | Regla de hoy | Qué cita (`r`) y qué queda dicho |
|---|---|---|---|---|
| `empleosActuales` | `lab.empleos_actuales` | mecanizado, `tiess` | los registros del último mes del mecanizado si es de los últimos 3 meses (reloj) y no anterior al corte del IESS; si no, los aportes de `tiess` de ese corte | `r`: las filas que dieron cada empleo. **Nuevo: `lab.empleo_actual.fuente`** (`mecanizado`, `aportes` o `ninguna`), que el perfil no guarda y de la que dependen el cargo y los datos del empleador. Calidad por fila |
| (nuevo) | `lab.empleo_actual.fuente` | mecanizado, `tiess` | la elección de arriba | `calculado`; regla `emp.actual@1` |
| `empleadorConApellidoDelCliente` | `lab.empleador_con_apellido_del_cliente` | las del empleo actual, `general` | `relacionConEmpleador()` sobre cada empleo actual; `true` si alguno comparte | `calculado`; sin empleo, `no_aplica` |
| `clienteEsSuPropioEmpleador` | `lab.cliente_es_su_propio_empleador` | ídem | ídem, sobre el RUC del patrono y, sin RUC, el nombre | `calculado`; es lo que hace `declarado` al aporte |
| `numeroEmpleadoresUltimos24Meses` | `lab.empleadores.ultimos_24_meses` | `tiess` | nombres de empleador distintos con `mesesDesdeUltimaEvidenciaActiva` ≤ 24 (reloj) | una fila por nombre distinto; recuento por conteo |
| `ingresoPromedioUltimos6Meses` | `lab.ingreso.promedio_6_meses` | mecanizado | se suma por mes y se promedian los 6 últimos meses que caen en los 12 que terminan en el corte del IESS (`emp.promedio@2`, estructura-v43) | las filas de esos 6 meses (`personaIngreso`) |
| `esEmpleadorOAdministrador` | `lab.es_empleador_o_administrador` | `empleados`, `administraciones` | hay nómina (sin la propia persona) o un cargo de administrador | la primera fila que lo hace cierto; la propia persona en la nómina va en `descartados` (`es_la_propia_persona`) |
| `numeroEmpleadosRegistrados` | `lab.empleados.cantidad` | `empleados`, `general` | cédulas distintas de la nómina sin la propia persona | una fila por cédula; `declarado` |
| `tipoEmpleador` | `lab.tipo_empleador` | `empleados` | el `tipEmp` de la **primera** fila de la nómina, aunque sea la propia persona | esa fila; `declarado` |
| `obligacionesPatronalesEnMora` | `lab.obligaciones_patronales_en_mora` | `cumplimientoPatronal` | alguna afiliación cuyo texto de obligaciones no dice «NO REGISTRA» ni empieza con «NO » | las filas en mora, o todas |
| `historialEmpleosRegistrados` | `lab.empleadores.historial` | historial, mecanizado, `tiess` | empleadores distintos entre las tres: manda el RUC, un registro sin RUC se une al de igual nombre comparable | una fila por empleador (`emp.historial@1`); cada fila con su fuente. Las tres fuentes en una entidad `empleo` |
| `salarioMasAltoRegistrado` | `lab.salario.mas_alto` | historial, mecanizado, `tiess` | el máximo de los salarios positivos de las tres | **Nuevo: qué registros lo sostienen**, uno por fuente que llega a ese valor. Calidad: la más débil de los citados |
| `cargoVigente` | `lab.cargo.vigente` | las del empleo actual | el cargo del empleo actual de mayor `salarioAprox`, entre los que tienen cargo | la fila de ese empleo |
| `empleadorVigenteSituacionLegal` | `lab.empleador_vigente.situacion_legal` | historial, las del empleo actual | del registro del historial con más reciente `fechaIngreso` **cuyo RUC es el de un empleo actual** | esa fila; el criterio (un RUC de 10 dígitos es cédula + 001) queda en `emp.vigente@1` |
| `empleadorVigenteTipoCompania` | `lab.empleador_vigente.tipo_compania` | ídem | ídem | ídem |
| `empleadorVigenteAntiguedadAnios` | `lab.empleador_vigente.antiguedad_anios` | ídem | `aniosDesdeMs(fechaConstitucion)` (reloj, `Date.now()`) | ídem; `calculado` |
| `empleadoresJuridicos` | `lab.empleadores.juridicos` | ídem | RUC distintos de persona jurídica entre los del historial que son de un empleo actual; `null` si no hay ninguno | una fila por RUC |
| `antiguedadEmpleoActualMeses` | `lab.antiguedad.empleo_actual_meses` | `tiess`, contribuyente, establecimientos | de los empleos sin salida con ≥ 3 aportes, evidencia de los últimos 3 meses (reloj) y último mes entre los empleos que `reglaDeTrabajo()` acepta: el más largo, desde el ingreso (o el inicio del RUC) hasta el último aporte | la última fila del empleo que gana. **Regla con nombre `emp.antiguedad@1`: no cruza aportes con mecanizado, a propósito (riesgo 4)** |
| `duracionEmpleoMasLargoMeses` | `lab.duracion.empleo_mas_largo_meses` | `tiess`, contribuyente, establecimientos | el empleo (`nomEmp|fecIng|fecSal`) más largo, hasta la salida o el último aporte, sólo si es trabajo (`reglaDeTrabajo()`, estructura-v39) | la fila del último aporte de ese empleo |
| `tieneRucActivo` | `ruc.activo` | contribuyente, establecimientos | `rucActivo()` de `ruc.ts` sobre alguno de los registros | `calculado`; los registros activos, o todos |
| `tieneEstablecimientoActivo` | `ruc.establecimiento.activo` | ídem | el mismo valor | ídem |
| `esIndependiente` | `lab.es_independiente` | ídem | el mismo valor | ídem |
| `fechaInicioActividadesRuc` | `ruc.fecha.inicio_actividades` | contribuyente | del RUC de referencia | el registro de referencia |
| `fechaCeseActividadesRuc` | `ruc.fecha.cese` | ídem | el cese más reciente, incluido el temporal | ídem |
| `fechaReinicioActividadesRuc` | `ruc.fecha.reinicio` | ídem | | ídem |
| `numeroEstablecimientosActivos` | `ruc.establecimientos.activos` | establecimientos, contribuyente | los abiertos, y 0 si el RUC no está activo | los abiertos; con 0, la respuesta de la fuente |
| `numeroEstablecimientosInactivos` | `ruc.establecimientos.inactivos` | ídem | el resto | los demás |
| `tieneEstablecimientosRegistrados` | `ruc.establecimientos.registrados` | establecimientos | hay alguno | el primero |
| `estadoActividadEconomica` | `ruc.actividad.estado` | contribuyente | los 5 casos de la nota de `process.ts` | `calculado`; el RUC de referencia |
| `antiguedadUltimaEtapaActivaMeses` | `ruc.actividad.antiguedad_ultima_etapa_meses` | ídem | del inicio o reinicio hasta hoy (reloj) o hasta el cese | ídem |
| `mesesInactivoActividadEconomica` | `ruc.actividad.meses_inactivo` | ídem | desde el cese hasta hoy (reloj) | ídem |
| `tipoUltimoCeseRuc` | `ruc.cese.tipo` | ídem | cancelación, suspensión definitiva o temporal | ídem |
| `rucDepuradoPorElSri` | `ruc.depurado_por_el_sri` | ídem | `ruc.ts`: la baja de oficio por depuración | ídem |
| `obligadoALlevarContabilidadRuc` | `ruc.obligado_contabilidad` | ídem | `ruc.ts` (riesgo 3: «SI», «S», «NO», «N») | ídem |
| (nuevo) | `ruc.referencia.numero` | ídem | **Cuál es el RUC de referencia cuando hay más de uno**: el primero activo, y si ninguno, el `[0]` | identificador (no llega al modelo); los demás registros van en `descartados` con `no_es_el_de_referencia` |

**Entidades.** `empleo` (`emp-*`): una por empleador y fecha de ingreso, con una vista por cada fuente que la ve.
El empleador es su RUC comparable (un RUC de 10 dígitos es cédula + 001) o, sin RUC, su nombre normalizado
(`nombreComparable`); la fecha de ingreso es `fecIng` (aportes) o `fechaIngreso` en milisegundos (historial,
mecanizado). Sus atributos dicen el último salario, el último mes, si es su propio patrono y la calidad. La unión es
`emp.union@1` y **no cambia ningún campo**: cada campo conserva su agrupación (arriba). También `establecimiento`
(`est-*`): el RUC más el número de establecimiento, con su estado, sus fechas y si está abierto según `ruc.ts`.

**Diferencias.** `dif.lab.salario_del_mes`: el salario del último mes en que el mecanizado y los aportes ven el
mismo empleo. Manda la fuente de la que salió el empleo actual (`lab.empleo_actual.fuente`) y la otra cede; sale
`revisar` si difieren en un dólar o más (el 2026-09-24 coincidían en 272 de 272). `dif.ruc.estado`: RUC activo por
fechas sin ningún establecimiento abierto.

##### `fuentesIngreso` (el segundo PR)

Fuente única, `analizarFuentesIngreso()`; su versión es `FUENTES_INGRESO_VERSION` (`fuentes-v11`).

| Campo | Qué lee | Regla |
|---|---|---|
| `corteIessUsado`, `corteDesactualizado` | `tiess`, `contexto.corteIess` | el corte pasado; si el cliente trae un mes posterior, el del cliente |
| `apareceEnUltimoCorte`, `cortesDesdeLaDesvinculacion` | `tiess` | último mes del cliente contra el corte |
| `fuentes[]` | `tiess` del corte, `jubilados`, ISSFAC/ISSPOL, pensión percibida, RUC, nómina | una por aporte vigente (naturaleza por el código de `tipEmp`; **cuenta propia si el patrono es ella**), más jubilación, servicio activo o pensión del régimen especial, pensión percibida, actividad propia (RUC activo sin aporte propio) y actividad empresarial (nómina mayor que lo reportado). Cada una con su `evidencia`: `reportada_por_tercero`, `autodeclarada_en_minimo`, `autodeclarada_sobre_minimo` o `indirecta` |
| `pisoIngresoMensualReportado` | las anteriores | suma de los montos con naturaleza |
| `senalesDeEscala[]` | nómina, RUC, establecimientos | «nómina que paga» (mes más reciente), «obligado a llevar contabilidad» (**sólo «SI»**), «establecimientos activos» |
| `segmento`, `estadoSegmento`, `motivoSegmento` | todo lo anterior | árbol de 9 ramas; el motivo es texto |
| `paraConfirmar[]` | segmento y fuentes | texto |
| `detalle.aportesPorMes`, `mesesConAporteUltimos12/24`, `promedioUltimos6/12`, `totalHace12Meses` | `tiess` de los 24 meses al corte | suma por mes, `montoValido` (> 0), promedios a centavos |
| `detalle.vinculos[]` | `tiess` | un empleador por fecha de ingreso (`rucEmp ?? nomEmp|fecIng`) |
| `detalle.continuidadLaboral` | `tiess`, RUC | empleos con `reglaDeTrabajo()`, huecos tolerados de 2 meses, meses que el proveedor no publicó |
| `detalle.actividadesEconomicas[]` | **todas** las listas de `establecimientoActEconomica` | única por actividad y nombre comercial |
| `detalle.impuestoRentaPorAnio[]` | `sriImpuestoRenta` | año, formulario, causado y en relación de dependencia |

Lo que `ingresos.ts` tiene que decir por primera vez: el aporte de un empleador es `confirmado_por_tercero` y el de
quien es su propio patrono o aporta por cuenta propia es `declarado` (es la regla de `evidencia` de cada fuente); el
monto de un RUC viene de lo que la persona declaró al SRI (`declarado`); y cada `fuentes[]` cita las filas de las que
sale. Sus textos (`motivoSegmento`, `paraConfirmar`, `detalle` de cada fuente) no se reescriben: la paridad los
compara tal cual, y por eso se hace aparte.

##### `tributario` (grupo posterior; sólo lo que toca a este)

`pagaISD`, `montoMaximoISD`, `fechaMasRecienteISD`, `generaImpuestoRenta`, `montoMaximoImpuestoRenta` y
`fechaMasRecienteImpuestoRenta` salen de `sriImpuestoRenta` y quedan para el archivo `tributario.ts`.
`esAfiliadoUnipersonal` (algún registro de RUC cuyo número empieza con la cédula) lee el RUC como `ruc.ts` y se
mapea con `actividad-con-ruc.ts` cuando se haga ese grupo: hoy no está en ninguno de los dos PR.

##### Reglas que mezclan (cada una necesita un caso en que aplica y uno en que no)

`emp.actual@1` (mecanizado o aportes), `emp.union@1` (una entidad por empleador y fecha de ingreso), `emp.historial@1`
(empleadores distintos entre las tres fuentes), `emp.salario_mas_alto@1`, `emp.vigente@1` (el historial sólo si el RUC
es el de un empleo actual), `emp.antiguedad@1` (sin cruzar fuentes), `emp.promedio@2` (el ingreso promedio descarta los
meses de hace más de un año) y `ruc.referencia@1`.

##### Etapa A, primer PR: hecha (2026-11-20)

`grupos/empleo.ts` y `grupos/actividad-con-ruc.ts`: los 33 campos de `laboral`, con sus 35 hechos
(los 33 más `lab.empleo_actual.fuente` y `ruc.referencia.numero`), las dos diferencias (`dif.lab.salario_del_mes` y
`dif.ruc.estado`), las entidades `empleo` y `establecimiento` y los ayudantes de fecha de `process.ts` copiados a
`reloj.ts` con `ahoraDe(contexto)` como «hoy». `process.ts`, `fuentes-ingreso.ts` y el perfil no cambian.

- **Paridad (2026-11-20, 3.766 personas reales, el último perfil de cada una, con el reloj en su captura):**
  124.278 campos de `laboral` iguales de 124.278 (el seco los cuenta dos veces, 248.556 de 248.556, porque el perfil
  de los dos archivos es el mismo grupo); 0 campos sin procedencia; 605.663 registros citados, 0 que no resuelven;
  150.882 recuentos independientes, 0 que no cuadran. Sobre el respaldo del 2026-10-03 (2.567 personas), lo mismo:
  169.422 de 169.422. Contra `origin/main` (estructura-v26) 0 personas con un campo distinto: no hay versión nueva
  de la estructura ni recálculo.
- **Presupuesto.** El documento completo de hechos (todos los grupos): p99 7,6 KB en gzip y 3,86 ms por persona,
  contra 16 KB y 50 ms. Desde la etapa B del grupo 1 `process.ts` llama a `derivarHechos` en cada perfil, así que
  estos archivos corren ya en producción; la prueba de Deno corre una entrada con campos de tipo raro y no se cae, y
  un error en un grupo en etapa A no rompe el armado (abajo).
- **Lo que quedó dicho por primera vez** (respaldo, 2.567 personas): el empleo actual sale del mecanizado en 1.730,
  de ninguna fuente en 836 y de los aportes en 0 (con un corte del IESS de ese día los aportes sólo toman su lugar
  si el mecanizado es viejo o anterior al corte); 1 persona no tuvo respuesta del mecanizado. El empleo actual es
  `declarado` en 500 de esas 1.730 (el patrono es ella o aporta por cuenta propia). Hay 12.585 entidades `empleo`
  (2.198 vistas por las tres fuentes, 5.447 por dos) y 1.120 personas con algún empleo propio. El salario más alto
  lo sostienen el mecanizado y los aportes juntos en 1.709, el historial solo en 345 y las tres fuentes en 309.
- **Las diferencias.** `dif.lab.salario_del_mes` da 0 en 2.567: los aportes y el mecanizado coinciden en el mes
  que ven los dos (como el 272 de 272 del 2026-09-24). `dif.ruc.estado` sale 104 veces: 101 con un establecimiento
  abierto y el RUC cesado (el registro sin actualizar de la v7, `esperada`) y 3 con el RUC vigente y todos los
  establecimientos cerrados (`revisar`). Ninguna cambia un campo.
- **El resguardo de la etapa A.** `derivarHechos` envuelve en `try/catch` a cada grupo que todavía no alimenta el
  perfil (todos menos `GRUPOS_EN_ETAPA_B` de `indice.ts`: hoy el 1 y el 3 (estructura-v27)): si falla,
  ese grupo no emite nada (`emisor.marca()` deshace lo que alcanzó a emitir, claves incluidas), el error queda en
  `console.error` con el grupo y el mensaje, sin datos de la persona, y el resto sigue. Un grupo en etapa B falla
  como hoy, porque el perfil depende de él. Con `{ estricto: true }` fallan todos: lo usan `comparar-hechos.mjs` y
  `probar-crudos-sinteticos.mjs`, para que un grupo caído no pase en silencio en un seco. Un grupo nuevo en etapa B se
  suma a `GRUPOS_EN_ETAPA_B` junto con su entrada en `GRUPOS_CON_SIN_DATO`.
- **Decisiones de esta etapa, revisables.** La nómina que paga la persona y su tipo de empleador son `declarado`;
  el cumplimiento patronal y el RUC, `confirmado_por_tercero`; el estado del RUC y las antigüedades, `calculado`.
  Los códigos de empleador 3, 8, 24, 30, 31, 32, 34 y 35 son afiliación propia (una prueba los compara con
  `fuentes-ingreso.ts`). La unión por RUC une un registro sin RUC con el empleador de igual nombre comparable
  (la regla de `empleadoresDistintos`).
- **Lo que no se hizo.** `ingresos.ts` (segundo PR), `tributario.ts` y `esAfiliadoUnipersonal`. El campo
  `lab.empleo_actual.fuente` todavía no llega a ninguna parte: no hay campo del perfil y el cargo vigente sigue
  saliendo de la regla de `process.ts`. La etapa B de este grupo espera a que `ingresos.ts` use los mismos hechos.

##### Etapa A, segundo PR: hecha (2026-11-20)

`grupos/ingresos.ts`: `fuentesIngreso` y su `detalle` (hechos-v4). **Los valores salen de
`analizarFuentesIngreso()`, la misma función que usa `process.ts`, llamada desde el grupo: no se copia** (son 1.386
líneas de reglas y de textos que leen el analista y el modelo). Lo que el grupo agrega es lo que esa función no dice: qué
filas del crudo sostienen cada cifra, de quién es el aporte y dos lecturas nuevas. La etapa B mueve las reglas a este
archivo y borra la llamada de `process.ts`. `process.ts` y `fuentes-ingreso.ts` no cambian.

- **Los hechos.** 25 códigos: los 12 campos de `fuentesIngreso` y los 10 del `detalle` (la continuidad laboral es un
  hecho de unidad `objeto`: es lo que sube `HECHOS_VERSION` a `hechos-v4`, y `perfilDesdeHechos` arma el `detalle`
  anidado desde códigos con punto), más tres nuevos: `ing.reportado.por_tercero`, `ing.reportado.autodeclarado` y
  `dif.ing.obligado`.
- **La calidad.** El aporte de un empleador es `confirmado_por_tercero`; el de quien es su propio patrono o aporta por
  cuenta propia, `declarado`; el impuesto a la renta, `declarado` (lo declaró al SRI); el segmento, el estado, el motivo
  y una actividad propia deducida del RUC, `calculado`. Un hecho que junta de las dos clases toma la más débil.
  `ing.reportado.mensual` cita los aportes del corte que suman (`salario`) y deja en `descartados` los que llegaron sin
  monto; `ing.reportado.por_tercero` y `.autodeclarado` lo parten según la evidencia de cada fuente.
- **Una diferencia que ya existía y no se veía.** `dif.ing.obligado`: el registro del RUC con «S» es obligado a
  contabilidad para `ruc.ts` y no para `fuentes-ingreso.ts` (que compara sólo «SI»). Se reproduce tal cual (riesgo 3: va con
  la versión mayor del marco, F16) y ahora se cuenta. **Resuelta en fuentes-v13 (2026-12-23):** las dos leen igual y la diferencia se retiró.
- **Paridad (2026-11-20, 3.766 personas reales, reloj en su captura).** 48.958 campos iguales de 48.958 (13 por persona,
  con `detalle` como uno); 0 sin procedencia; 1.054.503 registros citados, 0 que no resuelven; 159.241 recuentos
  independientes, 0 que no cuadran; contra `origin/main` (estructura-v27) 0 cambios. Con otros cortes del IESS (2026-05,
  2026-08, 2026-10, 2026-12 y vacío, sobre 700 personas, con 468 cortes desactualizados en el primero): 0 diferencias.
  El seco también compara contra lo guardado (informativo, no decide nada): los 3.766 perfiles difieren de lo rearmado,
  por el corte con que se armó cada uno (1.763) y porque los reclasificados llevan `detalle.recalculo` (293 de los 300
  perfiles más recientes).
- **Presupuesto.** El documento completo de hechos (todos los grupos, con éste): p99 9,6 KB en gzip y 4,28 ms por
  persona, contra 16 KB y 50 ms; el máximo, 15,2 KB y 15,75 ms. Con el grupo anterior eran 7,6 KB y 3,86 ms: este grupo
  suma unos 2 KB al p99 porque cita las filas de los 24 meses del detalle.
- **Lo que mostró (respaldo del 2026-10-03, 2.567 personas).** Segmentos: dependiente privado 952, independiente 1.010,
  público 280, jubilado 94 y con ingreso adicional 141, informal o sin actividad 46, ingresos mixtos 22 y el resto 22.
  498 personas tienen algo autodeclarado (469 sólo eso) y 1.253 algo que paga un empleador. `dif.ing.obligado` sale en 4
  personas. Ninguna tiene los aportes con la forma `basesInternas.data.data` (0 en las 3.766): si apareciera, el grupo cita la
  respuesta entera en vez de las filas.
- **Lo que no se hizo.** Mover las reglas (etapa B), `tributario.ts` y `esAfiliadoUnipersonal`. Los textos del segmento
  (`motivoSegmento`, `paraConfirmar`) siguen siendo de `fuentes-ingreso.ts`.

##### Etapa B, parte laboral: hecha en estructura-v30 (2026-11-20, E7)

`process.ts` arma `laboral` (los 33 campos) con `perfilDesdeHechos` y perdió sus copias: el empleo actual, la antigüedad,
el historial, el RUC de referencia y el estado de la actividad viven en `empleo.ts` y `actividad-con-ruc.ts`, una sola
implementación. La capa de hechos se deriva ahora antes de `identidad` (la parte laboral es la primera en usarla). Los grupos
`empleo` y `actividadConRuc` entran a `GRUPOS_EN_ETAPA_B` y `laboral` a `GRUPOS_CON_SIN_DATO`. **`fuentesIngreso` NO entra en
este PR**: sigue saliendo de `analizarFuentesIngreso()` en `process.ts` y la etapa B de `ingresos.ts` es el siguiente PR.

- **La decisión de `ingresos.ts`.** Las reglas de `fuentes-ingreso.ts` (1.386 líneas, con su versión y los textos que lee el
  analista) **no se mudan**: se mantiene `analizarFuentesIngreso()` como la única implementación y el grupo `ingresos` la
  llama (nunca una copia). Lo que sí hace la etapa B es que `process.ts` deje de llamarla por su cuenta y tome `fuentesIngreso`
  de los hechos, para que no corra dos veces (hoy corre dos: una en `process.ts` y otra, dentro del resguardo de la etapa A,
  en `ingresos.ts`). Ese cambio va en el PR de `fuentesIngreso`, no en éste: sus lectores son otros (la bandeja, Monitoreo y
  Fuentes de ingreso leen `fuentes_ingreso` del resumen, y las pantallas leen `fuentesIngreso.fuentes` como lista).
- **El «sin dato».** Con una fuente que no contestó el campo es null y el grupo lo lista en `camposSinDato` con lo que
  escribía la v29. Hasta la v29 el perfil decía «sin empleo», 0 empleadores o «sin RUC» de alguien a quien no se pudo
  mirar. La tarjeta muestra una fila por fuente («Empleo y aportes del IESS», «Nómina de empleados», «RUC y
  establecimientos (SRI)», «Cumplimiento patronal») con «sin dato (la fuente no contestó)». El RUC de referencia lee
  las dos fuentes (`contribuyente` y `establecimientoActEconomica`: `rucActivo()` mira los establecimientos): con una de las
  dos caída, los 15 campos del RUC quedan sin dato.
- **Quién lee qué.** Todo lo que lee `laboral` del perfil guardado lo lee con los valores de antes
  (`conLosValoresDeAntes()`): el modelo, la capacidad de pago, **el predictor de ingresos** (`vectorDeNivel1()` y
  `vectorDeNivel2()`), el perfil laboral (`clasificarPerfilLaboral()`, y con él la columna `perfil_laboral`), los eventos entre
  consultas, `tamanoDelNegocio()`, `quienDeclara()` y las pantallas de ingresos y el expediente. **El resumen por persona
  también** (migración 153): `refrescar_resumen_por_persona()` hacía `jsonb_array_length(coalesce(sp -> 'laboral' ->
  'empleosActuales', '[]'))`, que con un null de JSON falla («cannot get array length of a scalar») y deja sin refrescar a
  toda la sentencia y a la reconstrucción de la noche. `valor_de_antes()` es la copia en SQL de `conLosValoresDeAntes()`.
- **El reloj no cambia.** Los hechos miden con la fecha de la consulta (`fechaDeLaConsulta`), que `process.ts` toma de la
  hora del armado: es la misma que usaba el perfil. Los recálculos fijan la hora del perfil en su captura y los dos se mueven
  juntos. Ninguna edad ni antigüedad cambia respecto de hoy; no hay cambio de regla.
- **El seco (2026-11-20, 3.766 personas reales, contra estructura-v28).** Paridad 249.912 de 249.912 campos (el seco cuenta
  dos veces los 33 por persona, uno por archivo); 0 sin procedencia, 0 registros que no resuelven, 0 recuentos que no
  cuadran. Cambian **678 personas**, todas por el «sin dato» (6.766 campos declarados, **0 sin declarar**); con los valores de
  antes, **0 campos distintos**. **El predictor de ingresos, nivel 1: 3.766 de 3.766 con las mismas variables y avisos**
  (`comparar-hechos.mjs --predictor`). `recalcular-grupos.mjs --grupos=laboral --bloqueo --seco`: el crudo reproduce los
  3.766 perfiles, 678 cambian y el bloqueo da 0 y 0. En 31 de las 678 el parcial no es 0, false ni vacío: la v29 mostraba algo
  y ahora la tarjeta dice «sin dato».
- **El orden.** Primero se **migra** la 153 (`node scripts/migrar-clientes.mjs --seco`, después `--aplicar`), después se
  **despliega** (`--funciones`) y después se **recalcula**. Con la función vieja de la base, un perfil con
  `empleosActuales` en null rompe el refresco del resumen. La 153 sola no cambia nada (ningún perfil tiene la marca laboral).

##### Etapa B, los ingresos: hecha en estructura-v31 (2026-11-20, E7)

`process.ts` arma `fuentesIngreso` (los 12 campos y el `detalle`) con `perfilDesdeHechos` y **dejó de llamar a
`analizarFuentesIngreso()`**: ahora la llama una sola vez el grupo `ingresos`, que entra a `GRUPOS_EN_ETAPA_B`; `fuentesIngreso` entra
a `GRUPOS_CON_SIN_DATO`. Con esto el grupo 4 queda entero en etapa B.

- **La decisión (2026-11-20): las reglas NO se mudan a `ingresos.ts`.** `fuentes-ingreso.ts` (1.386 líneas, con su versión
  `FUENTES_INGRESO_VERSION` y los textos que lee el analista, el modelo y `recalcular-fuentes-ingreso.mjs`) sigue siendo la
  única implementación, y el grupo la llama; moverla habría sumado una copia que revisar sin cambiar un valor. La etapa B
  resuelve lo que importaba: la función corre **una sola vez** por perfil (hasta la v30 corría en `process.ts` y otra vez en el
  grupo, dentro del resguardo de la etapa A). Una prueba lee `process.ts` y comprueba que ya no la llama.
- **El «sin dato».** Con una fuente que no contestó el campo es null y el grupo lo lista en `camposSinDato` con lo que
  escribía la v30. Los campos del `detalle` van anidados en el perfil y con su nombre con punto en la marca
  (`detalle.aportesPorMes`): `perfilDesdeHechos()` y `conLosValoresDeAntes()` aprendieron a armar y a deshacer una ruta. El
  segmento lee nueve fuentes (`FUENTES_DEL_SEGMENTO`): con una caída, el segmento, su estado, su motivo, las fuentes y lo que hay
  que confirmar quedan sin dato; los aportes caídos dejan sin dato además el corte, los totales y el detalle.
- **Quién lee qué** (todos con `conLosValoresDeAntes()`): el modelo y la capacidad de pago (ya lo hacían), `columnasDelPerfil()`
  (`fuente_segmento`, `fuente_estado`, `fuente_corte`, `fuente_piso_ingreso` y el perfil laboral: son lo que filtran la bandeja y
  Monitoreo), el selector del predictor de ingresos (`decidirEstimacion()`, que lee el segmento), los eventos entre consultas,
  el sandbox y las pantallas (`IngresosCliente`, `Expediente`, `LoQueSiHay`, `FuentesClientes` y la exportación a Excel). **El
  resumen por persona**, también (migración 154): `refrescar_resumen_por_persona()` copia el grupo entero a
  `resumen_por_persona.fuentes_ingreso`, de donde lo leen la bandeja, Monitoreo y Fuentes de ingreso; `grupo_de_antes()` es la
  copia en SQL de `conLosValoresDeAntes()` para un grupo entero. `corte_iess_vigente()` (y su índice parcial) lee
  `fuentesIngreso ->> 'apareceEnUltimoCorte' = 'true'`: no cambia, porque ese campo sólo queda sin dato cuando faltan los
  aportes, y entonces valía null. Ninguna otra función ni vista de la base lee `fuentesIngreso` (se buscó en `pg_proc.prosrc`,
  `pg_views` y `pg_matviews`). Lo único que cambia sin protección es el resultado informativo del paso «perfil» de las
  evaluaciones (`segmento`) cuando una persona se niega por control con una obligatoria caída: sale null en vez de «sin_datos».
- **El reloj no cambia** (la misma fecha de la consulta de la parte laboral): las reglas no leen reloj, su corte es un
  parámetro. `client_profiles.duracion_fuentes_ms` pasa a medir la capa de hechos entera (antes, sólo
  `analizarFuentesIngreso()`).
- **El seco (2026-11-20, 3.766 personas reales, contra estructura-v30).** Paridad 49.652 de 49.652 campos; 0 sin procedencia, 0
  registros que no resuelven, 0 recuentos que no cuadran. Cambian **694 personas**, todas por el «sin dato» (6.719 campos
  declarados, **0 sin declarar**): 648 por los aportes caídos y 46 por otra fuente del segmento. Con los valores de antes,
  **0 campos distintos**. **El predictor de ingresos** (variables del nivel 1, selector del nivel y columnas del perfil): 3.766 de
  3.766 iguales; el nivel 2 sale de la respuesta cruda de Equifax y del mismo `cargarLaPersona()`, sin leer `fuentesIngreso`.
- **Una trampa del recálculo.** Todos los perfiles guardados llevan `fuentesIngreso.detalle.recalculo` (con qué versión y en qué
  segmento estaban; lo escribe `recalcular-fuentes-ingreso.mjs`) y `recalcular-grupos.mjs` reemplazaba el grupo entero sin
  conservarlo: el seco decía «3.766 con algún otro cambio». Ahora lo conserva (y `correccion`), y cuenta como «sin dato» los
  campos con punto del `detalle`.
- **El orden.** Primero se **migra** la 154, después se **despliega** (`--funciones`) y después se **recalcula**
  (`recalcular-grupos.mjs --grupos=fuentesIngreso --bloqueo`). Con la función vieja de la base, el resumen copiaría el segmento
  null. La 154 sola no cambia nada (ningún perfil tiene la marca de ingresos).

### 4.5 Los demás grupos

Identidad, contacto, familia, tributario, seguridad social, patrimonio y tránsito son de una o dos
fuentes y casi sin mezcla. Van después de los cuatro, en cualquier orden y en paralelo. Penal y
cumplimiento se hicieron primero (E7, 2026-11-20), por un caso real y porque cumplimiento arrastra el
resto de `controles-bloqueo.ts`.

#### Grupo penal (`riesgoPenal`, etapas A y B, estructura-v28)

- **Qué es.** Los 4 campos de `riesgoPenal`: `tieneAntecedentesPenales` y `descripcionAntecedentes`
  (`antecedentesPenales`), `numeroDenunciasComoSospechoso` y `numeroDenunciasComoVictima` (`denuncias`).
  Códigos `pen.antecedentes.existe`, `pen.antecedentes.descripcion`, `pen.denuncias.como_acusada.cantidad` y
  `pen.denuncias.con_otro_papel.cantidad`.
- **Por qué ahora.** El 2026-11-20 a una persona (c-dfeb4f7c) no le contestó la fuente de denuncias
  (`faltante`). La tarjeta de seguridad ciudadana ya decía «sin dato (la fuente no contestó)» y la de
  «Riesgo Penal / Fiscalía», «Sin antecedentes penales ni denuncias registradas»: afirmaba que no hay lo que
  no se pudo mirar, y la pantalla se contradecía.
- **La regla.** El papel en cada denuncia es el de `denuncias.ts` (`rolEnDenuncia()`, la misma del bloqueo de
  seguridad ciudadana): una denuncia sin su cédula entre las partes no cuenta (`su_cedula_no_figura_en_la_denuncia`)
  y cada hecho descarta las que cuenta el otro (`figura_como_acusada_y_se_cuenta_aparte`). Las denuncias ya son
  entidades `dem-*` del grupo judicial: este grupo no las repite (dos grupos no emiten la misma entidad, 3.2).
- **Fuente caída.** Con `denuncias` caída, los dos campos de denuncias son `null` y el grupo los lista en
  `camposSinDato` con el parcial (0). `antecedentesPenales` es la excepción: dice «no hay» con `faltante`
  (FUENTES) y sólo un `error` o `deshabilitado` la deja sin dato; con `faltante` el campo queda null, como siempre.
- **La pantalla.** La tarjeta de Riesgo Penal muestra la fila «Denuncias: sin dato (la fuente no contestó)» y no
  el mensaje de vacío (`perfilClienteCampos.js`, `presencia` y `FUENTE_DEL_CAMPO`).

#### Grupo de cumplimiento (`cumplimiento` y el resto del control de bloqueo, etapas A y B, estructura-v28)

- **Qué es.** Los 9 campos de `cumplimiento` (listas de control, providencia de certificación, homónimos, lista
  negra, impedimento y su causal, SERCOP y Contraloría, PEP y su detalle), con 19 códigos `cum.*` y
  `dif.cum.pep.repetido`, más lo que el control de bloqueo leía por su cuenta y el perfil no guarda: el fallecido
  (`cum.fallecido.registrado`), la cédula que dice la fuente de identidad
  (`cum.identidad.cedula_de_la_fuente`) y los registros de las listas internas (`cum.listas_internas.registros.cantidad`:
  `tofac`, `tofac2`, `tconsepvinculados` y las providencias internas, que el perfil nunca contó).
- **D7: se sigue bloqueando por todas las listas del proveedor** (negocio, 2026-11-18). `cum.listas.registros.cantidad`
  cuenta los registros de `ofacsOpr` que son de la persona (desde estructura-v38, `ofac.ts`; los demás quedan como `ofac_por_verificar` u
  `ofac_de_otra_persona`, y en `cum.ofac.*`) y las providencias que no son de certificación; los homónimos
  (`homonimo_de_otra_persona`) y las providencias de certificación (`providencia_de_certificacion`, R5) quedan como
  descartados. Reglas que mezclan: `cum.listas@2` (cuenta lo que bloquea, descarta lo demás) y `cum.pep@1`.
- **PEP de dos fuentes (6, punto 10).** `personaPublicasOpr` y `tpeps` se **suman sin unir**; el detalle sale del
  registro de fecha más reciente (la fecha como texto, el orden de siempre). Si el mismo cargo y la misma fecha vienen
  en las dos, el hecho no cambia y queda `dif.cum.pep.repetido` (lectura «esperada»).
- **El control, desde hechos (6, punto 14).** `controlesDesdeHechos()` arma todos los hallazgos, en el orden de siempre
  (fallecido, cédula inconsistente, lista de control, lista negra, homónimo, listas internas, providencia de
  certificación, PEP, seguridad ciudadana), con el mismo texto; `evaluarControlesBloqueo()` sólo suma el tope de la
  salida. Ningún hallazgo relee el crudo. Si el control necesita un hecho que no se emitió, corta con un error: no lo lee
  como «no hay».
- **Qué pasa con cada hallazgo cuando su fuente no contestó.** Una fuente caída no desbloquea a nadie ni bloquea a
  alguien: el control lee el `parcial`, lo que dicen las fuentes que contestaron. Un hallazgo con la evidencia en una
  fuente que contestó sale igual (bloquea si es de los que bloquean); uno cuya única evidencia está en la caída no sale, y
  la persona no queda «limpia»: la fuente es obligatoria, la consulta queda incompleta y el modelo no corre.

  | Hallazgo | Fuente | Caída | Con la fuente caída |
  |---|---|---|---|
  | `fallecido`, `cedula_inconsistente` | `general` | obligatoria | no salen |
  | `lista_control` | `listasControl` | obligatoria | no sale; un registro de las listas internas (`basesInternas`) o la lista negra siguen bloqueando |
  | `lista_negra` | `listaNegra` | obligatoria | no sale (hay personas con `faltante` persistente: 5 en el 2026-09-25) |
  | `homonimo_en_lista_control` | `listasControl` y `basesInternas` | obligatorias | sale con lo de la que contestó |
  | `listas_control_interno` | `basesInternas` | obligatoria | no sale; un `ofacsOpr` de la persona sigue bloqueando |
  | `providencia_certificacion` | `listasControl` y `basesInternas` | obligatorias | sale con lo de la que contestó |
  | `pep` | `listasControl` y `basesInternas` | obligatorias | sale con lo de la que contestó (informativo) |
  | impedimento y SERCOP (sólo perfil) | `impedimentoCargosPublicos`, `sercop` | `faltante` es su «no hay» | sólo un `error` los deja sin dato; no bloquean |

- **La pantalla.** Cada fila «sin dato» de cumplimiento dice su fuente (Listas de control, Lista negra, Persona expuesta
  políticamente, Impedimento para cargos públicos, SERCOP y Contraloría).

#### El seco de los grupos penal y de cumplimiento (2026-11-20, 3.766 personas reales, contra estructura-v27)

- **Paridad** de los hechos contra el perfil nuevo: 50.384 de 50.384 campos; 0 campos sin procedencia; 1.141.773 registros
  citados, 0 que no resuelven; 177.785 recuentos, 0 que no cuadran.
- **Bloqueo: 0 y 0.** El resultado entero del control (hallazgos, si bloquea y el tope de la salida) de ahora contra el de
  origin/main da lo mismo en 3.766 de 3.766. Bloquean 79 personas antes y 79 ahora. Personas por hallazgo: pep 46,
  homónimo en lista de control 68, lista de control 10, lista negra 46, providencia de certificación 5, delito de seguridad
  ciudadana 24, posible homónimo en demanda penal 16, listas internas 1, fallecido 2.
- **El «sin dato»** (la única diferencia, declarada en `DIFERENCIAS_ESPERADAS`): cambian **753 personas y 5.887 campos**, 0 sin
  declarar; con los valores de antes (lo que leen el modelo y la capacidad), 0 campos distintos. Por campo: denuncias (los
  dos campos) 724 personas; lista negra 663; listas de control, providencia de certificación, homónimo y PEP 651 cada uno;
  SERCOP 604; impedimento 568. Marcados sin dato y ya `null` antes (cambian de «no hay» a «no se pudo»): antecedentes
  572 (una fuente en `error`), causal 568 y detalle del PEP 651. En 0 personas el parcial trae un valor distinto de 0,
  false o vacío: el bloqueo no se mueve. Entre ellas, c-dfeb4f7c, el caso que motivó el grupo.
- **`recalcular-grupos.mjs --grupos=riesgoPenal,cumplimiento --bloqueo --seco`** (3.766 candidatos, 0 que el crudo no
  reproduce): cambian 753 personas, todas con un campo sin dato y ninguna con otro cambio; **bloqueo: se desbloquean 0,
  se bloquean 0, difieren en otro hallazgo 0**. Campos: denuncias 724 (los dos), lista negra 663, listas de control,
  homónimo, PEP y providencia 651, SERCOP 604, impedimento 568.
- **Peso y tiempo** (todos los grupos): p99 10,3 KB en gzip y 6,6 ms por persona; la que más tiene, 219 entidades y
  15,6 KB en gzip.

#### Grupo de patrimonio (`patrimonio`, etapa A, 2026-11-22)

- **Qué es.** Los 12 campos de `patrimonio`, de tres fuentes que no se mezclan entre sí: `vehiculos` (lista
  `personaVehiculo`: la cantidad, si tiene, autos, pesados y motos, el avalúo, tres sumas de precios y el colateral),
  `bienesInmueble` e `inversiones` (sólo se cuentan: nunca se vio un registro que diga cuánto vale). 12 códigos
  `pat.*`, en el orden de `types.ts`. Pólizas y siniestros no son de este grupo: están en `transitoVehicular` (grupo de
  tránsito).
- **Por qué.** P61 del marco (11.1): marco-v36 le pide al modelo, en prosa, que para el valor de los vehículos use
  `valorColateralVehiculos` y no `valorAvaluoVehiculos`. Con el grupo en hechos, cada vehículo cita el precio que sostiene
  su colateral y deja a la vista el avalúo que no se usó, y la v37 puede resolverlo en el perfil (abajo).
- **Las reglas que eligen** (`REGLAS_QUE_MEZCLAN`):
  - `pat.colateral@2` (estructura-v21, p10, negocio 2026-11-09): por vehículo, el primer precio de mercado mayor que 0
    (`precioPromedio`, `precioComercial`, `precioVentaPromedio`, `precioVentaPublico`, en ese orden) y el avalúo sólo sin
    ninguno; un avalúo negativo vale 0. Con un precio de mercado, el avalúo de ese vehículo queda descartado
    (`trae_precio_de_mercado_y_el_avaluo_no_se_usa`). La @1 (hasta v20) era el máximo de siete precios.
  - `pat.vehiculos.por_tipo@1`: autos, pesados y motos por `tipoComercial` tal como viene; cada cantidad descarta los
    vehículos de otro tipo (`es_de_otro_tipo_comercial`). Uno de otro tipo o sin tipo cuenta sólo en el total.
  - Las sumas (`pat.vehiculos.suma@1`) y los conteos no eligen nada. Las cinco sumas y los cinco conteos se recuentan
    desde lo citado (5.1, punto 5): cada vehículo cita el campo que aporta, así que sumar lo citado da el colateral.
- **Fuente caída.** `vehiculos` dice «no hay» con `faltante` (FUENTES, calidad-de-la-consulta.ts): se lee como sin
  vehículos y confirmado, como hoy. `bienesInmueble` e `inversiones` dicen «no hay» con la lista vacía: un `faltante` o un
  `error` los deja sin valor con el `parcial`. En la etapa A el perfil escribe el parcial (casi siempre 0), como hoy.
- **Una copia, mientras dure la etapa A.** La regla del colateral vive dentro de `buildStandardProfile` y queda escrita dos
  veces (3.3): la paridad sobre las 3.766 personas y sobre los crudos inventados corre en cada PR. Se exporta
  `precioDeColateral()` para que la etapa B la use desde acá y `process.ts` pierda la suya.
- **Crudos inventados**: `patrimonio-colateral-y-tipos.json` (las dos reglas aplican), `patrimonio-solo-avaluo.json` (el
  colateral es el avalúo y no descarta nada; los inmuebles no contestaron) y `patrimonio-sin-vehiculos.json` (`faltante`
  de vehículos: ninguna aplica).

#### El seco del grupo de patrimonio (2026-11-22, 3.766 personas reales, contra estructura-v31)

`node scripts/comparar-hechos.mjs --deposito --contra=origin/main --grupo=patrimonio --medir`, sólo lectura:

- **Paridad**: 45.192 de 45.192 campos iguales (12 por persona); 0 campos sin procedencia; 1.205.971 registros citados
  (todos los grupos), 0 que no resuelven; 211.865 recuentos, 0 que no cuadran.
- **Contra origin/main**: 0 personas con algún campo distinto, y el perfil entero igual en las 3.766 (la etapa A no
  toca `process.ts`). Contra lo guardado en la base, 0 perfiles distintos.
- **Peso y tiempo** (todos los grupos): p99 10,7 KB en gzip y 5,95 ms por persona; 160 hechos de media.
- Con esto el grupo entra a `GRUPOS_EN_PARIDAD`: `probar-crudos-sinteticos.mjs` repite su paridad en los 62 crudos
  inventados en cada PR. Falta la etapa B (5.2, punto 8): `process.ts` arma `patrimonio` desde los hechos, con su versión
  de la estructura, el «sin dato» de una fuente caída y su recálculo, en un PR aparte y con el sí del
  negocio.
- **Lo que movería la etapa B** (estado de cada fuente en el último perfil, `estado_por_fuente`): tendrían algún campo
  sin dato **1.515 personas**. Vehículos en `error` 575 (su `faltante`, 994, es «no hay»); inmuebles 660 (580 `error` y
  80 `faltante`); inversiones 1.511 (572 `error` y **939 `faltante`**). 853 de las 1.515 sólo por inversiones, y 573
  tienen las tres caídas a la vez. Contestan con registros 43 personas de inmuebles y 537 de inversiones, todas con `ok`.
  **Para decidir antes de la B**: si el `faltante` de inversiones es su «no hay» (como el de vehículos) o una caída, como
  dice hoy `FUENTES`; contesta vacío en 1.718 personas y `faltante` en 939. Con lo que dice `FUENTES`, esas 939 pasarían
  de «0 inversiones» a «sin dato».
- **Decidido (negocio, 2026-11-22): tres estados.** Vacío es «no tiene» (1.718). Con datos es «sí tiene», con el
  capital de cada inversión y el total (537). `faltante` o `error` es «la fuente no respondió» (1.511, que hoy dicen 0).
  Lo medido en el crudo del 2026-10-03: 296 de los 325 `faltante` de inversiones traen «500 INTERNAL_SERVER_ERROR» y
  29 vienen sin mensaje. Cada registro es una participación en una compañía (`personaJuridica`, con su RUC) y trae
  `capital`, el aporte a valor nominal: 1.065 registros, sin ningún cero; por persona, una mediana de USD 470 y un p90
  de USD 11.391. Es capital aportado, no valor de mercado, y así se rotula. La etapa B suma el capital como campo
  nuevo, con su versión de la estructura.
- **La regla general, para todas las fuentes (negocio, 2026-11-22):** un `faltante` es «no hay» sólo si la fuente
  nunca contesta vacío **y** llega sin mensaje de error (404 o 204). Cumplen: vehículos (762 `faltante` sin mensaje y
  ningún vacío), impedimento y antecedentes («Consulta sin valor»). No cumplen: inversiones y afiliación al IESS. Hay
  dos mezcladas: SERCOP (116 de 1.352 con «ERROR EN LA EXTRACCION DE DATOS») y renta (254 de 1.654). Para separarlas
  hay que guardar el mensaje junto al estado de cada fuente, que hoy no se guarda. Va aparte.

#### P61 en la v37: al modelo, sólo el colateral

**La propuesta.** Que el perfil del modelo no lleve `valorAvaluoVehiculos` (una ruta más en `RUTAS_QUE_NO_LLEGAN` de
`perfil-del-modelo.ts`, o `llegaAlModelo: false` en `pat.vehiculos.avaluo.total` cuando el perfil del modelo salga del
catálogo) y que el marco pierda la oración «Para el valor de los vehículos usá valorColateralVehiculos, no
valorAvaluoVehiculos: es el más cercano al precio de mercado, porque el avalúo usa depreciación fiscal lineal…» (264
caracteres, ~110 tokens a 2,37 por token). El avalúo sigue en el perfil guardado, en la pantalla y en los hechos, con su descripción. Queda en el marco
el criterio de P61: «No tener patrimonio no es negativo» y que un vehículo o inmueble es un atenuante concreto.

**Lo medido** (2026-11-22, el último perfil de cada una de las 3.766 personas reales, sólo lectura):

- Tienen vehículos 2.196. En **1.464 el avalúo y el colateral difieren** (más de un dólar); en las otras 732 son iguales,
  porque ningún vehículo trae precio de mercado y el colateral es el avalúo.
- El avalúo es **menor** en 1.327 (menos de la mitad del colateral en 938) y **mayor** en 137 (más de 25% arriba en 46:
  vehículos nuevos, como el camión de c-0ec2827c). Difieren en más de 25% en 1.206.
- Sumados: USD 40,9 M de avalúo contra 67,1 M de colateral; la mediana del avalúo es el 68% del colateral.
- **El modelo ya sigue la regla en prosa**: de los 460 últimos análisis terminados de personas reales (marcos hasta
  v30), 412 hablan del colateral y 2 mencionan el avalúo. Sacar el avalúo no corrige un error que se vea: ahorra la regla y
  evita que un marco nuevo, o un modelo nuevo, vuelva a tomar el número que el negocio descartó.

**Para decidir con la v37** (no se cambió nada):

1. Si también dejan de llegar las tres sumas de precios (`valorComercialTotalVehiculos`, `valorVentaTotalVehiculos`,
   `valorPromedioTotalVehiculos`): suman un campo distinto de cada vehículo, sólo de los que lo traen, y ninguna es el
   valor del patrimonio. El colateral ya elige entre ellas vehículo por vehículo.
2. Pasar el banco de casos de oro antes de desplegar, con el costo que el negocio autorice (como toda la v37, 11.3).

#### Grupo de seguridad social (`seguridadSocial`, etapa A, 2026-11-22)

- **Qué es.** Los 10 campos de `seguridadSocial`, con 10 códigos `ss.*` (`hechos/grupos/seguridad-social.ts`). Salen de
  siete fuentes:

  | Campo | Código | Fuente | Regla | Con la fuente caída, hoy |
  |---|---|---|---|---|
  | `afiliadoIessActivo` | `ss.iess.afiliado_activo` | `afiliacionIess` | el estado del primer registro empieza con «ACTIVO» | null (sin parcial) |
  | `estadoAfiliacionIess` | `ss.iess.estado_afiliacion` | `afiliacionIess` | el estado del primer registro, tal cual | lo que traigan las filas (null) |
  | `esPensionista` | `ss.pensionista.es` | `pensionista` | algún registro con `estado` verdadero | el parcial |
  | `esJubilado` | `ss.jubilado.es` | `jubilados` | algún registro | el parcial (false) |
  | `tieneCoberturaSalud` | `ss.salud.tiene_cobertura` | `afiliacionSalud` | alguna entidad con `registraCobertura` | null (sin parcial) |
  | `entidadesSaludConCobertura` | `ss.salud.entidades` | `afiliacionSalud` | las entidades con cobertura | el parcial ([]) |
  | `tipoSeguroSalud` | `ss.salud.tipo_seguro` | `afiliacionSalud` | el tipo de la primera con cobertura | el parcial |
  | `afiliadoSeguridadMilitar` | `ss.militar.titular` | ISSFAC (dos) y SIISSPOL | la lectura que decide es ISSFAC y no es montepío | el parcial |
  | `afiliadoSeguridadPolicial` | `ss.policia.titular` | ISSFAC (dos) y SIISSPOL | la lectura que decide es ISSPOL y no es montepío | el parcial |
  | `servicioMilitarOPolicial` | `ss.servicio.militar_o_policial` | ISSFAC (dos) y SIISSPOL | la lectura que decide, en palabras | el parcial |

- **Militares y policías, sin copia.** `fuerzas-armadas-policia.ts` expone `lecturasMilitaresOPoliciales()` (cada registro
  leído con su posición, y si es un familiar, de otra persona o sin servicio) y `lecturaQueDecide()`;
  `servicioMilitarOPolicial()` las usa y devuelve lo mismo que antes, y la descripción en palabras
  (`descripcionDelServicio()`) se mudó ahí desde `process.ts`. El perfil, la clasificación de ingresos y el grupo leen lo
  mismo.
- **Reglas que mezclan** (cada una con un crudo inventado en que aplica y uno en que no): `ss.iess@1` (con dos registros
  de afiliación lee el primero: 2 personas de 2.567 en el respaldo del 2026-10-03), `ss.pensionista@1` (sólo los
  registros con estado verdadero: 35 de 36 son `false`), `ss.salud@1` (sólo las entidades con cobertura; la fuente
  contesta por las tres a la vez) y `ss.militar_policial@1` (descarta familiares, registros de otra persona y, si hay
  varios servicios, el que pesa menos).
- **Qué cuenta como caída.** Cada fuente con su `respuestaDe()`, salvo dos:
  - `afiliacionIssfacFuerzaArmada` no cuenta (da `faltante` en 2.567 de 2.567 y es secundaria), igual que en el grupo de
    ingresos; el seguro militar y el policial cuentan por sus dos obligatorias.
  - **`afiliacionIess` en `faltante` es «sin respuesta»** (`fuente_sin_respuesta`), como el perfil la lee desde la
    auditoría de c-ba4c16f0 y c-18fa16ee, y como lo dice P60. Contesta `faltante` en 2.431 de 2.567 personas.
    `FUENTES` (`calidad-de-la-consulta.ts`) la toma al revés: su «no hay» es `faltante`, así que la consulta no la
    lista como no consultada. **Decisión para la etapa B**: con el perfil, el 95% de las personas tendría
    `afiliadoIessActivo` marcado sin dato; con `FUENTES`, sería `false` («no afiliado»), que es lo que la auditoría
    sacó porque contradecía empleos confirmados.
    **Decidido (negocio, 2026-11-22):** por la regla general (grupo de patrimonio, arriba), su `faltante` es «la fuente
    no respondió». En el crudo, los 2.431 traen «ERROR DE RESPUESTA DE LA FUENTE, INFORMACION INCONSISTENTE»
    después de 2 intentos. Cuando la fuente contesta, el «no tiene» llega como dato: «NO REGISTRA AFILIACIÓN» (11)
    y «No tiene afiliaciones registradas» (7). En la base, 1.852 de las 3.003 personas con `faltante` tienen un empleo
    vigente. `FUENTES` se corrige en la etapa B. Además, el negocio pidió validarla con una fuente directa
    (coberturasalud.msp.gob.ec: IESS, ISSFA e ISSPOL), con dos caminos: si uno falla, entra el otro. Es del frente D, y
    va sin evadir barreras contra robots: la rotación de IP para esquivar bloqueos que se propuso no se anotó.
- **P60 y la etapa B.** En la etapa B `seguridadSocial` entra a `GRUPOS_CON_SIN_DATO`: el campo queda null con la marca
  en `camposSinDato`, y la pantalla puede decir «sin dato (la fuente no contestó)». El modelo sigue leyendo con
  `conLosValoresDeAntes()` hasta la versión mayor del marco (para él, el mismo null de hoy), así que P60 sale del marco
  con la v37, no con la etapa B. Lo que cambia en la B, además de `afiliadoIessActivo`: con su fuente caída,
  `esPensionista`, `esJubilado` y los tres militares dejan de escribir el parcial (`false`) como si fuera el total.
- **El seco** (`comparar-hechos.mjs --deposito --contra=origin/main --grupo=seguridadSocial --medir`, 3.766 personas
  reales, contra estructura-v31): **paridad, 37.660 de 37.660 campos**; 0 campos sin procedencia; 1.173.001 registros
  citados, 0 que no resuelven; 0 perfiles guardados distintos del rearmado; **el perfil entero, igual en 3.766 de 3.766**
  (el traslado de `descripcionDelServicio()` no cambió nada). Peso y tiempo, todos los grupos: p99 10,7 KB en gzip y
  5,9 ms por persona.
- **Falta la etapa B**: `process.ts` arma el grupo con `perfilDesdeHechos()`, `seguridadSocial` entra a
  `GRUPOS_CON_SIN_DATO` y `GRUPOS_EN_ETAPA_B`, con su versión de la estructura, su `DIFERENCIAS_ESPERADAS`, un detector del
  crudo con su caso que dispara y uno que no, la decisión sobre `afiliacionIess` de arriba y la búsqueda de los lectores
  del grupo en SQL (`valor_de_antes()`). Va en un PR aparte, con el sí del negocio y su recálculo.


#### Grupo de identidad (`identidad`, etapa A, 2026-11-22)

- **Por qué ahora.** Las lecturas de P63 (tercer o cuarto nivel) y, por el mismo camino, la decisión 4 de 10.5
  (qué nivel de educación manda) necesitaban el grupo lleno. El negocio decidió el 2026-11-22 que manda el más alto
  de los dos, con su fuente, y que el técnico superior cuenta como tercer nivel.
- **Qué es.** Los 20 campos de `identidad`, de `general` (el registro civil) y `titulos`. Códigos `ide.*`: la
  persona (`ide.nombre`, `ide.edad`, `ide.genero`, `ide.estado_civil`, `ide.nivel_educacion`, `ide.profesiones`,
  `ide.fallecido`), el nacimiento y la nacionalidad (`ide.nacimiento.*`, `ide.origen.*`), el cónyuge
  (`ide.conyuge.tiene`, `ide.conyuge.anios_casado`, `ide.conyuge.edad`) y los títulos (`ide.titulos.cantidad`,
  `ide.titulo_mas_alto.*`). No llegan al modelo el nombre y la institución del título, que `perfil-del-modelo.ts`
  borra. `ide.fallecido` usa la regla de `cum.fallecido.registrado` (`registraFallecido()`, exportada de
  cumplimiento.ts): una sola regla, dos códigos porque uno es del perfil y el otro del control.
- **Lo nuevo, sin campo del perfil.** `ide.nivel_educacion.mas_alto`: `{ nivel, descripcion, fuente }`, el mayor
  entre el registro civil y el título de mayor nivel con nivel numérico; con los dos iguales, el registro civil. Lo
  lee `lec.ide.tercer_o_cuarto_nivel`. `dif.ide.nivel_de_educacion` se mudó de `conciliacion.ts` con el mismo código y
  la misma regla (327 en 327 personas, como antes).
- **Reglas que eligen o descartan**, cada una con un crudo inventado en que aplica y uno en que no
  (`scripts/crudos-sinteticos/identidad-*.json`): `ide.titulo_mas_alto@1` (el de mayor nivel; los demás se descartan),
  `ide.origen@1` (la primera nacionalidad), `ide.conyuge@1` (años de casada y edad del cónyuge sólo con un cónyuge
  actual: un matrimonio disuelto se descarta y se dice) e `ide.nivel_mas_alto@1`. Hay un tercer crudo con las dos
  fuentes caídas.
- **El reloj.** La edad, la del cónyuge y los años de casada se cuentan a la fecha de la consulta; process.ts, con la
  hora del armado (decisión 6 de 10.5, todavía abierta). En seco el perfil se arma con el reloj en la consulta y dan
  igual; en producción el grupo y el perfil pueden diferir en un año a quien cumplió entre la consulta y el armado.
  Eso se resuelve en la etapa B.
- **Una fuente que no contestó** deja sus campos sin valor y con el `parcial`, lo que el perfil escribe hoy (null,
  false, 0 o la lista vacía). En la etapa A el perfil sigue igual; el «sin dato» llega con la etapa B (PR aparte, con
  el sí del negocio).
- **El seco** (2026-11-22, 3.766 personas reales, contra estructura-v31, `comparar-hechos.mjs --deposito
  --contra=origin/main --medir`, todos los grupos): 647.120 de 647.120 campos iguales (los 75.320 de identidad
  incluidos); 0 campos sin procedencia; 1.213.552 registros citados, 0 que no resuelven; 180.771 recuentos, 0 que no
  cuadran; el perfil entero y el control de bloqueo iguales en las 3.766. p99 de 11,0 KB en gzip y 4,49 ms por
  persona, dentro del presupuesto.

## 5. La comparación en seco y qué es «listo»

### 5.1 `scripts/comparar-hechos.mjs`

Sólo lee. Tiene el esqueleto de `revisar-crudo.mjs`: el último perfil de cada persona
real, con el crudo de `--carpeta=` y, lo que falte, del depósito.

```
node scripts/comparar-hechos.mjs --grupo=comportamientoBancario [--carpeta=...] [--medir]
```

Por cada persona, con el reloj fijado en `capturadoEl`:

1. Arma el perfil con `buildStandardProfile(raw, cedula, corte)`.
2. Deriva los hechos con `derivarHechos(raw, contexto)`.
3. **Paridad.** `perfilDesdeHechos(hechos, grupo)` contra el grupo del perfil del paso 1,
   campo por campo, con las claves ordenadas y los números al centavo.
4. **Procedencia.** Todo hecho con valor tiene registros; toda referencia existe en el
   crudo; todo código está en el catálogo; toda señal tiene `derivaDe`.
5. **Recuento independiente.** Para las reglas que se declaran como suma, conteo o máximo
   de un campo, el guion vuelve a calcular el valor desde los registros citados, con su
   propio código y no con el de la regla. Es la lección del 2026-11-06: una regla no se
   mide con su propio criterio.
6. **Contra lo guardado** (informativo): el grupo del `standard_profile` de la base contra
   el del paso 1, para ver perfiles que quedaron sin recalcular. No decide «listo».

Escribe el detalle en `research/comparar-hechos/` (fuera de git: lleva montos) y por
consola conteos y referencias `c-xxxxxxxx`. Sale con 1 si hay una diferencia de paridad
que no esté declarada, un hecho sin procedencia o un recuento que no cuadra.

### 5.2 «Listo», por grupo

Un grupo está listo cuando se cumplen las ocho, en este orden:

1. **Cero campos sin procedencia**: cada campo del grupo en `types.ts` tiene su código en
   el catálogo. Es una comprobación del código, sin datos.
2. **Cero hechos sin registros y cero referencias que no resuelven**, sobre las 3.766
   personas reales.
3. **Cero diferencias contra el perfil** rearmado con el mismo reloj, sobre las 3.766. Las
   únicas que se admiten están escritas en `DIFERENCIAS_ESPERADAS` del grupo, cada una
   con su detector del crudo, su conteo y la fecha en que el negocio la aprobó.
4. **Cero recuentos que no cuadran.**
5. **Cada regla de `REGLAS_QUE_MEZCLAN` tiene un caso inventado en que aplica y uno en que
   no**, y la prueba de Deno del grupo pasa.
6. **Los detectores del crudo del grupo dan 0 regresiones** (`revisar-crudo.mjs`).
7. **El tamaño y el tiempo están dentro del presupuesto** (2.3).
8. **La inversión está hecha**: `process.ts` arma el grupo desde los hechos y el seco de
   `recalcular-grupos.mjs --grupos=<grupo>` da 0 cambios.

Paridad no es verdad: un grupo listo reproduce el perfil de hoy con procedencia, y si el
perfil de hoy tiene una regla mal diseñada, la reproduce. Lo que la capa cambia es que
ahora se ve: los registros usados y los descartados quedan a la vista de un detector.

### 5.3 Cómo se extiende `probar-crudos-sinteticos.mjs`

Hoy arma, por cada crudo inventado, el perfil y el bloqueo, y corre `DETECTORES_DEL_CRUDO`
contra lo que el caso espera. Se le agregan cuatro cosas, sin tocar el flujo de la
integración continua (el control `guiones` ya lo corre):

1. **Invariantes sobre todos los casos.** Para cada crudo inventado corre
   `derivarHechos()` y comprueba la procedencia (5.1, punto 4) y la paridad de los grupos
   de `GRUPOS_EN_PARIDAD` (los que ya pasaron la etapa A). Un caso que ya existe prueba
   los hechos sin que nadie lo edite.
2. **Lo esperado en hechos.** Un caso puede traer `hechos`: por código, el valor, los
   registros que tiene que citar y los que tiene que descartar con su motivo. Ejemplo,
   para `biess-contado-dos-veces-dispara.json`:

   ```json
   "hechos": {
     "biess.saldo": {
       "valor": 15000,
       "registros": ["creditoHipotecario.prestamos#0"],
       "diferencias": ["dif.biess.saldo"]
     },
     "biess.operaciones.cantidad": { "valor": 1 }
   }
   ```

   Probar el valor no alcanza: el error del BIESS daba un saldo verosímil. Lo que el caso
   fija es **qué registros** sostienen el valor.
3. **Cobertura de las reglas.** Igual que hoy exige un caso que dispara y uno que no por
   detector, exige por cada regla de `REGLAS_QUE_MEZCLAN` un caso en que une, elige o
   descarta y uno en que no. Una regla nueva de mezcla sin su par de casos corta el
   control.
4. **Los hechos entran al contexto de los detectores.** `{ raw, cedula, capturadoEl,
   perfil, bloqueo, hechos }`: un detector nuevo puede escribirse sobre hechos («una
   operación con dos vistas cuyos saldos difieren más de 20%») en vez de volver a leer el
   crudo.

El reloj de cada caso es su `capturadoEl`. Hoy `buildStandardProfile` usa la hora real, y
un caso de «préstamo terminado» depende del día en que corre el control; con los hechos
deja de depender.

## 6. Reglas de conciliación propuestas

Para cada punto donde hoy dos o más fuentes hablan de lo mismo (los 16 del mapa): qué
fuente manda, qué diferencia queda como hecho y en qué estado está la regla. «Paridad»
quiere decir que la etapa A reproduce la regla de hoy; lo que dice «propuesta» es un
cambio, va aparte y con medición.

| # | Punto | Manda | Diferencia que se guarda | Estado |
|---|---|---|---|---|
| 1 | Bancos: Super y Diners | Super; la fila de Diners que es la misma operación se une a ella (`ban.union@1`: misma entidad, rol, calificación y corte, la deuda a un dólar y mayor que cero) | `dif.ban.posible_repetida`: la deuda según cada lista | estructura-v26 (D6). Medido el 2026-11-20 sobre las 3.766: 0 operaciones en las dos (Diners trae sólo a BP Diners, código 4624, que Super no trae); la misma deuda entre entidades distintas sale como al azar (a 1%, 23 pares contra 26 con el Super de otra persona). Detector `operacion-en-super-y-diners`, con la entidad por código o nombre y la deuda a 1% |
| 2 | Préstamos del IESS/BIESS por dos caminos | la fuente de préstamos (trae `fechaCorte` y el saldo de hoy); los días de mora, el mayor de las dos; la base interna sólo suma las operaciones que la otra no ve y que no están terminadas | `dif.biess.saldo` y `dif.biess.fecha_de_concesion` por operación unida; `dif.biess.cantidad` | paridad con estructura-v21, medida el 2026-11-09 (177 hipotecarios en 174 personas; 1.600 terminados) |
| 3 | Operaciones con la institución y deuda de bancos | no se suman ni se restan (negocio, 2026-11-09) | `dif.inst.posible_en_bancos`, sólo informativa | paridad. Sin medir |
| 4 | Empleo actual: mecanizado o aportes | el mecanizado si tiene 3 meses o menos y no es anterior al corte del IESS; si no, los aportes del corte | `lab.empleo_actual.fuente` (hecho) y `dif.lab.salario_del_mes` cuando las dos traen el mismo empleador y mes | paridad con estructura-v19 |
| 5 | Empleadores y salario más alto, de tres fuentes del IESS | la unión por RUC; sin RUC, por nombre normalizado. El salario, el máximo, citando su registro | `dif.lab.salario_del_mes` | paridad con estructura-v16 |
| 6 | Datos del empleador vigente | `trabajoHistoricos`, sólo si su RUC es el de un empleo actual | no aplica | paridad; el criterio (un RUC de 10 dígitos se lee como cédula + 001) queda en `union.criterio` |
| 7 | RUC activo: contribuyente y establecimientos | `ruc.ts`, la única implementación | `dif.ruc.estado`: el RUC activo sin establecimiento abierto, o al revés | paridad. Unificar `obligado` es una propuesta, con medición |
| 8 | Pensión alimenticia, dos fuentes | por proceso, el registro de mayor deuda (hoy) | `dif.jud.pension.deuda` | paridad. Propuesta: que mande el registro más reciente si la fuente trae una fecha. Sin medir |
| 9 | Demandas atribuidas por nombre | el cotejo del demandado, uno solo para todas | no aplica: la atribución va en la entidad | paridad para las penales (v20). Para las de cobro y las civiles, **propuesta**: decisión del negocio |
| 10 | PEP y homónimos, dos fuentes | se suman, sin unir | `dif.cum.pep.repetido` si el mismo cargo y fecha vienen en las dos | paridad, hecha en estructura-v28 (`cum.pep@1`, 4.5). Propuesta: comparar la fecha como fecha y no como texto |
| 11 | Seguridad ciudadana, tres fuentes con tres criterios | cada una con el suyo (nombre, identificación y rol, texto) | no aplica: cada categoría cita su fuente y su método | paridad |
| 12 | Multas de tránsito, tres entidades | se suman, sin unir | `dif.tra.posible_repetida` | paridad. Sin medir si una multa viene en dos |
| 13 | Nivel de educación: registro civil y títulos | ninguna: hoy conviven | `dif.ide.nivel_de_educacion` cuando se contradicen | paridad. Propuesta: que mande el título registrado |
| 14 | El bloqueo relee el crudo | los hechos: `controlesDesdeHechos()` | no aplica | hecho: seguridad ciudadana en estructura-v27 (24 y 16 en las 3.766, sin diferencias) y todo lo demás en estructura-v28 (grupo de cumplimiento: fallecido, listas, homónimos, PEP) |
| 15 | Edades y antigüedades con el reloj del armado | la fecha de la consulta | no aplica | propuesta: cambia el valor de un perfil recalculado otro día; se declara como diferencia esperada |
| 16 | Proveedor_Info_1 y el buró de la institución | el buró para bancos, Diners y cooperativas; el retail se suma al sector comercial (negocio, 2026-10-16); el BIESS queda en Proveedor_Info_1 y no se suma | `dif.end.bancos`: la deuda de bancos según cada uno | paridad con `perfil-del-modelo.ts` (sección 7) |

Dos reglas valen para todas:

- **La diferencia se guarda aunque sea esperada.** Que la base interna del BIESS sea una
  foto vieja es sabido; igual va, con `lectura: "esperada"`. Lo que no se guarda no se
  puede medir después.
- **Una regla nueva de unión entra con su detector del crudo y con un criterio distinto
  del de la regla** (`supabase/CLAUDE.md`, «Crudo de Proveedor_Info_1»). La capa de hechos
  no reemplaza esa regla: la hace más barata de cumplir.

La tabla es la del diseño. Cómo quedó cada punto al cerrar la conciliación (E9, 2026-11-20),
con lo medido sobre las 3.766 personas y lo que queda para el negocio, está en la sección 10.

### 6.1 El perfil incompleto

Lo que encontró el mapa: un perfil incompleto vuelve a pedir las 52 fuentes y guarda una
fila nueva sin unir nada, y el resumen de la persona toma el último perfil aunque sea peor
que el anterior. Con el proveedor contestando 7 de 52 fuentes, cada reintento puede dejar
a la persona peor de lo que estaba.

- **Lo que los hechos resuelven solos:** cada hecho dice de qué consulta salió y cuándo.
  Dos consultas de la misma persona se pueden comparar fuente por fuente.
- **Propuesta, en dos pasos y fuera del plan por grupo:**
  1. *El resumen no retrocede.* `refrescar_resumen_por_persona()` no reemplaza un perfil
     que se puede analizar por uno posterior que no, dentro de la validez del perfil (7
     días por defecto); muestra el anterior con la marca de que hay una consulta posterior
     incompleta. Es una migración chica y no depende de los hechos.
  2. *Consolidar por fuente.* Un reintento pide sólo las fuentes que no contestaron, y el
     crudo consolidado toma de cada fuente la respuesta más reciente que sirve, dentro de
     la misma ventana. Cada hecho lleva la consulta de la que salió su registro
     (`RefDeRegistro.consulta`). Una regla que cruza fuentes con corte mensual (aportes,
     mecanizado) no mezcla dos cortes: si no coinciden, la más vieja cuenta como faltante.
- **Riesgo:** juntar respuestas de días distintos es una mezcla nueva. Por eso va después
  de los cuatro grupos, con su detector y con la ventana decidida por el negocio.

## 7. El contrato del buró

### 7.1 Hoy

`BuroDeLaInstitucion` es `{ proveedor: "equifax"; estructura }`: la estructura de Equifax
entera. `buroEquifaxDelPerfilDelModelo()` la recorta para el modelo en un bloque que se
llama `buroEquifax`, `endeudamientoConBuroEquifax()` arma el endeudamiento, y dos listas
escritas a mano dicen qué campos de `comportamientoBancario` quedan y cuáles se van. Un
segundo buró obligaría a repetir las tres cosas.

### 7.2 El contrato neutro

```ts
// supabase/functions/_shared/hechos/buro/contrato.ts (ejemplo del diseño)

type Sistema = "bancos" | "cooperativas" | "comercial";

interface DeudaDelSistema {
  numeroDeOperaciones: number | null;
  saldoDeudaUsd: number | null;
  saldoPorVencerUsd: number | null;
  saldoEnAtrasoUsd: number | null;      // vencido + no devenga + en demanda + castigado
  maximoDiasDeMora: number | null;
  cuotaMensualUsd: number | null;
  conciliaConElResumen: "si" | "no" | "sin_resumen" | "sin_detalle";
}

export interface BuroNeutro {
  proveedor: string;                    // para la procedencia; el marco no lo nombra
  consulta: string;                     // id de la consulta: de ahí salen los registros
  fechaDelReporte: string;
  temasQueCubre: string[];              // lo declara cada buró; hoy TEMAS_QUE_CUBRE_EL_BURO

  deudaPorSistema: Record<Sistema | "total", DeudaDelSistema | null>;        // como titular
  deudaComoCodeudorOGarante: Record<Sistema | "total", Pick<DeudaDelSistema,
    "numeroDeOperaciones" | "saldoDeudaUsd" | "saldoEnAtrasoUsd" | "maximoDiasDeMora"> | null>;

  moraDeHoy: {
    saldoVencidoUsd: number | null;
    maximoDiasDeMora: number | null;
    numeroDeOperacionesVencidas: number | null;
    vencidoPorTramo: Record<string, number>;   // sólo los tramos con saldo
  } | null;

  historiaDePago: {
    mesesObservados: number | null;
    peorMoraEn12Meses: number | null;          // días
    peorMoraEn24Meses: number | null;
    mesesConAtrasoEn12: number | null;
    roles: "titular" | "todos_los_roles";      // Equifax la calcula con todos los roles
  } | null;

  cuota: {
    mensualUsd: number | null;
    sistemasIncluidos: Sistema[];
    estimadaPorElBuro: boolean;
  } | null;

  consultasRecibidas: {
    entidadesEn12Meses: number | null;
    consultasEn12Meses: number | null;
    entidadesEn3Meses: number | null;
    consultasEn3Meses: number | null;
    sinLaPropiaInstitucion: boolean;
  } | null;

  operaciones: OperacionDeCredito[] | null;    // si el buró las entrega una por una
  propioDelProveedor: Record<string, unknown>; // scores, estado de cartera, tarjetas: no son del contrato
}
```

Cada campo del contrato sale como un hecho `buro.*` (`buro.deuda.bancos.saldo`,
`buro.mora.hoy.dias_max`, `buro.historia.peor_mora_12m`, `buro.cuota.mensual`,
`buro.consultas.entidades_12m`), con sus registros en el crudo del buró. Lo propio de un
proveedor va como `buro.x.<proveedor>.*` y no entra en ninguna señal.

### 7.3 Primero, sin buró

Una institución sin buró tiene todos los `buro.*` en `no_disponible` con motivo
`sin_buro_contratado`. Las señales no leen `buro.*` ni `ban.*` directamente: leen `end.*`
(`senales/endeudamiento.ts`), que toma el buró si está y, si no, lo que Proveedor_Info_1
alcanza, y dice en `derivaDe` de cuál salió.

| Parte del contrato | Sin buró, qué hay | Qué no se puede medir |
|---|---|---|
| Deuda por sistema | bancos y Diners (saldo por vencer y en atraso), cooperativas, casas comerciales con su corte, y el IESS/BIESS aparte | la deuda comercial de hoy: el retail es de su corte |
| Mora de hoy | el monto en atraso de bancos; los días en cooperativas, retail, BIESS y con la institución | los días de mora en bancos: sólo hay calificación, y no se traduce a días |
| Historia de pago | la mora máxima con la institución; las consultas anteriores de CrediScope a la misma persona | la serie mes a mes |
| Cuota | la de cooperativas (693 de 747 operaciones la informan) | la de bancos, tarjetas y casas comerciales |
| Consultas recibidas | nada | todo |

### 7.4 Qué cambia y qué queda igual

| Queda igual | Cambia |
|---|---|
| `consultas_equifax`, el cobro, el tope diario y la vigencia del 17 | `BuroDeLaInstitucion` pasa a `{ proveedor, contrato: BuroNeutro }` |
| `equifax-tablas.ts`, `equifax-estructura.ts` y su versión | Aparece `buro/equifax.ts`: de `EstructuraEquifax` al contrato. Es el único archivo que conoce los nombres de Equifax |
| `ultimaConsultaDeEquifax()`, `consultaVigenteDeEquifax()` y su copia en SQL | `TEMAS_QUE_CUBRE_EL_BURO` lo declara cada adaptador |
| El predictor de ingresos, nivel 2 (lee la respuesta cruda) | Las listas `QUEDAN_DE_PROVEEDOR_INFO_1_CON_BURO` y `CAMPOS_DEL_BURO_DE_PROVEEDOR_INFO_1` salen del catálogo (`cubiertoPorElBuro` en cada código); la prueba que hoy obliga a decidir sobre un campo nuevo pasa a mirar el catálogo |
| La regla de la deuda: un solo bloque, nunca la suma de dos, y la marca de si concilia | `endeudamientoConBuroEquifax()` y `endeudamientoDelPerfilDelModelo()` se juntan en `senales/endeudamiento.ts` |
| Lo que hoy lee el modelo, hasta la versión mayor del marco | El bloque `buroEquifax` del modelo pasa a `buro`, con nombres neutros: es versión nueva del marco y entra con ella, no antes |

Lo que el contrato no arregla: Equifax calcula la evolución y la conducta de pago con
todos los roles, y eso queda dicho en `historiaDePago.roles`, no corregido. Aval no tiene
adaptador ni se diseña acá.

## 8. Riesgos, lo que no resuelve y decisiones para el negocio

### 8.1 Riesgos

1. **La copia de la etapa A.** Mientras un grupo está en paralelo, sus reglas están
   escritas dos veces. Mitigación: paridad en cada PR, y la etapa A de un grupo se cierra
   con la inversión o se saca.
2. **El crudo pasa a ser la única fuente de la procedencia.** Sin crudo no hay hechos:
   3.451 perfiles viejos no lo tienen, y un perfil nuevo cuya subida falle tampoco. Y la
   apertura de un dato depende de Storage.
3. **El código de hoy lee el crudo de ayer.** Los hechos de un análisis viejo se derivan
   con las reglas vigentes. Se muestra, no se esconde (2.2).
4. **La paridad no prueba que el perfil esté bien** (5.2). La capa hace visibles las
   mezclas; encontrarlas sigue siendo trabajo de los detectores y de la revisión del
   análisis.
5. **Los crudos inventados prueban la regla, no la fuente.** Los tres errores vinieron de
   suponer algo de la fuente que nadie midió. Un caso inventado se escribe con la forma
   que creemos que tiene; la medición sobre el crudo real sigue siendo obligatoria.
6. **Las claves de las entidades no son estables entre consultas** salvo que la fuente
   traiga un número. La tendencia del endeudamiento compara totales, no operación por
   operación.
7. **El mensaje al modelo crece.** Cada dato lleva su código. Cuántos tokens suma no se
   midió; se mide con el banco de casos de oro antes de la versión mayor del marco.
8. **El grupo 4 depende de otro diseño** (la escalera del ingreso) y de terminar el mapa
   del detalle de `fuentesIngreso`.
9. **Personas con cientos de registros** (hasta 205 entre demandas y denuncias, hasta 655
   aportes): la respuesta a la pantalla se pagina y el presupuesto de tiempo se mide en
   el p99, no en la media.

### 8.2 Lo que no resuelve

- La caída del proveedor: con 7 de 52 fuentes hay pocos hechos, todos bien documentados.
- La variación del modelo (el mismo perfil mueve el score unos 40 puntos).
- Los perfiles viejos sin crudo.
- Consultar hechos con SQL: la cartera se sigue leyendo del perfil.
- El estándar por institución y la escalera del ingreso, que tienen su diseño.
- Seguir una operación de un mes al siguiente.
- Que el razonamiento del modelo sea bueno: verifica la cifra citada, no la conclusión.
- La pantalla que abre una cifra hasta su registro: acá queda lo que necesita (códigos,
  registros, descartes); su diseño pasa por la habilidad `revision-ux`.

### 8.3 Decisiones para el negocio

| # | Decisión | Recomendación |
|---|---|---|
| 1 | **Dónde viven los hechos**: derivados al vuelo, sin ocupar la base, o guardados (pide pasar a Pro). | Derivados al vuelo. No cuesta espacio ni recálculos, y el paso a Pro se decide por otras razones. Si la apertura resulta lenta, un caché en Storage para el último perfil (6,5 MB de base). **Decisión del negocio (2026-11-18):** D1 aceptada: derivados al vuelo. |
| 2 | **Demandas de cobro y civiles en las que el demandado no es la persona**: seguir contándolas, o dejar de contarlas como se hizo con las penales en estructura-v20. | Dejar de contarlas y avisar «posible homónimo», después de medir cuántas son con un detector del crudo. Implica una versión de la estructura y un recálculo. **Decisión del negocio (2026-11-18):** D2, opción (b): dejar de contar las demandas donde el demandado no es la persona, después de medir; **validar cómo empata con R1** (demanda de cobro, abierta). **Hecho en estructura-v24 (PR de D2, 2026-11-19):** dejan de contar la «otra persona» y los apellidos invertidos (el negocio, 2026-11-19); sin demandado y sin nombre siguen contando y se avisan como sin cotejo. Es independiente de R1: el catalogador (PR 184) no lee demandas. |
| 3 | **El perfil incompleto**: que el resumen de la persona no retroceda a un perfil peor, y que un reintento pida sólo lo que faltó y se consolide con lo anterior. | Sí a lo primero ya, como arreglo chico. Lo segundo después de los cuatro grupos, con una ventana de 7 días (la validez del perfil) y sin mezclar dos cortes del IESS. **Decisión del negocio (2026-11-18):** D3, opción (b): que un reintento pida sólo lo que faltó y se consolide con lo anterior. Los «cuatro grupos» son los de la sección 9 de este documento (1 comportamiento bancario y BIESS, 2 historial con la institución, 3 riesgo judicial, 4 laboral e ingresos). El arreglo chico (que el resumen no retroceda a un perfil peor) sigue siendo «ya». |
| 4 | **Los umbrales de los atenuantes y de «atraso corto»**: cuántos días es corto, cuánto tiene que bajar la deuda y contra qué consulta, cuánto tiene que subir el ingreso. | Atraso corto hasta 30 días; deuda 10% menor que en una consulta de 90 días o más atrás; ingreso por encima de la variación del SBU. Son propuestas sin medir: fijarlas contra el banco de casos de oro. **Decisión del negocio (2026-11-18):** R4, **abierta**: el negocio pide una propuesta parecida a la de R2 (umbrales de monto y de tiempo; un mal comportamiento pierde relevancia si el vigente lo superó; atenuantes y agravantes ordenados por importancia). Estos umbrales quedan sin decidir hasta esa propuesta. |
| 5 | **Bancos sin buró**: si una calificación en atraso se lee como días. | No: se mantiene la regla de hoy y la lectura dice «en atraso, sin días informados». **Decisión del negocio (2026-11-18):** D4, decidido con alcance acotado: cuando el modelo responde, nombra el atraso como «en atraso», sin los días de cada operación (lo recomendado). El negocio dijo que «los días son importantes» (25 días no es 300), pero no pidió leer la calificación como un rango de días; se mantiene la regla de hoy. |
| 6 | **Las demás operaciones con la institución**: hoy se reporta una. Con hechos se ven todas (cuántas, cuántas vigentes, la peor mora entre todas). | Mostrarlas en pantalla como procedencia desde el grupo 2; al modelo, recién con la versión mayor del marco y sin sumar ningún saldo. **Decisión del negocio (2026-11-18):** D5, decidido distinto: seguir con **una sola operación** con la institución (no mostrar todas desde el grupo 2). |
| 7 | **Super y Diners**: unir una operación que venga en las dos. | No decidir todavía: medir primero. Mientras tanto queda como diferencia. **Decisión del negocio (2026-11-18):** D6, decidido distinto: **unir** una operación que venga en las dos (la recomendación era medir primero). **Hecho en estructura-v26 (E8, 2026-11-20)**, con la medición: hoy no le pasa a nadie de las 3.766 y ningún perfil cambia; la unión queda puesta por si la fuente cambia. |

## 9. Orden de trabajo

1. Paso 0: cimientos y medición (un PR).
2. Grupo 1, etapa A: `comportamiento-bancario.ts` y `cooperativas.ts`, con sus casos.
   Comparación en seco sobre las 3.766.
3. Grupo 1, etapa B: la inversión.
4. Grupos 2 y 3, en paralelo (archivos distintos). El grupo 3, etapa B: estructura-v27.
5. Grupo 4, con el diseño de la escalera del ingreso cerrado.
6. Las correcciones de la sección 6 que el negocio apruebe, cada una con su versión de la
   estructura.
7. Los demás grupos, el contrato del buró en código y las señales, antes de la versión
   mayor del marco.

Ningún paso despliega nada por sí solo hasta la etapa B del grupo 1, y `main` sigue con la
restricción de `docs/pendientes.md`: no se despliega hasta que marco-v36 esté lista.

## 10. La conciliación entre fuentes, cerrada (E9, 2026-11-20)

Cierra la sección 6 antes de la versión mayor del marco. **Ningún valor del perfil cambió**: se
sumaron diferencias (`dif.*`), que no tienen campo del perfil ni llegan al modelo. Lo que cambia un
valor quedó medido y espera una decisión del negocio (10.5).

Medido el 2026-11-20 sobre las 3.766 personas reales, cada una con el crudo de su último perfil y
el reloj en la fecha de su consulta, sólo leyendo:

- `node scripts/comparar-hechos.mjs --deposito --contra=origin/main --medir`: 569.102 de 569.102
  campos iguales, **el perfil entero y el control de bloqueo iguales en las 3.766** contra
  `origin/main` (estructura-v28), 0 registros citados que no resuelven y 0 recuentos que no cuadran. El documento de hechos queda en
  p99 10,4 KB en gzip (máximo 15,8) y entre 4,4 y 9,0 ms por persona en el p99 (tres corridas): dentro del presupuesto (2.3). La
  comparación ahora cuenta las `dif.*` por código y compara el perfil entero, no sólo los grupos
  elegidos.
- `node scripts/medir-conciliacion.mjs --deposito`: cada diferencia nueva con un criterio distinto
  del de su regla, y cuántas personas cambiarían con cada propuesta.

### 10.1 Inventario de los 16 puntos

«Personas» es de las 3.766. «Revisar» es la lectura de la diferencia cuando pasa el umbral de su
regla; las demás son «esperada».

| # | Punto | Estado hoy | Dónde vive | Diferencia que se guarda | Personas |
|---|---|---|---|---|---|
| 1 | Bancos: Super y Diners | hecho (estructura-v26, D6) | `grupos/comportamiento-bancario.ts` | `dif.ban.posible_repetida` | 0 |
| 2 | Préstamos del IESS/BIESS por dos caminos | hecho (paridad con v21); `dif.biess.cantidad` se sumó acá | `grupos/comportamiento-bancario.ts` | `dif.biess.saldo`, `dif.biess.fecha_de_concesion`, `dif.biess.cantidad` | 186, 173 y 882 |
| 3 | Operaciones con la institución y deuda de bancos | hecho acá, informativa | `grupos/historial-con-la-institucion.ts` | `dif.inst.posible_en_bancos` | 1.606 de 2.529 con una vigente con saldo (26 revisar) |
| 4 | Empleo actual: mecanizado o aportes | hecho (paridad con v19) | `grupos/empleo.ts` | `lab.empleo_actual.fuente` (hecho) y `dif.lab.salario_del_mes` | 0 (ver 10.6) |
| 5 | Empleadores y salario más alto, de tres fuentes | hecho (paridad con v16) | `grupos/empleo.ts` | `dif.lab.salario_del_mes` | 0 |
| 6 | Datos del empleador vigente | hecho (paridad) | `grupos/empleo.ts` | no aplica | — |
| 7 | RUC activo, y «obligado a llevar contabilidad» | hecho (paridad); `obligado` unificado en fuentes-v13 (F16) | `grupos/actividad-con-ruc.ts`, `grupos/ingresos.ts` | `dif.ruc.estado` | 139 (11 revisar); 19 tenían «S» |
| 8 | Pensión alimenticia, dos fuentes | hecho (paridad); «el más reciente», **propuesta medida: no aplica** | `grupos/riesgo-judicial.ts` | `dif.jud.pension.deuda` | 1 |
| 9 | Demandas atribuidas por nombre | hecho: penales en v20, cobro y civiles en v24 (D2) | `grupos/riesgo-judicial.ts`, `demandas.ts` | no aplica (la atribución va en la entidad) | — |
| 10 | PEP, dos fuentes | hecho (estructura-v28, grupo de cumplimiento); «la fecha como fecha», **propuesta medida: no cambia a nadie** | `grupos/cumplimiento.ts` | `dif.cum.pep.repetido` | 29 de 46 con PEP |
| 11 | Seguridad ciudadana, tres fuentes | hecho (paridad) | `grupos/riesgo-judicial.ts` | no aplica | — |
| 12 | Multas de tránsito, tres entidades | hecho acá | `grupos/conciliacion.ts` | `dif.tra.posible_repetida` | 0 (2 personas tienen ANT y AMT) |
| 13 | Nivel de educación: registro civil y títulos | hecho acá; «manda el título», **propuesta medida** | `grupos/conciliacion.ts` | `dif.ide.nivel_de_educacion` | 327 de 1.256 con título |
| 14 | El bloqueo relee el crudo | hecho: seguridad ciudadana en v27, todo lo demás en v28 | `hechos/controles.ts` | no aplica | — |
| 15 | Edades y antigüedades con el reloj del armado | **propuesta medida** | `process.ts` (los grupos de hechos ya usan la fecha de la consulta) | no aplica | 3.232 cambiarían |
| 16 | Proveedor_Info_1 y el buró de la institución | hecho acá, fuera de `derivarHechos()` | `hechos/conciliacion-con-el-buro.ts` | `dif.end.bancos` | 110 con buró y perfil |

`grupos/conciliacion.ts` es un grupo nuevo (el 17.º de `indice.ts`) para las diferencias cuyo grupo
todavía no existe: tránsito e identidad. El PEP empezó acá y se mudó a `cumplimiento.ts` cuando ese
grupo se llenó (estructura-v28), con el mismo código y una sola implementación. Cuando ese grupo se
llena, la diferencia se muda a su archivo con el mismo código (un código no puede estar en dos
catálogos: el emisor lo rechaza y `conciliacion.test.ts` lo prueba).

### 10.2 Lo que se sumó, regla por regla

- **`dif.inst.posible_en_bancos` (`inst.en_bancos@1`).** Una operación vigente con la institución
  y una fila de bancos o Diners (como titular) cuya deuda está entre el saldo y el saldo más una
  cuota, con un dólar de tolerancia: la lista de bancos es de un mes antes (agosto contra
  septiembre). La fila de bancos es por entidad y calificación, no por operación: con dos vigentes
  o más, se mira también la suma (236 personas). Con una sola candidata, «esperada»; con más, «revisar».
  Las funciones de la deuda de bancos (`vencido`, `enAtraso`, `deudaDe`, `esGarantia`) se movieron
  a `lectura-del-crudo.ts`: una sola implementación para los dos grupos.
- **`dif.biess.cantidad` (`biess.union@2`).** Cuántos préstamos de cada tipo ve la fuente de
  préstamos y cuántos la base interna, cuando no coinciden. La base interna trae los terminados: es esperada.
- **`dif.cum.pep.repetido` (`cum.pep@1`, en `cumplimiento.ts`).** El mismo cargo con la misma fecha
  en `listasControl.personaPublicasOpr` y `basesInternas.tpeps`. Comparar el cargo sin mayúsculas ni
  espacios da las mismas 29 personas: no hace falta normalizarlo.
- **`dif.tra.posible_repetida` (`tra.repetida@1`).** La misma placa y el mismo día de emisión en la
  ANT y la AMT, sin mirar el monto (la AMT suma intereses). Si pasa, el perfil la cuenta dos veces: «revisar».
- **`dif.ide.nivel_de_educacion` (`ide.nivel_de_educacion@1`).** El nivel del registro civil contra el
  del título registrado más alto, cuando son distintos (las dos fuentes usan la misma escala).
- **`dif.end.bancos` (`end.bancos@1`).** La deuda propia en bancos según el buró
  (`deudaActualTitular.bancos.saldoDeudaUsd`) contra la de Proveedor_Info_1 (por vencer más en
  atraso). Manda el buró, como en `perfil-del-modelo.ts`. «Revisar» si una dice cero y la otra no.
  No va dentro de `derivarHechos()`: el buró es otra consulta, con otra fecha; la llama quien
  tiene los dos (hoy sólo la medición) y pasa a salir de `buro.*` con el contrato de la sección 7.

Cada una tiene su prueba de Deno y su crudo inventado (`scripts/crudos-sinteticos/conciliacion-*.json`
y dos casos del BIESS), y `probar-crudos-sinteticos.mjs` acepta ahora `diferencias: { "dif.x": n }`.
Ninguna es una regla que mezcla: no unen, eligen ni descartan registros para un valor.

### 10.3 Cada diferencia nueva, con un criterio distinto del de su regla

| Diferencia | La regla | Otro criterio | Qué dice |
|---|---|---|---|
| `dif.inst.posible_en_bancos` | 1.606 personas; la fila más cercana es de una misma entidad en 1.570 | la misma regla con la lista de bancos de OTRA persona: 91; a 5% del saldo, sin la cuota: 1.389 (53 que la regla no toma, 270 que toma y a 5% no, casi todas por la suma) | no es azar: la institución reporta a la Superintendencia sus créditos por medio de un banco, y la deuda de bancos del perfil ya los incluye |
| `dif.cum.pep.repetido` | 29 | por empresa y sueldo: 12 | las 46 personas con PEP lo tienen en las dos listas; la empresa no siempre se escribe igual |
| `dif.tra.posible_repetida` | 0 | por placa y monto a 5%: 0; EMOV con la placa y el monto de una de la ANT: 0 | hoy no se repite ninguna |
| `dif.ide.nivel_de_educacion` | 327 | — (es una comparación directa del mismo campo) | ver 10.5, decisión 4 |
| `dif.end.bancos` | 110 comparadas | las 25 a 31 días o menos del perfil: mediana 5,2%, 12 a 5% o menos, 3 a más de 50%, ninguna con una en cero | con más de un mes entre las dos fotos, la diferencia no dice nada de las fuentes |

### 10.4 El RUC del SRI

**No hay una fuente directa del SRI**, ni en el crudo ni en la base (medido el 2026-11-20). El
contribuyente, los establecimientos y el impuesto a la renta llegan por Proveedor_Info_1
(`contribuyente`, `establecimientoActEconomica` y `sriImpuestoRenta` en `proveedor-info-1-client.ts`).
La base no tiene una tabla del SRI y sus proveedores son Proveedor_Info_1, Equifax y Aval.

Queda listo para cuando la traiga el frente D (fuentes directas, sin evadir barreras contra robots):

- entra como una fuente más del crudo, con su clave y su respuesta, y `ruc.ts` sigue siendo la
  única regla del RUC activo;
- manda la fuente directa para el estado, las fechas y los establecimientos: es la del SRI, y la
  de Proveedor_Info_1 es su copia con su propio retraso;
- lo que dicen distinto se guarda como `dif.ruc.*` con el mismo molde de `dif.ruc.estado`
  (`grupos/actividad-con-ruc.ts`), «esperada» si la copia está atrasada y «revisar» si una dice
  activo y la otra no;
- se mide antes de entrar, sobre las mismas personas y con `medir-conciliacion.mjs`.

No se inventó ningún código para esa fuente: se nombra cuando exista.

### 10.5 Decisiones para el negocio

| # | Punto | Decisión | Medido | Recomendación |
|---|---|---|---|---|
| 1 | 3 | La operación con la institución ya figura en la deuda de bancos (por medio de un mismo banco) en 1.606 de 2.529 personas con una vigente. ¿Se le dice al modelo? | el modelo lee hoy las dos (`comportamientoInterno` y la deuda de bancos) y puede leerlas como dos deudas; la capacidad de pago no lee la de la institución | Mantener la regla (no sumar ni restar) y, en la versión mayor del marco, que el modelo lea que esa operación ya está dentro de la deuda de bancos cuando hay la diferencia. Confirmar que la institución reporta por medio de ese banco |
| 2 | 7 | Unificar «obligado a llevar contabilidad» en `ruc.ts` (que «S» cuente como obligado también en `fuentes-ingreso.ts`) | 19 personas pasarían a leerse como obligadas en `fuentesIngreso` | Sí: una sola implementación. Va con versión de `fuentes-ingreso.ts` y el recálculo de esas 19 |
| 3 | 8 | Que mande el registro de pensión más reciente | 0 de 1.312 registros traen una fecha: no se puede aplicar | Cerrar la propuesta: se sigue con la deuda mayor del mismo proceso, y la diferencia queda (1 persona) |
| 4 | 13 | Qué nivel de educación manda | 327 de 1.256 personas con título: en 227 el título es más alto (136 tercer a cuarto nivel, 74 bachillerato a tercer nivel), en 100 el registro civil (66 son «tercer nivel» contra «técnico superior», que en la LOES es tercer nivel técnico) | **Decidido (negocio, 2026-11-22):** manda el más alto de los dos, con su fuente, y el técnico superior cuenta como tercer nivel. Es el hecho `ide.nivel_educacion.mas_alto` del grupo de identidad (4.5) y lo lee `lec.ide.tercer_o_cuarto_nivel`; no reescribe el del registro civil ni llega al perfil: al perfil y al modelo, con una versión de la estructura |
| 5 | 10 | Comparar la fecha del PEP como fecha | las dos fuentes traen «aaaa-mm-dd»: el más reciente no cambia en ninguna de las 46 | Cerrar la propuesta; la diferencia queda |
| 6 | 15 | Que las edades y antigüedades se calculen con la fecha de la consulta y no con la del armado | un armado hecho hoy con el mismo crudo cambia 3.232 de 3.766 perfiles: la antigüedad de la etapa activa en 2.552, los meses inactivo con RUC en 590, la edad en 386, la del cónyuge en 187 y los años de casado en 184 | Sí: el perfil describe a la persona el día que se la consultó, como ya hacen los grupos de hechos; un recálculo no debería mover una edad. Va con su versión de la estructura y su recálculo |
| 7 | 16 | Cuándo se usa `dif.end.bancos` | 110 personas con buró y perfil; 25 a un mes o menos | Nada que decidir ahora: entra con el contrato del buró (sección 7) y se mira otra vez con más consultas |
| 8 | 12 | EMOV trae sus multas sin fecha (38 personas, 44 multas) | ninguna se pudo comparar por día | Nada por ahora: no se repite ninguna por placa y monto. Si Proveedor_Info_1 puede traer la fecha, se compara |

**Decididas por el negocio (2026-11-22 y 23)**, con lo recomendado:

- **1:** no se suma ni se resta. En la versión mayor del marco (v37), el modelo lee que la operación con
  la institución ya está dentro de la deuda de bancos cuando aparece `dif.inst.posible_en_bancos`. El
  negocio confirmó que la institución reporta por medio de ese banco.
- **2:** una sola regla del obligado (`ruc.ts`), con versión de `fuentes-ingreso.ts` y el recálculo de las 19.
- **3 y 5:** cerradas. Las diferencias quedan.
- **4:** ver la fila (2026-11-22, PR 203).
- **6:** las edades y antigüedades se calculan con la fecha de la consulta, con su versión de la
  estructura y su recálculo (3.232 perfiles si se rearman hoy). No choca con `lecturas-v2`: el perfil es
  la foto del día de la consulta, y la lectura de la demanda cuenta los años hasta el día del análisis.
- **7 y 8:** nada que decidir.

### 10.6 Lo que no se midió

- `dif.lab.salario_del_mes` da 0 en las 3.766: cuando el mecanizado y los aportes traen el mismo
  empleo y mes, el salario coincide al centavo. No se contó cuántos pares compara.
- `dif.end.bancos` sólo alcanza a quien tiene las dos consultas: 110 personas. Las 3.428 consultas
  de AWS con fila son en su mayoría de personas sin perfil de Proveedor_Info_1.
- Si una fila de bancos junta la operación con la institución y otro crédito del mismo banco, la
  regla no la ve: no se inventa la parte de cada uno. Entre las personas con una fila de esa
  entidad, cuántas son así no se midió.

## 11. Las lecturas, fuera del marco (E11, 2026-11-20)

marco-v36 le explica al modelo, en unos 17.000 tokens (40.209 caracteres a 2,37 por token, la
calibración de `medir-bloque-equifax.mjs`; con los 3,2 de antes de esa calibración salían unos
12.600), cómo leer cada campo del perfil y cómo pesarlo. Lo
primero es determinista y pasa a código: son las **lecturas** de 1.4. Lo segundo es criterio y
se queda en el marco o pasa al estándar de la institución. **El marco no cambió y el mensaje al
modelo tampoco**: las lecturas no llegan al modelo hasta la versión mayor (v37).

- `hechos/senales/lecturas.ts`: 27 lecturas (`lec.*`, `lecturas-v1`; 30 desde `lecturas-v3`), funciones puras sobre los
  hechos. Cada una declara los códigos que lee (`lee`, que es su `derivaDe`), y leer uno que no
  declara corta. Una fuente que no contestó, o un hecho que no se emitió, la deja en
  `no_se_puede_medir`, nunca en `no_se_cumple`. El reloj es la fecha de la consulta. `derivarLecturas(doc)`
  las devuelve todas, siempre, en el orden del catálogo, como señales de tipo `lectura` con su
  valor, su estado y un texto sin cifras de la persona. Las usan el verificador y, en la v37, el
  perfil del modelo.
- Las reglas que ya existían se importan, no se copian: `esIngresoMinimoSbu`,
  `indiciosDeIngresoMayor`, `dejoDeAparecerEnElIess` y los tipos de pensión y de servicio activo
  (`fuentes-ingreso.ts`); las categorías que no son demandas (`demandas.ts`, ahora exportadas); y
  la escala del buró, que se mudó de `grupos/comportamiento-bancario.ts` a `hechos/calificacion.ts`
  porque una lectura no importa un grupo (3.2).
- `hechos/senales/marco-v37.ts`: los 20 tramos de marco-v36 que la v37 sacaría (23 desde `lecturas-v3`), marcados como en
  `marco-con-buro` (desde, hasta). Una prueba exige que cada marca esté una vez y que los tramos no
  se pisen: si alguien edita el marco, la lista falla en vez de quedar vieja.
- `scripts/medir-lecturas.mjs`: la medición en seco (11.4).
- `Senal.valor` acepta una lista de textos (los sistemas sin cuota, los indicios). No cambia ningún
  documento: hasta ahora no se emitía ninguna señal.

### 11.1 Inventario de marco-v36

Cada regla del marco sin el buró, en su orden. **Tipo**: *lectura* (determinista, se calcula por
persona desde los hechos), *definición* (qué significa un campo, igual para todos: va en la
descripción del catálogo o en el nombre del campo), *estructura* (qué suma o qué no llega: lo
resuelve la forma del perfil del modelo), *criterio* (cuánto pesa, qué recomendar: queda en el
marco o pasa al estándar) y *redacción* (cómo escribir: queda). Una regla que mezcla se parte y
lo dice. «Ya en código» es que la regla existe hoy en una función, aunque el marco la repita.

| # | Cita corta | Campos que lee | Tipo | Dónde va en código | ¿Existe? |
|---|---|---|---|---|---|
| P01 | «Ya se resolvieron de forma determinística» | `hallazgosControlBloqueo` | ya en código + redacción («decilo como un analista») | `hechos/controles.ts` | sí |
| P02 | «PEP … no una señal de riesgo crediticio» | `cum.pep.existe`, `cum.pep.detalle` | criterio (no pesa) + definición | estándar (política) | el hallazgo no bloquea |
| P03 | «Homónimo … es OTRA persona» | `cum.homonimos.existe` | definición + criterio | catálogo; hallazgo no bloqueante | sí |
| P04 | «Posible homónimo en una demanda penal» | hallazgo, `seg.demandas.posible_homonimo.cantidad` | ya en código + criterio (va a acciones) | `hechos/controles.ts` | sí |
| P05 | «van en orden de importancia» | todos los grupos | criterio | estándar (pesos) | no |
| P06 | «registraSercopContraloria … penaliza fuerte» | `cum.sercop.registra` | criterio | estándar | no |
| P07 | «mirá siempre causalImpedimento» | `cum.impedimento.existe`, `cum.impedimento.causal` | **mezcla**: la causa es lectura; «revisar, no negar sola» es criterio | `lec.cum.impedimento.causa` | **nueva** |
| P08 | «tieneDelitoSeguridadCiudadana es un control» | `seg.delito.*` | ya en código + criterio (narrativa) | `hechos/controles.ts` | sí |
| P09 | «peorCalificacionRiesgo … es la señal más importante» | `ban.calificacion.peor`, `.mejor` | criterio (peso) | marco | no |
| P10 | «A1 es la única de la escala sin atraso» | `ban.calificacion.peor`, `ban.saldo.en_atraso` | lectura | `lec.ban.calificacion.tramo`, `lec.ban.atraso_sin_monto` | **nueva** |
| P11 | «La calificación no se traduce a días» | `ban.calificacion.peor` | lectura (la lectura no lleva días; el texto lo dice) | `lec.ban.calificacion.tramo` | **nueva** |
| P12 | «tieneOperacionConDemanda y … Castigada: muy graves» | `ban.operaciones.con_demanda`, `.castigadas` | criterio | estándar (mal comportamiento, 2.3) | no |
| P13 | «saldoTotalVigente es lo por vencer» … «Una E con saldoTotalVigente=0» | `ban.saldo.*` | definición + lectura | catálogo; `lec.ban.deuda.toda_en_atraso` | **nueva** |
| P14 | «operacionesEnAtrasoSinMonto mayor que 0» | `ban.operaciones.en_atraso_sin_monto` | lectura | `lec.ban.atraso_sin_monto` | el hecho sí; la lectura, nueva |
| P15 | «Deuda como codeudor o garante … riesgo contingente» | `ban.garante.*` | lectura + redacción («nunca "no pagó"») | `lec.ban.garante.contingente` | **nueva** |
| P16 | «préstamos del IESS/BIESS … no los sumes» | `biess.*` | estructura | perfil del modelo (`endeudamiento` dice qué suma) | sí (no se suman) |
| P17 | «Retail … si es igual al total, toda … vencida» | `ret.deuda.total`, `.vencida` | definición + lectura | `lec.ret.deuda.toda_vencida` | **nueva** |
| P18 | «fechaCorteRetail es la fecha de corte de esas deudas» | `ret.corte`, `ret.deudas.cantidad` | lectura + redacción («decila a esa fecha») | `lec.ret.a_su_corte` | **nueva** |
| P19 | «cooperativas … algo menos determinante» | `coop.*` | criterio | estándar | no |
| P20 | «diasMoraMaxima es el atraso a la fecha del corte» | `coop.mora.dias_max` | lectura | `lec.coop.atraso_de_hoy` | **nueva** |
| P21 | «cuotaMensualTotal es lo que paga por mes» | `coop.cuota.mensual` | definición | catálogo | sí |
| P22 | «Para decir cuánto debe, usá deudaPropiaTotal» … «si pesa en la suma aclaralo» | `endeudamiento` | estructura + **mezcla** (cuánto pesa el retail: criterio) | perfil del modelo | sí (el bloque) |
| P23 | «La cuota conocida es sólo la de cooperativas» | `coop.cuota.mensual`, `ban.saldo.*`, `ret.deuda.total`, `ing.reportado.mensual` | lectura | `lec.end.cuota_incompleta`, `lec.end.cuota_sobre_ingreso` | **nueva** |
| P24 | «numeroDemandasComoDemandado mayor que 0 pesa fuerte» | `jud.cobro.cantidad` | criterio | estándar (2.3) | no |
| P25 | «demandasDeCobro trae cada una con su año» … «más de 2 años pesa menos» | `jud.cobro.detalle` | **mezcla**: la antigüedad y quién demanda son lectura; el peso, criterio | `lec.jud.cobro.mas_reciente`, `lec.jud.cobro.de_institucion_financiera` | `aniosAtras` sí; las lecturas, nuevas |
| P26 | «cada una pesa distinto» (categorías civiles) | `jud.civil.por_categoria` | criterio + definición («Laboral: la persona es el empleador») | estándar; catálogo | no |
| P27 | «"Investigación penal cerrada sin cargos" … no se cuentan como demandas» | `jud.civil.cantidad`, `jud.civil.por_categoria` | lectura | `lec.jud.civil.cuentan` | **nueva** (la categoría ya existía) |
| P28 | «Nombralas por categoría» | — | redacción | marco | — |
| P29 | «En perfiles anteriores (sin demandasPorCategoria)» | `jud.civil.tipos` | estructura (perfiles viejos) | se saca: los hechos siempre traen la categoría | — |
| P30 | «numeroDemandasComoOfendido es sólo contexto» | `jud.ofendido.cantidad` | criterio | marco | no |
| P31 | «Pensión alimenticia: mirá primero tienePensionAlimenticia» | `jud.pension.existe`, `.con_mora` | **mezcla**: el estado es lectura; «pesa como una demanda de cobro», criterio | `lec.jud.pension.estado` | **nueva** |
| P32 | «Las vigentes son un gasto fijo» | `jud.pension.vigentes`, `.valor_mensual` | lectura | `lec.jud.pension.gasto_mensual` | **nueva** |
| P33 | «riesgoPenal … un delito patrimonial … muy relevante» | `pen.*` | criterio + definición; clasificar la descripción sería una regla nueva | marco | no |
| P34 | «fuentesIngreso, laboral y tributario (mismo peso)» | — | criterio | estándar | no |
| P35 | «Todo monto es lo reportado al IESS» … «Ingreso Mínimo SBU» | `ing.reportado.mensual`, `ing.corte.usado` | definición + redacción; el SBU es lectura | `lec.ing.minimo_sbu` | `esIngresoMinimoSbu()` sí |
| P36 | «No supongas un ingreso mayor» | `ing.senales_de_escala`, `ing.impuesto_renta.por_anio` | **mezcla**: los indicios son lectura; no especular, redacción | `lec.ing.indicios_de_ingreso_mayor` | `indiciosDeIngresoMayor()` sí |
| P37 | «Cómo leer cada indicio, sin estirarlo» | indicios | definición | el texto de cada indicio | sí |
| P38 | «Jubilados … que no aporte al IESS es lo esperable» | `ing.fuentes` | lectura | `lec.ing.huecos_12_meses`, `lec.ing.dejo_de_aportar` | `dejoDeAparecerEnElIess()` sí |
| P39 | «Militares y policías no aportan al IESS» | `ing.fuentes` | **mezcla**: el tipo es lectura; «tratalos como dependiente público», criterio | `lec.ing.regimen_especial` | los tipos sí |
| P40 | «estado: "Confirmado por un tercero" …» | `ing.segmento.estado` | definición + criterio («no bajes el score») | `ETIQUETA_ESTADO`; el peldaño es del estándar (3.1) | sí |
| P41 | «El segmento "Sin datos" no dice nada» | `ing.segmento.*` | definición + criterio | catálogo | sí |
| P42 | «aportes[].declaradoPor» | `ing.fuentes` | definición | `quienDeclara()` | sí |
| P43 | «"Empresa propia" en el Ingreso Mínimo SBU sin indicios es neutro» | P35, P36, P42 | **mezcla**: la condición sale de lecturas; «neutro», criterio | marco | — |
| P44 | «perfilLaboral separa dos preguntas» | `perfilLaboral` | definición | `perfil-laboral.ts` | sí |
| P45 | «tamanoDelNegocio … es la escala, no el ingreso» | `tamanoDelNegocio` | definición | perfil del modelo | sí |
| P46 | «estabilidad.continuidadLaboral mide desde cuándo» … «huecos reales» … «caída» | `ing.continuidad`, `ing.aportes.meses_12`, `ing.total.hace_12_meses` | **mezcla**: lecturas; «mejor señal que la antigüedad», criterio | `lec.ing.continuidad`, `lec.ing.huecos_12_meses`, `lec.ing.variacion_anual` | la variación sí (perfil del modelo) |
| P47 | «sinInformacionActualEnElIess=true» | `ing.aparece_en_ultimo_corte` | lectura + criterio («pesa en capacidad») | `lec.ing.dejo_de_aportar` | sí |
| P48 | «Qué monto usar» | `ing.reportado.mensual`, `lab.ingreso.promedio_6_meses` | redacción | marco | — |
| P49 | «documentosDeConfirmacion … coherentes» | `ing.para_confirmar` | criterio + redacción | marco | la lista sí |
| P50 | «Si la lista viene vacía … no hay un registro del IESS confiable» | `lab.empleos_actuales` | lectura + criterio («más de un empleo, más estabilidad») | `lec.lab.sin_empleo_registrado` | **nueva** |
| P51 | «esSuPropioPatrono … null es que no se pudo saber» | empleos | definición | perfil del modelo | sí |
| P52 | «empleadorVigente… en null … no se sabe» | `lab.empleador_vigente.*` | definición | catálogo | — |
| P53 | «empleadorConApellidoDelCliente … falso positivo» | `lab.empleador_con_apellido_del_cliente`, `lab.empleos_actuales.relacion` | **mezcla**: cuántos empleos pueden ser de un pariente es lectura; pedir respaldo, criterio | `lec.lab.posible_negocio_familiar` (lecturas-v3) | sí (por empleo) |
| P54 | «clienteEsSuPropioEmpleador … no lo cuentes como … más de un empleo» | `lab.cliente_es_su_propio_empleador`, `lab.empleos_actuales.relacion` | lectura | `lec.lab.empleos_con_terceros` (lecturas-v3) | sí (por empleo) |
| P55 | «antiguedadEmpleoActualMeses … null significa» | `lab.antiguedad.empleo_actual_meses` | definición + criterio | catálogo | — |
| P56 | «duracionEmpleoMasLargoMeses: trayectoria» | `lab.duracion.*` | criterio | marco | no |
| P57 | «estadoActividadEconomica … no reemplazan» | `ruc.actividad.*` | definición + criterio | catálogo | — |
| P58 | «tipoUltimoCeseRuc … sin peso propio» | `ruc.cese.tipo` | definición + criterio | catálogo | — |
| P59 | «rucDepuradoPorElSri=true … No es una señal negativa» | `ruc.depurado_por_el_sri` | ya en código + criterio | `ruc.ts` | sí |
| P60 | «afiliadoIessActivo=null (distinto de false)» | `ss.iess.afiliado_activo` | definición | etapa A (2026-11-22, 4.5): el hecho ya dice `fuente_sin_respuesta`; la marca en el perfil, con la etapa B | — |
| P61 | «usá valorColateralVehiculos, no valorAvaluoVehiculos» … «No tener patrimonio no es negativo» | `pat.vehiculos.colateral.total`, `pat.vehiculos.avaluo.total` | estructura + criterio | perfil del modelo: que no llegue el avalúo (propuesta y medida en 4.5); el criterio queda | la regla del colateral sí (`pat.colateral@2`); no llegar, v37 |
| P62 | «familia … No lo uses para penalizar» | familia | criterio (política) | estándar | — |
| P63 | «identidad … nivelEducacion … atenuante leve» | `ide.nivel_educacion.mas_alto` | **mezcla**: tercer o cuarto nivel es lectura; atenuante, criterio | `lec.ide.tercer_o_cuarto_nivel` (lecturas-v3), con el grupo de identidad en etapa A | — |
| P64 | «contacto … tránsito: la señal más débil» | contacto, tránsito | criterio | marco | — |
| P65 | «comportamientoInterno … llega una sola operación» … «Si no llega … no lo menciones» | `inst.*` | definición + estructura | perfil del modelo | sí |
| P66 | «Esa operación, si está vigente, ya consta en el buró» | `dif.inst.posible_en_bancos` | lectura | `lec.inst.ya_en_bancos` (espera la decisión 1 de 10.5) | **nueva** |
| P67 | «Resaltalo siempre» … «tensión a verificar» … «cuánta historia hay detrás» | `inst.habito_de_pago`, `inst.*` | **mezcla**: el contraste necesita el catálogo de hábitos de pago y la historia la fecha de la operación, que los hechos no traen; resaltar, redacción | pendiente | no |
| P68 | «No es deuda para este análisis» | `inst.operacion.saldo` | estructura | perfil del modelo (no se suma) | sí |
| P69 | «temasConsultados: … también cuando es un cero» | `disponibilidad` | ya en código + definición | `disponibilidadPorTema()`; `camposSinDato` (estructura-v25) | sí |
| P70 | «temasSinRespuesta: … No es evidencia de ausencia» | `disponibilidad` | ya en código + redacción | ídem | sí |
| P71 | «Un tema consultado nunca va a missingInfo» | — | redacción | marco | — |
| P72 | «Si varios temas clave … acercá el score al centro» | `disponibilidad` | **mezcla**: la completitud ya es código (`FUENTES`: sin una obligatoria el modelo no corre); el centro, criterio | `calidad-de-la-consulta.ts` | sí |
| P73 | «Un campo null … No lo confundas con 0» | todos | definición | `camposSinDato` en los grupos en etapa B | en parte |
| P74 | «Si disponibilidad es null (un perfil viejo)» | — | estructura (perfiles viejos) | se saca | — |
| P75 | «Si notás contradicciones entre grupos» | — | criterio; lo determinista son las diferencias de E9 | `dif.*` | sí |
| P76 | «No se informan cuando vienen en false o 0» (lista de campos) | doce campos | redacción; determinista por campo | propuesta v37: no mandarlos en false o 0 (sí sin dato) | no |
| P77 | «Sí son puntos a favor … sin mora vigente» | `ban.*`, `coop.*`, `biess.*` | lectura (la mora) + redacción | `lec.end.sin_mora_vigente` | **nueva** |
| P78 | «compará la cuota con el ingreso del mes, o la deuda total con … un año» | endeudamiento, ingreso | **mezcla**: las razones son lectura; «nunca N veces su ingreso mensual», redacción | `lec.end.cuota_sobre_ingreso`, `lec.end.deuda_sobre_ingreso_anual` | **nueva** |
| P79 | «No escribas el nombre técnico de un campo» y el resto de CÓMO ESCRIBIR | — | redacción | marco | — |
| P80 | RECOMENDACIÓN | — | criterio | estándar (matriz) | — |
| P81 | accionesSugeridas | — | redacción + criterio | marco | — |
| P82 | «"sin historial" es para quien no registra operaciones» | `ban.operaciones.cantidad`, `coop.*`, `ret.*`, `biess.tiene` | lectura | `lec.end.sin_historial` | **nueva** |
| P83 | QUÉ VA EN CADA CAMPO | — | redacción | marco | — |

**La sección del buró** (`GRUPOS_DEL_BURO_EQUIFAX`, marco con Equifax) tiene sus propias lecturas y
no lee hechos: el buró todavía no entra a `derivarHechos()` (sección 7). Quedan inventariadas
para cuando exista el contrato neutro (`buro/`), sin implementar:

| # | Cita corta | Tipo | Dónde iría |
|---|---|---|---|
| B01 | «el atraso se lee en días de mora … 1 a 30 … 31 a 90 … más de 90» | lectura (tramo por días) | `buro/`, `lec.buro.mora.tramo` |
| B02 | «No escribas una calificación que Equifax no da» | redacción | marco |
| B03 | «Un saldo en demanda judicial o castigado mayor que 0 es muy grave» | criterio | estándar |
| B04 | «conciliaConElResumen "no"» | ya en código (`equifax-estructura.ts`) + redacción | — |
| B05 | «Deuda como codeudor o garante (deudaCodeudorGarante)» | lectura | como `lec.ban.garante.contingente` |
| B06 | «vencidoPorTramo … menos de un mes … más de 3 meses» | **mezcla**: tramo lectura, peso criterio | `buro/` |
| B07 | «conductaDePago … mesesConMoraDeMasDe90Dias … casi dos años» | **mezcla**: recencia lectura (`sen.recencia.atraso`), peso criterio | `senales/` |
| B08 | «estadoDeCartera es un cálculo de Equifax» | definición | catálogo del buró |
| B09 | «scoreEquifax … contexto, no decide» | criterio | marco |
| B10 | «tarjetas … por encima del 90%» | lectura | `buro/` |
| B11 | «consultasRecibidas … "al menos N"» | lectura + redacción | `buro/` |
| B12 | «creditosOtorgados: los reestructurados …» | **mezcla** | `buro/` |
| B13 | «tieneInhabilitacionBancaria» | lectura + criterio | `buro/` |
| B14 | «Un grupo en null es información que Equifax no trajo» | definición | `buro/sin-buro.ts` |
| B15 | El retail y el BIESS con el buró | estructura (repite P16 a P18) | las mismas lecturas |

Lo que quedó **pendiente** y por qué: P53, P54 y P63 se resolvieron en `lecturas-v3` (11.5); P60, la etapa B
de su grupo (seguridad social, en etapa A desde el 2026-11-22: 4.5); P61, la v37 (su grupo pasó la etapa A
el 2026-11-22 y la propuesta está en 4.5). Ninguno se inventó.

**P67 se cierra sin código** (negocio, 2026-11-22). El hábito de pago y el perfil interno de la
operación con la institución son sólo información para el modelo: un punto adicional que sale de un
modelo interno de hábito de pago de la institución. No se reproduce cómo se calcula, no entra en
ningún cálculo (ni el score, ni la capacidad, ni una lectura) y sus categorías no se clasifican en
buenas y malas. El marco sigue pidiéndole al modelo que lo resalte como referencia (P65 a P68).

**P67, medido el 2026-11-20** (sólo lectura, 3.766 personas reales, 4.042 operaciones con la
institución en 2.600 personas). La fuente trae cinco hábitos de pago: Excelente Pagador 2.602,
Cumple con poco retraso 935, Cumple con retraso 347, Mal pagador 80 y Pagador Irregular 76 (2 sin
dato); y tres perfiles internos: NUEVO 2.473, BUENO 1.446 y MALO 121. No trae la fecha de concesión
ni las cuotas pagadas: sólo el corte, la cuota, el plazo, el saldo y los días de mora. Para «cuánta
historia hay detrás» sirve el perfil interno: NUEVO es poca historia (1.999 «Excelente Pagador» son
NUEVO). Queda como descripción de la fuente: por la decisión de arriba, no se construyen lecturas
sobre estas categorías.

### 11.2 Las lecturas (27 de E11 y 3 de lecturas-v3)

Todas en `hechos/senales/lecturas.ts`, con su prueba en `lecturas.test.ts`. «Se cumple» es que la
lectura aplica a la persona (en las de tramo, que hay algo que clasificar).

| Código | Qué dice | Lee | Párrafos |
|---|---|---|---|
| `lec.ban.calificacion.tramo` | sin atraso (A1, AL), atraso corto (A2, A3) o en atraso (B1 a E); nunca en días | `ban.calificacion.peor`, `ban.operaciones.cantidad` | P10, P11 |
| `lec.ban.atraso_sin_monto` | operaciones calificadas en atraso sin monto: la deuda en atraso en 0 no dice que no haya atraso | `ban.operaciones.en_atraso_sin_monto` | P10, P14 |
| `lec.ban.deuda.toda_en_atraso` | sin saldo por vencer y con atraso: es una deuda vencida, no una contradicción | `ban.saldo.por_vencer`, `ban.saldo.en_atraso` | P13 |
| `lec.ban.garante.contingente` | respalda deudas de otra persona: riesgo contingente, nunca «no pagó» | `ban.garante.*` | P15 |
| `lec.ret.a_su_corte` | las deudas con casas comerciales son de su corte (el valor: meses hasta la consulta); sin filas, no prueba que hoy no deba | `ret.deudas.cantidad`, `ret.corte` | P18 |
| `lec.ret.deuda.toda_vencida` | la deuda con casas comerciales está toda vencida | `ret.deuda.total`, `ret.deuda.vencida` | P17 |
| `lec.coop.atraso_de_hoy` | los días de mora con cooperativas son de hoy, no históricos | `coop.operaciones.cantidad`, `coop.mora.dias_max` | P20 |
| `lec.end.cuota_incompleta` | los sistemas con deuda que no informan cuota (bancos, casas comerciales) | `coop.cuota.mensual`, `ban.saldo.*`, `ret.deuda.total` | P23 |
| `lec.end.sin_mora_vigente` | con alguna operación, sin mora vigente en bancos, cooperativas, casas comerciales (a su corte) ni el IESS/BIESS (versión 2) | 12 códigos | P77 |
| `lec.end.sin_historial` | no registra operaciones de crédito propias | `ban.operaciones.cantidad`, `coop.operaciones.cantidad`, `ret.deudas.cantidad`, `biess.tiene` | P82 |
| `lec.end.cuota_sobre_ingreso` | la cuota conocida sobre el ingreso reportado del mes, en % | `coop.cuota.mensual`, `ing.reportado.mensual` | P23, P78 |
| `lec.end.deuda_sobre_ingreso_anual` | la deuda propia total sobre 12 meses de ingreso, en % | 5 códigos | P78 |
| `lec.jud.cobro.mas_reciente` | años desde la demanda de cobro más reciente, con el año de Ecuador del día del análisis (versión 2) | `jud.cobro.cantidad`, `jud.cobro.detalle` | P25 |
| `lec.jud.cobro.de_institucion_financiera` | cuántas demandas de cobro son de una institución financiera | ídem | P25 |
| `lec.jud.civil.cuentan` | los procesos civiles que son demandas, sin archivadas ni trámites | `jud.civil.cantidad`, `jud.civil.por_categoria` | P27 |
| `lec.jud.pension.estado` | sin pensión (no se menciona), al día o en mora | `jud.pension.existe`, `.con_mora` | P31 |
| `lec.jud.pension.gasto_mensual` | las pensiones vigentes como gasto fijo mensual | `jud.pension.existe`, `.vigentes`, `.valor_mensual` | P32 |
| `lec.cum.impedimento.causa` | deuda o mora con el Estado, u otra causa que no dice cómo paga | `cum.impedimento.existe`, `.causal` | P07 |
| `lec.ing.minimo_sbu` | lo reportado es el Ingreso Mínimo SBU | `ing.reportado.mensual`, `ing.corte.usado` | P35 |
| `lec.ing.indicios_de_ingreso_mayor` | los indicios (nómina, contabilidad, renta); sin ellos no se supone un ingreso mayor | 5 códigos de `ing.*` | P36 |
| `lec.ing.dejo_de_aportar` | dejó de aparecer en el IESS sin una jubilación que lo explique | `ing.aparece_en_ultimo_corte`, `ing.fuentes`, `ing.cortes_desde_la_desvinculacion` | P38, P47 |
| `lec.ing.regimen_especial` | militar o policía: empleo o pensión sin monto, nunca sin ingreso | `ing.fuentes` | P39 |
| `lec.ing.continuidad` | trabaja hoy sin cortes de más de 2 meses (el valor: los meses) | `ing.continuidad` | P46 |
| `lec.ing.huecos_12_meses` | meses sin aporte en los últimos 12, salvo una pensión | `ing.fuentes`, `ing.aportes.meses_12`, `.meses_24` | P38, P46 |
| `lec.ing.variacion_anual` | lo reportado cayó contra hace un año (el valor: la variación en %) | `ing.reportado.mensual`, `ing.total.hace_12_meses` | P46 |
| `lec.lab.sin_empleo_registrado` | sin un registro del IESS confiable de 3 meses: incertidumbre, no desempleo | `lab.empleos_actuales` | P50 |
| `lec.lab.posible_negocio_familiar` | cuántos empleos vigentes pueden ser de un pariente; con la marca de apellido y ninguno, «no se menciona» (lecturas-v3) | `lab.empleos_actuales`, `lab.empleos_actuales.relacion`, `ing.fuentes`, `lab.empleador_con_apellido_del_cliente` | P53 |
| `lec.lab.empleos_con_terceros` | se cumple si un empleo vigente es su propio negocio; el valor, los empleos con terceros, que son los que cuentan (lecturas-v3) | `lab.empleos_actuales`, `lab.empleos_actuales.relacion`, `ing.fuentes` | P54 |
| `lec.ide.tercer_o_cuarto_nivel` | tercer o cuarto nivel con el más alto entre el registro civil y los títulos; el técnico superior cuenta (lecturas-v3) | `ide.nivel_educacion.mas_alto` | P63 |
| `lec.inst.ya_en_bancos` | la operación con la institución ya figura en la deuda de bancos | `dif.inst.posible_en_bancos` | P66 |

De la tabla de 1.4: `lec.deuda_vencida_sin_monto` es `lec.ban.atraso_sin_monto`;
`lec.deuda_sin_cuota_informada` es `lec.end.cuota_incompleta` (por sistema, no por operación: los
bancos no dan la cuota de ninguna); `lec.atraso.sin_dias` es el tramo de `lec.ban.calificacion.tramo`.
`lec.atraso.corto` por días necesita un umbral del estándar y queda como estaba.
`sen.recencia.demanda_de_cobro` y `sen.razon.cuota_sobre_ingreso` salieron como lecturas
(`lec.jud.cobro.mas_reciente`, `lec.end.cuota_sobre_ingreso`): son lo que el marco ya pide leer,
sin un umbral nuevo. Los atenuantes de 1.4 siguen siendo propuesta: tienen umbrales a decidir.

**Dos decisiones del negocio (2026-11-20)**, en `lecturas-v2`:

1. **Los años de una demanda de cobro se cuentan con el día del análisis**, como `aniosAtras` del
   perfil del modelo: la demanda envejece aunque la consulta sea la misma. Es la única lectura que
   no usa el reloj de la capa: la fecha del análisis la pasa quien analiza
   (`derivarLecturas(doc, { fechaDelAnalisis })`), y sin ella la lectura no se puede medir (no cae a
   la de la consulta). En lecturas-v1 se contaba con la consulta.
2. **Las casas comerciales cuentan para «sin mora vigente»**, a su corte: lo vencido o con días de
   mora es mora, y el texto dice que esa parte es a su fecha. Con eso, 2.321 personas sin mora
   vigente (eran 2.383) y 667 que no se pueden medir (eran 471: la fuente de casas comerciales cayó
   en 658). El umbral del atenuante `sen.atenuante.hoy_al_dia` (1.4) sigue siendo propuesta.

### 11.3 Lo que la v37 sacaría del marco

Los 23 tramos de `TRAMOS_QUE_SACA_LA_V37` (20 de E11 y 3 de lecturas-v3) (`hechos/senales/marco-v37.ts`), de marco-v36 sin el
buró. «Perfil» es que lo resuelve la forma del perfil del modelo y no una lectura. «Queda» es el
criterio que el tramo mezclaba: la v37 lo conserva en una línea.

| Tramo | Párrafos | Empieza en | Caracteres | Lo reemplaza | Queda |
|---|---|---|---|---|---|
| V01 | P10, P11 | «A1 es la única de la escala sin atraso» | 799 | `lec.ban.calificacion.tramo`, `lec.ban.atraso_sin_monto` | — |
| V02 | P13, P14 | «saldoTotalVigente es lo por vencer.» | 588 | `lec.ban.deuda.toda_en_atraso`, `lec.ban.atraso_sin_monto` | qué es lo por vencer y qué lo que está en atraso |
| V03 | P15 | «Deuda como codeudor o garante:» | 439 | `lec.ban.garante.contingente` | — |
| V04 | P16 | «numeroPrestamosIessBiess y diasMoraCreditoIessBiess» | 338 | perfil (el bloque `endeudamiento` dice que no los suma) | — |
| V05 | P17, P18 | «Retail (numeroDeudasRetail» hasta el grupo 4, con el corte del retail | 762 | `lec.ret.deuda.toda_vencida`, `lec.ret.a_su_corte`, perfil | — |
| V06 | P20, P21 | «; misma nota» hasta `endeudamiento` | 277 | `lec.coop.atraso_de_hoy`, perfil | — |
| V07 | P23 | «La cuota conocida es sólo la de cooperativas» | 206 | `lec.end.cuota_incompleta`, `lec.end.cuota_sobre_ingreso` | — |
| V08 | P25 | «demandasDeCobro trae cada una con su año» | 201 | `lec.jud.cobro.mas_reciente`, `lec.jud.cobro.de_institucion_financiera` | — |
| V09 | P25 | «Sin demandasDeCobro (perfiles anteriores)» | 109 | `lec.jud.cobro.mas_reciente` | — |
| V10 | P27 | «"Investigación penal cerrada sin cargos"» | 310 | `lec.jud.civil.cuentan` | — |
| V11 | P29 | «En perfiles anteriores (sin demandasPorCategoria)» | 156 | perfil | — |
| V12 | P31, P32 | «Pensión alimenticia: mirá primero» | 1.084 | `lec.jud.pension.estado`, `lec.jud.pension.gasto_mensual` | «Una pensión en mora pesa como una demanda de cobro; al día no es negativo.» |
| V13 | P07 | «impedimentoCargosPublicos: mirá siempre causalImpedimento» | 695 | `lec.cum.impedimento.causa` | «Por deuda con el Estado es "revisar" con una acción para verificarla, y pesa para negar sólo junto con problemas de pago; otra causa no es un negativo.» |
| V14 | P38 | «Jubilados: si perfilLaboral.registraJubilacion» | 297 | `lec.ing.huecos_12_meses`, `lec.ing.dejo_de_aportar` | — |
| V15 | P39 | «Militares y policías no aportan» | 447 | `lec.ing.regimen_especial` | — |
| V16 | P46, P47 | «estabilidad.continuidadLaboral mide desde cuándo» | 847 | `lec.ing.continuidad`, `lec.ing.huecos_12_meses`, `lec.ing.variacion_anual`, `lec.ing.dejo_de_aportar` | «La continuidad laboral es mejor señal de estabilidad que la antigüedad en el empleo actual para quien cambió de trabajo sin parar.» |
| V17 | P50 | «Si la lista viene vacía» | 149 | `lec.lab.sin_empleo_registrado` | — |
| V18 | P66 | «Esa operación, si está vigente, ya consta en el buró» | 91 | `lec.inst.ya_en_bancos` (espera la decisión 1 de 10.5) | — |
| V19 | P74 | «Si disponibilidad es null (un perfil viejo)» | 114 | perfil | — |
| V20 | P82 | «"sin historial" es para quien» | 107 | `lec.end.sin_historial` | — |
| V21 | P53 | «empleadorConApellidoDelCliente:» | 862 | `lec.lab.posible_negocio_familiar` | «Un posible negocio familiar no es negativo por sí solo: un rol de pagos que firma un pariente se verifica distinto, así que si el caso depende de ese ingreso se pide respaldo adicional, y se presenta como algo a verificar, nunca como un hecho.» |
| V22 | P54 | «clienteEsSuPropioEmpleador:» | 470 | `lec.lab.empleos_con_terceros` | «Ser su propio patrono es trabajo por cuenta propia formalizado, no un empleo familiar: se lee junto con el RUC activo y la actividad independiente.» |
| V23 | P63 | «nivelEducacion es la única excepción parcial» | 185 | `lec.ide.tercer_o_cuarto_nivel` | «Un tercer o cuarto nivel es un atenuante leve de capacidad, nunca una regla dura, y no tenerlo no es negativo.» |

Con los tres de lecturas-v3 la v37 sacaría 9.533 caracteres (~4.020 tokens) y devolvería 891 de criterio
(~380): 1.517 y 518 más que con los 20 de E11. Los tres son mezclas, así que devuelven más criterio que
los de E11.

**El ahorro, estimado** (11.4 dice cómo se midió): se sacan 8.016 caracteres del marco (~3.380
tokens, el 20% del marco sin el buró) y vuelven 373 de criterio (~160). Al mensaje se suman las
lecturas que se cumplen o no se pueden medir de cada persona, con su código, su valor y su texto:
10 de media (mediana 8, p90 21), ~810 tokens de media (mediana ~670, p90 ~1.600). **El neto, ~2.400
tokens menos por análisis de media** (mediana ~2.550, p90 ~1.630: el p90 es quien tuvo una fuente caída
y lleva muchas «no se puede medir»). Si la v37 deja el texto de cada lectura una sola vez en el marco
y el perfil manda sólo el código y el valor, el costo por persona baja más; no se midió. Lo que más ahorraría después, y no entra en E11 porque es criterio y no lectura: los
pesos de cada grupo (P05, P09, P12, P19, P24, P26) pasan al estándar con la matriz (sección 4 de
`docs/estandar-de-la-institucion.md`), y P76 (las ausencias que no se informan) se resuelve no
mandando esos campos en false o 0.

Lo que la v37 tiene que hacer además, para que la lista valga:

- que el perfil del modelo mande las lecturas (`llegaAlModelo: true`) con su código y su texto, y
  la cifra con el formato de siempre (1.5);
- que las que no se cumplen no viajen, salvo las que el marco pide nombrar en su ausencia (sin
  pensión: no se menciona; sin historial: no es un mal historial);
- pasar el banco de casos de oro antes de desplegar, con el costo que el negocio autorice.

### 11.4 Lo medido (2026-11-20)

Sobre las 3.766 personas reales, cada una con el crudo de su último perfil y el reloj en la
fecha de su consulta, sólo leyendo, sin modelo ni fuentes:

- `node scripts/comparar-hechos.mjs --deposito --contra=origin/main --medir`: 569.102 de 569.102
  campos iguales, **el perfil entero y el control de bloqueo iguales en las 3.766** contra
  `origin/main` (estructura-v28), 0 registros que no resuelven y 0 recuentos que no cuadran. La
  escala del buró que se mudó a `calificacion.ts` no cambió nada.
- `node scripts/medir-lecturas.mjs --deposito`: **el mensaje al modelo igual byte a byte en las
  3.766**, y el texto del marco (sin y con buró) igual. Las nueve lecturas que repiten algo que el
  modelo ya recibe dicen lo mismo en todas las personas que se pueden medir (Ingreso Mínimo SBU
  3.118, dejar de aparecer en el IESS 3.072, indicios 3.094, continuidad 3.118, caída anual 1.848,
  operaciones en atraso sin monto 3.766, cuota sobre ingreso 1.973, deuda sobre ingreso 1.963,
  años de la demanda de cobro 3.110). En la cuota y la deuda sobre el ingreso la lectura usa los
  montos exactos y el mensaje los lleva enteros (v29): la paridad acepta sólo lo que explica ese
  redondeo de medio dólar (la primera corrida, sin aceptarlo en la cuota, dio 1 persona distinta, con
  la cuota justo en un ,5%).
- Derivar las 27 lecturas: 0,24 ms por persona de media, p99 1,04 ms, máximo 3,07 ms (sin contar
  los hechos, que ya se derivan: p99 5,13 ms).

Personas por lectura (se cumple / no se cumple / no se puede medir). «No se puede medir» es casi
siempre una fuente caída (las ~650 a 700 de cada grupo); en las razones sobre el ingreso suma a
quien no tiene ingreso reportado al IESS.

| Lectura | Se cumple | No | Sin medir | Por valor |
|---|---|---|---|---|
| `lec.ban.calificacion.tramo` | 3.532 | 234 | 0 | sin atraso 2.814, atraso corto 365, en atraso 353, sin operaciones 234 |
| `lec.ban.atraso_sin_monto` | 36 | 3.730 | 0 | |
| `lec.ban.deuda.toda_en_atraso` | 61 | 3.705 | 0 | |
| `lec.ban.garante.contingente` | 485 | 3.281 | 0 | |
| `lec.ret.a_su_corte` | 490 | 2.618 | 658 | |
| `lec.ret.deuda.toda_vencida` | 32 | 3.076 | 658 | |
| `lec.coop.atraso_de_hoy` | 220 | 3.546 | 0 | |
| `lec.end.cuota_incompleta` | 2.967 | 141 | 658 | |
| `lec.end.sin_mora_vigente` | 2.321 | 778 | 667 | con las casas comerciales (lecturas-v2); con v1 eran 2.383, 912 y 471 |
| `lec.end.sin_historial` | 64 | 3.645 | 57 | |
| `lec.end.cuota_sobre_ingreso` | 442 | 1.531 | 1.793 | |
| `lec.end.deuda_sobre_ingreso_anual` | 1.918 | 45 | 1.803 | |
| `lec.jud.cobro.mas_reciente` | 554 | 2.556 | 656 | |
| `lec.jud.cobro.de_institucion_financiera` | 293 | 2.817 | 656 | |
| `lec.jud.civil.cuentan` | 387 | 2.723 | 656 | |
| `lec.jud.pension.estado` | 255 | 2.843 | 668 | al día 123, en mora 132 |
| `lec.jud.pension.gasto_mensual` | 160 | 2.938 | 668 | |
| `lec.cum.impedimento.causa` | 133 | 3.065 | 568 | deuda con el Estado 131, otra causa 2 |
| `lec.ing.minimo_sbu` | 544 | 2.574 | 648 | |
| `lec.ing.indicios_de_ingreso_mayor` | 567 | 2.527 | 672 | |
| `lec.ing.dejo_de_aportar` | 429 | 2.643 | 694 | |
| `lec.ing.regimen_especial` | 58 | 3.014 | 694 | |
| `lec.ing.continuidad` | 1.929 | 1.189 | 648 | |
| `lec.ing.huecos_12_meses` | 351 | 2.721 | 694 | |
| `lec.ing.variacion_anual` | 205 | 1.643 | 1.918 | |
| `lec.lab.sin_empleo_registrado` | 1.123 | 1.970 | 673 | |
| `lec.inst.ya_en_bancos` | 1.606 | 2.160 | 0 | esperada 1.580, revisar 26 |

Lo que dicen los números, para la v37:

- **365 personas tienen una A2 o A3 como peor calificación** y 36 operaciones en atraso sin monto:
  es lo que el marco tiene que explicar en prosa para que el modelo no escriba «al día».
- **387 personas tienen investigaciones archivadas o trámites contados entre sus demandas civiles**
  (`numeroDemandasComoDemandado`): hoy el modelo tiene que descontarlas leyendo las categorías.
- **La cuota conocida está incompleta en 2.967 de las 3.108 que se pueden medir**: casi todas tienen
  deuda con bancos, que no informa la cuota. Es el «deuda sin cuota» de 282 de los 322 «revisar».
- **131 de los 133 impedimentos para cargos públicos son por deuda con el Estado.**
- `lec.inst.ya_en_bancos` da las mismas 1.606 personas que la diferencia de E9 (10.1, punto 3).

Lo que no se midió:

- Los tokens son una estimación con la calibración del 2026-10-16 (2,37 caracteres por token para
  el texto y 1,63 para el JSON): no se mandó nada al contador de tokens.
- Con el buró, el mensaje no se armó por persona (hace falta la consulta de Equifax de cada una):
  se comprobó que el texto del marco con buró es el mismo y que `perfil-del-modelo.ts` no cambió.
- Si las lecturas mejoran el análisis no se puede saber sin el modelo: es la prueba del banco de
  casos de oro de la v37, con el costo que el negocio autorice.

### 11.5 Las tres pendientes: P53, P54 y P63 (`lecturas-v3`, 2026-11-22)

E11 las dejó afuera porque parecían necesitar el nombre de la persona. No hacía falta llenar nada para P53 y
P54: el grupo de empleo ya lee el nombre del crudo (`general.personaNatural.nombre`) y ya calculaba las dos marcas
de la persona; faltaba la respuesta **de cada empleo**. P63 sí necesitaba el grupo de identidad (4.5) y la
decisión 4 de 10.5. El negocio dijo que sí el 2026-11-22, con lo recomendado: el más alto de los dos niveles, y el
técnico superior cuenta como tercer nivel.

- **`lab.empleos_actuales.relacion`** (grupo de empleo, sin campo del perfil): por cada empleo vigente, en el orden
  de `lab.empleos_actuales`, si el patrono es la propia persona y si lleva uno de sus apellidos, con
  `relacionConEmpleador()` y el RUC del patrono, la misma regla de las dos marcas de la persona. Sin nombres.
- **`lec.lab.posible_negocio_familiar`** (P53): cuántos empleos vigentes pueden ser de un pariente. Es la regla de
  `quienEsElEmpleador()` del perfil del modelo: un Empleador público nunca lo es, y un aporte como patrono de su
  propio negocio es la propia persona (el tipo sale del aporte en `ing.fuentes`, cruzado por el nombre del
  empleador). Con la marca de apellido y ningún empleo así, el texto dice que no se menciona.
- **`lec.lab.empleos_con_terceros`** (P54): se cumple si un empleo vigente es su propio negocio; el valor son los
  empleos con terceros, que son los que cuentan para la estabilidad y para «más de un empleo».
- **`lec.ide.tercer_o_cuarto_nivel`** (P63): con `ide.nivel_educacion.mas_alto`; nivel 7 (técnico superior) y 8
  son tercer nivel, 9 cuarto.
- Una relación que no acompaña a los empleos, o una fuente que no contestó, deja la lectura en «no se puede
  medir».

**Medido** (3.766 personas reales, sólo lectura, contra estructura-v31 y marco-v36):

- `comparar-hechos.mjs --deposito --contra=origin/main --medir`: lo de 4.5 (647.120 de 647.120 campos, el perfil
  entero y el bloqueo iguales).
- `medir-lecturas.mjs --deposito`: **el mensaje al modelo igual byte a byte en las 3.766**, y el marco igual.
  - `lec.lab.posible_negocio_familiar`: 84 personas se cumple, 2.987 no, 695 sin medir (la fuente de aportes o la
    del empleo no contestó).
  - `lec.lab.empleos_con_terceros`: 508 personas con un empleo vigente que es su propio negocio, 2.563 sin, 695 sin
    medir.
  - Paridad de las dos contra las marcas de cada empleo que el modelo recibe hoy: 3.069 de 3.071. Las otras 2
    (c-59995512 y c-b29db0ff) son del RUC: el patrono es su cédula más 001 y la marca de la persona dice «su propio
    empleador», pero el perfil del modelo, que no tiene el RUC y mira sólo el nombre, le dice al modelo que ese
    empleo puede ser un negocio familiar. La lectura acierta y el mensaje de hoy no; el guion las cuenta aparte
    (`EXPLICADAS`) y no corta. Se corrige del todo cuando la v37 lea la lectura en vez de la marca por nombre.
  - `lec.ide.tercer_o_cuarto_nivel`: 1.955 se cumple (1.412 tercer nivel y 543 cuarto), 1.030 no, 781 sin medir.
    El nivel sale del título en 224 (141 cuarto, 79 tercer, 4 técnico superior). En el perfil guardado, 88 personas
    llegan a tercer o cuarto nivel sólo por su título (el registro civil dice bachillerato o menos): 74 de
    bachillerato a tercer nivel, 4 de bachillerato a cuarto, 4 por un técnico superior y 6 desde básica o inicial.

**Lo que no se midió, o queda abierto:**

- **Las 781 sin medir de P63** son a quien no le contestó la fuente de títulos (598 `error` y 182 `faltante` en el
  último perfil; a 655 de ellas tampoco la de identidad). En 116 el registro civil ya dice tercer o cuarto nivel:
  la lectura se cumpliría igual, falte el título que falte. Hoy queda «sin medir» por la regla general (1.4). Si el
  negocio quiere, la lectura puede decir «se cumple» cuando lo que llegó ya alcanza; no se hizo sin preguntar.
- Cuántas personas tienen la marca de apellido y ningún empleo que pueda ser de un pariente (el «falso positivo»
  de P53) no se contó por separado: la lectura lo dice en su texto, persona por persona.
- La etapa B de identidad (que process.ts arme `identidad` desde los hechos y marque el «sin dato») va aparte, con
  la decisión 6 de 10.5 (la edad a la fecha de la consulta).

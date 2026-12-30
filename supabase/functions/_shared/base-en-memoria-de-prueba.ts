// Una base en memoria para las pruebas de punta a punta de la API: entiende lo que
// usan la puerta y el trabajador de supabase-js, y anota cada escritura. Sirve para
// afirmar lo que más importa del sandbox: en qué tablas escribió.
//
// `reclamar_evaluaciones` repite la condición de la 139: si cambia allá, cambia acá.
// Los índices únicos de la clave de idempotencia y de la referencia también (135 y
// 139): una evaluación repetida se distingue por el error 23505 de la base.
//
// No es un archivo de pruebas ni lo importa ninguna función.

import { ESQUEMA_MINIMO } from "./version-esquema.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;
type Condicion = (f: Fila) => boolean;

export interface BaseEnMemoria {
  // deno-lint-ignore no-explicit-any
  from: (tabla: string) => any;
  // deno-lint-ignore no-explicit-any
  rpc: (nombre: string, args?: Fila) => Promise<any>;
  filas: (tabla: string) => Fila[];
  /** Lo que la prueba deja guardado de antemano: no cuenta como escrito. */
  sembrar: (tabla: string, ...filas: Fila[]) => void;
  /** Las tablas donde se escribió, sin repetir. */
  tablasEscritas: () => string[];
}

const copia = <T>(v: T): T => structuredClone(v);

export function baseEnMemoria(reloj: () => Date = () => new Date()): BaseEnMemoria {
  const tablas = new Map<string, Fila[]>();
  const escritas = new Set<string>();
  const filasDe = (tabla: string) => {
    if (!tablas.has(tabla)) tablas.set(tabla, []);
    return tablas.get(tabla) as Fila[];
  };

  function violaUnIndiceUnico(tabla: string, nueva: Fila): boolean {
    if (tabla !== "solicitudes") return false;
    return filasDe(tabla).some((f) =>
      (nueva.clave_idempotencia && f.clave_idempotencia === nueva.clave_idempotencia) ||
      (nueva.referencia && !nueva.reemplaza_a && !f.reemplaza_a && f.referencia === nueva.referencia)
    );
  }

  function consulta(tabla: string) {
    const condiciones: Condicion[] = [];
    let accion: "leer" | "insertar" | "actualizar" = "leer";
    let datos: Fila = {};
    let devolver = false;
    let soloConteo = false;
    let unaSola = false;
    let orden: { columna: string; ascendente: boolean } | null = null;
    let tope: number | null = null;

    function ejecutar(): { data: unknown; error: unknown; count?: number } {
      if (accion === "insertar") {
        if (violaUnIndiceUnico(tabla, datos)) return { data: null, error: { code: "23505", message: "ya existe" } };
        const ahora = reloj().toISOString();
        const fila: Fila = tabla === "solicitudes"
          ? { id: crypto.randomUUID(), estado: "en_evaluacion", intentos: 0, creada_el: ahora, actualizada_el: ahora, proximo_intento_el: null, reclamada_hasta: null, terminada_el: null, fallo_codigo: null, decision: null, ...copia(datos) }
          : { id: crypto.randomUUID(), created_at: ahora, ...copia(datos) };
        filasDe(tabla).push(fila);
        escritas.add(tabla);
        return { data: devolver ? (unaSola ? copia(fila) : [copia(fila)]) : null, error: null };
      }

      const elegidas = filasDe(tabla).filter((f) => condiciones.every((c) => c(f)));
      if (accion === "actualizar") {
        for (const f of elegidas) Object.assign(f, copia(datos));
        if (elegidas.length > 0) escritas.add(tabla);
        if (!devolver) return { data: null, error: null };
        return { data: unaSola ? (elegidas[0] ? copia(elegidas[0]) : null) : copia(elegidas), error: null };
      }

      if (soloConteo) return { data: null, error: null, count: elegidas.length };
      const ordenadas = [...elegidas];
      if (orden) {
        const { columna, ascendente } = orden;
        ordenadas.sort((a, b) => (String(a[columna]) < String(b[columna]) ? -1 : 1) * (ascendente ? 1 : -1));
      }
      const salida = tope === null ? ordenadas : ordenadas.slice(0, tope);
      return { data: unaSola ? (salida[0] ? copia(salida[0]) : null) : copia(salida), error: null };
    }

    const q = {
      select(_columnas?: string, opciones?: { count?: string; head?: boolean }) {
        if (accion !== "leer") devolver = true;
        if (opciones?.head) soloConteo = true;
        return q;
      },
      insert(fila: Fila) {
        accion = "insertar";
        datos = fila;
        return q;
      },
      update(cambios: Fila) {
        accion = "actualizar";
        datos = cambios;
        return q;
      },
      eq(columna: string, valor: unknown) {
        condiciones.push((f) => f[columna] === valor);
        return q;
      },
      neq(columna: string, valor: unknown) {
        condiciones.push((f) => f[columna] !== valor);
        return q;
      },
      in(columna: string, valores: unknown[]) {
        condiciones.push((f) => valores.includes(f[columna]));
        return q;
      },
      order(columna: string, opciones?: { ascending?: boolean }) {
        orden = { columna, ascendente: opciones?.ascending !== false };
        return q;
      },
      limit(n: number) {
        tope = n;
        return q;
      },
      maybeSingle() {
        unaSola = true;
        return q;
      },
      single() {
        unaSola = true;
        return q;
      },
      then(resolver: (r: unknown) => unknown, rechazar?: (e: unknown) => unknown) {
        return Promise.resolve().then(ejecutar).then(resolver, rechazar);
      },
    };
    return q;
  }

  function reclamar({ p_max, p_tope_en_vuelo, p_segundos }: Fila): Fila[] {
    const ahora = reloj();
    const yaPaso = (iso: string | null) => iso === null || Date.parse(iso) <= ahora.getTime();
    const solicitudes = filasDe("solicitudes");
    const enCurso = solicitudes.filter((s) => s.origen === "api" && s.estado === "en_evaluacion");
    const cupo = Math.min(p_max, p_tope_en_vuelo - enCurso.filter((s) => !yaPaso(s.reclamada_hasta)).length);
    if (cupo <= 0) return [];
    const elegidas = enCurso
      .filter((s) => yaPaso(s.reclamada_hasta) && yaPaso(s.proximo_intento_el) && s.decision !== "desistido")
      .sort((a, b) => Number(a.prioridad === "diferida") - Number(b.prioridad === "diferida") || String(a.creada_el).localeCompare(String(b.creada_el)))
      .slice(0, cupo);
    for (const s of elegidas) {
      s.reclamada_hasta = new Date(ahora.getTime() + p_segundos * 1000).toISOString();
      s.actualizada_el = ahora.toISOString();
    }
    return copia(elegidas);
  }

  // Repite informar_decision() (169): si cambia allá, cambia acá.
  function informarDecision(p: Fila): string {
    const s = filasDe("solicitudes").find((f) => f.id === p.p_id && f.origen === "api");
    if (!s) return "no_encontrada";
    const previa = [...(s.decisiones ?? []), ...(s.seguimientos ?? [])].find((d: Fila) => d.clave === p.p_clave);
    if (previa) return previa.huella === p.p_huella ? "repetida" : "clave_reutilizada";
    if (s.estado !== "evaluada") return "estado_no_permite";
    const comun = { motivo: p.p_motivo, origen: "api", informadaEl: reloj().toISOString(), informada: copia(p.p_informada), clave: p.p_clave, huella: p.p_huella };
    escritas.add("solicitudes");
    if (p.p_decision === "desistido") {
      Object.assign(s, { seguimiento: "desiste", seguimiento_motivo: p.p_motivo, seguimiento_por: p.p_actor, seguimiento_el: p.p_decidida_el });
      s.seguimientos = [...(s.seguimientos ?? []), { ...comun, seguimiento: "desiste", anotadoPor: p.p_actor, anotadoEl: p.p_decidida_el }];
      return "registrada";
    }
    const condiciones = copia(p.p_informada.condiciones ?? null);
    Object.assign(s, { decision: p.p_decision, decision_motivo: p.p_motivo, decision_condiciones: condiciones, decidida_por: p.p_actor, decidida_el: p.p_decidida_el, seguimiento: null, seguimiento_motivo: null, seguimiento_por: null, seguimiento_el: null });
    s.decisiones = [...(s.decisiones ?? []), { ...comun, decision: p.p_decision, decididaPor: p.p_actor, decididaEl: p.p_decidida_el, ...(condiciones ? { condiciones } : {}) }];
    return "registrada";
  }

  // Las tres de la 166, con las IP comparadas como texto: las redes las prueba la base.
  const redDe = (c: Fila, ip: string) => c.ips_permitidas.includes(ip);
  function clienteDeLaApi({ p_client_id, p_ip }: Fila): Fila[] {
    return filasDe("api_clientes").filter((c) => c.client_id === p_client_id && c.activo !== false).map((c) => ({ ...copia(c), ip_permitida: redDe(c, p_ip) }));
  }
  function emitirFicha(p: Fila): boolean {
    const usadas = filasDe("api_aserciones");
    if (usadas.some((a) => a.client_id === p.p_client_id && a.huella === p.p_asercion)) return false;
    usadas.push({ client_id: p.p_client_id, huella: p.p_asercion, vence_el: p.p_asercion_vence });
    filasDe("api_fichas").push({ huella: p.p_ficha, client_id: p.p_client_id, alcances: p.p_alcances, vence_el: p.p_ficha_vence });
    return true;
  }
  function fichaDeLaApi({ p_ficha, p_ip }: Fila): Fila[] {
    return filasDe("api_fichas")
      .filter((f) => f.huella === p_ficha && Date.parse(f.vence_el) > reloj().getTime())
      .flatMap((f) => clienteDeLaApi({ p_client_id: f.client_id, p_ip }).map((c) => ({ ...c, alcances: f.alcances.filter((a: string) => c.alcances.includes(a)) })));
  }

  // Repite consumir_topes_de_la_api() (167): si cambia allá, cambia acá.
  function consumirTopes({ p_quien, p_topes }: Fila): Fila[] {
    const s = reloj().getTime() / 1000;
    const leidos = p_topes.map((t: Fila) => {
      const ventana = Math.floor((s - 18_000) / t.segundos) * t.segundos + 18_000;
      return { ...t, ventana, fila: filasDe("api_consumo").find((f) => f.quien === p_quien && f.tope === t.nombre && f.ventana === ventana) };
    });
    const usados = (t: Fila) => t.fila?.usados ?? 0;
    const antes = leidos.map((t: Fila) => usados(t));
    const entran = leidos.every((t: Fila) => usados(t) < t.tope);
    if (entran) for (const t of leidos) t.fila ? t.fila.usados++ : filasDe("api_consumo").push({ quien: p_quien, tope: t.nombre, ventana: t.ventana, usados: 1 });
    return leidos.map((t: Fila, i: number) => ({ nombre: t.nombre, entra: antes[i] < t.tope, quedan: Math.max(0, t.tope - antes[i] - (entran ? 1 : 0)), renueva_en: Math.max(1, Math.ceil(t.ventana + t.segundos - s)) }));
  }

  return {
    from: consulta,
    rpc(nombre: string, args: Fila = {}) {
      if (nombre === "version_del_esquema") return Promise.resolve({ data: ESQUEMA_MINIMO, error: null });
      if (nombre === "cliente_de_la_api") return Promise.resolve({ data: clienteDeLaApi(args), error: null });
      if (nombre === "emitir_ficha_de_la_api") return Promise.resolve({ data: emitirFicha(args), error: null });
      if (nombre === "ficha_de_la_api") return Promise.resolve({ data: fichaDeLaApi(args), error: null });
      if (nombre === "consumir_topes_de_la_api") return Promise.resolve({ data: consumirTopes(args), error: null });
      // El reclamo de la 168 sobre avisos ya sembrados, con la dirección y el secreto en la fila.
      if (nombre === "reclamar_avisos_de_la_api") {
        const listos = filasDe("api_avisos").filter((a) => a.estado === "pendiente" && Date.parse(a.proximo_intento_el) <= reloj().getTime()).slice(0, args.p_max);
        for (const a of listos) a.intentos++;
        return Promise.resolve({ data: copia(listos), error: null });
      }
      if (nombre === "informar_decision") return Promise.resolve({ data: informarDecision(args), error: null });
      if (nombre === "reclamar_evaluaciones") return Promise.resolve({ data: reclamar(args), error: null });
      // Sin un estándar cargado rige la plantilla, como en una base recién armada.
      if (nombre === "estandar_vigente") return Promise.resolve({ data: null, error: null });
      return Promise.reject(new Error(`La base en memoria no conoce ${nombre}.`));
    },
    filas: (tabla: string) => copia(filasDe(tabla)),
    sembrar: (tabla: string, ...filas: Fila[]) => void filasDe(tabla).push(...copia(filas)),
    tablasEscritas: () => [...escritas].sort(),
  };
}

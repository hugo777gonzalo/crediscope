// Prueba lo que la pantalla de la persona y las listas deciden sin React (src/lib/solicitudDeLaPersona.js y listas.js): qué solicitud se muestra, qué
// recomendación va arriba y qué dice la cronología. Sin navegador, sin base y con datos inventados.
//
// Hasta el 2026-12-25 la línea de tiempo cerraba siempre con «Nadie registró qué se resolvió», aunque la decisión estuviera anotada: nada
// lo probaba.
//
// Uso: node scripts/probar-persona.mjs

import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "..");
const P = await import(pathToFileURL(path.join(RAIZ, "src/lib/solicitudDeLaPersona.js")).href);
const { textoDeLaSolicitud } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/respuesta-de-la-solicitud.ts")).href);

let fallas = 0;
function igual(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${nombre}${ok ? "" : `: salió ${JSON.stringify(obtenido)}, se esperaba ${JSON.stringify(esperado)}`}`);
}

// ---- La dirección
igual("pestaña: la de la dirección", P.pestanaDeLaDireccion("deudas", ""), "deudas");
igual("pestaña: un ancla del Expediente anterior", P.pestanaDeLaDireccion(null, "#ingresos"), "ingresos");
igual("pestaña: «Línea de tiempo» y «Auditoría» son la Cronología", [P.pestanaDeLaDireccion(null, "#tiempo"), P.pestanaDeLaDireccion(null, "#auditoria")], ["cronologia", "cronologia"]);
igual("pestaña: una que no existe abre el Resumen", P.pestanaDeLaDireccion("constructor", "#nada"), "resumen");

// ---- Qué solicitud se mira. De la más nueva a la más vieja
const s2 = { id: "s2", creada_el: "2026-12-20T15:00:00Z", estado: "evaluada", monto: "8000.00", plazo_meses: 36, analysis_result_id: "a3", decision: null, decisiones: [] };
const s1 = {
  id: "s1", creada_el: "2026-11-01T15:00:00Z", estado: "evaluada", monto: "20000.00", plazo_meses: 24, analysis_result_id: "a2", decision: "desistido",
  decisiones: [{ decision: "rechazado", decididaEl: "2026-11-02T15:00:00Z", motivo: "Monto alto." }, { decision: "desistido", decididaEl: "2026-11-03T15:00:00Z", motivo: "No sigue." }],
};
const analisis = (id, dia, mas = {}) => ({ id, created_at: `${dia}T16:00:00Z`, crediscope_score: 700, recomendacion: "aprobar", salida: "aprobar", client_profile_id: null, ...mas });
const previos = [analisis("a3", "2026-12-20"), analisis("a2", "2026-11-01"), analisis("a1", "2026-09-01", { condiciones_medidas: { monto: 5000, plazoMeses: 36, esDeReferencia: true } })];
igual("elegida: la última si la dirección no dice", P.elegida([s2, s1], null), "s2");
igual("elegida: la de la dirección", P.elegida([s2, s1], "s1"), "s1");
igual("elegida: una de otra persona no se muestra", P.elegida([s2, s1], "ajena"), "s2");
igual("elegida: sin solicitudes, el crédito de referencia", P.elegida([], null), P.REFERENCIA);
igual("referencia: el último análisis sin solicitud", P.analisisDeReferencia(previos, [s2, s1])?.id, "a1");
igual("referencia: ninguno si todos son de solicitudes", P.analisisDeReferencia(previos.slice(0, 2), [s2, s1]), null);

// ---- Lo que se lee de una solicitud: la respuesta con su seguimiento o en qué parte del proceso está (docs/definiciones-estados-y-respuestas.md)
const conPasos = (perfil, mas = {}) => textoDeLaSolicitud({ id: "s3", estado: "en_evaluacion", intentos: 0, decision: null, pasos: [{ paso: "perfil", ...perfil }, { paso: "analisis", estado: "pendiente" }], ...mas });
igual("estado: entró y nadie empezó", conPasos({ estado: "pendiente" }), "Ingresada");
igual("estado: el primer paso corre", conPasos({ estado: "en_curso" }), "En análisis");
igual("estado: va por la mitad", conPasos({ estado: "hecho" }), "En análisis");
igual("estado: la cola la tomó y espera para reintentar", conPasos({ estado: "pendiente" }, { intentos: 1 }), "En análisis");
igual("estado: desistió antes de empezar", conPasos({ estado: "pendiente" }, { seguimiento: "desiste" }), "Anulada · Desistió");
igual("estado: cancelada sin empezar", conPasos({ estado: "pendiente" }, { estado: "cancelada" }), "Anulada · Evaluación cancelada");
igual("estado: sin los pasos no se inventa que no empezó", textoDeLaSolicitud({ estado: "en_evaluacion", decision: null }), "En análisis");
igual("estado: evaluada y sin respuesta", textoDeLaSolicitud(s2), "Por decidir");
igual("abierta: espera algo de la institución", [s2, s1, { ...s2, seguimiento: "desiste" }].map(P.estaAbierta), [true, false, false]);

// ---- Las condiciones con que se aprueba
igual(
  "condiciones: cada una como se lee, sin redondear la tasa",
  P.condicionesEnTexto({ monto: 3000, plazoMeses: 24, tasaNominalAnualPorcentaje: 14.25, tasaDesgravamenPorcentaje: 0.6, otra: "Con garante." }).map((c) => `${c.nombre}: ${c.texto}`),
  ["Monto: $3.000", "Plazo: 24 meses", "Tasa de interés: 14,25%", "Seguro de desgravamen: 0,6%", "Otra condición: Con garante."],
);
igual("condiciones: sin condiciones no hay nada que mostrar", P.condicionesEnTexto(null), []);

// ---- El aviso de las otras solicitudes
const respondida = {
  id: "s4", creada_el: "2026-12-10T15:00:00Z", estado: "evaluada", modalidad: "pro", monto: "5000.00", plazo_meses: 36, recomendacion: "aprobar", salida: "cambio_de_condiciones", decision: "aprobado_con_condiciones",
  decisiones: [{ decision: "aprobado_con_condiciones", decididaEl: "2026-12-11T15:00:00Z", motivo: "Por la carga.", condiciones: { monto: 3000 } }],
  seguimiento: "no_acepta_condiciones", seguimientos: [{ seguimiento: "no_acepta_condiciones", anotadoEl: "2026-12-12T15:00:00Z", motivo: "Le queda corto." }, { seguimiento: "nueva_solicitud", anotadoEl: "2026-12-20T15:00:00Z", solicitudId: "s2" }],
};
igual("otras: con su fecha, su recomendación y su respuesta, sin la propia ni las anuladas", P.otrasDeLaPersona([s2, respondida, { ...s2, id: "s5", seguimiento: "desiste" }], "s2"), [
  { id: "s4", creadaEl: "2026-12-10T15:00:00Z", credito: "$5.000 a 36 meses", modalidad: "Pro", recomendacion: "aprobar", salida: "cambio_de_condiciones", estado: "Aprobada con condiciones · No acepta condiciones", respondidaEl: "2026-12-11T15:00:00Z" },
]);
igual("otras: primero las que ya tienen respuesta, aunque sean más viejas", P.otrasDeLaPersona([respondida, s2, s1]).map((o) => o.id), ["s4", "s1", "s2"]);
igual("otras: mientras no se leyeron no se avisa nada", P.otrasDeLaPersona(undefined, "s2"), []);

// ---- La recomendación de arriba
const condiciones = { tasa_nominal_anual: 15.6, sistema: "frances", desgravamen: { tasaPorcentaje: 0.6, periodicidad: "anual", base: "saldo" } };
const deLaSolicitud = (mas) => ({ ...s2, ...condiciones, resultado: { analisis: { score: 712, recomendacion: "revisar", salida: "cambio_de_condiciones", ...mas }, capacidad: { capacidad: { cuotaNueva: 283.68 } } } });
igual("caso: nada que mostrar sin análisis", P.casoDeLaPersona({ solicitud: { ...s2, resultado: {} } }), null);
igual("caso: un análisis que falló no lleva recomendación", P.casoDeLaPersona({ analisis: { fallo: "caído", crediscope_score: 500, recomendacion: "revisar" } }), { fallo: true });
igual("caso: la cuota pedida", P.casoDeLaPersona({ solicitud: deLaSolicitud({}) }).cuota, 283.68);
const conOferta = P.casoDeLaPersona({ solicitud: deLaSolicitud({ oferta: { monto: 5000, plazoMeses: 48 } }) });
igual("caso: con una oferta, la cuota es la de la oferta", conOferta.cuota > 100 && conOferta.cuota < 200, true);
igual("caso: el crédito pedido no se pierde", conOferta.pedido, { monto: 8000, plazoMeses: 36, esDeReferencia: false });

// ---- Las políticas de crédito
const delPerfil = (mas = {}) => ({ estado_por_fuente: null, control_bloqueo: { hallazgos: [] }, ...mas });
const conReglas = (mas) => ({ veredicto_origen: "modelo", veredicto_riesgo: "bajo", veredicto_celda: "verificado/probado", client_profiles: delPerfil(), ...mas });
const conCapacidad = (capacidad, montoMaximo) => ({ ...s2, resultado: { capacidad: { capacidad, montoMaximo } } });
const estados = (x) => Object.fromEntries(P.politicasDeLaSolicitud(x).map((p) => [p.nombre, p.estado]));
igual("políticas: un análisis anterior a las reglas no las tiene", P.politicasDeLaSolicitud({ solicitud: s2, analisis: { veredicto_origen: "modelo", indicador_riesgo: "moderado" } }), []);
igual("políticas: todo en regla", Object.values(estados({ solicitud: conCapacidad({ veredicto: "alcanza", cargaMaxima: 0.4, cargaConElCredito: 0.3 }, 12000), analisis: conReglas({}) })), ["cumple", "cumple", "cumple", "cumple", "cumple", "cumple"]);
igual("políticas: la carga pasa el tope y el monto también", estados({ solicitud: conCapacidad({ veredicto: "no_alcanza", cargaMaxima: 0.4, cargaConElCredito: 0.55 }, 2000), analisis: conReglas({ veredicto_riesgo: "mal_comportamiento", veredicto_celda: "inferido/corto" }) }), {
  "Listas de control": "cumple", "Riesgo de pago": "no_cumple", "Cuotas sobre su ingreso": "no_cumple", "Monto a ese plazo": "no_cumple", Ingreso: "revisar", "Historial de crédito": "revisar",
});
igual("políticas: sin ingreso no se mide, y no es un cero", estados({ solicitud: conCapacidad({ veredicto: "sin_ingreso" }, null), analisis: conReglas({}) })["Cuotas sobre su ingreso"], "sin_medir");
igual("políticas: sin un crédito pedido no hay cuota que medir", Object.keys(estados({ solicitud: { ...s2, monto: null }, analisis: conReglas({}) })), ["Listas de control", "Riesgo de pago", "Ingreso", "Historial de crédito"]);
igual("políticas: un control que niega corta ahí", estados({ solicitud: s2, analisis: { veredicto_origen: "control_bloqueo", client_profiles: delPerfil({ control_bloqueo: { hallazgos: [{ code: "x", bloqueante: true }] } }) } }), { "Listas de control": "no_cumple" });
igual("políticas: sin respuesta de un control no dice que cumple", estados({ solicitud: s2, analisis: conReglas({ client_profiles: delPerfil({ estado_por_fuente: { general: "error" } }) }) })["Listas de control"], "sin_medir");

// ---- La cronología
const conMarcas = P.cronologia({ consultas: [], analisisPrevios: [], solicitudes: [], auditoria: [{ id: 9, action: "solicitud.requisito", created_at: "2026-12-21T15:00:00Z", meta: { solicitud_id: "s2", requisito: "certificado_del_juicio", recibido: true } }] });
igual("cronología: el requisito recibido, con su nombre", conMarcas.map((h) => [h.que, h.detalle, h.solicitudId]), [["Requisito recibido", "Certificado del estado del juicio", "s2"]]);
const hitos = P.cronologia({ client: { created_at: "2026-08-01T15:00:00Z" }, consultas: [], analisisPrevios: previos, auditoria: [], solicitudes: [s2, s1] });
igual("cronología: la respuesta y, aparte, el desistimiento que se guardaba como una decisión", hitos.filter((h) => /^(Respuesta|Seguimiento)/.test(h.que)).map((h) => h.que), ["Seguimiento: Desiste", "Respuesta: Negada"]);
const conSeguimiento = P.cronologia({ consultas: [], analisisPrevios: [], auditoria: [], solicitudes: [{ ...respondida, decisiones: [{ decision: "rechazado", decididaEl: "2026-12-10T16:00:00Z", motivo: "Monto alto." }, { decision: "reabierta", decididaEl: "2026-12-10T17:00:00Z", motivo: "Trajo un garante." }, ...respondida.decisiones] }] });
igual("cronología: responder, reabrir, las condiciones y el seguimiento", conSeguimiento.map((h) => [h.que, h.detalle, h.solicitudId]), [
  ["Seguimiento: Nueva solicitud", "$5.000 a 36 meses", "s2"],
  ["Seguimiento: No acepta condiciones", "$5.000 a 36 meses · Le queda corto.", "s4"],
  ["Respuesta: Aprobada con condiciones", "$5.000 a 36 meses · Monto: $3.000 · Por la carga.", "s4"],
  ["Se reabrió la solicitud", "$5.000 a 36 meses · Trajo un garante.", "s4"],
  ["Respuesta: Negada", "$5.000 a 36 meses · Monto alto.", "s4"],
  ["Solicitud de crédito", "$5.000 a 36 meses", "s4"],
]);
igual("cronología: de lo último a lo primero", hitos.map((h) => h.cuando), [...hitos.map((h) => h.cuando)].sort().reverse());
igual("cronología: nunca inventa que nadie decidió", hitos.some((h) => /nadie/i.test(`${h.que} ${h.detalle ?? ""}`)), false);
const comparados = P.comparacionDeAnalisis({ analisisPrevios: [analisis("a4", "2026-12-21", { fallo_tipo: "proveedor" }), ...previos], solicitudes: [s2, s1], consultas: [] });
igual("comparación: del más viejo al más nuevo, sin los que fallaron", comparados.map((c) => c.id), ["a1", "a2", "a3"]);
igual("comparación: cómo quedó la solicitud de cada uno", comparados.map((c) => c.solicitud), [null, "Negada · Desiste", "Por decidir"]);
const mismoDia = [analisis("b2", "2026-10-18", { created_at: "2026-10-18T16:47:42Z", indicador_riesgo: "moderado" }), analisis("b1", "2026-10-18", { created_at: "2026-10-18T16:47:09Z", veredicto_riesgo: "deteriorado", indicador_riesgo: "moderado" })];
const delMismoDia = P.comparacionDeAnalisis({ analisisPrevios: mismoDia, solicitudes: [{ ...s1, analysis_result_id: "b1", modalidad: "plus" }, { ...s2, analysis_result_id: "b2", modalidad: "pro" }], consultas: [] });
igual("comparación: el mismo día lleva la hora", delMismoDia.map((c) => /11:47/.test(c.cuando)), [true, true]);
igual("comparación: en días distintos, sólo la fecha", comparados.some((c) => /:/.test(c.cuando)), false);
igual("comparación: de qué solicitud es cada uno", delMismoDia.map((c) => c.modalidad), ["Plus", "Pro"]);
igual("comparación: el riesgo de las reglas y, sin ellas, el del modelo", delMismoDia.map((c) => c.riesgo), ["Deteriorado", "Moderado"]);

// ---- Las fuentes de ingreso, las listas de control y la consulta de Equifax (recorrido con datos reales, 2026-12-26)
const indirecta = (tipo) => ({ tipo, evidencia: "indirecta", vigenteAlCorte: true, montoMensualReportado: null });
igual("fuentes: la nómina que paga no es un sueldo que cobra", P.fuentesIdentificadas({ fuentes: [indirecta("actividad empresarial propia"), indirecta("actividad económica propia")] }).map((x) => x.nombre), ["Actividad empresarial propia", "RUC activo"]);
const TODAS = Object.fromEntries(["general", "listaNegra", "demandas", "listasControl", "denuncias", "basesInternas", "impedimentoCargosPublicos"].map((x) => [x, "ok_vacio"]));
const controles = (mas) => P.controlesSinRespuesta({ ...TODAS, antecedentesPenales: "faltante", ...mas });
igual("controles: contestaron todas («faltante» es el «no hay» de los antecedentes)", controles({}), { faltan: [], sinDato: [] });
igual("controles: sin la identidad no se dice «Sin hallazgos»", controles({ general: "faltante", impedimentoCargosPublicos: "error" }), { faltan: ["la identidad"], sinDato: ["el impedimento para cargos públicos"] });
igual("controles: las bases internas se nombran por sus listas", controles({ basesInternas: "error" }).faltan, ["las listas internas"]);
igual("controles: un perfil sin el detalle por fuente no inventa un faltante", P.controlesSinRespuesta(null), { faltan: [], sinDato: [] });
const plus = { resultado: { buro: { consultaId: "e1", consultadoEl: "2026-10-18T16:46:41Z" }, capacidad: { capacidad: { obligacionesActuales: 790.5 } } } };
igual("Equifax: la solicitud usó una consulta anterior", P.equifaxDeLaSolicitud(plus, { id: "e2", created_at: "2026-12-21T23:37:23Z" }), { fecha: "2026-10-18T16:46:41Z", ultima: "2026-12-21T23:37:23Z", cuota: 790.5 });
igual("Equifax: la misma consulta no avisa", P.equifaxDeLaSolicitud(plus, { id: "e1", created_at: "2026-10-18T16:46:41Z" }), null);
igual("Equifax: una solicitud que no lo usó no avisa", P.equifaxDeLaSolicitud({ resultado: {} }, { id: "e2", created_at: "2026-12-21T23:37:23Z" }), null);
igual("comparación: con uno solo no hay nada que comparar", P.comparacionDeAnalisis({ analisisPrevios: previos.slice(0, 1), solicitudes: [], consultas: [] }), []);

// ---- Las listas: la bandeja de solicitudes y Personas (src/lib/listas.js)
const L = await import(pathToFileURL(path.join(RAIZ, "src/lib/listas.js")).href);
const bandeja = (q) => L.filtrosDeLaBandeja(new URLSearchParams(q));
const personas = (q) => L.filtrosDePersonas(new URLSearchParams(q));
igual("bandeja: abre en Por decidir, con lo que vence antes", [bandeja("").estado, bandeja("").orden, L.hayFiltros(bandeja(""))], ["por_decidir", "vence", false]);
igual("bandeja: los demás estados, de la más nueva a la más vieja", bandeja("estado=respondida").orden, "reciente");
igual("bandeja: un valor que no es de la lista no filtra", [bandeja("estado=sin_analisis&recomendada=xx&orden=score_alto&pagina=-3").estado, bandeja("recomendada=xx").recomendada, bandeja("orden=xx").orden, bandeja("pagina=-3").pagina], ["por_decidir", "", "vence", 0]);
igual("bandeja: la respuesta y las fechas no filtran donde no se ven", [bandeja("respuesta=aprobado&desde=2026-12-01").respuesta, bandeja("desde=2026-12-01").desde], ["", ""]);
igual("bandeja: en Respondidas sí", [bandeja("estado=respondida&respuesta=aprobado&desde=2026-12-01").respuesta, bandeja("estado=anulada&desde=2026-12-01").desde], ["aprobado", "2026-12-01"]);
igual("personas: al entrar, sólo las ya consultadas", [personas("").consulta, L.hayFiltros(personas(""))], ["consultadas", false]);
igual("personas: quien busca, busca en todas", [personas("q=99").consulta, personas("solicitudes=con").consulta, personas("solicitudes=sin").consulta], ["todas", "todas", "consultadas"]);
igual("personas: lo que se elige manda sobre lo que se busca", personas("q=99&consulta=nunca").consulta, "nunca");
igual("personas: ver las nunca consultadas es un filtro que se puede limpiar", L.hayFiltros(personas("consulta=nunca")), true);

const AHORA = new Date("2026-12-29T15:00:00Z");
const fila = (mas = {}) => ({ id: "f", client_id: "c", identificacion: "9900000001", en_que_esta: "por_decidir", estado: "evaluada", decision: null, decisiones: [], evaluada_el: new Date(Date.now() - 3 * 864e5).toISOString(), creada_el: "2026-12-26T15:00:00Z", modalidad: "pro", origen: "pantalla", monto: 25000, plazo_meses: 60, recomendada: "aprobar", ...mas });
const vence = (hasta) => L.vigenciaDeLaFila(fila({ vigente_hasta: hasta }), AHORA)?.texto ?? null;
igual("vigencia: en días de Ecuador", ["2026-12-20T15:00:00Z", "2026-12-30T04:00:00Z", "2026-12-30T06:00:00Z", "2027-01-05T15:00:00Z", null].map(vence), ["Venció el 20/12/2026", "Vence hoy", "Vence mañana", "Vale hasta el 05/01/2027", null]);
igual("vigencia: una respondida ya no vence", L.vigenciaDeLaFila(fila({ en_que_esta: "respondida", vigente_hasta: "2026-12-20T15:00:00Z" }), AHORA), null);

const situacion = (mas) => Object.values(L.enQueEstaLaFila(fila(mas)));
const contestada = (decision) => ({ en_que_esta: "respondida", decision, decidida_el: "2026-12-27T15:00:00Z", decisiones: [{ decision, decididaEl: "2026-12-27T15:00:00Z" }] });
igual("en qué está: por decidir, hace cuánto espera", situacion(), [null, "Por decidir", "Espera hace 3 días"]);
igual("en qué está: la que continúa otra", situacion({ viene_de: "x", viene_de_creada_el: "2026-12-20T15:00:00Z" }), [null, "Por decidir", "Continúa la del 20/12/2026"]);
igual("en qué está: reabierta, desde que se reabrió", situacion({ decisiones: [{ decision: "rechazado" }, { decision: "reabierta", decididaEl: new Date(Date.now() - 864e5).toISOString() }] }), [null, "Por decidir", "Reabierta hace 1 día"]);
igual("en qué está: aprobada y sin contestar", situacion({ ...contestada("aprobado"), seguimiento: "en_decision" }), ["aprobado", "Aprobada", "En decisión · 27/12/2026"]);
igual("en qué está: la fecha es la del último paso", situacion({ ...contestada("aprobado"), seguimiento: "acepta", seguimiento_el: "2026-12-28T15:00:00Z" }), ["aprobado", "Aprobada", "Acepta · 28/12/2026"]);
igual("en qué está: negada", situacion(contestada("rechazado")), ["rechazado", "Negada", "27/12/2026"]);
igual("en qué está: anulada", situacion({ en_que_esta: "anulada", seguimiento: "desiste", seguimiento_el: "2026-12-28T15:00:00Z" }), [null, "Anulada", "Desistió · 28/12/2026"]);
const sinHacer = [{ paso: "perfil", estado: "pendiente" }, { paso: "analisis", estado: "pendiente" }];
igual("en qué está: ingresada, según de dónde vino", ["pantalla", "api"].map((origen) => situacion({ en_que_esta: "ingresada", estado: "en_evaluacion", intentos: 0, pasos: sinHacer, origen })[2]), ["Guardada sin analizar", "En la cola"]);
igual("en qué está: el paso en que va o en que falló", [
  situacion({ en_que_esta: "en_analisis", estado: "en_evaluacion", pasos: [{ paso: "perfil", estado: "hecho" }, { paso: "analisis", estado: "en_curso" }] }),
  situacion({ en_que_esta: "en_analisis", estado: "fallida", pasos: [{ paso: "perfil", estado: "fallido" }, { paso: "analisis", estado: "pendiente" }] }),
], [[null, "En análisis", "Recomendación"], [null, "No se completó", "Perfil y fuentes de ingreso"]]);

const requisitos = [{ codigo: "a", momento: "antes_de_aprobar" }, { codigo: "b", momento: "antes_de_aprobar" }, { codigo: "c", momento: "antes_de_desembolsar" }];
const marca = (codigo) => ({ codigo, recibido: true, marcadoPor: null, marcadoEl: "2026-12-28T15:00:00Z" });
igual("recomendación: con cuánto entra", L.detalleDeLaRecomendacion(fila({ oferta: { monto: 14500, plazoMeses: 60 } })), "Entra con $14.500 a 60 meses");
igual("recomendación: los requisitos que faltan para aprobar", [[], [marca("a")], [marca("a"), marca("b")]].map((r) => L.detalleDeLaRecomendacion(fila({ requisitos, requisitos_recibidos: r }))), ["Faltan 2 requisitos", "Falta 1 de 2 requisitos", "Requisitos completos"]);
igual("recomendación: uno solo", L.detalleDeLaRecomendacion(fila({ requisitos: requisitos.slice(0, 1) })), "Falta 1 requisito");
igual("recomendación: si el modelo no contestó se dice, y de una que no se evaluó no se dice nada", ["por_decidir", "respondida", "ingresada", "anulada"].map((en_que_esta) => L.detalleDeLaRecomendacion(fila({ recomendada: null, en_que_esta }))), ["Sin recomendación", "Sin recomendación", null, null]);
igual("recomendación: de una ya respondida no falta nada", L.detalleDeLaRecomendacion(fila({ en_que_esta: "respondida", requisitos })), null);

igual("abrir: una por decidir va al Expediente con esa solicitud", L.rutaDeLaSolicitud(fila()), "/personas/9900000001?solicitud=f");
igual("abrir: la que espera, corre o es de alguien sin consultar, a su pantalla", [{ en_que_esta: "ingresada" }, { en_que_esta: "en_analisis" }, { client_id: null }].map((x) => L.rutaDeLaSolicitud(fila(x))), ["/solicitud/f", "/solicitud/f", "/solicitud/f"]);
igual("otras: el enlace lleva a todas las de esa cédula", [0, 1, 2].map((otras) => L.otrasDeLaFila(fila({ otras }))), [null, { texto: "Otra solicitud", a: "/solicitudes?estado=todas&q=9900000001" }, { texto: "Otras 2 solicitudes", a: "/solicitudes?estado=todas&q=9900000001" }]);
const tres = [fila({ id: "n", en_que_esta: "respondida" }), fila({ id: "m", en_que_esta: "anulada" }), fila({ id: "v" })];
igual("personas: primero la solicitud que espera algo", [L.solicitudesALaVista(tres).aLaVista.map((x) => x.id), L.solicitudesALaVista(tres).total, Boolean(L.solicitudesALaVista(tres).irATodas), L.solicitudesALaVista(tres.slice(0, 2)).irATodas], [["v", "n"], 3, true, null]);

// Monitoreo: la barra y la lista que abre tienen que contar a la misma gente (las consultadas).
const monitoreo = L.estadosParaMonitoreo({ conteos: { sin_analizar: 60, analizado: 30, calificado: 10, todas: 100 }, respuestas: { aprobado: 7, rechazado: 3 } });
igual("monitoreo: los cuatro estados, también el que no tiene a nadie", monitoreo.estados.map((e) => [e.estado, e.n, e.pct]), [["sin_analizar", 60, 60], ["en_analisis", 0, 0], ["analizado", 30, 30], ["calificado", 10, 10]]);
igual("monitoreo: cada estado abre su lista, sólo con las consultadas", monitoreo.estados.map((e) => personas(e.enlace.split("?")[1])).map((f) => [f.estado, f.consulta, f.solicitudes]), ["sin_analizar", "en_analisis", "analizado", "calificado"].map((e) => [e, "consultadas", ""]));
igual("monitoreo: la Respuesta se mide sobre las calificadas", monitoreo.respuestas.map((r) => [r.nombre, r.n, r.pct]), [["Aprobada", 7, 70], ["Aprobada con condiciones", 0, 0], ["Negada", 3, 30]]);
igual("monitoreo: sin nadie calificado no hay respuestas que mostrar", L.estadosParaMonitoreo({ conteos: { sin_analizar: 4, todas: 4 }, respuestas: {} }).respuestas, []);
igual("monitoreo: sin nadie consultado no divide por cero", L.estadosParaMonitoreo({ conteos: { todas: 0 }, respuestas: {} }).estados.map((e) => e.pct), [0, 0, 0, 0]);

console.log(fallas ? `\n${fallas} fallas.` : "\nTodo cuadra.");
process.exit(fallas ? 1 : 0);

// Prueba lo que la pantalla de la persona decide sin React (src/lib/solicitudDeLaPersona.js): qué solicitud se muestra, qué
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

// ---- El estado de una solicitud: en qué parte del proceso está (docs/definiciones-estados-y-respuestas.md)
const conPasos = (perfil, mas = {}) => P.estadoDeLaSolicitud({ id: "s3", estado: "en_evaluacion", intentos: 0, decision: null, pasos: [{ paso: "perfil", ...perfil }, { paso: "analisis", estado: "pendiente" }], ...mas });
igual("estado: entró y nadie empezó", conPasos({ estado: "pendiente" }), "Ingresada");
igual("estado: el primer paso corre", conPasos({ estado: "en_curso" }), "En análisis");
igual("estado: va por la mitad", conPasos({ estado: "hecho" }), "En análisis");
igual("estado: la cola la tomó y espera para reintentar", conPasos({ estado: "pendiente" }, { intentos: 1 }), "En análisis");
igual("estado: desistió antes de empezar", conPasos({ estado: "pendiente" }, { decision: "desistido" }), "Desistió");
igual("estado: cancelada sin empezar", conPasos({ estado: "pendiente" }, { estado: "cancelada" }), "Evaluación cancelada");
igual("estado: sin los pasos no se inventa que no empezó", P.estadoDeLaSolicitud({ estado: "en_evaluacion", decision: null }), "En análisis");
igual("estado: evaluada y sin respuesta", P.estadoDeLaSolicitud(s2), "Por decidir");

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
igual("cronología: las decisiones salen todas", hitos.filter((h) => h.que.startsWith("Decisión")).map((h) => h.que), ["Decisión: Desistió", "Decisión: Negada"]);
igual("cronología: de lo último a lo primero", hitos.map((h) => h.cuando), [...hitos.map((h) => h.cuando)].sort().reverse());
igual("cronología: nunca inventa que nadie decidió", hitos.some((h) => /nadie/i.test(`${h.que} ${h.detalle ?? ""}`)), false);
const comparados = P.comparacionDeAnalisis({ analisisPrevios: [analisis("a4", "2026-12-21", { fallo_tipo: "proveedor" }), ...previos], solicitudes: [s2, s1], consultas: [] });
igual("comparación: del más viejo al más nuevo, sin los que fallaron", comparados.map((c) => c.id), ["a1", "a2", "a3"]);
igual("comparación: la decisión de cada una", comparados.map((c) => c.decision), [null, "Desistió", "Por decidir"]);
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

console.log(fallas ? `\n${fallas} fallas.` : "\nTodo cuadra.");
process.exit(fallas ? 1 : 0);

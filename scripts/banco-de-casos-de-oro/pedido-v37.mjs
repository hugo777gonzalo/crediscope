// El pedido de marco-v37 para un caso del banco: los hechos del crudo, la salida base con la plantilla Base y el crédito de referencia, los
// veredictos y el mensaje, con el código de la rama. Lo mismo que mide scripts/medir-salida-base.mjs, para una persona.
//
// SOLO LEE: no llama al modelo, a Proveedor_Info_1 ni a Equifax (usa la última consulta guardada).
//
// AVISO: este archivo no pasa por lint ni build.

import { leerCrudo } from "../_comun/crudo-del-ultimo-perfil.mjs";

export async function prepararV37({ compartido, supabase, acceso, config }) {
  const { derivarHechos } = await compartido("hechos/indice.ts");
  const { derivarLecturas } = await compartido("hechos/senales/lecturas.ts");
  const { entradaDeRiesgoDesdeHechos } = await compartido("riesgo/entrada.ts");
  const { conElBuro } = await compartido("riesgo/con-el-buro.ts");
  const { plantillaCompleta } = await compartido("estandar/configurar-estandar.ts");
  const { calcularSalidaBase } = await compartido("estandar/salida-base.ts");
  const { veredictosParaElModelo, salidasPosibles } = await compartido("veredictos-del-modelo-v37.ts");
  const { armarPedidoV37, interpretarV37 } = await compartido("analisis-v37.ts");
  const { MARCO_V37_VERSION } = await compartido("marco-interpretativo-v37.ts");
  const { datosDeCapacidad } = await compartido("capacidad-de-pago.ts");
  const { PRODUCTO_CONSUMO } = await compartido("simulador-credito.ts");
  const { CORTE_IESS_CONOCIDO } = await compartido("fuentes-ingreso.ts");
  const { evaluarControlesBloqueo } = await compartido("controles-bloqueo.ts");
  const { derivarLaConsulta } = await compartido("equifax-persistencia.ts");
  const { leerCrudoDeLaConsulta } = await compartido("crudo-equifax-migrado.ts");
  const estandar = plantillaCompleta("base");
  const { monto, plazoMeses } = estandar.capacidad.creditoDeReferencia;
  const condiciones = { monto, plazoMeses, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje };

  // Las estructuras guardadas antes de equifax-estructura-v4 no traen las operaciones: se rehacen en memoria desde el crudo.
  async function conLasOperaciones(buro, cedula) {
    if (!buro?.consultaId || buro.estructura.operacionesParaElRiesgo !== undefined) return buro;
    const { data, error } = await supabase.from("consultas_equifax").select("respuesta_cruda, crudo_ruta").eq("id", buro.consultaId).single();
    if (error) throw new Error(error.message);
    const { estructura } = derivarLaConsulta(await leerCrudoDeLaConsulta(supabase, data), { identificacion: cedula, created_at: buro.consultadoEl, ambiente: "produccion" });
    return { ...buro, estructura };
  }

  async function armar(c, camposDeshabilitados, ahora) {
    let raw = c.raw, capturadoEl = ahora.toISOString();
    if (!raw) {
      if (!c.crudoRuta) throw new Error("el último perfil no tiene su crudo guardado: la v37 no se puede armar");
      ({ raw, capturadoEl } = await leerCrudo({ ruta: c.crudoRuta }, acceso.url, { apikey: acceso.clave, Authorization: `Bearer ${acceso.clave}` }));
    }
    const hechos = derivarHechos(raw, { cedula: c.cedula, consulta: c.perfilId ?? "sandbox", fechaDeLaConsulta: capturadoEl, corteIess: CORTE_IESS_CONOCIDO, persona: { nombre: null, fechaDeNacimiento: null } }, { estricto: true });
    const buro = await conLasOperaciones(c.buro, c.cedula);
    const { hallazgos } = evaluarControlesBloqueo(raw, c.cedula);
    const datos = datosDeCapacidad(c.perfil, buro?.estructura ?? null, new Date(capturadoEl), c.estado);
    const base = calcularSalidaBase({
      estandar, hallazgos, estadoPorFuente: c.estado, diasDeLaConsulta: 0, riesgo: conElBuro(entradaDeRiesgoDesdeHechos(hechos), buro, estandar),
      capacidad: { perfil: c.perfil, datos, estructuraEquifax: buro?.estructura ?? null, condiciones },
      esCreditoDeReferencia: true, diferenciasEntreFuentes: hechos.diferencias.map((d) => d.codigo),
    });
    if (base.salida === null) throw new Error("las reglas dicen que la consulta está incompleta y el flujo, que el modelo corre");
    const veredictos = veredictosParaElModelo({
      salidaBase: base, condiciones, esCreditoDeReferencia: true,
      cuotasEstimadas: datos.obligaciones.filter((o) => o.estimada).reduce((a, o) => a + o.montoMensual, 0),
    });
    const pedido = armarPedidoV37({
      perfil: c.perfil, controlBloqueo: { bloqueado: hallazgos.some((h) => h.bloqueante), hallazgos }, camposDeshabilitados,
      lecturas: derivarLecturas(hechos, { fechaDelAnalisis: capturadoEl }), buro, ahora: new Date(capturadoEl), veredictos, config,
    });
    const mensaje = JSON.parse(pedido.messages[0].content);
    return { pedido, base, posibles: salidasPosibles(base), leer: (data, modelo) => interpretarV37(data, modelo, base, estandar, mensaje) };
  }
  return { version: MARCO_V37_VERSION, armar };
}

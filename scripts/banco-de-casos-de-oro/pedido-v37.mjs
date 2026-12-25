// El pedido de marco-v37 para un caso del banco: los hechos del crudo, la salida base con la plantilla Base y el crédito de referencia, los
// veredictos y el mensaje, con el código de la rama. Lo mismo que mide scripts/medir-salida-base.mjs, para una persona.
//
// SOLO LEE: no llama al modelo, a Proveedor_Info_1 ni a Equifax (usa la última consulta guardada).
//
// AVISO: este archivo no pasa por lint ni build.

import { leerCrudo } from "../_comun/crudo-del-ultimo-perfil.mjs";

export async function prepararV37({ compartido, supabase, acceso, config }) {
  const { conLasOperaciones } = await compartido("riesgo/nivel-de-la-persona.ts");
  const { estandarDeLaPlantilla } = await compartido("estandar/estandar-vigente.ts");
  const { prepararAnalisisV37 } = await compartido("preparar-analisis-v37.ts");
  const { salidasPosibles } = await compartido("veredictos-del-modelo-v37.ts");
  const { MARCO_V37_VERSION } = await compartido("marco-interpretativo-v37.ts");
  const { CORTE_IESS_CONOCIDO } = await compartido("fuentes-ingreso.ts");
  const { evaluarControlesBloqueo } = await compartido("controles-bloqueo.ts");
  const estandar = estandarDeLaPlantilla();

  async function armar(c, camposDeshabilitados, ahora) {
    let raw = c.raw, capturadoEl = ahora.toISOString();
    if (!raw) {
      if (!c.crudoRuta) throw new Error("el último perfil no tiene su crudo guardado: la v37 no se puede armar");
      ({ raw, capturadoEl } = await leerCrudo({ ruta: c.crudoRuta }, acceso.url, { apikey: acceso.clave, Authorization: `Bearer ${acceso.clave}` }));
    }
    const buro = c.buro ? { ...c.buro, estructura: await conLasOperaciones(supabase, c.buro, c.cedula) } : null;
    // Los controles se vuelven a evaluar: el banco mide el código de la rama, no lo guardado.
    const { hallazgos } = evaluarControlesBloqueo(raw, c.cedula);
    const { pedido, base, leer } = prepararAnalisisV37({
      cedula: c.cedula, raw, capturadoEl, corteIess: CORTE_IESS_CONOCIDO, perfil: c.perfil, estadoPorFuente: c.estado,
      controlBloqueo: { bloqueado: hallazgos.some((h) => h.bloqueante), hallazgos }, buro, estandar, credito: null, camposDeshabilitados, config,
      // El día de los datos y no el de hoy: el mismo caso da el mismo pedido en dos corridas.
      ahora: new Date(capturadoEl),
    });
    return { pedido, base, posibles: salidasPosibles(base), leer };
  }
  return { version: MARCO_V37_VERSION, armar };
}

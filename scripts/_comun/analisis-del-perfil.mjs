// El análisis de marco-v37 de un perfil guardado, armado igual que en `analizarPersona()` y sin llamar al modelo.
//
// Lo usan el lote y las carpetas de la revisión. Es uno solo porque el pedido sale de cinco lecturas (el crudo, el estándar, la estimación,
// el buró y sus operaciones): dos copias es como un lote termina midiendo otra cosa que la pantalla.

/** @param compartido importa un módulo de supabase/functions/_shared */
export async function armadorDeAnalisis(db, compartido, { config, ahora = new Date() }) {
  const { prepararAnalisisV37 } = await compartido("preparar-analisis-v37.ts");
  const { leerCrudoGuardadoDelPerfil } = await compartido("crudo-proveedor-info-1.ts");
  const { leerElIngresoTotal } = await compartido("ingreso-total-guardado.ts");
  const { leerLaEstimacionDelPerfil } = await compartido("capacidad-vigente.ts");
  const { conLasOperaciones, corteDelPerfil } = await compartido("riesgo/nivel-de-la-persona.ts");
  const { buroDeLaPersonaParaElAnalisis } = await compartido("buro-de-la-institucion.ts");
  const { leerElEstandarVigente } = await compartido("estandar/estandar-vigente.ts");
  const { huellaDelEstandar } = await compartido("estandar/configurar-estandar.ts");
  const { loadDisabledFields } = await compartido("runtime-config.ts");

  const [vigente, camposDeshabilitados] = await Promise.all([leerElEstandarVigente(db), loadDisabledFields(db)]);
  const estandar = { ...vigente, huella: vigente.huella ?? await huellaDelEstandar(vigente.estandar) };

  /** `perfil`: id, standard_profile, control_bloqueo, estado_por_fuente y crudo_ruta. `persona`: id y cédula. */
  async function preparar(perfil, persona) {
    if (!perfil.crudo_ruta) throw new Error("la consulta no quedó guardada completa");
    const [consulta, estimacion, ingresoEstimado, buro] = await Promise.all([
      leerCrudoGuardadoDelPerfil(db, perfil.crudo_ruta),
      leerLaEstimacionDelPerfil(db, perfil.id),
      leerElIngresoTotal(db, perfil.id),
      config.buroDeLaInstitucion ? buroDeLaPersonaParaElAnalisis(db, persona, ahora) : null,
    ]);
    const estructura = buro ? await conLasOperaciones(db, buro, persona.cedula) : null;
    const preparado = prepararAnalisisV37({
      cedula: persona.cedula,
      raw: consulta.raw,
      capturadoEl: consulta.capturadoEl,
      corteIess: corteDelPerfil(perfil.standard_profile),
      perfil: perfil.standard_profile,
      estadoPorFuente: perfil.estado_por_fuente ?? {},
      controlBloqueo: perfil.control_bloqueo ?? { bloqueado: false, hallazgos: [] },
      buro: buro && estructura ? { ...buro, estructura } : null,
      estandar,
      // Sin una solicitud: se mide con el crédito de referencia de la institución, como en la pantalla.
      credito: null,
      ingresoDeclarado: null,
      estimacion,
      ingresoEstimado,
      camposDeshabilitados,
      ahora,
      config,
    });
    return { ...preparado, buro };
  }
  return { preparar, estandar };
}

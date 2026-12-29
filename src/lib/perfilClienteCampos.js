// Curación de qué campos del StandardClientProfile se muestran en la
// página "Perfil del Cliente" y cómo — a pedido del usuario, la vista
// debe ser puramente informativa (sin positivo/negativo, eso es
// trabajo del Análisis con IA) y solo mostrar lo que tiene dato real,
// no los ~150 campos crudos. `presencia` decide si el segmento tiene
// algo relevante que mostrar (usado por el modo "con_datos" de
// standard_profile_segment_config); `campos` es la lista curada — no
// todos los campos del grupo, solo los que aportan valor de lectura
// rápida a un analista.

import { formatearDia } from "./fechas.js";

export function get(obj, path) {
  return path.split(".").reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}

const MONEDA = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

// Proveedor_Info_1 devuelve varios campos de texto en MAYÚSCULAS_CON_GUION_BAJO
// (nivelEducacion, estadoCivil, genero, tipos de demanda, etc.) — se
// normalizan a formato de lectura sin perder la palabra completa.
function humanizarTexto(texto) {
  if (texto !== texto.toUpperCase()) return texto; // ya viene con formato propio (ej. nombres propios)
  const normal = texto.replace(/_/g, " ").toLowerCase();
  return normal.charAt(0).toUpperCase() + normal.slice(1);
}

// meses -> "X años Y meses" / "X años" / "Y meses" — más legible que un
// número crudo de meses para antigüedad laboral/de actividad económica.
function formatMeses(totalMeses) {
  const anios = Math.floor(totalMeses / 12);
  const meses = totalMeses % 12;
  if (anios === 0) return `${meses} mes${meses === 1 ? "" : "es"}`;
  if (meses === 0) return `${anios} año${anios === 1 ? "" : "s"}`;
  return `${anios} año${anios === 1 ? "" : "s"} ${meses} mes${meses === 1 ? "" : "es"}`;
}

const ETIQUETAS_ESTADO_ACTIVIDAD = {
  sin_ruc: "Sin RUC",
  activa_sin_interrupciones: "Activa (sin interrupciones)",
  activa_reactivada: "Activa (reactivada)",
  inactiva_nunca_reactivada: "Inactiva (nunca reactivada)",
  inactiva_tras_reactivacion: "Inactiva (tras una reactivación)",
};

const ETIQUETAS_TIPO_CESE_RUC = {
  cancelacion: "Cancelación",
  suspension_definitiva: "Suspensión definitiva",
};

export function formatValor(valor, tipo) {
  switch (tipo) {
    case "moneda":
      return MONEDA.format(valor);
    case "lista":
      return valor.map(humanizarTexto).join(", ");
    case "booleano_si_true":
      return "Sí";
    case "texto":
      return humanizarTexto(String(valor));
    case "meses":
      return formatMeses(valor);
    // Las demandas por categoría (estructura-v11, _shared/demandas.ts):
    // "Familia: 2 (Alimentos, Divorcio por causal); Tránsito: 1 (...)". Los
    // tipos ya vienen legibles, sin artículos ni tildes rotas.
    case "categorias":
      return valor
        .map((g) => `${g.categoria}: ${g.cantidad}${g.tipos?.length ? ` (${g.tipos.join(", ")})` : ""}`)
        .join("; ");
    // Una fecha sin hora ("2025-07-31"): formatearDia no la corre de día.
    case "dia":
      return formatearDia(valor);
    case "estado_actividad":
      return ETIQUETAS_ESTADO_ACTIVIDAD[valor] ?? valor;
    case "tipo_cese_ruc":
      return ETIQUETAS_TIPO_CESE_RUC[valor] ?? valor;
    // Una línea por empleo vigente. Con dos trabajos a la vez, juntarlos
    // en una sola frase hace que no se sepa qué cargo va con qué
    // empleador ni qué sueldo paga cada uno.
    case "empleos":
      return valor
        .map((e) => {
          const partes = [e.empleador ?? "Empleador sin nombre"];
          if (e.cargo) partes.push(humanizarTexto(String(e.cargo)));
          if (e.salarioAprox) partes.push(MONEDA.format(e.salarioAprox));
          return partes.join(" · ");
        })
        .join("\n");
    default:
      return String(valor);
  }
}

// null = el campo no aporta nada visible en su estado actual (se omite la fila).
export function valorVisible(profile, campo, tipo) {
  const valor = get(profile, campo);
  if (valor === null || valor === undefined) return null;
  if (tipo === "booleano_si_true") return valor === true ? true : null;
  if (tipo === "lista" || tipo === "empleos" || tipo === "categorias") return Array.isArray(valor) && valor.length > 0 ? valor : null;
  if ((tipo === "numero" || tipo === "moneda" || tipo === "meses") && valor === 0) return null;
  if (tipo === "texto" && valor === "") return null;
  return valor;
}

export const GRUPOS_CONFIG = {
  identidad: {
    mensajeVacio: "Sin datos socio-demográficos registrados.",
    presencia: (p) => Boolean(p.identidad?.nombreCompleto),
    campos: [
      ["edad", "Edad", "numero"],
      ["genero", "Género", "texto"],
      ["estadoCivil", "Estado civil", "texto"],
      ["nivelEducacion", "Nivel de educación", "texto"],
      ["profesiones", "Profesión", "lista"],
      ["cantonNacimiento", "Cantón de nacimiento", "texto"],
      ["provinciaNacimiento", "Provincia de nacimiento", "texto"],
      ["esExtranjero", "Extranjero", "booleano_si_true"],
      // Del registro de títulos. Respalda --o contradice-- el nivel de
      // educación de la ficha general, que es lo único que había.
      ["titulosRegistrados", "Títulos registrados", "numero"],
      ["tituloMasAlto", "Título de mayor nivel", "texto"],
      ["nivelMaximoSegunTitulos", "Nivel según títulos", "texto"],
      ["institucionTituloMasAlto", "Institución que lo emitió", "texto"],
    ],
  },
  contacto: {
    mensajeVacio: "Sin direcciones, teléfonos ni correos registrados.",
    presencia: (p) => (p.contacto?.numeroDirecciones ?? 0) > 0 || (p.contacto?.numeroTelefonos ?? 0) > 0 || (p.contacto?.numeroCorreos ?? 0) > 0,
    campos: [
      ["numeroDirecciones", "Direcciones registradas", "numero"],
      ["numeroTelefonos", "Teléfonos registrados", "numero"],
      ["numeroCorreos", "Correos registrados", "numero"],
      ["direccionActualizada12M", "Dirección actualizada (12m)", "booleano_si_true"],
      ["telefonoActualizado12M", "Teléfono actualizado (12m)", "booleano_si_true"],
      ["correoActualizado12M", "Correo actualizado (12m)", "booleano_si_true"],
    ],
  },
  familia: {
    mensajeVacio: "Sin hijos registrados.",
    presencia: (p) => p.familia?.tieneHijos || (p.familia?.numeroHijos ?? 0) > 0,
    campos: [
      ["numeroHijos", "Número de hijos", "numero"],
      ["tieneHijoMenorEdad", "Tiene hijo/s menor/es de edad", "booleano_si_true"],
      ["padresFallecidos", "Padres fallecidos", "numero"],
    ],
  },
  laboral: {
    mensajeVacio: "Sin empleo, RUC ni establecimiento activo registrados.",
    // Con una fuente que no contestó la tarjeta muestra su fila «sin dato», nunca «sin empleo»: decirlo de alguien a
    // quien no se pudo mirar era una afirmación falsa (estructura-v30).
    presencia: (p) => camposSinDato(p, "laboral").length > 0 || Boolean(p.laboral?.empleosActuales?.length) || p.laboral?.tieneRucActivo || p.laboral?.tieneEstablecimientoActivo,
    campos: [
      // Todos los empleos vigentes. Un tercio de la cartera tiene más
      // de uno y antes se veía uno solo.
      ["empleosActuales", "Empleos vigentes", "empleos"],
      ["ingresoPromedioUltimos6Meses", "Ingreso promedio (6m)", "moneda"],
      ["numeroEmpleadoresUltimos24Meses", "Empleadores activos (24m)", "numero"],
      ["antiguedadEmpleoActualMeses", "Antigüedad en el empleo actual", "meses"],
      ["duracionEmpleoMasLargoMeses", "Empleo más largo registrado", "meses"],
      ["tieneRucActivo", "RUC activo", "booleano_si_true"],
      // Del historial de empleos: quién es el empleador, no solo cuánto
      // pagó. Para un dependiente, el riesgo de quedarse sin ingreso es
      // en buena medida el riesgo de quien le paga.
      // Sin fila de cargo: es el de un empleo de «Empleos vigentes», que ya lo trae.
      ["empleadorVigenteSituacionLegal", "Situación legal del empleador", "texto"],
      ["empleadorVigenteTipoCompania", "Tipo de compañía del empleador", "texto"],
      ["empleadorVigenteAntiguedadAnios", "Años del empleador", "numero"],
      ["salarioMasAltoRegistrado", "Salario más alto registrado", "moneda"],
      ["historialEmpleosRegistrados", "Empleadores registrados en el IESS", "numero"],
      ["empleadoresJuridicos", "Empleadores que son empresa", "numero"],
      ["tieneEstablecimientoActivo", "Establecimiento activo", "booleano_si_true"],
      ["estadoActividadEconomica", "Estado de la actividad económica", "estado_actividad"],
      ["antiguedadUltimaEtapaActivaMeses", "Antigüedad de la actividad económica", "meses"],
      ["mesesInactivoActividadEconomica", "Tiempo inactiva", "meses"],
      ["tipoUltimoCeseRuc", "Tipo de cese más reciente (RUC)", "tipo_cese_ruc"],
      ["esIndependiente", "Independiente", "booleano_si_true"],
      ["numeroEmpleadosRegistrados", "Empleados registrados", "numero"],
    ],
  },
  tributario: {
    mensajeVacio: "Sin registros tributarios (SRI).",
    presencia: (p) => camposSinDato(p, "tributario").length > 0 || p.tributario?.esAfiliadoUnipersonal || p.tributario?.generaImpuestoRenta || p.tributario?.pagaISD,
    campos: [
      ["esAfiliadoUnipersonal", "Afiliado unipersonal", "booleano_si_true"],
      ["generaImpuestoRenta", "Genera impuesto a la renta", "booleano_si_true"],
      ["montoMaximoImpuestoRenta", "Monto máximo impuesto renta", "moneda"],
      ["pagaISD", "Paga ISD", "booleano_si_true"],
      ["montoMaximoISD", "Monto máximo ISD", "moneda"],
    ],
  },
  seguridadSocial: {
    mensajeVacio: "Sin afiliación IESS activa ni condición de pensionista/jubilado.",
    presencia: (p) => p.seguridadSocial?.afiliadoIessActivo || p.seguridadSocial?.esPensionista || p.seguridadSocial?.esJubilado,
    campos: [
      ["afiliadoIessActivo", "Afiliado IESS activo", "booleano_si_true"],
      ["esPensionista", "Pensionista", "booleano_si_true"],
      ["esJubilado", "Jubilado", "booleano_si_true"],
      ["estadoAfiliacionIess", "Estado afiliación IESS", "texto"],
      // Cobertura de salud: corroboración independiente del empleo
      // formal. "Seguro general tiempo completo" no lo tiene alguien sin
      // relación de dependencia vigente, y no sale del mismo recurso que
      // ya se usa para el empleo.
      ["tieneCoberturaSalud", "Cobertura de salud", "booleano_si_true"],
      ["entidadesSaludConCobertura", "Entidades con cobertura", "lista"],
      ["tipoSeguroSalud", "Tipo de seguro", "texto"],
      ["afiliadoSeguridadPolicial", "Régimen policial (ISSPOL)", "booleano_si_true"],
      ["afiliadoSeguridadMilitar", "Régimen militar (ISSFA)", "booleano_si_true"],
      // Desde estructura-v9: el titular, en servicio activo o pasivo, o
      // beneficiario de montepío. Los familiares cubiertos no cuentan.
      ["servicioMilitarOPolicial", "Servicio militar o policial", "texto"],
    ],
  },
  patrimonio: {
    mensajeVacio: "Sin vehículos, inmuebles ni inversiones registrados.",
    presencia: (p) => p.patrimonio?.tieneVehiculos || (p.patrimonio?.numeroInmuebles ?? 0) > 0 || (p.patrimonio?.numeroInversiones ?? 0) > 0,
    campos: [
      ["numeroVehiculos", "Vehículos", "numero"],
      ["valorColateralVehiculos", "Valor colateral vehículos", "moneda"],
      ["numeroInmuebles", "Inmuebles", "numero"],
      ["numeroInversiones", "Inversiones", "numero"],
    ],
  },
  comportamientoBancario: {
    mensajeVacio: "Sin operaciones registradas en el buró de crédito.",
    presencia: (p) =>
      camposSinDato(p, "comportamientoBancario").length > 0 ||
      (p.comportamientoBancario?.numeroOperacionesBuroCredito ?? 0) > 0 ||
      (p.comportamientoBancario?.numeroOperacionesComoGaranteOCodeudor ?? 0) > 0 ||
      p.comportamientoBancario?.tieneCreditoIessBiess ||
      (p.comportamientoBancario?.numeroDeudasRetail ?? 0) > 0,
    // Desde estructura-v8 lo propio y lo garantizado van por separado
    // (antes se sumaba todo como deuda propia), y el atraso incluye la
    // cartera que no devenga intereses.
    campos: [
      ["numeroOperacionesBuroCredito", "Líneas de deuda propias en buró de crédito", "numero"],
      ["peorCalificacionRiesgo", "Peor calificación (propia)", "texto"],
      ["mejorCalificacionRiesgo", "Mejor calificación (propia)", "texto"],
      ["saldoTotalVigente", "Saldo por vencer", "moneda"],
      ["saldoEnMoraBuroCredito", "Saldo vencido", "moneda"],
      ["saldoNoDevengaIntereses", "Saldo que no devenga intereses", "moneda"],
      ["deudaEnAtraso", "Deuda en atraso", "moneda"],
      ["operacionesEnAtrasoSinMonto", "Operaciones en atraso sin monto informado", "numero"],
      ["tieneOperacionConDemanda", "Con demanda", "booleano_si_true"],
      ["tieneOperacionCastigada", "Cartera castigada", "booleano_si_true"],
      ["numeroOperacionesComoGaranteOCodeudor", "Operaciones como garante o codeudor", "numero"],
      ["deudaComoGaranteOCodeudor", "Deuda como garante o codeudor", "moneda"],
      ["peorCalificacionComoGaranteOCodeudor", "Peor calificación como garante o codeudor", "texto"],
      // De pn_deudores, el registro de las aseguradoras. Sólo la presencia, y
      // desde estructura-v36 sin las primas de seguro.
      ["figuraEnRegistroDeudores", "Figura en registro de deudores", "booleano_si_true"],
      ["numeroDeudasRetail", "Deudas retail (casas comerciales)", "numero"],
      ["totalDeudaRetail", "Total deuda retail", "moneda"],
      ["valorVencidoRetail", "Deuda retail vencida", "moneda"],
      // La fecha de las filas de retail (julio de 2025 en todas las de las
      // personas con Equifax): la deuda no es de hoy.
      ["fechaCorteRetail", "Corte del retail", "dia"],
      ["tieneCreditoIessBiess", "Crédito IESS/BIESS", "booleano_si_true"],
      ["saldoPrestamosIessBiess", "Saldo de préstamos IESS/BIESS", "moneda"],
    ],
  },
  comportamientoCooperativas: {
    mensajeVacio: "Sin operaciones registradas en cooperativas.",
    presencia: (p) => camposSinDato(p, "comportamientoCooperativas").length > 0 || (p.comportamientoCooperativas?.numeroOperaciones ?? 0) > 0,
    campos: [
      ["numeroOperaciones", "Operaciones", "numero"],
      ["saldoTotal", "Saldo total", "moneda"],
      ["saldoEnMora", "Saldo en mora", "moneda"],
      ["diasMoraMaxima", "Días de atraso al corte", "numero"],
      ["cuotaMensualTotal", "Cuota mensual", "moneda"],
      ["tieneOperacionConDemanda", "Con demanda", "booleano_si_true"],
      ["tieneOperacionCastigada", "Cartera castigada", "booleano_si_true"],
    ],
  },
  riesgoJudicialCrediticio: {
    mensajeVacio: "Sin demandas de naturaleza crediticia registradas.",
    presencia: (p) => camposSinDato(p, "riesgoJudicialCrediticio").length > 0 || (p.riesgoJudicialCrediticio?.numeroDemandasComoDemandado ?? 0) > 0,
    campos: [
      ["numeroDemandasComoDemandado", "Demandas como demandado", "numero"],
      ["tiposDemandasComoDemandado", "Tipos", "lista"],
    ],
  },
  riesgoJudicialCivil: {
    mensajeVacio: "Sin demandas civiles ni pensión alimenticia registradas.",
    presencia: (p) =>
      camposSinDato(p, "riesgoJudicialCivil").length > 0 ||
      (p.riesgoJudicialCivil?.numeroDemandasComoDemandado ?? 0) > 0 ||
      (p.riesgoJudicialCivil?.numeroDemandasComoOfendido ?? 0) > 0 ||
      (p.riesgoJudicialCivil?.numeroPensionesAlimenticias ?? 0) > 0 ||
      (p.riesgoJudicialCivil?.deudaPensionAlimenticia ?? 0) > 0,
    campos: [
      ["numeroDemandasComoDemandado", "Demandas como demandado", "numero"],
      // Desde estructura-v11 los tipos van dentro de su categoría: una
      // investigación archivada o un trámite no se leen como un juicio.
      ["demandasPorCategoria", "Por categoría", "categorias"],
      ["numeroDemandasComoOfendido", "Demandas como ofendido", "numero"],
      ["numeroPensionesAlimenticias", "Pensiones alimenticias a su cargo", "numero"],
      ["numeroPensionesVigentes", "Pensiones con pago mensual", "numero"],
      ["valorMensualPensiones", "Pago mensual de pensiones", "moneda"],
      ["pensionAlimenticiaEnMora", "Pensión alimenticia en mora", "booleano_si_true"],
      ["numeroPensionesEnMora", "Pensiones en mora", "numero"],
      ["deudaPensionAlimenticia", "Deuda pensión alimenticia", "moneda"],
    ],
  },
  riesgoPenal: {
    mensajeVacio: "Sin antecedentes penales ni denuncias registradas.",
    // Con una fuente que no contestó la tarjeta muestra su fila «sin dato», nunca el mensaje de vacío:
    // «sin denuncias» de alguien a quien no se pudo mirar era una afirmación falsa (estructura-v28).
    presencia: (p) => camposSinDato(p, "riesgoPenal").length > 0 || p.riesgoPenal?.tieneAntecedentesPenales || (p.riesgoPenal?.numeroDenunciasComoSospechoso ?? 0) > 0 || (p.riesgoPenal?.numeroDenunciasComoVictima ?? 0) > 0,
    campos: [
      ["tieneAntecedentesPenales", "Antecedentes penales", "booleano_si_true"],
      ["descripcionAntecedentes", "Descripción", "texto"],
      // Sólo las denuncias en las que figura con su cédula (estructura-v9,
      // _shared/denuncias.ts).
      ["numeroDenunciasComoSospechoso", "Denuncias como sospechoso o procesado", "numero"],
      ["numeroDenunciasComoVictima", "Denuncias como denunciante, víctima o testigo", "numero"],
    ],
  },
  cumplimiento: {
    mensajeVacio: "Sin coincidencias en listas de control ni impedimentos registrados.",
    presencia: (p) =>
      camposSinDato(p, "cumplimiento").length > 0 ||
      p.cumplimiento?.enListaControl ||
      p.cumplimiento?.enListaNegra ||
      p.cumplimiento?.impedimentoCargosPublicos ||
      p.cumplimiento?.registraSercopContraloria ||
      p.cumplimiento?.esPersonaExpuestaPoliticamente ||
      p.cumplimiento?.tieneHomonimoEnListaControl,
    campos: [
      ["enListaControl", "En lista de control", "booleano_si_true"],
      ["tieneHomonimoEnListaControl", "Homónimo en lista de control", "booleano_si_true"],
      ["enListaNegra", "En lista negra", "booleano_si_true"],
      ["impedimentoCargosPublicos", "Impedimento cargos públicos", "booleano_si_true"],
      ["causalImpedimento", "Causal", "texto"],
      ["registraSercopContraloria", "Registra SERCOP/Contraloría", "booleano_si_true"],
      ["esPersonaExpuestaPoliticamente", "Persona expuesta políticamente", "booleano_si_true"],
      ["detallePep.cargo", "Cargo PEP", "texto"],
      ["detallePep.empresa", "Entidad PEP", "texto"],
    ],
  },
  riesgoSeguridadCiudadana: {
    mensajeVacio: "Sin coincidencias en delitos de seguridad ciudadana.",
    presencia: (p) => camposSinDato(p, "riesgoSeguridadCiudadana").length > 0 || Boolean(p.riesgoSeguridadCiudadana?.tieneDelitoSeguridadCiudadana),
    campos: [["categoriasDelitoSeguridadCiudadana", "Categorías", "lista"]],
  },
  transitoVehicular: {
    mensajeVacio: "Sin licencia ni multas de tránsito registradas.",
    presencia: (p) => camposSinDato(p, "transitoVehicular").length > 0 || p.transitoVehicular?.tieneLicenciaVigente || (p.transitoVehicular?.numeroMultas ?? 0) > 0,
    campos: [
      ["tieneLicenciaVigente", "Licencia vigente", "booleano_si_true"],
      ["puntosLicencia", "Puntos de licencia", "numero"],
      ["numeroMultas", "Multas", "numero"],
      ["valorAdeudadoTransito", "Valor adeudado", "moneda"],
      // Solo el conteo. Hasta estructura-v34 contaba aseguradoras, no pólizas
      // ni siniestros: un perfil anterior muestra ese número.
      ["numeroSiniestros", "Siniestros", "numero"],
      ["numeroPolizas", "Pólizas", "numero"],
    ],
  },
  comportamientoInterno: {
    mensajeVacio: "No es cliente interno de la fuente externa.",
    // Con la base interna sin respuesta la tarjeta muestra su fila «sin dato», nunca «no es cliente»:
    // decirlo de alguien a quien no se pudo mirar era una afirmación falsa (estructura-v29).
    presencia: (p) => camposSinDato(p, "comportamientoInterno").length > 0 || Boolean(p.comportamientoInterno?.esClienteInterno),
    campos: [
      ["proveedorInfo1ResultadoHabitoPago", "Hábito de pago (fuente externa)", "texto"],
      ["proveedorInfo1PerfilInterno", "Perfil interno (fuente externa)", "texto"],
      ["proveedorInfo1EstadoOperacion", "Estado de la operación", "texto"],
      ["proveedorInfo1DiasMoraMaxima", "Días mora máxima", "numero"],
      ["proveedorInfo1DiasMoraVigente", "Días mora vigente", "numero"],
      ["proveedorInfo1SaldoCapitalVigente", "Saldo capital vigente", "moneda"],
    ],
  },
};

// Proveedor_Info_1 devuelve nombreCompleto como "APELLIDO1 APELLIDO2 NOMBRE1
// NOMBRE2" (convención de registro civil ecuatoriano). Para un header
// premium mostramos solo "Nombre1 Apellido1" — heurística de 4 tokens;
// si no calza (compuestos, un solo nombre, etc.) se muestra el nombre
// completo humanizado entero, más seguro que adivinar mal el orden.
export function nombreCorto(nombreCompleto) {
  if (!nombreCompleto) return null;
  const partes = nombreCompleto.trim().split(/\s+/);
  const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (partes.length === 4) {
    const [apellido1, , nombre1] = partes;
    return `${capitalizar(nombre1)} ${capitalizar(apellido1)}`;
  }
  return partes.map(capitalizar).join(" ");
}

// Desde estructura-v25, un campo cuya fuente no contestó llega en null y su
// grupo lo lista en `camposSinDato` (supabase/functions/_shared/campos-sin-dato.ts).
// Hasta la v24 llegaba en 0 y la tarjeta decía «Sin operaciones registradas»
// de alguien cuyo buró no respondió. Se muestra una fila por fuente, no una
// por campo: con bancos caído eran 13 «sin dato» seguidos.
const FUENTE_DEL_CAMPO = {
  // Desde estructura-v40: cada campo sale de su propia fuente.
  transitoVehicular: {
    tieneLicenciaVigente: "Licencia de conducir",
    puntosLicencia: "Licencia de conducir",
    numeroMultas: "Multas de tránsito",
    valorAdeudadoTransito: "Multas de tránsito",
    numeroSiniestros: "Siniestros",
    numeroPolizas: "Pólizas",
  },
  comportamientoBancario: {
    figuraEnRegistroDeudores: "Registro de deudores",
    numeroDeudasRetail: "Casas comerciales",
    totalDeudaRetail: "Casas comerciales",
    valorVencidoRetail: "Casas comerciales",
    fechaCorteRetail: "Casas comerciales",
    diasMoraMaximaRetail: "Casas comerciales",
    tieneCreditoIessBiess: "Préstamos IESS/BIESS",
    saldoPrestamosIessBiess: "Préstamos IESS/BIESS",
    diasMoraCreditoIessBiess: "Préstamos IESS/BIESS",
    operacionesIessBiess: "Préstamos IESS/BIESS",
    numeroCreditosFormales: "Préstamos IESS/BIESS",
  },
  // Desde estructura-v27 (grupo 3). Las demandas que presentó la persona y las pensiones vienen de
  // otras fuentes que las demandas en su contra; el resto del grupo, de las demandas.
  riesgoJudicialCivil: {
    numeroDemandasComoOfendido: "Demandas que presentó",
    tienePensionAlimenticia: "Pensiones alimenticias",
    pensionAlimenticiaEnMora: "Pensiones alimenticias",
    deudaPensionAlimenticia: "Pensiones alimenticias",
    numeroPensionesAlimenticias: "Pensiones alimenticias",
    numeroPensionesVigentes: "Pensiones alimenticias",
    valorMensualPensiones: "Pensiones alimenticias",
    numeroPensionesEnMora: "Pensiones alimenticias",
  },
  // Desde estructura-v30 (grupo laboral): cada campo dice de qué fuente sale.
  laboral: {
    empleosActuales: "Empleo y aportes del IESS",
    empleadorConApellidoDelCliente: "Empleo y aportes del IESS",
    clienteEsSuPropioEmpleador: "Empleo y aportes del IESS",
    numeroEmpleadoresUltimos24Meses: "Empleo y aportes del IESS",
    ingresoPromedioUltimos6Meses: "Empleo y aportes del IESS",
    historialEmpleosRegistrados: "Empleo y aportes del IESS",
    salarioMasAltoRegistrado: "Empleo y aportes del IESS",
    cargoVigente: "Empleo y aportes del IESS",
    empleadorVigenteSituacionLegal: "Empleo y aportes del IESS",
    empleadorVigenteTipoCompania: "Empleo y aportes del IESS",
    empleadorVigenteAntiguedadAnios: "Empleo y aportes del IESS",
    empleadoresJuridicos: "Empleo y aportes del IESS",
    antiguedadEmpleoActualMeses: "Empleo y aportes del IESS",
    duracionEmpleoMasLargoMeses: "Empleo y aportes del IESS",
    esEmpleadorOAdministrador: "Nómina de empleados",
    numeroEmpleadosRegistrados: "Nómina de empleados",
    tipoEmpleador: "Nómina de empleados",
    obligacionesPatronalesEnMora: "Cumplimiento patronal",
    tieneRucActivo: "RUC y establecimientos (SRI)",
    tieneEstablecimientoActivo: "RUC y establecimientos (SRI)",
    esIndependiente: "RUC y establecimientos (SRI)",
    fechaInicioActividadesRuc: "RUC y establecimientos (SRI)",
    fechaCeseActividadesRuc: "RUC y establecimientos (SRI)",
    fechaReinicioActividadesRuc: "RUC y establecimientos (SRI)",
    numeroEstablecimientosActivos: "RUC y establecimientos (SRI)",
    numeroEstablecimientosInactivos: "RUC y establecimientos (SRI)",
    tieneEstablecimientosRegistrados: "RUC y establecimientos (SRI)",
    estadoActividadEconomica: "RUC y establecimientos (SRI)",
    antiguedadUltimaEtapaActivaMeses: "RUC y establecimientos (SRI)",
    mesesInactivoActividadEconomica: "RUC y establecimientos (SRI)",
    tipoUltimoCeseRuc: "RUC y establecimientos (SRI)",
    rucDepuradoPorElSri: "RUC y establecimientos (SRI)",
    obligadoALlevarContabilidadRuc: "RUC y establecimientos (SRI)",
  },
  // Desde estructura-v28 (grupos penal y de cumplimiento): cada campo dice de qué fuente sale.
  riesgoPenal: {
    tieneAntecedentesPenales: "Antecedentes penales",
    descripcionAntecedentes: "Antecedentes penales",
    numeroDenunciasComoSospechoso: "Denuncias",
    numeroDenunciasComoVictima: "Denuncias",
  },
  cumplimiento: {
    enListaControl: "Listas de control",
    tieneProvidenciaDeCertificacion: "Listas de control",
    tieneHomonimoEnListaControl: "Listas de control",
    enListaNegra: "Lista negra",
    impedimentoCargosPublicos: "Impedimento para cargos públicos",
    causalImpedimento: "Impedimento para cargos públicos",
    registraSercopContraloria: "SERCOP y Contraloría",
    esPersonaExpuestaPoliticamente: "Persona expuesta políticamente",
    detallePep: "Persona expuesta políticamente",
  },
};
// Seguridad ciudadana sale de tres fuentes (demandas, denuncias y antecedentes) y el perfil no dice
// cuál no contestó: una sola fila para el grupo.
const FUENTE_POR_GRUPO = {
  comportamientoBancario: "Buró de bancos y Diners",
  comportamientoCooperativas: "Cooperativas",
  riesgoJudicialCrediticio: "Demandas",
  riesgoJudicialCivil: "Demandas",
  riesgoSeguridadCiudadana: "Demandas, denuncias y antecedentes",
  riesgoPenal: "Antecedentes y denuncias",
  cumplimiento: "Listas de control",
  // Desde estructura-v35: la renta y el ISD llegan juntos.
  tributario: "Impuesto a la renta (SRI)",
  // Desde estructura-v29: todos sus campos salen de la misma fuente, la base interna.
  comportamientoInterno: "Base interna",
};

export function camposSinDato(profile, grupo) {
  const marca = profile?.[grupo]?.camposSinDato;
  return marca && typeof marca === "object" && !Array.isArray(marca) ? Object.keys(marca) : [];
}

// Las fuentes del grupo que no contestaron, en el orden de sus campos.
export function fuentesSinDato(profile, grupo) {
  const nombres = camposSinDato(profile, grupo).map((c) => FUENTE_DEL_CAMPO[grupo]?.[c] ?? FUENTE_POR_GRUPO[grupo] ?? c);
  return [...new Set(nombres)];
}

export function filasVisibles(profile, grupo) {
  const config = GRUPOS_CONFIG[grupo];
  if (!config) return [];
  const sinDato = new Set(camposSinDato(profile, grupo));
  const filas = config.campos
    .map(([campo, etiqueta, tipo]) => {
      if (sinDato.has(campo)) return null;
      const valor = valorVisible(profile[grupo] ?? {}, campo, tipo);
      if (valor === null) return null;
      return { etiqueta, texto: formatValor(valor, tipo) };
    })
    .filter(Boolean);
  const avisos = fuentesSinDato(profile, grupo).map((fuente) => ({ etiqueta: fuente, texto: "sin dato (la fuente no contestó)", sinDato: true }));
  // Un delito que dicen las fuentes que SÍ contestaron no se esconde tras el «sin dato»: la fuente caída
  // no lo borra, y el bloqueo lo lee igual (hechos/controles.ts).
  const categoriasParciales = profile?.riesgoSeguridadCiudadana?.camposSinDato?.categoriasDelitoSeguridadCiudadana;
  const parcial =
    grupo === "riesgoSeguridadCiudadana" && Array.isArray(categoriasParciales) && categoriasParciales.length > 0
      ? [{ etiqueta: "Categorías (según las fuentes que contestaron)", texto: categoriasParciales.join(", ") }]
      : [];
  // Lo mismo con las multas: una fuente caída no esconde las que informaron las otras dos.
  const multas = grupo === "transitoVehicular" ? profile?.transitoVehicular?.camposSinDato : null;
  if (multas?.numeroMultas > 0) {
    parcial.push(
      { etiqueta: "Multas (según las fuentes que contestaron)", texto: formatValor(multas.numeroMultas, "numero") },
      { etiqueta: "Valor adeudado (según las fuentes que contestaron)", texto: formatValor(multas.valorAdeudadoTransito, "moneda") },
    );
  }
  return [...avisos, ...parcial, ...filas];
}

// Mismo orden/etiquetas que ORDEN_GRUPOS/ETIQUETAS_GRUPO en
// SegmentosPerfil.jsx (duplicado a propósito, mismo criterio que ese
// archivo y AdminConfig.jsx -- son mapas de 16 líneas, no vale la pena
// una dependencia cruzada para esto) -- se exportan acá también para
// el selector de eje del Reporte Gerencial (Reportes.jsx), que
// necesita iterar los grupos en el mismo orden/nombre que ve el
// analista en Perfil del Cliente.
export const ORDEN_GRUPOS = [
  "cumplimiento",
  "riesgoSeguridadCiudadana",
  "comportamientoBancario",
  "comportamientoCooperativas",
  "riesgoJudicialCrediticio",
  "riesgoJudicialCivil",
  "riesgoPenal",
  "laboral",
  "tributario",
  "seguridadSocial",
  "patrimonio",
  "familia",
  "identidad",
  "contacto",
  "transitoVehicular",
  "comportamientoInterno",
];

export const ETIQUETAS_GRUPO = {
  cumplimiento: "Cumplimiento y Listas de Control",
  riesgoSeguridadCiudadana: "Riesgo de Seguridad Ciudadana",
  comportamientoBancario: "Comportamiento Bancos / BIESS / Diners",
  comportamientoCooperativas: "Comportamiento Cooperativas",
  riesgoJudicialCrediticio: "Riesgo Judicial Crediticio",
  riesgoJudicialCivil: "Riesgo Judicial / Civil (otros)",
  riesgoPenal: "Riesgo Penal / Fiscalía",
  laboral: "Situación Laboral e Ingresos",
  tributario: "Situación Tributaria (SRI)",
  seguridadSocial: "Seguridad Social",
  patrimonio: "Patrimonio",
  familia: "Núcleo Familiar",
  identidad: "SocioDemográficas",
  contacto: "Contacto y Domicilio",
  transitoVehicular: "Tránsito Vehicular",
  comportamientoInterno: "Comportamiento Interno",
};

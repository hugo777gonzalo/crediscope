import { delPaso } from "./ficha.ts";

const Q = { flujo: "ambos", alcance: "producto", estado: "con_la_v37", ajusta: "con_topes", topes: "Antes de aprobar o antes de desembolsar. No se puede quitar del catálogo.", siSeEndurece: "Pedirlo antes de aprobar demora la respuesta.", siSeAfloja: "Pedirlo antes de desembolsar aprueba primero y verifica después." } as const;
const REFERENTE = "No cambia a quién se le aprueba, sino qué se le pide y cuándo.";
const pasar = (codigo: string, momento = "antes_de_desembolsar") => ({ cambios: { requisitos: { [codigo]: { momento } } } });
const requisito = (codigo: string) => ({ claves: [`requisitos.${codigo}`], rechaza: { requisitos: { [codigo]: { momento: "nunca" } } } });

export const FICHAS_DE_REQUISITOS = delPaso("requisitos", [
  {
    ...Q, ...requisito("sustento_de_ingreso"), id: "req.sustento_de_ingreso", seccion: "Sobre el ingreso", nombre: "Sustentar el ingreso",
    queDice: "Se pide un documento que muestre un ingreso neto de al menos el monto que hace falta para el crédito.",
    queMide: "El ingreso necesario: las cuotas actuales más la nueva, divididas para la carga máxima.", paraQue: "Que el pedido sea concreto y se pueda verificar.",
    ejemplo: "Pide 5.000 dólares a 36 meses y no hay ingreso a la vista: «Sustentar un ingreso neto mensual de al menos USD 455».",
    aTenerEnCuenta: ["Es el requisito más común."], fuentes: ["documento"], riesgo: { nivel: "alto", porque: "Pedirlo después de aprobar presta sin conocer el ingreso." },
    codigo: ["estandar/salida-base.ts#sustento_de_ingreso"], prueba: { masFlexible: pasar("sustento_de_ingreso") },
  },
  {
    ...Q, ...requisito("confirmacion_del_ingreso"), id: "req.confirmacion_del_ingreso", seccion: "Sobre el ingreso", nombre: "Confirmar el ingreso",
    queDice: "La institución confirma el ingreso como prefiera; no se exige un documento determinado.",
    queMide: "Aparece si ya paga más que su sueldo o si su deuda crece.", paraQue: "CrediScope estima; la institución decide cómo lo valida.",
    aTenerEnCuenta: ["Decisión del negocio del 2026-12-23."], fuentes: ["documento"], riesgo: { nivel: "alto", porque: "Confirmarlo después presta a quien puede estar al límite." },
    codigo: ["estandar/salida-base.ts#confirmacion_del_ingreso"], prueba: { masFlexible: pasar("confirmacion_del_ingreso") },
  },
  {
    ...Q, ...requisito("ruc_activo_y_declaraciones"), id: "req.ruc_activo", seccion: "Sobre el ingreso", nombre: "RUC activo y declaraciones",
    queDice: "Se pide el RUC activo y sus últimas declaraciones.", queMide: "Aparece con un RUC suspendido y sin ingreso con qué medir.", paraQue: "Confirmar que el negocio sigue abierto.",
    aTenerEnCuenta: ["Se suma al sustento de ingreso."], fuentes: ["contribuyente", "documento"], riesgo: { nivel: "bajo", porque: REFERENTE },
    codigo: ["estandar/salida-base.ts#ruc_activo_y_declaraciones"], prueba: { masFlexible: pasar("ruc_activo_y_declaraciones") },
  },
  {
    ...Q, ...requisito("certificado_laboral_vigente"), id: "req.certificado_laboral", seccion: "Sobre el ingreso", nombre: "Certificado laboral",
    queDice: "Un certificado de trabajo vigente.", queMide: "Por ahora sólo lo puede pedir la IA.", paraQue: "Confirmar que sigue en el empleo.",
    aTenerEnCuenta: ["Ninguna regla lo pide todavía."], fuentes: ["documento"], riesgo: { nivel: "bajo", porque: REFERENTE }, codigo: ["textos-de-la-salida.ts#certificado_laboral_vigente"], sinMedida: "Ninguna regla lo pide: sólo la IA.",
  },
  {
    ...Q, ...requisito("detalle_de_la_deuda_sin_cuota"), id: "req.detalle_de_la_deuda", seccion: "Sobre la deuda", nombre: "Detalle de la deuda sin cuota", flujo: "sin_buro",
    queDice: "La tabla de amortización o el estado de cuenta de la deuda que no informa su cuota.", queMide: "Aparece si la decisión depende de una cuota estimada.", paraQue: "Cambiar una estimación por el dato real.",
    aTenerEnCuenta: ["Con buró casi no aparece: Equifax trae la cuota."], fuentes: ["documento"], riesgo: { nivel: "medio", porque: "Pedirlo después aprueba con una cuota que quizá es mayor." },
    codigo: ["estandar/salida-base.ts#detalle_de_la_deuda_sin_cuota"], prueba: { masFlexible: pasar("detalle_de_la_deuda_sin_cuota") },
  },
  {
    ...Q, ...requisito("certificado_de_estar_al_dia"), id: "req.al_dia", seccion: "Sobre la deuda", nombre: "Certificado de estar al día",
    queDice: "Un certificado de que ya no debe lo que figura en atraso.", queMide: "Aparece con riesgo Deteriorado por una mora.", paraQue: "Aprobar sólo después de que se puso al día.",
    aTenerEnCuenta: ["Si se pide antes de desembolsar, la persona puede usar el crédito para ponerse al día."], fuentes: ["documento"], riesgo: { nivel: "alto", porque: "Pedirlo después presta a quien sigue en mora." },
    codigo: ["estandar/salida-base.ts#certificado_de_estar_al_dia"], prueba: { masFlexible: pasar("certificado_de_estar_al_dia") },
  },
  {
    ...Q, ...requisito("certificado_del_juicio"), id: "req.juicio", seccion: "Sobre la deuda", nombre: "Certificado del juicio",
    queDice: "El estado del juicio de cobro.", queMide: "Aparece con riesgo Deteriorado por una demanda.", paraQue: "Saber si el juicio terminó o si puede venir un embargo.",
    aTenerEnCuenta: ["Un juicio archivado puede tardar en actualizarse en la fuente."], fuentes: ["demandas", "documento"], riesgo: { nivel: "alto", porque: "Pedirlo después presta con un juicio abierto." },
    codigo: ["estandar/salida-base.ts#certificado_del_juicio"], prueba: { masFlexible: pasar("certificado_del_juicio") },
  },
  {
    ...Q, ...requisito("certificado_de_pension_alimenticia"), id: "req.pension", seccion: "Sobre la deuda", nombre: "Certificado de pensión alimenticia",
    queDice: "Un certificado de estar al día en las pensiones.", queMide: "Aparece si debe más de lo tolerado.", paraQue: "Confirmar que regularizó.",
    aTenerEnCuenta: ["Con la plantilla Base esos casos llegan hasta Revisar: el requisito sale sólo si la IA sube la salida."], fuentes: ["pensionAlimenticiaProveedorInfo1", "documento"], riesgo: { nivel: "medio", porque: REFERENTE },
    codigo: ["estandar/salida-base.ts#certificado_de_pension_alimenticia"], prueba: { masFlexible: pasar("certificado_de_pension_alimenticia") },
  },
  {
    ...Q, ...requisito("constitucion_de_colateral"), id: "req.colateral", seccion: "Sobre la deuda", nombre: "Constituir el colateral",
    queDice: "El colateral que cubra lo que pasa del monto sin colateral.", queMide: "Aparece si la institución eligió pedirlo en vez de ofrecer un monto menor.", paraQue: "Cubrir montos grandes.",
    aTenerEnCuenta: ["Va antes de desembolsar: constituirlo lleva tiempo y cuesta dinero."], fuentes: ["solicitud", "documento"], riesgo: { nivel: "medio", porque: "Sin él, un monto grande queda sin respaldo." },
    codigo: ["estandar/salida-base.ts#constitucion_de_colateral"], sinMedida: "Con la plantilla Base no se pide: se ofrece un monto menor.",
  },
  {
    ...Q, ...requisito("verificacion_de_identidad"), id: "req.identidad", seccion: "Sobre la persona", nombre: "Verificar la identidad",
    queDice: "Confirmar que la persona es quien dice ser.", queMide: "Aparece si la cédula no coincide o hay un posible homónimo.", paraQue: "No prestarle a otro.",
    aTenerEnCuenta: ["Cada institución usa su propio método."], fuentes: ["documento"], riesgo: { nivel: "alto", porque: "Verificar después permite una suplantación." },
    codigo: ["estandar/salida-base.ts#efecto?.requisito"], prueba: { masFlexible: pasar("verificacion_de_identidad") },
  },
  {
    ...Q, ...requisito("debida_diligencia_reforzada"), id: "req.debida_diligencia", seccion: "Sobre la persona", nombre: "Debida diligencia reforzada",
    queDice: "El procedimiento reforzado de la institución.", queMide: "Aparece con una persona expuesta políticamente.", paraQue: "Cumplir la norma de prevención de lavado de activos.",
    aTenerEnCuenta: ["La norma lo pide antes de iniciar la relación: no conviene pasarlo a después."], fuentes: ["documento"], riesgo: { nivel: "alto", porque: "Hacerlo tarde incumple una norma." },
    codigo: ["estandar/salida-base.ts#efecto?.requisito"], prueba: { masFlexible: pasar("debida_diligencia_reforzada") },
  },
  {
    ...Q, ...requisito("aclaracion_entre_fuentes"), id: "req.aclaracion", seccion: "Sobre la persona", nombre: "Aclarar una diferencia entre fuentes", estado: "sin_construir",
    queDice: "Explicar por qué dos fuentes dicen cosas distintas.", queMide: "Debería aparecer si la diferencia cambia la decisión.", paraQue: "No decidir con el dato equivocado.",
    aTenerEnCuenta: ["Hoy una diferencia sólo quita la Aprobación Directa."], fuentes: ["documento"], riesgo: { nivel: "bajo", porque: REFERENTE }, codigo: ["textos-de-la-salida.ts#aclaracion_entre_fuentes"], sinMedida: "Ninguna regla lo pide todavía.",
  },
  {
    ...Q, ...requisito("actualizacion_de_datos"), id: "req.datos", seccion: "Sobre la persona", nombre: "Actualizar los datos",
    queDice: "Confirmar dirección, teléfono y correo.", queMide: "Por ahora sólo lo puede pedir la IA.", paraQue: "Poder ubicar a la persona.",
    aTenerEnCuenta: ["Ninguna regla lo pide todavía."], fuentes: ["direcciones", "telefonos", "correo"], riesgo: { nivel: "bajo", porque: REFERENTE }, codigo: ["textos-de-la-salida.ts#actualizacion_de_datos"], sinMedida: "Ninguna regla lo pide: sólo la IA.",
  },
]);

// Qué requisitos de una solicitud ya se recibieron (162; negocio, 2026-12-26): los marca el analista, sin adjuntar el documento, y uno sin
// recibir se avisa pero no frena la decisión.
//
// Lo que hay que pedir lo dice el análisis (`resultado.analisis.requisitos`) y no cambia. Cada marca es un elemento de
// `solicitudes.requisitos_recibidos` y ninguna se borra: vale la última de cada requisito, así que desmarcar también queda registrado.
//
// Sin valores importados: lo usan la función evaluar-solicitud y la pantalla.

export interface RequisitoDeLaSolicitud {
  codigo: string;
  momento?: string;
  ingresoNecesario?: number | null;
}

export interface MarcaDeRequisito {
  codigo: string;
  recibido: boolean;
  marcadoPor: string | null;
  marcadoEl: string;
}

export type RequisitoConSuMarca<R extends RequisitoDeLaSolicitud = RequisitoDeLaSolicitud> = R & { recibido: boolean; marcadoPor: string | null; marcadoEl: string | null };

export function requisitosConSuMarca<R extends RequisitoDeLaSolicitud>(requisitos: R[] | null | undefined, marcas: MarcaDeRequisito[] | null | undefined): RequisitoConSuMarca<R>[] {
  const ultima = new Map((marcas ?? []).map((m) => [m.codigo, m]));
  return (requisitos ?? []).map((r) => {
    const m = ultima.get(r.codigo);
    const recibido = m?.recibido === true;
    return { ...r, recibido, marcadoPor: recibido ? m!.marcadoPor : null, marcadoEl: recibido ? m!.marcadoEl : null };
  });
}

/** Los que faltan antes de aprobar. Los de antes de desembolsar no cuentan: se piden con el crédito ya aprobado. */
export function faltanAntesDeAprobar<R extends RequisitoConSuMarca>(requisitos: R[]): R[] {
  return requisitos.filter((r) => !r.recibido && r.momento !== "antes_de_desembolsar");
}

/** `requisitos`: los que pidió el análisis de esa solicitud. Uno que no se pidió no se marca. */
export function validarMarcaDeRequisito(codigo: unknown, recibido: unknown, requisitos: RequisitoDeLaSolicitud[] | null | undefined, estadoDeLaSolicitud: string): string[] {
  if (estadoDeLaSolicitud !== "evaluada") return ["Los requisitos se marcan con la evaluación terminada."];
  const errores: string[] = [];
  if (typeof codigo !== "string" || !(requisitos ?? []).some((r) => r.codigo === codigo)) errores.push("Esta solicitud no pide ese requisito.");
  if (typeof recibido !== "boolean") errores.push("Falta decir si el requisito se recibió.");
  return errores;
}

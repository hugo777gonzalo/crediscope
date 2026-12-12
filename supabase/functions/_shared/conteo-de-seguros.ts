// Conteo de pólizas y siniestros de `pn_polizas` y `pn_siniestros` (estructura-v34).
//
// Las dos fuentes llegan AGRUPADAS: una fila por aseguradora y, adentro, lo que se cuenta.
//   pn_polizas:    aseguradora › polizas[]
//   pn_siniestros: aseguradora › siniestros[] (una por póliza) › siniestros[] (uno por siniestro)
// Hasta estructura-v33 `process.ts` contaba las filas de afuera, o sea aseguradoras: en el respaldo
// del 2026-10-03 una persona con 2 aseguradoras y 7 siniestros salía con «2 siniestros», y otra con
// 5 aseguradoras y 40 pólizas salía con «5 pólizas». Se tomó por plana una forma que nadie había visto
// con datos (la muestra de la que se partió venía vacía en 16 de 16), y el control no podía notarlo:
// el número era plausible. Estaba en el respaldo de septiembre y de octubre; sólo 8 personas de
// 2.567 traen pólizas y 1 trae siniestros, por eso pasó tanto tiempo sin que se viera.

type Registro = Record<string, unknown>;

const esRegistro = (v: unknown): v is Registro => typeof v === "object" && v !== null && !Array.isArray(v);
const lista = (v: unknown): Registro[] => (Array.isArray(v) ? v.filter(esRegistro) : []);

/**
 * Cuenta las hojas de una fuente agrupada. `camposAnidados` es el camino de campos de la
 * aseguradora hasta lo que se cuenta: ["polizas"] o ["siniestros", "siniestros"].
 *
 * Una fila que no trae el campo anidado se cuenta como un registro: si el proveedor un día manda la
 * fuente plana, el conteo sigue siendo el de filas y no se pierde. Una fila que trae el campo
 * anidado vacío no suma nada (una aseguradora sin pólizas no es una póliza).
 */
export function contarAnidados(filas: unknown, camposAnidados: string[]): number {
  const [campo, ...resto] = camposAnidados;
  return lista(filas).reduce((total, fila) => {
    if (campo === undefined) return total + 1;
    const hijos = fila[campo];
    if (!Array.isArray(hijos)) return total + 1;
    return total + contarAnidados(hijos, resto);
  }, 0);
}

export const contarPolizas = (filas: unknown): number => contarAnidados(filas, ["polizas"]);
export const contarSiniestros = (filas: unknown): number => contarAnidados(filas, ["siniestros", "siniestros"]);

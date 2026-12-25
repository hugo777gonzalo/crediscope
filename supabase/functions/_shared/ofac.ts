// ¿El registro de OFAC es de esta persona? El proveedor busca por parecido (le basta con los dos nombres y un apellido) y OFAC no
// informa la cédula, así que un registro en `ofacsOpr` no dice que sea ella.
//
// Medido el 2026-12-24 sobre el crudo del último perfil de 3.766 personas: 10 tenían registros (40) y todas salían Negar. En 9 el
// registro lleva un apellido distinto; en c-57faa96e coinciden el nombre completo y la fecha de nacimiento.
//
// La regla (negocio, 2026-12-24):
//   - es_la_persona: nombre completo y fecha de nacimiento iguales. Bloquea.
//   - por_verificar: nombre completo igual, sin una fecha igual que lo confirme. Pide verificar la identidad.
//   - otra_persona: algún apellido o nombre distinto. Se informa y no limita.
// Dos seguros, hacia el lado de no dejar pasar a un sancionado:
//   - con la misma fecha de nacimiento y un apellido distinto, se verifica: puede ser un nombre mal escrito;
//   - si falta uno de los dos nombres no hay qué comparar, y bloquea como hasta estructura-v37.

export type CoincidenciaConOfac = "es_la_persona" | "por_verificar" | "otra_persona" | "sin_comparar";

const PARTICULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y"]);

function palabras(nombre: unknown): string[] {
  return String(nombre ?? "").normalize("NFD").toUpperCase().replace(/[^A-Z\s-]/g, "").split(/[\s-]+/).filter((p) => p !== "" && !PARTICULAS.has(p));
}

// La misma palabra, o con una letra de diferencia (LEDESMA y LEDEZMA). Las muy cortas sólo iguales: ANA y ADA son dos nombres.
function mismaPalabra(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1);
}

// Cuántas palabras quedan sin pareja de cada lado. Primero las iguales, para que una parecida no le quite la pareja a la exacta.
function sinPareja(a: string[], b: string[]): [number, number] {
  let [restoA, restoB] = [a, b];
  for (const igual of [(x: string, y: string) => x === y, mismaPalabra]) {
    const quedanB = [...restoB];
    restoA = restoA.filter((x) => {
      const n = quedanB.findIndex((y) => igual(x, y));
      if (n >= 0) quedanB.splice(n, 1);
      return n < 0;
    });
    restoB = quedanB;
  }
  return [restoA.length, restoB.length];
}

const MESES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// Las fechas de nacimiento completas del texto de OFAC («DOB 08 JAN 1956»). Una con sólo el año no confirma a nadie.
function fechasDeNacimiento(observaciones: string): string[] {
  return [...observaciones.matchAll(/\bDOB\s+(\d{1,2})\s+([A-Z]{3})[A-Z]*\s+(\d{4})/g)].flatMap(([, dia, mes, anio]) => {
    const n = MESES.indexOf(mes) + 1;
    return n ? [`${anio}-${String(n).padStart(2, "0")}-${dia.padStart(2, "0")}`] : [];
  });
}

/** `persona` es la de la fuente de identidad: `fechaNacimiento` llega como 1985-03-05. */
export function coincidenciaConOfac(registro: Record<string, unknown>, persona: Record<string, unknown> | null | undefined): CoincidenciaConOfac {
  const deLaPersona = palabras(persona?.nombre);
  const delRegistro = palabras(registro.nombre);
  if (deLaPersona.length < 2 || delRegistro.length === 0) return "sin_comparar";

  const observaciones = String(registro.observaciones ?? "").toUpperCase();
  const [faltanDelRegistro, sobranEnElRegistro] = sinPareja(deLaPersona, delRegistro);
  // Que a uno le falte un segundo apellido no lo hace otra persona: tiene que haber una palabra distinta de cada lado. Y OFAC anota
  // los otros nombres con que se conoce a alguien (AKA) en las observaciones.
  const mismoNombre = faltanDelRegistro === 0 || sobranEnElRegistro === 0 || sinPareja(deLaPersona, palabras(observaciones))[0] === 0;
  const nacimiento = String(persona?.fechaNacimiento ?? "").slice(0, 10);
  const mismaFecha = nacimiento !== "" && fechasDeNacimiento(observaciones).includes(nacimiento);

  if (mismoNombre) return mismaFecha ? "es_la_persona" : "por_verificar";
  return mismaFecha ? "por_verificar" : "otra_persona";
}

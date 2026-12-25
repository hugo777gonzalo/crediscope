// La regla de OFAC en tres casos (negocio, 2026-12-24). Todo nombre y fecha es inventado: el repositorio es público.

import { assertEquals } from "jsr:@std/assert@1";
import { coincidenciaConOfac } from "./ofac.ts";

const PERSONA = { nombre: "LEDESMA FICTICIO JUAN INVENTADO", fechaNacimiento: "1980-03-05" };
const con = (nombre: string | null, observaciones: string | null = null, persona: Record<string, unknown> | null = PERSONA) => coincidenciaConOfac({ nombre, observaciones }, persona);

Deno.test("el nombre completo y la fecha de nacimiento iguales: es la persona", () => {
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", "DOB 05 MAR 1980 POB QUITO ECUADOR GENDER MALE"), "es_la_persona");
  // En otro orden, con una letra distinta, sin el segundo apellido y con la fecha entre varias.
  assertEquals(con("JUAN INVENTADO LEDEZMA FICTICIO", "DOB 01 JAN 1979 ALT. DOB 5 MAR 1980"), "es_la_persona");
  assertEquals(con("LEDESMA JUAN INVENTADO", "DOB 05 MAR 1980"), "es_la_persona");
  assertEquals(con("DE LA LEDESMA FICTICIO, JUAN INVENTADO", "DOB 05 MAR 1980"), "es_la_persona");
});

Deno.test("el nombre completo sin una fecha igual que lo confirme: hay que verificar", () => {
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO"), "por_verificar");
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", "DOB 08 JAN 1956"), "por_verificar");
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", "DOB 1980"), "por_verificar"); // sólo el año no confirma
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", "DOB 05 MAR 1980", { nombre: PERSONA.nombre }), "por_verificar"); // la persona sin fecha
  // OFAC la conoce con ese nombre, aunque el registro lleve otro.
  assertEquals(con("OTRO DISTINTO PEDRO", "DOB 1956 AKA LEDESMA FICTICIO JUAN INVENTADO"), "por_verificar");
});

Deno.test("un nombre o un apellido distinto: es otra persona, aunque coincida el resto", () => {
  assertEquals(con("LEDESMA CUALQUIERA JUAN INVENTADO"), "otra_persona");
  assertEquals(con("CUALQUIERA LEDESMA JUAN INVENTADO", "DOB 08 JAN 1956 AKA CUALQUIERA JUAN"), "otra_persona");
  // Dos palabras cortas parecidas son dos nombres; y una palabra no sirve de pareja dos veces.
  assertEquals(con("FICTICIO ADA", null, { nombre: "FICTICIO ANA" }), "otra_persona");
  assertEquals(con("PEREZ PEREZ JUAN", null, { nombre: "PEREZ FICTICIO JUAN" }), "otra_persona");
});

Deno.test("con la misma fecha de nacimiento y un apellido distinto se verifica: puede ser un nombre mal escrito", () => {
  assertEquals(con("LEDESMA CUALQUIERA JUAN INVENTADO", "DOB 05 MAR 1980"), "por_verificar");
});

Deno.test("sin uno de los dos nombres no hay qué comparar: no se descarta a nadie", () => {
  assertEquals(con(null), "sin_comparar");
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", null, null), "sin_comparar");
  assertEquals(con("LEDESMA FICTICIO JUAN INVENTADO", null, { nombre: "LEDESMA" }), "sin_comparar");
});

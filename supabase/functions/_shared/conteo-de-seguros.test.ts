// estructura-v34 (2026-12-12): numeroSiniestros y numeroPolizas cuentan pólizas y siniestros,
// no aseguradoras. Datos inventados: el repositorio es público.
//
// deno test --allow-env supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";
import { contarPolizas, contarSiniestros } from "./conteo-de-seguros.ts";
import { buildStandardProfile, PROCESS_VERSION } from "./process.ts";
import type { RespuestaProveedorInfo1 } from "./types.ts";

const siniestro = (n: number) => ({ nroSiniestro: `ZZ${n}`, estadoActual: "PAGADO", valor: "100" });
const poliza = (siniestros: unknown[]) => ({ poliza: "ZZPOL", endoso: "0", siniestros });
const aseguradora = (polizas: unknown[]) => ({ aseguradora: "ZZASEGURADORA", siniestros: polizas });

Deno.test("la versión de la estructura es la v34 o posterior", () => {
  assertEquals(Number(PROCESS_VERSION.replace("estructura-v", "")) >= 34, true, PROCESS_VERSION);
});

Deno.test("siniestros: se cuentan los de adentro, no las aseguradoras ni las pólizas", () => {
  // 2 aseguradoras, 2 pólizas, 7 siniestros: el caso del respaldo del 2026-10-03.
  const filas = [
    aseguradora([poliza([siniestro(1), siniestro(2), siniestro(3), siniestro(4)])]),
    aseguradora([poliza([siniestro(5), siniestro(6), siniestro(7)])]),
  ];
  assertEquals(contarSiniestros(filas), 7);
});

Deno.test("siniestros: varias pólizas en una aseguradora suman", () => {
  assertEquals(contarSiniestros([aseguradora([poliza([siniestro(1)]), poliza([siniestro(2), siniestro(3)])])]), 3);
});

Deno.test("siniestros: una póliza sin siniestros no suma, y una póliza sin el campo cuenta como uno", () => {
  assertEquals(contarSiniestros([aseguradora([poliza([])])]), 0);
  assertEquals(contarSiniestros([aseguradora([{ poliza: "ZZPOL" }])]), 1);
});

Deno.test("pólizas: se cuentan las de adentro (5 aseguradoras con 40 pólizas dan 40)", () => {
  const filas = Array.from({ length: 5 }, () => ({
    aseguradora: "ZZASEGURADORA",
    polizas: Array.from({ length: 8 }, () => ({ poliza: "ZZPOL" })),
  }));
  assertEquals(contarPolizas(filas), 40);
});

Deno.test("si la fuente llegara plana, se cuentan las filas; vacío o basura dan 0", () => {
  assertEquals(contarPolizas([{ poliza: "A" }, { poliza: "B" }]), 2);
  assertEquals(contarPolizas([]), 0);
  assertEquals(contarSiniestros(undefined), 0);
  assertEquals(contarSiniestros([null, "x", 3]), 0);
});

Deno.test("el perfil trae los conteos de adentro", () => {
  const { profile } = buildStandardProfile(
    {
      general: { status: "ok", data: { personaNatural: { nombre: "ZZPRUEBA ZZINVENTADA ANA" } } },
      siniestros: {
        status: "ok",
        data: { siniestros: [aseguradora([poliza([siniestro(1), siniestro(2)])]), aseguradora([poliza([siniestro(3)])])] },
      },
      polizas: {
        status: "ok",
        data: { polizas: [{ aseguradora: "ZZASEGURADORA", polizas: [{ poliza: "A" }, { poliza: "B" }, { poliza: "C" }] }] },
      },
    } as unknown as RespuestaProveedorInfo1,
    "0000000000",
  );
  assertEquals(profile.transitoVehicular.numeroSiniestros, 3);
  assertEquals(profile.transitoVehicular.numeroPolizas, 3);
});

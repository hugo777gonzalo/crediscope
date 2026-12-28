// Los valores que cambian cada enero. Un año sin cargar no falla: mide con el salario básico viejo y calla el indicio de la renta.
import { assertEquals } from "jsr:@std/assert@1";
import { esIngresoMinimoSbu, sbuDelAnio } from "./fuentes-ingreso.ts";

Deno.test("2027 se mide con su salario básico, y 2026 con el suyo", () => {
  assertEquals([sbuDelAnio(2026), sbuDelAnio(2027)], [482, 500]);
  // $520 en 2027 está a menos de 5% del mínimo; en 2026 era más que el mínimo.
  assertEquals([esIngresoMinimoSbu(520, "2027-01"), esIngresoMinimoSbu(520, "2026-12")], [true, false]);
  assertEquals([esIngresoMinimoSbu(460, "2027-01"), esIngresoMinimoSbu(460, "2026-12")], [false, true]);
});

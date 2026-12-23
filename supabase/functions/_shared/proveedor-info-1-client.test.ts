// El cliente de Proveedor_Info_1 con el plazo por fuente y el token compartido
// (auditoría externa del 2026-10-09, E5), contra un fetch falso: sin red y
// sin datos de nadie.
//
// deno test --allow-env supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";

// Con la barra final, como se entregó la dirección nueva (2026-12-08).
Deno.env.set("PROVEEDOR_INFO_1_BASE_URL", "https://proveedor-info-1.prueba/");
Deno.env.set("PROVEEDOR_INFO_1_ESPACIO", "espacio-de-prueba");
Deno.env.set("PROVEEDOR_INFO_1_USERNAME", "usuario");
Deno.env.set("PROVEEDOR_INFO_1_PASSWORD", "clave");

// Cada prueba importa su propia copia del módulo: el token se guarda en
// memoria del módulo y una prueba no puede heredar el de otra.
let copia = 0;
const cliente = () => import(`./proveedor-info-1-client.ts?copia=${++copia}`);

type Fetch = typeof globalThis.fetch;
const fetchOriginal = globalThis.fetch;

// Un Proveedor_Info_1 falso: cuenta los pedidos de token y deja colgada la fuente
// que se le diga hasta que el plazo la corte.
function proveedorInfo1Falso({ colgada = "", tokenFalla = false } = {}) {
  const cuenta = { tokens: 0, fuentes: 0, urls: [] as string[] };
  const falso: Fetch = (entrada, init) => {
    const url = String(entrada);
    cuenta.urls.push(url);
    if (url.includes("/openid-connect/token")) {
      cuenta.tokens++;
      if (tokenFalla) return Promise.resolve(new Response("no", { status: 401 }));
      return new Promise((r) =>
        setTimeout(() => r(Response.json({ access_token: "t", expires_in: 900 })), 10)
      );
    }
    cuenta.fuentes++;
    if (colgada && url.includes(colgada)) {
      return new Promise((_, rechazar) => {
        const senal = init?.signal;
        senal?.addEventListener("abort", () => rechazar(senal.reason));
      });
    }
    return Promise.resolve(Response.json({ estado: { codigo: "OK" }, datos: [1] }));
  };
  globalThis.fetch = falso;
  return cuenta;
}

const opciones = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  name: "una consulta pide un solo token, no uno por fuente",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso();
    try {
      const { consultarTodasLasFuentes, RUTAS_POR_FUENTE } = await cliente();
      await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(cuenta.tokens, 1);
      assertEquals(cuenta.fuentes, Object.keys(RUTAS_POR_FUENTE).length);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "el login y todas las fuentes van al espacio del secreto, sin doble barra",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso();
    try {
      const { consultarTodasLasFuentes } = await cliente();
      await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(cuenta.urls[0], "https://proveedor-info-1.prueba/auth/realms/espacio-de-prueba/protocol/openid-connect/token");
      // La de la pensión del proveedor viene de su propio secreto (aquí sin fijar).
      const fuentes = cuenta.urls.slice(1);
      assertEquals(fuentes.filter((u) => !u.includes("/espacio-de-prueba/")), []);
      assertEquals(fuentes.filter((u) => u.replace("https://", "").includes("//")), []);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "sin el espacio no se pide nada y el motivo lo nombra",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso();
    Deno.env.delete("PROVEEDOR_INFO_1_ESPACIO");
    try {
      const { consultarTodasLasFuentes, probarFuenteDeDatos } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1");
      const vida = await probarFuenteDeDatos();
      assertEquals(cuenta.urls, []);
      assertEquals(raw.general.errorMessage, "Proveedor_Info_1 no configurado (faltan PROVEEDOR_INFO_1_ESPACIO)");
      assertEquals(vida.ok, false);
    } finally {
      Deno.env.set("PROVEEDOR_INFO_1_ESPACIO", "espacio-de-prueba");
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "dos consultas simultáneas comparten el pedido de token",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso();
    try {
      const { consultarTodasLasFuentes } = await cliente();
      await Promise.all([consultarTodasLasFuentes("sin-cedula-1"), consultarTodasLasFuentes("sin-cedula-2")]);
      assertEquals(cuenta.tokens, 1);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "una fuente colgada se corta en el plazo y las demás contestan",
  ...opciones,
  async fn() {
    proveedorInfo1Falso({ colgada: "pn_inf_basica" });
    try {
      const { consultarTodasLasFuentes, duracionesPorFuente, fuentesQueAgotaronElPlazo, RUTAS_POR_FUENTE } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1", undefined, new Set(), 50);
      assertEquals(raw.general.status, "error");
      assertEquals(raw.general.tiempoAgotado, true);
      assertEquals(fuentesQueAgotaronElPlazo(raw), ["general"]);
      assertEquals(raw.direcciones.status, "ok");
      assertEquals(Object.keys(duracionesPorFuente(raw)).length, Object.keys(RUTAS_POR_FUENTE).length);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "las fuentes apagadas no se piden ni tienen duración",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso();
    try {
      const { consultarTodasLasFuentes, duracionesPorFuente, RUTAS_POR_FUENTE } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1", undefined, new Set(["hijos"]));
      assertEquals(raw.hijos.status, "deshabilitado");
      assertEquals(cuenta.fuentes, Object.keys(RUTAS_POR_FUENTE).length - 1);
      assertEquals("hijos" in duracionesPorFuente(raw), false);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "sin token, todas las fuentes quedan en error con el motivo y no se pide ninguna",
  ...opciones,
  async fn() {
    const cuenta = proveedorInfo1Falso({ tokenFalla: true });
    try {
      const { consultarTodasLasFuentes } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(cuenta.fuentes, 0);
      assertEquals(raw.general.status, "error");
      assertEquals(raw.general.errorMessage, "No se pudo autenticar con Proveedor_Info_1 (HTTP 401)");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

// Las respuestas con HTTP 200 y un estado que no es OK: el extractor caído es una falla, no un «no hay».
function proveedorInfo1ConEstados(estados: Record<string, { codigo: string; mensaje: string }>) {
  globalThis.fetch = (entrada) => {
    const url = String(entrada);
    if (url.includes("/openid-connect/token")) return Promise.resolve(Response.json({ access_token: "t", expires_in: 900 }));
    const recurso = Object.keys(estados).find((r) => url.includes(`/${r}/`));
    return Promise.resolve(Response.json(recurso ? { estado: estados[recurso], data: null } : { estado: { codigo: "OK" }, datos: [1] }));
  };
}

Deno.test({
  name: "un extractor caído (E005 o «error en la extracción») es un error, no un «no hay»",
  ...opciones,
  async fn() {
    proveedorInfo1ConEstados({
      pn_sri_impuestos_renta: { codigo: "E005", mensaje: "ERROR EN EL SERVIDOR DE LA FUENTE" },
      pn_impedimento_cargos_publicos: { codigo: "E005", mensaje: "Respuesta vacía del extractor de impedimento de cargos públicos" },
      pn_sercop: { codigo: "ERROR", mensaje: "ERROR EN LA EXTRACCION DE DATOS" },
    });
    try {
      const { consultarTodasLasFuentes } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(raw.sriImpuestoRenta.status, "error");
      assertEquals(raw.sriImpuestoRenta.errorMessage, "E005: ERROR EN EL SERVIDOR DE LA FUENTE");
      assertEquals(raw.impedimentoCargosPublicos.status, "error");
      assertEquals(raw.sercop.status, "error");
      assertEquals(raw.sercop.errorMessage, "ERROR EN LA EXTRACCION DE DATOS");
      assertEquals(raw.direcciones.status, "ok");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "los demás códigos siguen como faltante, ahora con su código y mensaje guardados",
  ...opciones,
  async fn() {
    proveedorInfo1ConEstados({
      pn_sri_impuestos_renta: { codigo: "E014", mensaje: "ERROR EN LA VALIDACION DE LA CEDULA" },
      pn_antecedentes_penales: { codigo: "ERROR", mensaje: "Consulta sin valor" },
      pn_inf_basica: { codigo: "ERROR", mensaje: "La persona no existe" },
    });
    try {
      const { consultarTodasLasFuentes, personaNoExiste } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(raw.sriImpuestoRenta.status, "faltante");
      assertEquals(raw.sriImpuestoRenta.errorMessage, "E014: ERROR EN LA VALIDACION DE LA CEDULA");
      assertEquals(raw.antecedentesPenales.status, "faltante");
      assertEquals(raw.antecedentesPenales.errorMessage, "Consulta sin valor");
      assertEquals(personaNoExiste(raw.general), "La persona no existe");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

Deno.test({
  name: "con la base interna en 500 la consulta arma los aportes con el mecanizado",
  ...opciones,
  async fn() {
    globalThis.fetch = (entrada) => {
      const url = String(entrada);
      if (url.includes("/openid-connect/token")) return Promise.resolve(Response.json({ access_token: "t", expires_in: 900 }));
      if (url.includes("/nova_bases_internas/")) return Promise.resolve(new Response("<html>Internal Server Error</html>", { status: 500 }));
      if (url.includes("/pn_trabajo_historicos/mecanizado/")) {
        return Promise.resolve(Response.json({
          estado: { codigo: "OK" },
          mecanizadoEmpleados: [{ baseDate: "2026-8", rucEmpresa: "1790000000001", nombreEmpresa: "EMPRESA FICTICIA", tipoEmpresa: "2-EMPRESA PRIVADA", personaIngreso: { valor: 500 } }],
        }));
      }
      return Promise.resolve(Response.json({ estado: { codigo: "OK" }, datos: [1] }));
    };
    try {
      const { consultarTodasLasFuentes } = await cliente();
      const raw = await consultarTodasLasFuentes("sin-cedula-1");
      assertEquals(raw.basesInternas.status, "ok");
      assertEquals(raw.basesInternas.origen, "trabajoHistoricosMecanizado");
      assertEquals(raw.basesInternas.data.tiess.length, 1);
      assertEquals(raw.basesInternas.errorMessage, "Proveedor_Info_1 respondió HTTP 500");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  },
});

import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Landmark, Sparkles } from "lucide-react";
import { getLatestProfile, getUltimaConsultaEquifax } from "../lib/api.js";
import { getEstandarVigente, getEstimacionDelPerfil, getNivelDeRiesgo } from "../lib/capacidad.js";
import { useBuro } from "../lib/useBuro.js";
import { setUltimaCedula } from "../lib/ultimaCedula.js";
import { aNumero, useCondicionesDelCredito } from "../lib/credito.js";
import { entero, moneda, plural } from "../lib/formatos.js";
import { formatearFecha } from "../lib/fechas.js";
import PestanasCliente from "../components/PestanasCliente.jsx";
import ClienteHeader from "../components/ClienteHeader.jsx";
import CondicionesDelCredito from "../components/credito/CondicionesDelCredito.jsx";
import VeredictoDeCapacidad from "../components/credito/VeredictoDeCapacidad.jsx";
import ResumenFijo from "../components/credito/ResumenFijo.jsx";
import IngresoDeclarado from "../components/credito/IngresoDeclarado.jsx";
import EscaleraDelIngreso, { AvisosDeLaCapacidad, DiferenciasDelIngreso } from "../components/credito/EscaleraDelIngreso.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { PRODUCTO_CONSUMO, simularCredito } from "../../supabase/functions/_shared/simulador-credito.ts";
import { datosDeCapacidad } from "../../supabase/functions/_shared/capacidad-de-pago.ts";
import { capacidadVigente } from "../../supabase/functions/_shared/capacidad-vigente.ts";
import { parametrosSegunElRiesgo } from "../../supabase/functions/_shared/estandar/lectura-de-la-escalera.ts";
import { NOMBRE_DEL_PELDANO, peldanoDelMontoMaximo } from "../../supabase/functions/_shared/textos-de-la-capacidad.ts";

// Capacidad de pago de una persona (docs/plan-demo-ifi.md, paso 3): si la
// cuota del crédito que pide entra en su ingreso, sumada a lo que ya paga.
//
// Los números salen de las mismas funciones que usa el servicio
// `capacidad-de-pago` (datosDeCapacidad, capacidadVigente, simularCredito):
// la pantalla lee el perfil, la consulta de Equifax, el estándar y la
// estimación guardada con la sesión del analista, le pide al servicio el nivel de
// riesgo (define la carga máxima) y calcula acá, sin esperar
// a la red en cada tecla.
//
// No consulta a ninguna fuente: si la persona no se consultó, lo dice.

export default function CapacidadDePago() {
  const { cedula } = useParams();
  const { buro } = useBuro();
  const { valores, cambiar, pedido } = useCondicionesDelCredito();
  const [carga, setCarga] = useState({ cargando: true, error: null, fila: null, equifax: null, estandar: null, estimacion: null, riesgo: null });
  const [declarado, setDeclarado] = useState("");

  useEffect(() => {
    setUltimaCedula(cedula);
  }, [cedula]);

  useEffect(() => {
    if (buro === undefined) return undefined;
    let vigente = true;
    setCarga((c) => ({ ...c, cargando: true, error: null }));
    Promise.all([getLatestProfile(cedula), buro === "equifax" ? getUltimaConsultaEquifax(cedula) : Promise.resolve(null), getEstandarVigente()])
      .then(async ([fila, equifax, estandar]) => {
        const [estimacion, riesgo] = fila ? await Promise.all([getEstimacionDelPerfil(fila.id), getNivelDeRiesgo(cedula)]) : [null, null];
        // Una consulta del ambiente de prueba contesta por otra persona.
        const equifaxValida = equifax?.ambiente === "produccion" && equifax?.estructura ? equifax : null;
        if (vigente) setCarga({ cargando: false, error: null, fila, equifax: equifaxValida, estandar, estimacion, riesgo });
      })
      .catch((error) => vigente && setCarga({ cargando: false, error, fila: null, equifax: null, estandar: null, estimacion: null, riesgo: null }));
    return () => {
      vigente = false;
    };
  }, [cedula, buro]);

  const perfil = carga.fila?.standard_profile ?? null;
  const estructura = carga.equifax?.estructura ?? null;
  const datos = useMemo(
    () => (perfil ? datosDeCapacidad(perfil, estructura, new Date(), carga.fila.estado_por_fuente ?? null) : null),
    [perfil, estructura, carga.fila],
  );
  const nivelDeRiesgo = carga.riesgo?.nivel ?? null;
  const simulacion = useMemo(() => simularCredito(pedido), [pedido]);
  const resultado = useMemo(() => {
    if (!datos || !carga.estandar || !simulacion.ok) return null;
    const monto = aNumero(declarado);
    return capacidadVigente({
      perfil, datos, estructuraEquifax: estructura, estimacion: carga.estimacion, condiciones: pedido,
      ingresoDeclarado: Number.isFinite(monto) && monto > 0 ? monto : null, estandar: carga.estandar.estandar,
      parametros: parametrosSegunElRiesgo(carga.estandar.estandar, nivelDeRiesgo),
    });
  }, [perfil, datos, estructura, carga.estimacion, carga.estandar, nivelDeRiesgo, pedido, simulacion, declarado]);
  const capacidad = resultado?.capacidad ?? null;
  // El monto máximo puede salir de otro peldaño que las cifras: su cuota se calcula con el mismo simulador.
  const montoMaximo = resultado?.montoMaximo ?? null;
  const peldanoDelMonto = peldanoDelMontoMaximo(resultado?.ingreso);
  const cuotaDelMontoMaximo = useMemo(() => {
    const r = montoMaximo ? simularCredito({ ...pedido, monto: montoMaximo }) : null;
    return r?.ok ? r.simulacion.cuotaPrimerMes : null;
  }, [montoMaximo, pedido]);
  const hayEspacio =
    capacidad?.cuotaMaximaAdmisible > 0 || Boolean(resultado?.ingreso.escalera.some((c) => !c.hipotetico && c.veredicto !== "no_sostiene" && c.cuotaMaximaAdmisible > 0));
  const plazoMinimo = capacidad?.veredicto === "no_alcanza" ? (resultado.ingreso.oferta?.plazoMinimoMeses ?? null) : null;

  return (
    <div>
      <p>
        <Link to="/" className="crediscope-muted" style={{ textDecoration: "none" }}>
          Buscar otra persona
        </Link>
      </p>
      <PestanasCliente cedula={cedula} activa="capacidad" />

      {carga.cargando ? <Cargando /> : null}
      {carga.error ? <AvisoDeError error={carga.error} /> : null}

      {!carga.cargando && !carga.error && !carga.fila ? (
        <Aviso tipo="informacion" titulo="Esta persona todavía no se consultó">
          <p style={{ margin: 0 }}>
            La capacidad de pago se mide con las evidencias de ingreso y las deudas de la persona. <Link to={`/perfil/${cedula}`}>Consultala desde el Perfil de la Persona</Link> y volvé acá.
          </p>
        </Aviso>
      ) : null}

      {datos ? (
        <>
          <ClienteHeader nombreCompleto={perfil?.identidad?.nombreCompleto} cedula={cedula} />

          {carga.riesgo?.fallo ? (
            <Aviso tipo="advertencia" titulo="No se pudo leer el nivel de riesgo">
              <p style={{ margin: 0 }}>
                La cuenta usa la carga máxima general de la institución, sin ajustarla al riesgo de la persona. Volvé a cargar la página para intentarlo de nuevo.
              </p>
            </Aviso>
          ) : null}

          <div className="crediscope-credito-grid">
            <div className="crediscope-credito-columna">
              <CondicionesDelCredito valores={valores} cambiar={cambiar} />
              <IngresoDeclarado valor={declarado} alCambiar={setDeclarado} />
            </div>

            <div className="crediscope-credito-columna">
              {capacidad ? (
                <>
                  <VeredictoDeCapacidad capacidad={capacidad} ingreso={resultado.ingreso} nivelDeRiesgo={nivelDeRiesgo} />
                  {capacidad.veredicto !== "sin_ingreso" ? (
                    <div className="crediscope-card crediscope-capacidad-maximo">
                      <Sparkles size={20} aria-hidden="true" className="crediscope-capacidad-maximo-icono" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className="crediscope-capacidad-maximo-etiqueta">Hasta cuánto le alcanza</p>
                        {montoMaximo ? (
                          <>
                            <p className="crediscope-capacidad-maximo-cifra">{moneda(Math.floor(montoMaximo))}</p>
                            <p className="crediscope-credito-ayuda" style={{ margin: 0 }}>
                              A {plural(pedido.plazoMeses, "mes", "meses")} y la misma tasa{cuotaDelMontoMaximo ? `, con una cuota de ${moneda(cuotaDelMontoMaximo, 2)}` : ""}.
                            </p>
                            {peldanoDelMonto ? (
                              <p className="crediscope-credito-ayuda" style={{ margin: "4px 0 0" }}>
                                Sale de: {NOMBRE_DEL_PELDANO[peldanoDelMonto] ?? peldanoDelMonto}
                              </p>
                            ) : null}
                          </>
                        ) : hayEspacio ? (
                          <p style={{ margin: "4px 0 0" }}>Lo que le queda por mes no alcanza para el monto mínimo de {moneda(PRODUCTO_CONSUMO.limites.montoMinimo)}.</p>
                        ) : (
                          <p style={{ margin: "4px 0 0" }}>Con lo que ya paga por mes, no le queda espacio para otra cuota.</p>
                        )}
                        {plazoMinimo && plazoMinimo > pedido.plazoMeses ? (
                          <p className="crediscope-credito-ayuda" style={{ margin: "4px 0 0" }}>El monto pedido entra desde {plural(plazoMinimo, "mes", "meses")}.</p>
                        ) : null}
                      </div>
                      {montoMaximo ? (
                        <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => cambiar.setMonto(entero(Math.floor(montoMaximo)))}>
                          Usar este monto
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : (
                <Aviso tipo="advertencia" titulo="Revisá las condiciones del crédito">
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                    {(simulacion.errores ?? []).map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </Aviso>
              )}
            </div>
            {capacidad ? <ResumenFijo cuota={capacidad.cuotaNueva} veredicto={capacidad.veredicto} /> : null}
          </div>

          {resultado ? (
            <>
              <DiferenciasDelIngreso ingreso={resultado.ingreso} />
              <AvisosDeLaCapacidad capacidad={capacidad} />
            </>
          ) : null}

          <div className="crediscope-capacidad-detalle">
            {resultado ? (
              <EscaleraDelIngreso ingreso={resultado.ingreso} datos={datos} estandar={carga.estandar} aportePersonalIess={capacidad.parametros.aportePersonalIess} />
            ) : null}

            <section className="crediscope-card">
              <h3 className="crediscope-capacidad-subtitulo">
                <Landmark size={17} aria-hidden="true" />
                Lo que ya paga por mes
              </h3>
              {datos.obligaciones.length === 0 ? (
                <p className="crediscope-muted" style={{ margin: 0 }}>
                  No se conoce ninguna cuota.
                </p>
              ) : (
                <div className="crediscope-capacidad-lista">
                  {datos.obligaciones.map((x, i) => (
                    <div key={i} className="crediscope-capacidad-fila">
                      <span>
                        {x.concepto} <span className="crediscope-tag crediscope-tag-neutral">{x.origen}</span>
                      </span>
                      <span>{moneda(x.montoMensual, 2)}</span>
                    </div>
                  ))}
                  {/* Con una sola deuda, el total repetía su fila (2026-10-18). */}
                  {capacidad && datos.obligaciones.length > 1 ? (
                    <div className="crediscope-capacidad-fila crediscope-capacidad-fila-total">
                      <span>Total por mes</span>
                      <span>{moneda(capacidad.obligacionesActuales, 2)}</span>
                    </div>
                  ) : null}
                </div>
              )}

              {datos.deudasSinCuota.length > 0 ? (
                <>
                  <p className="crediscope-capacidad-sin-cuota-titulo">Deudas sin cuota informada</p>
                  <div className="crediscope-capacidad-lista">
                    {datos.deudasSinCuota.map((x, i) => (
                      <div key={i} className="crediscope-capacidad-fila crediscope-capacidad-fila-tenue">
                        <span>
                          {x.concepto} <span className="crediscope-tag crediscope-tag-neutral">{x.origen}</span>
                        </span>
                        <span>
                          {x.saldo === null ? "Sin monto" : `Debe ${moneda(x.saldo, 2)}`}
                          {x.cuotaEstimada ? ` · cuota estimada ${moneda(x.cuotaEstimada, 2)}` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              <p className="crediscope-capacidad-origen">
                {datos.fuenteDeLasCuotas === "equifax" ? (
                  <>Cuotas del buró Equifax, consulta del {formatearFecha(carga.equifax.created_at)}. Lo que figura como codeudor o garante no se cuenta.</>
                ) : buro === "equifax" ? (
                  <>
                    Sin consulta de Equifax: de los bancos se conoce el saldo, no la cuota. <Link to={`/equifax/${cedula}`}>Ver la pestaña Equifax</Link>.
                  </>
                ) : (
                  <>Cuotas de cooperativas según Proveedor_Info_1; los bancos no informan la cuota.</>
                )}
              </p>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

import { Link } from "react-router-dom";
import { ETIQUETA_SEGMENTO, ETIQUETA_EVIDENCIA } from "../lib/fuentesIngresoConsolidado.js";
import { FUENTES_INGRESO_VERSION } from "../../supabase/functions/_shared/fuentes-ingreso.ts";
import Aviso from "../components/ui/Aviso.jsx";
import InfoTooltip from "../components/InfoTooltip.jsx";

// Las reglas de clasificación, escritas para que las lea el área de
// Riesgos y no un programador.
//
// Está duplicado a mano respecto de fuentes-ingreso.ts, y es a
// propósito: si esta pantalla leyera las reglas del código, mostraría lo
// que el código hace pero no POR QUÉ. El área necesita el porqué para
// poder discutirlas. La contraparte es que al cambiar una regla hay que
// actualizar las dos.
//
// Esa contraparte falló: el 2026-09-24 esta página documentaba fuentes-v1
// mientras el código iba por la v3, y faltaban tres reglas enteras. Por
// eso ahora compara su versión con la del código y lo dice en pantalla si
// no coinciden, en vez de depender de que alguien se acuerde.

const VERSION_DOCUMENTADA = "fuentes-v13";

const CODIGOS = [
  ["Sector público", "9, 10, 12, 14, 16", "Función ejecutiva, legislativa y judicial; régimen seccional; entidades autónomas; educación superior; notarías y registradores"],
  ["Misión diplomática", "29", "Embajadas, misiones diplomáticas y consulares"],
  ["Dependiente privado", "1, 2, 6, 13, 26, 27, 28", "Empresas privadas, instituciones financieras, construcción, cooperativas"],
  ["Empleo doméstico", "25", "Empleador doméstico"],
  ["Cuenta propia", "3, 8, 24, 30, 31, 32, 34", "Empresa unipersonal, artesanal, sindicatos y cooperativas de transporte, autónomos, microempresa, afiliación voluntaria, RISE"],
  ["Agrícola", "4, 7, 17", "Seguro general agrícola, labores de campo y organizaciones campesinas"],
  ["Trabajo del hogar", "35", "Trabajo no remunerado del hogar"],
];

const SBU = [
  [2019, 394], [2020, 400], [2021, 400], [2022, 425],
  [2023, 450], [2024, 460], [2025, 470], [2026, 482], [2027, 500],
];

function Paso({ titulo, children }) {
  return (
    <div className="crediscope-card">
      <h3>{titulo}</h3>
      {children}
    </div>
  );
}

export default function FuentesReglas() {
  const desactualizada = VERSION_DOCUMENTADA !== FUENTES_INGRESO_VERSION;

  return (
    <div>
      <p>
        <Link to="/fuentes" className="crediscope-muted" style={{ textDecoration: "none" }}>
          Volver al panorama
        </Link>
      </p>

      <div style={{ marginBottom: 20 }}>
        <h2 style={{ marginBottom: 4 }}>Reglas de clasificación</h2>
        <p className="crediscope-muted" style={{ margin: 0 }}>
          Versión <strong>{VERSION_DOCUMENTADA}</strong>
          <InfoTooltip etiqueta="Qué hace la versión">
            Cada Perfil de la Persona guarda con qué versión se clasificó, así un cambio de reglas no reescribe el pasado.
          </InfoTooltip>
        </p>
      </div>

      {desactualizada ? (
        <Aviso tipo="advertencia">
          <p>
            Esta página documenta <strong>{VERSION_DOCUMENTADA}</strong>, pero el código clasifica con{" "}
            <strong>{FUENTES_INGRESO_VERSION}</strong>. Alguna regla cambió y todavía no está escrita acá.
          </p>
        </Aviso>
      ) : null}

      <Paso titulo="El principio: lo que se ve es lo reportado al IESS, no lo que la persona gana">
        <p>
          Ninguna fuente pública dice cuánto gana una persona en Ecuador. El empleador que reporta $500 sobre un sueldo de $900
          para pagar menos aportes no deja rastro. Y con 3,8 millones de empleos formales sobre 9 millones de población
          económicamente activa, la mayor parte de la actividad no queda declarada.
        </p>
        <p>
          Mucha gente gana el <strong>Salario Básico Unificado (SBU)</strong>, que sube cada año entre 8 y 25 dólares. Y hay
          personas que aportan al IESS aunque no tengan un trabajo fijo: los afiliados voluntarios y los unipersonales, que
          por lo general también aportan sobre el SBU. Cuando lo reportado es el SBU del año, o un valor muy cercano (±5%), la
          pantalla lo dice así: <strong>Ingreso Mínimo SBU</strong>.
        </p>
        <p>
          Por eso el módulo nunca afirma <em>&ldquo;ingreso: $500&rdquo;</em> sino{" "}
          <strong>&ldquo;reportado al IESS: $500&rdquo;</strong>. Estimar el ingreso real es un modelo aparte, que necesita
          decenas de miles de casos y validación propia.
        </p>
        <p style={{ marginBottom: 0 }}>
          Y tampoco se afirma lo contrario sin fundamento: decir de cada persona que &ldquo;el ingreso real puede ser
          mayor&rdquo; es especular. Un dependiente que gana el SBU gana el SBU. Un ingreso mayor se señala sólo con un{" "}
          <strong>indicio</strong> que lo sostenga (ver más abajo).
        </p>
      </Paso>

      <Paso titulo="Paso 0: si la fuente no respondió, no se juzga">
        <p style={{ marginBottom: 0 }}>
          Si la fuente que trae los aportes al IESS no contestó, la persona queda como <strong>sin datos</strong>, no como
          informal. &ldquo;No aporta&rdquo; y &ldquo;no sé si aporta&rdquo; son cosas distintas: el 15 de septiembre una caída de
          una hora mandó a 373 personas a &ldquo;informal&rdquo; por no distinguirlas.
        </p>
      </Paso>

      <Paso titulo="Paso 1: la vigencia se mide contra el corte, no contra hoy">
        <p>
          El registro del IESS se actualiza cada dos o tres meses. Medido sobre 389 personas reales, 243 terminan en el mismo
          mes: esa es la fecha de corte, no la fecha en que dejaron de trabajar. Si midiéramos la vigencia contra hoy, un retraso
          de la fuente marcaría a 243 personas como desempleadas de golpe.
        </p>
        <p>
          El reverso también informa: quien <strong>no</strong> aparece en el último corte pero sí en el anterior se desvinculó
          hace poco, y eso es una señal de riesgo distinta a llevar dos años sin aportar.
        </p>
        <p style={{ marginBottom: 0 }}>
          Proveedor_Info_1 actualiza el IESS más o menos cada dos meses. El corte vigente es el mes más reciente en el que aparecen al
          menos <strong>20 personas</strong> consultadas en los últimos 90 días. Dos o tres aportes adelantados no lo mueven:
          el 23 de septiembre dos aportes de agosto lo habían pasado a Ago 2026 cuando el corte de Proveedor_Info_1 era Jul 2026, y todo
          dependiente con su último aporte en julio habría quedado &ldquo;fuera del corte&rdquo;. Quien trae un mes más
          reciente que el vigente se clasifica con el suyo.
        </p>
      </Paso>

      <Paso titulo="Paso 2: de qué naturaleza es cada aporte">
        <p className="crediscope-muted" style={{ marginTop: 0 }}>
          Se lee el <strong>código</strong> del tipo de empleador, nunca la etiqueta: vienen truncadas a distinto largo y con la
          codificación rota. Un código que no está en esta tabla deja a la persona como{" "}
          <strong>{ETIQUETA_SEGMENTO.no_clasificado.toLowerCase()}</strong>, por confirmar, para que la revise alguien: meterla en
          otro segmento la escondería.
        </p>
        <table className="crediscope-table">
          <thead>
            <tr>
              <th>Naturaleza</th>
              <th>Códigos</th>
              <th>Qué incluye</th>
            </tr>
          </thead>
          <tbody>
            {CODIGOS.map(([nat, cods, desc]) => (
              <tr key={nat}>
                <td style={{ fontWeight: 600 }}>{nat}</td>
                <td style={{ fontFamily: "monospace" }}>{cods}</td>
                <td style={{ fontSize: 13 }}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Paso>

      <Paso titulo="Paso 2b: si el patrono es la propia persona, es cuenta propia (desde la v8)">
        <p>
          El RUC de una persona natural es su cédula seguida de 001 (002, 003 si abrió más de uno), y el IESS trae el RUC del
          patrono en cada aporte. Si el patrono es la propia persona, se afilió a sí misma como dueña de su negocio: es{" "}
          <strong>trabajo por cuenta propia</strong> y el monto lo eligió ella, aunque el código del aporte diga
          &ldquo;construcción&rdquo; o &ldquo;empresa privada&rdquo;. Para el patrono persona natural ese código es el sector de
          su negocio, no una relación de dependencia. Si el aporte no trae RUC, se compara el nombre del patrono con el de la
          persona, sin tildes y tolerando la Ñ rota que manda la fuente.
        </p>
        <p className="crediscope-muted" style={{ marginBottom: 0, fontSize: 13 }}>
          Hasta la v7 se leía sólo el código: 40 personas figuraban como dependientes de sí mismas, con su aporte &ldquo;declarado
          por el empleador&rdquo;. El caso que lo mostró es el dueño de una constructora con dos empleados que se aporta el SBU.
          El trabajo no remunerado del hogar (código 35) sigue siendo lo que es.
        </p>
      </Paso>

      <Paso titulo="Paso 3: cuál fuente manda">
        <p>
          Se suman los montos por naturaleza. Si una supera <strong>dos tercios del total</strong>, esa define el segmento. Si
          ninguna llega, la persona queda como <strong>ingresos mixtos</strong>.
        </p>
        <p>
          Esa regla existe por un caso real: alguien con $2.641 del sector público y $2.750 del privado. Decidir por el mayor lo
          volvería &ldquo;dependiente privado&rdquo; por 109 dólares, y el mes siguiente, con un bono, sería público. Además sería
          engañoso: quien tiene dos ingresos de origen distinto está <em>más</em> diversificado, que es mejor riesgo.
        </p>
        <p style={{ marginBottom: 0 }}>
          Desde la v4, una mezcla queda <strong>por confirmar</strong> si una de sus partes es cuenta propia, agrícola o de código
          desconocido: la misma regla que si fuera la única fuente. Antes toda mezcla salía confirmada por un tercero.
        </p>
      </Paso>

      <Paso titulo="Paso 4: jubilación">
        <p>
          Quien registra jubilación y no tiene ninguna otra fuente es <strong>jubilado</strong>, confirmado por un tercero: la pensión la paga
          el Estado. Si además aporta al IESS, tiene RUC activo o paga una nómina, es{" "}
          <strong>jubilado con ingreso adicional</strong>, por confirmar: la jubilación es cierta y la actividad no tiene monto.
          Hasta la v3 el RUC y la nómina no contaban, y 97 jubilados con actividad propia figuraban como jubilados a secas.
        </p>
        <p style={{ marginBottom: 0 }}>
          Un jubilado que dejó de aportar <strong>no</strong> se marca &ldquo;Sin información actual en el IESS&rdquo; ni se le
          pide el certificado de afiliación: dejó de aportar porque se jubiló, y cobra una pensión (desde la v9).
        </p>
      </Paso>

      <Paso titulo="Paso 4b: militares y policías (desde la v9)">
        <p style={{ marginBottom: 0 }}>
          No aportan al IESS: tienen su propio seguro social, el ISSFAC y el ISSPOL. Hasta la v8 quedaban{" "}
          <strong>informal o sin actividad</strong>. Ahora el <strong>servicio activo</strong> es un empleo del Estado sin monto
          conocido, <strong>sector público</strong> por confirmar, y el <strong>servicio pasivo</strong> (retiro) o el{" "}
          <strong>montepío</strong> son una pensión, <strong>jubilado</strong>. Cuenta sólo el titular: el seguro también lista a
          los familiares que cubre (&ldquo;Esposa de Militar en Servicio Activo&rdquo;), y esos no son militares. En la cartera,
          al 28/09/2026: 34 militares (10 activos, 24 retirados), 2 con montepío y 9 policías.
        </p>
      </Paso>

      <Paso titulo="Paso 5: quien paga nómina no es un empleado más">
        <p>
          Si la nómina que paga supera su propio aporte reportado, el ingreso principal viene de su actividad y no de ese
          vínculo. Caso real: 154 empleados y $77.670 de nómina mensual, afiliado con $523,70. Clasificarlo por el aporte lo
          dejaba como dependiente privado, que describe mal de dónde vive.
        </p>
        <p style={{ marginBottom: 0 }}>
          La nómina se cuenta <strong>sin la propia persona</strong> (desde la v8): el patrono persona natural se afilia en su
          propia nómina. Contándolo, 166 personas que sólo se pagaban a sí mismas figuraban con empleados. Y los{" "}
          <strong>establecimientos activos</strong> son sólo los abiertos, y 0 si el RUC no está activo aunque el SRI muestre
          alguno abierto: es un registro sin actualizar.
        </p>
      </Paso>

      <Paso titulo="Paso 6: sin aportes vigentes">
        <p>
          Si hay aporte vigente pero sin monto, se clasifica por la naturaleza del aporte, por confirmar. Si no hay ningún aporte,
          pero tiene RUC activo, paga una nómina o declara impuesto a la renta, es <strong>independiente</strong>, por confirmar. Si
          no hay nada de eso, es <strong>informal o sin actividad</strong>, sin determinar: con datos públicos no se distingue el
          trabajo informal de la ausencia de ingresos. Si el impuesto a la renta no se pudo consultar, el motivo lo dice (desde la
          v12): la persona podría tener una actividad declarada que no se ve.
        </p>
        <p className="crediscope-muted" style={{ marginBottom: 0, fontSize: 13 }}>
          Hasta la v3, el RUC y la nómina entraban por la regla del aporte sin monto, y el motivo de 466 perfiles afirmaba un
          aporte al IESS que no existía. El segmento estaba bien; el texto se corrigió en la base el 24/09/2026.
        </p>
      </Paso>

      <Paso titulo="Paso 7: quién declara el monto">
        <table className="crediscope-table">
          <tbody>
            <tr>
              <td style={{ fontWeight: 600 }}>{ETIQUETA_EVIDENCIA.reportada_por_tercero}</td>
              <td>
                Un empleador ajeno declara y paga sobre esa base. Cada aporte nombra el tipo: <strong>Empleador privado</strong>,{" "}
                <strong>Empleador público</strong>, <strong>Empleador diplomático</strong> (embajada o consulado),{" "}
                <strong>Empleador externo</strong> (sólo organismos internacionales) u <strong>Otros empleadores</strong>{" "}
                (doméstico, agrícola o un código no reconocido). El código 29 del IESS junta embajadas y organismos
                internacionales: se separan por el nombre del empleador.
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>{ETIQUETA_EVIDENCIA.autodeclarada_sobre_minimo}</td>
              <td>
                Eligió aportar por encima del mínimo legal. No prueba el ingreso, pero sí evidencia capacidad: desembolsa esos
                aportes todos los meses.
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>{ETIQUETA_EVIDENCIA.autodeclarada_en_minimo}</td>
              <td>
                Aporta sobre el SBU del año, lo mínimo para estar cubierto. No dice nada del ingreso. En los dos casos de aporte
                propio, cada aporte dice <strong>Empresa propia</strong> si la persona se afilia como patrono de su negocio o
                tiene RUC activo, y <strong>Afiliación voluntaria</strong> si aporta por su cuenta sin negocio registrado.
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600 }}>{ETIQUETA_EVIDENCIA.indirecta}</td>
              <td>
                Hay actividad comprobable (RUC activo, nómina, jubilación, pensión alimenticia) pero ninguna fuente pública
                trae cuánto deja.
              </td>
            </tr>
          </tbody>
        </table>
        <p className="crediscope-muted" style={{ marginBottom: 0 }}>
          Salario Básico Unificado (SBU) de cada año:{" "}
          {SBU.map(([a, v]) => `${a}: $${v}`).join(" · ")}
        </p>
      </Paso>

      <Paso titulo="Lo que se muestra y no clasifica (desde la v4)">
        <p style={{ marginBottom: 0 }}>
          El historial de aportes de los últimos 24 meses (continuidad y tendencia del sueldo declarado), la actividad económica
          registrada en el SRI y el impuesto a la renta de cada año. Se ven en la pestaña Fuentes de Ingreso de cada persona, no
          cambian el segmento. Al análisis con IA (desde marco-v23) llega sólo un resumen: continuidad laboral, meses con aporte en
          el último año, promedio y variación contra hace un año. Los aportes mes a mes, la actividad económica y la renta de
          cada año <strong>no entran</strong>; de la renta se deduce sólo el indicio de ingreso mayor (desde la v9, ver más
          abajo). Salen del dato crudo de Proveedor_Info_1: existen sólo en consultas hechas desde la v4.
        </p>
      </Paso>

      <Paso titulo="Continuidad laboral (desde la v5)">
        <p>
          Mide la estabilidad laboral total: desde cuándo la persona trabaja con un empleador sin haber dejado de trabajar,
          aunque se haya cambiado de empleo. La antigüedad en el empleo actual no lo ve: quien cambió de trabajo sin parar
          aparece con una antigüedad corta aunque lleve años trabajando. En la muestra, en 72 de 190 dependientes la continuidad
          supera a esa antigüedad en más de un año.
        </p>
        <ul style={{ marginBottom: 0 }}>
          <li>
            Entre un empleo y el siguiente se toleran <strong>hasta 2 meses</strong> sin aporte. Con 3 o más, la continuidad se
            corta.
          </li>
          <li>
            Cuenta siempre el trabajo con un empleador: público, privado, diplomático, doméstico y agrícola.
          </li>
          <li>
            El aporte <strong>por cuenta propia</strong> (unipersonal, voluntario, artesanal, RISE) cuenta{" "}
            <strong>sólo en los meses en que la persona tenía un RUC activo</strong>: ahí hay una actividad como independiente
            detrás. Sin RUC activo puede ser sólo no perder los beneficios de la seguridad social, y no prueba trabajo (desde la
            v6). Los períodos del RUC salen del SRI: inicio de actividades, cese más reciente y reinicio más reciente. El RISE
            cuenta siempre, porque es un régimen del propio SRI. En la muestra, el 81% de los meses de aporte propio caen en un
            período con RUC activo; 28 de 137 personas aportan por su cuenta sin RUC activo en ninguno.
          </li>
          <li>No cuentan el trabajo no remunerado del hogar ni un código de empleador que no conocemos.</li>
          <li>
            Cada empleo va desde la fecha de ingreso que declara el IESS hasta su último aporte. El historial mensual del
            proveedor empieza en 2018-2019: sin la fecha de ingreso, alguien que entró en 2004 aparecería con menos continuidad
            de la que tiene.
          </li>
          <li>
            Los meses que el proveedor no publicó para nadie (Feb 2018, Sep a Nov 2019, Ene a Mar 2020, May 2020,
            Jun 2020, Ago 2020 y Nov 2020) no cuentan como meses sin trabajo.
          </li>
          <li>
            Si hoy no trabaja con un empleador ni por cuenta propia con RUC activo, la continuidad es 0 y se dice cuándo terminó
            la última.
          </li>
        </ul>
      </Paso>

      <Paso titulo="Perfil laboral: dependiente, independiente o las dos cosas">
        <p>
          El segmento dice de qué fuente depende el ingreso que se puede <em>medir</em>, y sólo el trabajo para un tercero trae
          monto. Pero una persona puede tener un empleo y además un negocio propio (por ejemplo, servicios profesionales). En la
          cartera, el 26% es así: más de la mitad de los dependientes tiene además un RUC activo. El perfil laboral lo mira por
          separado, con dos preguntas:
        </p>
        <ul>
          <li>
            <strong>¿Trabaja para un tercero?</strong> Un aporte al IESS de un empleador público, privado, doméstico,
            diplomático o agrícola, o el servicio activo en las Fuerzas Armadas o la Policía (desde la v9). Es{" "}
            <strong>dependiente</strong>.
          </li>
          <li>
            <strong>¿Tiene actividad propia?</strong> RUC activo en el SRI, o paga una nómina (es empleador). No trae monto: se
            sabe que existe, desde cuándo y de qué es, no cuánto deja.
          </li>
        </ul>
        <p style={{ marginBottom: 0 }}>
          De las dos respuestas sale el perfil: <strong>Dependiente</strong>, <strong>Dependiente con actividad propia</strong>,{" "}
          <strong>Independiente</strong>, <strong>Independiente con empleados</strong>, <strong>Afiliado voluntario sin actividad
          registrada</strong> (aporta por su cuenta sin RUC activo), <strong>Jubilado</strong> o{" "}
          <strong>Sin actividad registrada</strong>. En el perfil mixto la actividad propia se lee como complementaria del empleo,
          salvo que pague una nómina mayor que su sueldo: ahí es la principal. El perfil laboral acompaña al segmento, no lo
          cambia. Desde marco-v23 entra al análisis con IA, calculado igual que en la pantalla.
        </p>
      </Paso>

      <Paso titulo="RUC activo: una sola regla">
        <p style={{ marginBottom: 0 }}>
          Un RUC está activo si no tiene cese, o si se reactivó después del último cese. Como cese cuentan la cancelación, la
          suspensión definitiva y la solicitud de suspensión (el cese temporal). Además, si el SRI informa establecimientos, al
          menos uno tiene que estar abierto. El SRI manda el estado de cada establecimiento a veces completo (&ldquo;ABIERTO&rdquo;) y a veces abreviado (&ldquo;ABI&rdquo;, desde octubre): los dos cuentan como abierto (desde la v10; antes, quien lo tenía abreviado salía sin RUC activo y sin actividad abierta). Hasta la v7 la clasificación de ingresos no miraba la reactivación: 77 personas con
          el RUC reactivado figuraban como &ldquo;informal o sin actividad&rdquo;. Ahora el perfil y la clasificación usan la
          misma regla.
        </p>
        <p className="crediscope-muted" style={{ marginBottom: 0, fontSize: 13 }}>
          Desde la v11, un RUC queda inactivo sólo si una fecha lo respalda: un cese sin reactivación posterior, o el cierre de
          todos sus establecimientos. Un RUC sin fecha de inscripción cuenta igual. Un establecimiento que reabrió después de su
          último cierre reinició actividades y está abierto, aunque el SRI lo muestre cerrado; uno que llega sin estado está
          abierto salvo que tenga fecha de cierre. En la cartera del 03/10/2026, 14 de 2.567 personas pasaron a tener RUC
          activo y 134 cambiaron la cantidad de establecimientos activos.
        </p>
      </Paso>

      <Paso titulo="Indicios de ingreso mayor (desde la v8)">
        <p>
          Se muestran sólo cuando hay un dato que los sostiene. Sin indicios, la pantalla dice lo reportado y quién lo declara,
          y nada más.
        </p>
        <ul style={{ marginBottom: 0 }}>
          <li>
            <strong>Paga una nómina mayor que lo que declara para sí.</strong> Aportar sobre el básico es legal y abarata el
            aporte: un dueño que se aporta el SBU y paga $7.000 de nómina tiene ingresos que alcanzan, al menos, para esa nómina.
          </li>
          <li>
            <strong>Obligado a llevar contabilidad.</strong> El SRI se lo exige a quien supera ciertos montos de ventas, costos o
            capital.
          </li>
          <li>
            <strong>Su impuesto a la renta supera lo que declara (desde la v9).</strong> El impuesto a la renta sólo se paga sobre
            lo que el ingreso del año pasa de la fracción básica exenta ($12.081 en 2025). Si el impuesto de uno de los dos
            últimos años es mayor que el que puede generar lo que declara al IESS, sus ingresos de ese año fueron mayores. Por
            debajo de $100 no se lee: el régimen de negocios populares paga una cuota fija de $60.
          </li>
        </ul>
      </Paso>
    </div>
  );
}

import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { NOMBRE_DEL_PASO } from "../../../supabase/functions/_shared/modalidades.ts";

const ICONO_DEL_PASO = {
  pendiente: { Icono: Circle, clase: "crediscope-paso-pendiente", texto: "Pendiente" },
  en_curso: { Icono: Loader2, clase: "crediscope-paso-en_curso", texto: "En curso" },
  hecho: { Icono: CheckCircle2, clase: "crediscope-paso-hecho", texto: "Hecho" },
  fallido: { Icono: XCircle, clase: "crediscope-paso-fallido", texto: "No se completó" },
};

/** Los pasos de la evaluación de una solicitud, con lo que pasó en cada uno. */
export default function PasosDeLaEvaluacion({ pasos }) {
  return (
    <ol className="crediscope-pasos">
      {pasos.map((p) => {
        const { Icono, clase, texto } = ICONO_DEL_PASO[p.estado] ?? ICONO_DEL_PASO.pendiente;
        return (
          <li key={p.paso} className={`crediscope-paso ${clase}`}>
            <Icono size={20} aria-hidden="true" className="crediscope-paso-icono" />
            <div>
              <p className="crediscope-paso-nombre">
                {NOMBRE_DEL_PASO[p.paso]} <span className="crediscope-solo-lectores">({texto})</span>
              </p>
              {p.detalle ? <p className="crediscope-paso-detalle">{p.detalle}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

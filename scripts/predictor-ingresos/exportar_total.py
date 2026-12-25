# Exporta el modelo del ingreso total (total-v2) al formato de FORMATO.md, sin Equifax (nivel 1) y con Equifax (nivel 2), y escribe sus casos de oro.
# Lee los seis archivos congelados, comprueba su huella contra CONGELADO.json y no entrena nada: lo que se exporta es lo que se examinó.
#
#   python scripts/predictor-ingresos/exportar_total.py
#
# Usa el convertidor, las entradas inventadas y las comprobaciones de exportar.py; lo propio es de dónde lee, que son tres cuantiles en vez de
# doce y que el archivo lleva las correcciones por camino. Los modelos quedan fuera de git; los casos de oro son entradas inventadas y van al repositorio.
import hashlib
import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np

sys.argv.append("--version=total-v2")
sys.path.insert(0, str(Path(__file__).parent))
import exportar as e  # noqa: E402

CARPETA = e.c.MODELOS / "total-v2"
CONGELADO = json.loads((CARPETA / "CONGELADO.json").read_text(encoding="utf-8"))
NOMBRE = {1: "sin", 2: "con"}
e.c.LEV = [0.1, 0.5, 0.9]
e.c.N_ARBOLES = CONGELADO["parametros"]["n_estimators"]


class ModeloCongelado:
    def __init__(self, nivel):
        version = CONGELADO["versiones"][NOMBRE[nivel]]
        self.columnas, self.boosters = version["variables"], []
        for q in (10, 50, 90):
            ruta = CARPETA / f"{NOMBRE[nivel]}_{q}.txt"
            if hashlib.sha256(ruta.read_bytes()).hexdigest() != version["archivos"][ruta.name]:
                raise SystemExit(f"{ruta.name} no es el archivo congelado: no se exporta.")
            self.boosters.append(lgb.Booster(model_file=str(ruta)))
        huella = hashlib.sha256("".join(sorted(version["archivos"].values())).encode()).hexdigest()
        self.correcciones = version["correcciones"]
        self.manifiesto = {"categorias": {}, "huella_sha256": huella, "n": CONGELADO["personas"], "consultas_desde": None, "consultas_hasta": None,
                           "parametros": CONGELADO["parametros"], "versiones": {"lightgbm": lgb.__version__, "numpy": np.__version__}}

    def predecir(self, df):
        q = np.column_stack([b.predict(df[self.columnas].astype(float)) for b in self.boosters])
        q.sort(axis=1)
        return q


convertir = e.convertir


def convertir_total(carpeta, nivel):
    m = convertir(carpeta, nivel)
    m["entrenado_el"] = CONGELADO["congelado"][:10]
    m["objetivo"] = "logaritmo natural del ingreso mensual total, en dólares"
    m["correcciones"] = {k: {"sesgoLog": v["sesgo"], "anchoLog": v["ancho"], "casos": v["n"]} for k, v in e.c.ModeloGuardado(nivel).correcciones.items()}
    return m


e.carpeta_del_modelo = lambda nivel: nivel
e.c.ModeloGuardado = ModeloCongelado
e.convertir = convertir_total
if __name__ == "__main__":
    e.main()

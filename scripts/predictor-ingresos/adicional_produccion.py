# Los modelos de producción del adicional del dependiente con RUC activo: la sesión 1 de la sección 9.2 de
# docs/propuesta-adicional-del-dependiente.md (decisión del negocio del 2026-11-28; fracciones del 2026-11-29).
#
# Qué es: el modelo de MONTO de `adicional_modelo.py` (los doce cuantiles del logaritmo del adicional, entrenados sólo con A y B) en los dos diseños
# del negocio, y su calibración conforme al 90%. La suma a todos no usa el clasificador (9.1): no se entrena. El mínimo que se le suma al sueldo es
# `exp(cuantil 0,10 − corrimientoLog90)`.
#   - `adicional-v1`           (con buró, nivel 2): edad, sexo, fecha, sueldo, carga de cuotas, el buró y las cuotas de Equifax y el SRI.
#   - `adicional-v1-sin-buro`  (sin buró, nivel 1): edad, sexo, fecha, sueldo y el SRI (Proveedor_Info_1 y, si hace falta, el catastro público).
# El `nivel` es el del predictor de ingresos (1 sin buró, 2 con buró): la fila de `modelos_de_ingreso` y el nombre del archivo lo piden.
#
# Dos pasos, con `--solo=`:
#   medir     La medición de 9.4 con el corte de julio, para confirmar que este guion da lo mismo que `fracciones.py` (de las notas de la sesión
#             de las aclaraciones del 2026-11-28), y la del sin buró SIN la clase y el CIIU. Escribe `metricas/adicional-produccion-2026-11.json`.
#   entrenar  El entrenamiento final con todo lo que hay (hasta octubre de 2026, incluida la prueba), con el RUC reconstruido del catastro donde no
#             hay bloque de Equifax (8.2), el corrimiento conforme fuera de muestra y los modelos en MODELOS/<versión>/completo/nivelN, más las métricas
#             de cada uno (`metricas/<versión>-nivelN.json`). Después: `exportar.py --version=<versión> --nivel=N`.
#   Sin bandera, los dos en ese orden: el segundo lee la decisión del primero.
#
# Fijado ANTES de medir (la parte nueva; lo demás es 9.4 tal cual):
#   - Reproducción: con la fracción en 0, 25, 50, 75 y 100%, el guion tiene que dar lo de la tabla de 9.4: la mediana de la razón en A o B (dos
#     decimales) y el porcentaje de todos sobrestimados en más de 20% (un decimal), en los dos diseños; y, al 75%, los negativos (techo).
#   - Sin la clase y el CIIU (`sri_clase`, `sri_ciiu_secc`, `sri_ciiu_div`, las únicas que hoy exigirían el catastro en producción), contra el sin
#     buró completo, las tres a la vez para quedarse sin ellas:
#       S1  los sobrestimados en más de 20% de todos, al 75%: la diferencia no pasa de 1 punto, para arriba ni para abajo;
#       S2  la cobertura del mínimo calibrado en los A de la prueba no baja más de 3 puntos (dos de los ~59 A con RUC activo: un A son 1,7 puntos,
#           así que «1 punto» sería «ninguno»; se informa también con 1 punto). La primera redacción sumaba «y queda en 85% o más»: el sin buró completo
#           ya queda en 84,7%, así que ese piso no mide a la clase ni al CIIU. Se sacó del criterio DESPUÉS de verlo y queda informado (ver la función);
#       S3  la mediana de la razón en A o B al 75% no baja más de 0,02.
#     Si pasan, el sin buró final va sin ellas y producción no necesita el catastro. Si alguna falla, va con ellas.
#
# Sólo lee lo ya bajado: la tabla de la sesión 1 y las extracciones de AWS (con `preparar.armar_consultas()`) y el catastro reducido a la muestra. No
# consulta AWS, Equifax ni Proveedor_Info_1, no usa el modelo de lenguaje y no escribe en la base. La cifra de Equifax nunca es entrada (`comun.PROHIBIDAS`
# la corta) ni una variable de `comun.NO_SERVIBLES`. A git van sólo agregados; las medianas en dólares, de grupos de 50 o más.
#
#   python -I scripts/predictor-ingresos/adicional_produccion.py [--solo=medir|entrenar] [--rapido]
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
import adicional_catastro as k
import adicional_modelo as m
import adicional_suma as s
import comun as c

AQUI = Path(__file__).parent
METRICAS = AQUI / "metricas"
MEDICION = METRICAS / "adicional-produccion-2026-11.json"
SOLO = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--solo=")), None)
I10, I15 = c.LEV.index(0.10), c.LEV.index(0.15)
FRACCIONES = (0.0, 0.25, 0.5, 0.75, 1.0)

BASE_SIN_BURO = ["edad", "genero", "anio_mes", "sueldo"]
DISENOS = {
    "con buró": m.BASE + c.BURO + c.CUOTA + c.SRI_PROVEEDOR_INFO_1 + c.SRI_EQUIFAX,
    "sin buró": BASE_SIN_BURO + c.SRI_PROVEEDOR_INFO_1 + c.SRI_EQUIFAX,
    "sin buró, sin la clase y el CIIU": BASE_SIN_BURO + c.SRI_PROVEEDOR_INFO_1,
}
for _cols in DISENOS.values():
    c.verificar_entradas(_cols)
    assert not set(_cols) & set(c.NO_SERVIBLES), "una variable que en producción llega vacía"

# De 9.4 (`fracciones.py`, 2026-11-28), por fracción: razón en A o B, todos sobrestimados > 20%. Y al 75%, los negativos (techo).
ESPERADO = {
    "con buró": {"razon_ab": [0.63, 0.67, 0.72, 0.76, 0.82], "sobre20_todos": [0.0, 0.2, 5.6, 17.8, 31.2], "sobre20_negativos_75": 29.0, "mediana_minimo": 273},
    "sin buró": {"razon_ab": [0.63, 0.67, 0.71, 0.75, 0.80], "sobre20_todos": [0.0, 0.0, 4.9, 18.3, 45.7], "sobre20_negativos_75": 29.7, "mediana_minimo": 295},
}
VERSIONES = {  # versión, nivel del predictor de ingresos
    "con buró": ("adicional-v1", 2),
    "sin buró": ("adicional-v1-sin-buro", 1),
}


# ---------------------------------------------------------------- el modelo de monto
def armar(pob):
    """Las columnas de la etiqueta: comprobable (A o B), el negativo y el monto sin arriendo ni jubilación (el escenario principal de 8.2)."""
    pob = pob.copy()
    pob["comprobable"] = pob.grado.isin(["A", "B"])
    pob["monto"] = pob.adicional - pob.adicional_arriendo_o_jubilacion
    assert (pob[pob.comprobable].monto > 0).all(), "un comprobable sin monto positivo"
    return pob


def categorias(pob, cols):
    return c.categorias_de(pob, [x for x in c.CATEGORICAS if x in cols])


def corrimientos(pos, cols, cat):
    """Cuánto bajar el logaritmo del cuantil 10 (cubrir al 90%) y del 15 (al 85%) para que, FUERA DE MUESTRA (cinco particiones por persona),
    queden por encima del real en esa proporción de los comprobables. Como `adicional_suma.corrimiento_conforme`, con la corrección de muestra finita."""
    y = np.log(pos.monto.values)
    oof = np.zeros((len(pos), 2))
    for a_tr, a_te in c.particiones(len(pos)):
        # Los doce, y ordenados (`predecir`): el evaluador de producción ordena los doce cuantiles antes de tomar el 10 y el 15, y entrenar sólo esos
        # dos daba un corrimiento de 0,208 contra 0,207 (el primer intento de este guion; `adicional_suma` lo hace con los doce).
        Q = c.predecir(c.entrenar_cuantiles(c.matriz(pos.iloc[a_tr], cols, cat), y[a_tr]), c.matriz(pos.iloc[a_te], cols, cat))
        oof[a_te, 0], oof[a_te, 1] = Q[:, I10], Q[:, I15]
    n = len(y)
    r = {"casos": n}
    for nombre, j, cobertura in (("90", 0, 0.90), ("85", 1, 0.85)):
        nivel = min(1.0, np.ceil((n + 1) * cobertura) / n)
        r[f"corrimiento_log_{nombre}"] = float(np.quantile(oof[:, j] - y, nivel, method="higher"))
        r[f"cobertura_sin_calibrar_fuera_de_muestra_{nombre}_pct"] = m.rd(100 * (y >= oof[:, j]).mean(), 1)
    return r


# ---------------------------------------------------------------- la medición de 9.4 (corte de julio)
def medir_adelante(pob, cols):
    """Entrena con lo anterior a julio de 2026 y mide en la prueba con RUC activo, como `fracciones.py`."""
    pob = armar(pob)
    tr = pob[pob.t < c.CORTE_FECHA].reset_index(drop=True)
    te = pob[pob.t >= c.CORTE_FECHA].reset_index(drop=True)
    cat = categorias(tr, cols)
    pos = tr[tr.comprobable].reset_index(drop=True)
    qmod = c.entrenar_cuantiles(c.matriz(pos, cols, cat), np.log(pos.monto.values))
    cal = corrimientos(pos, cols, cat)
    delta = cal["corrimiento_log_90"]
    sel = (te.ruc_activo & (te.med_ivt > 0)).values
    p = te[sel].reset_index(drop=True)
    q10 = np.exp(c.predecir(qmod, c.matriz(p, cols, cat))[:, I10] - delta)
    grupos = {"A o B": p.comprobable.values, "negativos (techo)": p.negativo.values, "todos": np.ones(len(p), bool)}
    A = (p.grado == "A").values
    total = p.med_ivt.values
    r = {"entrenamiento": {"personas": len(tr), "comprobables": len(pos)},
         "prueba": {"personas": len(te), "con_ruc_activo": len(p), "A": int(A.sum()), "A_o_B": int(p.comprobable.sum()), "negativos": int(p.negativo.sum())},
         "calibracion": cal | {"factor_del_minimo": m.rd(np.exp(-delta), 3)},
         "cobertura_del_minimo_calibrado_en_A_pct": m.rd(100 * (p.monto.values[A] >= q10[A]).mean(), 1),
         "cobertura_del_minimo_calibrado_en_A_o_B_pct": m.rd(100 * (p.monto.values[p.comprobable.values] >= q10[p.comprobable.values]).mean(), 1),
         "mediana_del_sueldo": m.rd(np.median(p.sueldo), 0), "mediana_del_minimo_calibrado": m.rd(np.median(q10), 0), "por_fraccion": {}}
    for f in FRACCIONES:
        est = p.sueldo.values + f * q10
        r["por_fraccion"][f"{int(round(f * 100))}%"] = {g: s.medir(est[x], total[x]) for g, x in grupos.items()}
    return r, (tr, te, cat, qmod, delta)


def comparar_con_9_4(nombre, r):
    esp = ESPERADO[nombre]
    claves = [f"{int(round(f * 100))}%" for f in FRACCIONES]
    razon = [round(r["por_fraccion"][k_]["A o B"]["mediana_de_la_razon"], 2) for k_ in claves]
    sobre = [r["por_fraccion"][k_]["todos"]["sobrestimado_mas_de_20pct"] for k_ in claves]
    neg = r["por_fraccion"]["75%"]["negativos (techo)"]["sobrestimado_mas_de_20pct"]
    # El redondeo de 9.4 es el de `round`; una mediana en el límite puede caer en el otro lado por una milésima.
    igual = {"razon_ab": all(abs(a - b) <= 0.0101 for a, b in zip(razon, esp["razon_ab"])),
             "sobre20_todos": all(abs(a - b) <= 0.05 for a, b in zip(sobre, esp["sobre20_todos"])),
             "sobre20_negativos_75": abs(neg - esp["sobre20_negativos_75"]) <= 0.05}
    exactas = {"razon_ab": razon == esp["razon_ab"], "sobre20_todos": sobre == esp["sobre20_todos"], "sobre20_negativos_75": neg == esp["sobre20_negativos_75"]}
    return {"obtenido": {"razon_ab": razon, "sobre20_todos": sobre, "sobre20_negativos_75": neg, "mediana_minimo": r["mediana_del_minimo_calibrado"]},
            "esperado_9_4": esp, "igual_a_9_4": bool(all(igual.values())), "detalle": igual, "identico_al_decimal": bool(all(exactas.values()))}


def criterios_sin_clase(con, sin):
    """S1, S2 y S3 de la cabecera: el sin buró sin la clase y el CIIU contra el sin buró completo."""
    d_sobre = sin["por_fraccion"]["75%"]["todos"]["sobrestimado_mas_de_20pct"] - con["por_fraccion"]["75%"]["todos"]["sobrestimado_mas_de_20pct"]
    d_cob = sin["cobertura_del_minimo_calibrado_en_A_pct"] - con["cobertura_del_minimo_calibrado_en_A_pct"]
    d_razon = sin["por_fraccion"]["75%"]["A o B"]["mediana_de_la_razon"] - con["por_fraccion"]["75%"]["A o B"]["mediana_de_la_razon"]
    s1 = abs(d_sobre) <= 1.0
    s2 = d_cob >= -3.0
    s3 = d_razon >= -0.02
    # La primera redacción de S2 sumaba «y queda en 85% o más». Con las dos versiones en 84,7% daba «falla» sin que la clase y el CIIU tuvieran que ver:
    # se sacó del criterio (el pedido era sobre la diferencia) y se informa acá, con lo que valían los dos antes de sacarlo.
    piso = {"sin_la_clase_y_el_ciiu": sin["cobertura_del_minimo_calibrado_en_A_pct"], "completo": con["cobertura_del_minimo_calibrado_en_A_pct"],
            "los_dos_quedan_debajo_de_85": bool(sin["cobertura_del_minimo_calibrado_en_A_pct"] < 85 and con["cobertura_del_minimo_calibrado_en_A_pct"] < 85)}
    return {"S1_sobrestimados_mas_de_20_al_75_difieren_a_lo_sumo_1_punto": {"diferencia": m.rd(d_sobre, 1), "pasa": bool(s1)},
            "S2_cobertura_en_A_no_baja_mas_de_3_puntos": {"diferencia": m.rd(d_cob, 1), "pasa": bool(s2), "pasa_con_1_punto": bool(d_cob >= -1.0),
                                                          "piso_de_85_informativo_no_decide": piso},
            "S3_razon_en_A_o_B_al_75_no_baja_mas_de_0_02": {"diferencia": m.rd(d_razon, 3), "pasa": bool(s3)},
            "sin_la_clase_y_el_ciiu": bool(s1 and s2 and s3)}


def sueldo_de_produccion(te, cat, qmod, delta, cols):
    """La paridad que se puede medir con el crudo de la cartera: `peldano_1_neto` es el peldaño 1 que armó el código de producción (`paridad-del-sueldo.mjs`,
    llamado por `adicional_por_componente.py`) para quien tiene su crudo en un respaldo. Con él como sueldo, ¿cuánto se mueve el mínimo del modelo?"""
    d = te[te.ruc_activo & (te.med_ivt > 0) & (te.peldano_1_neto > 0)].reset_index(drop=True)
    if len(d) < m.MIN_GRUPO:
        return {"personas": len(d), "nota": "menos de 50: no se informa"}
    a = np.exp(c.predecir(qmod, c.matriz(d, cols, cat))[:, I10] - delta)
    e = d.copy()
    e["sueldo"] = e.peldano_1_neto
    if "carga_cuotas" in cols:
        e["carga_cuotas"] = e.cuota_fin / e.sueldo
    b = np.exp(c.predecir(qmod, c.matriz(e, cols, cat))[:, I10] - delta)
    razon_sueldo = d.peldano_1_neto.values / d.sueldo.values
    return {"personas": len(d), "peldano_1_sobre_ver_f_mediana": m.rd(np.median(razon_sueldo), 3),
            "peldano_1_a_10pct_de_ver_f_pct": m.rd(100 * (np.abs(razon_sueldo - 1) <= 0.10).mean(), 1),
            "minimo_con_peldano_1_sobre_minimo_con_ver_f_mediana": m.rd(np.median(b / a), 3),
            "minimo_a_10pct_pct": m.rd(100 * (np.abs(b / a - 1) <= 0.10).mean(), 1),
            "diferencia_absoluta_mediana_del_minimo_usd": m.rd(np.median(np.abs(b - a)), 0),
            "diferencia_absoluta_p90_del_minimo_usd": m.rd(np.percentile(np.abs(b - a), 90), 0)}


MEDIO_SBU_2026 = 482 / 2  # `SBU_POR_ANIO[2026]` de `fuentes-ingreso.ts`


def minimo_en_ruc_activo(pob, cat, qmod, delta, cols):
    """La distribución del mínimo calibrado en las personas con RUC activo del entrenamiento (la población que se serviría) y cuántas quedan
    debajo de medio salario básico. Es la salida del modelo sobre sus propios datos: dice cómo es el mínimo, no qué tan bien acierta."""
    d = pob[pob.ruc_activo & (pob.sueldo > 0)]
    q = np.exp(c.predecir(qmod, c.matriz(d, cols, cat))[:, I10] - delta)
    return {"personas": len(d), "mediana": m.rd(np.median(q), 0), "p10": m.rd(np.percentile(q, 10), 0), "p90": m.rd(np.percentile(q, 90), 0),
            "debajo_de_medio_sbu_pct": m.rd(100 * (q < MEDIO_SBU_2026).mean(), 1), "debajo_de_medio_sbu_con_el_piso_sube_en_mediana_usd":
            m.rd(np.median(MEDIO_SBU_2026 - q[q < MEDIO_SBU_2026]), 0) if (q < MEDIO_SBU_2026).any() else 0}


def medir():
    t0 = time.time()
    t = k.datos_con_catastro()
    k.registrar_variante()
    tr_full = k.con_reconstruido(t)
    filtro = m.VARIANTES[k.VARIANTE_NUEVA]["filtro"]
    pob = tr_full[filtro(tr_full)].reset_index(drop=True)
    print(f"{c.miles(len(t))} personas; {c.miles(len(pob))} de la variante del RUC reconstruido; {time.time() - t0:.0f} s", flush=True)
    out = {"que_es": "docs/propuesta-adicional-del-dependiente.md, 9.2 sesión 1: la medición de 9.4 con el corte de julio, repetida con el guion de producción, y el sin buró "
                     "sin la clase y el CIIU. Sólo agregados. Contra el negativo, la sobrestimación es un techo.",
           "corte": str(c.CORTE_FECHA.date()), "variables": DISENOS, "resultados": {}, "reproduccion_de_9_4": {}}
    modelos = {}
    for nombre, cols in DISENOS.items():
        r, modelos[nombre] = medir_adelante(pob, cols)
        r["paridad_del_sueldo_con_el_codigo_de_produccion"] = sueldo_de_produccion(modelos[nombre][1], modelos[nombre][2], modelos[nombre][3], modelos[nombre][4], cols)
        out["resultados"][nombre] = r
        if nombre in ESPERADO:
            out["reproduccion_de_9_4"][nombre] = comparar_con_9_4(nombre, r)
        f75 = r["por_fraccion"]["75%"]
        print(f"== {nombre}: factor {r['calibracion']['factor_del_minimo']} | cobertura en A {r['cobertura_del_minimo_calibrado_en_A_pct']}% | mediana del mínimo "
              f"{r['mediana_del_minimo_calibrado']} | 75%: razón A o B {f75['A o B']['mediana_de_la_razon']}, todos sobre>20 {f75['todos']['sobrestimado_mas_de_20pct']}%, "
              f"negativos {f75['negativos (techo)']['sobrestimado_mas_de_20pct']}% | {time.time() - t0:.0f} s", flush=True)
        if nombre in ESPERADO:
            print("   9.4:", out["reproduccion_de_9_4"][nombre], flush=True)
    out["sin_la_clase_y_el_ciiu"] = criterios_sin_clase(out["resultados"]["sin buró"], out["resultados"]["sin buró, sin la clase y el CIIU"])
    print("sin la clase y el CIIU:", out["sin_la_clase_y_el_ciiu"], flush=True)
    out["entradas"] = {"tabla_de_la_sesion_1_sha256": c.huella(m.TABLA), "catastro_de_la_muestra_sha256": c.huella(k.MUESTRA)}
    out["versiones"] = c.versiones()
    if "--rapido" not in sys.argv:
        c.escribir_json(MEDICION, out)
    print(f"medición lista en {time.time() - t0:.0f} s")
    return out


# ---------------------------------------------------------------- el entrenamiento final
def entrenar_final(tr_full, nombre, cols, version, nivel, decision):
    """Todo lo que hay hasta octubre de 2026 (incluida la prueba de julio), con el SRI de Equifax donde está y el reconstruido donde no."""
    pob = armar(tr_full[tr_full.t.dt.year >= 2023].reset_index(drop=True))
    cat = categorias(pob, cols)
    pos = pob[pob.comprobable].reset_index(drop=True)
    X = c.matriz(pos, cols, cat)
    assert not np.isinf(X.select_dtypes("number").to_numpy(dtype=float)).any(), "un infinito en las entradas"
    qmod = c.entrenar_cuantiles(X, np.log(pos.monto.values))
    cal = corrimientos(pos, cols, cat)
    assert cal["casos"] >= 500, "la calibración pide 500 casos o más"
    cols_cat = {x: v for x, v in cat.items() if x in cols}
    carpeta = c.MODELOS / version / "completo" / f"nivel{nivel}"
    para = "dependiente con RUC activo: comprobables A o B del adicional, conforme al 90% fuera de muestra"
    contradictorios = int(k.contradictorio(pos).sum())
    c.guardar_modelo(carpeta, qmod, cols, cols_cat, {
        "version": version, "nivel": nivel, "diseno": nombre, "motivo": "adicional del dependiente con RUC activo: modelo de monto para exportar", "n": len(pos),
        "consultas_desde": str(pob.t.min()), "consultas_hasta": str(pob.t.max()), "archivo_de_entrenamiento": c.huella(m.TABLA)[:12],
        "huella_sha256": c.huella(m.TABLA), "huella_catastro_sha256": c.huella(k.MUESTRA),
        "parametros": c.PAR | {"n_estimators": c.N_ARBOLES, "objective": "quantile"},
        "objetivo": "logaritmo del adicional mensual (A o B, sin arriendo ni jubilación)",
        "calibracion": {"para": para, "casos": cal["casos"], "corrimientoLog90": cal["corrimiento_log_90"], "corrimientoLog85": cal["corrimiento_log_85"]}})
    # El modelo completo sobre sus propios datos no mide nada: lo que vale como medida fuera de muestra es la calibración (cinco particiones por
    # persona) y la prueba hacia adelante de la medición de julio.
    resumen = {
        "poblacion": "dependientes y públicos con sueldo verificado en AWS (solicitantes de crédito), entrenado con los comprobables del adicional (A o B)",
        "medido_el": time.strftime("%Y-%m-%d"),
        "fuente": "docs/propuesta-adicional-del-dependiente.md, 9.2 y sección 10; scripts/predictor-ingresos/adicional_produccion.py",
        "diseno": nombre, "variables": len(cols), "lleva_el_sexo": "genero" in cols, "lleva_la_clase_y_el_ciiu": "sri_clase" in cols,
        "entrenamiento": {"casos": cal["casos"], "de_personas": len(pob), "desde": str(pob.t.min().date()), "hasta": str(pob.t.max().date()),
                          "filtro": "2023 a octubre de 2026; SRI de Equifax donde hay bloque, reconstruido con el catastro (8.2) donde no",
                          "por_grado": {g: int(n) for g, n in pos.grado.value_counts().items()},
                          "con_bloque_de_equifax_pct": m.rd(100 * pos.sri_bloque.mean(), 1), "bloques_contradictorios_de_enero_de_2026": contradictorios},
        "calibracion": {"para": para, "casos": cal["casos"], "corrimientoLog90": cal["corrimiento_log_90"], "corrimientoLog85": cal["corrimiento_log_85"],
                        "factor_del_minimo_90": m.rd(np.exp(-cal["corrimiento_log_90"]), 3),
                        "cobertura_sin_calibrar_fuera_de_muestra_90_pct": cal["cobertura_sin_calibrar_fuera_de_muestra_90_pct"],
                        "cobertura_sin_calibrar_fuera_de_muestra_85_pct": cal["cobertura_sin_calibrar_fuera_de_muestra_85_pct"]},
        # Cuánto se mueve el mínimo si el sueldo de entrada es el peldaño 1 de producción en vez de `ver_f`. Es una propiedad del modelo (no de la
        # prueba), así que va con todos los de la cartera que tienen su crudo; con RUC activo, que es la población que se serviría.
        "paridad_del_sueldo_con_el_codigo_de_produccion": sueldo_de_produccion(pob, cat, qmod, cal["corrimiento_log_90"], cols),
        "decision_sin_la_clase_y_el_ciiu": decision,
        # El evaluador de `predictor-ingresos.ts` no deja bajar un mínimo de medio salario básico (el del predictor de ingresos). Para el adicional,
        # que es lo que se SUMA al sueldo, ese piso lo subiría: cuántos caen debajo, para decidir si el adicional lo lleva (propuesta, sección 10).
        "el_minimo_calibrado_en_quien_tiene_ruc_activo": minimo_en_ruc_activo(pob, cat, qmod, cal["corrimiento_log_90"], cols),
        "hacia_adelante": {"descripcion": "Entrenado hasta junio, probado de julio a octubre de 2026 con RUC activo, con el mínimo calibrado: metricas/adicional-produccion-2026-11.json."},
        "versiones": c.versiones(),
    }
    c.escribir_json(METRICAS / f"{version}-nivel{nivel}.json", resumen)
    print(f"{version} (nivel {nivel}): {len(cols)} variables, {c.miles(len(pos))} comprobables de {c.miles(len(pob))}, corrimiento 90 {cal['corrimiento_log_90']:.4f} "
          f"(factor {np.exp(-cal['corrimiento_log_90']):.3f}), 85 {cal['corrimiento_log_85']:.4f}, contradictorios {contradictorios} -> {carpeta}", flush=True)
    return resumen


def entrenar(medicion):
    t0 = time.time()
    t = k.datos_con_catastro()
    k.registrar_variante()
    tr_full = k.con_reconstruido(t)
    sin_clase = bool(medicion["sin_la_clase_y_el_ciiu"]["sin_la_clase_y_el_ciiu"])
    print(f"sin buró {'SIN' if sin_clase else 'con'} la clase y el CIIU (decisión de la medición)", flush=True)
    for nombre in ("con buró", "sin buró"):
        cols = DISENOS["sin buró, sin la clase y el CIIU" if nombre == "sin buró" and sin_clase else nombre]
        version, nivel = VERSIONES[nombre]
        entrenar_final(tr_full, nombre, cols, version, nivel, medicion["sin_la_clase_y_el_ciiu"] if nombre == "sin buró" else None)
    print(f"entrenamiento listo en {time.time() - t0:.0f} s")


# ---------------------------------------------------------------- la paridad de las entradas del sin buró con producción
def paridad_de_las_entradas():
    """Los modelos entrenaron el SRI con el bloque de Equifax (2026) o el catastro (2023 a 2025), y producción lo recibe de Proveedor_Info_1 (`vectorDeNivel1`).
    Con el crudo de la cartera, `paridad-del-sri.mjs` arma ese vector con el código de producción para quien también está en AWS, y acá se compara con lo que vio el
    entrenamiento y con el mínimo que daría el modelo. Sólo agregados. La sal de la huella es de esta corrida y el archivo de entrada se borra al terminar."""
    import hashlib
    import json
    import secrets
    import subprocess
    t0 = time.time()
    t = k.datos_con_catastro()
    q = k.identificaciones()
    t = t.merge(q[["id_consulta_equifax", "ruc"]], on="id_consulta_equifax", how="left", validate="one_to_one")
    t = t[t.sri_bloque & t.ruc.notna() & (t.t.dt.year == 2026)].reset_index(drop=True)
    sal = secrets.token_hex(16)
    t["huella"] = t.ruc.map(lambda x: hashlib.sha256((sal + str(x)[:10]).encode()).hexdigest())
    entrada = {"sal": sal, "personas": {h: {"corte": ts.strftime("%Y-%m"), "fecha": ts.isoformat() + "-05:00"} for h, ts in zip(t.huella, t.t)}}
    c.RESULTADOS.mkdir(parents=True, exist_ok=True)
    f_in, f_out = c.RESULTADOS / "paridad-del-sri-entrada.json", c.RESULTADOS / "paridad-del-sri-salida.jsonl"
    f_in.write_text(json.dumps(entrada), encoding="utf-8")
    try:
        r = subprocess.run(["node", str(AQUI / "paridad-del-sri.mjs"), f"--entrada={f_in}", f"--salida={f_out}"], capture_output=True, text=True, timeout=1800)
    finally:
        f_in.unlink(missing_ok=True)  # lleva la sal
    if r.returncode != 0:
        raise SystemExit(f"paridad-del-sri.mjs falló:\n{r.stderr[-2000:]}")
    cuenta = json.loads(r.stdout.strip().splitlines()[-1])
    s_ = pd.read_json(f_out, lines=True, dtype=False)
    f_out.unlink(missing_ok=True)
    s_ = s_[s_.estado == "con_vector"].drop(columns=["estado", "sin_dato", "avisos", "capturado_el"], errors="ignore").add_prefix("pi1_").rename(columns={"pi1_huella": "huella"})
    d = t.merge(s_, on="huella", how="inner").reset_index(drop=True)
    print(f"{len(t)} con bloque en 2026; {cuenta}; cruzan {len(d)}; {time.time() - t0:.0f} s", flush=True)

    def pct(x):
        return m.rd(100 * float(np.mean(x)), 1) if len(x) else None

    def comparar(g, fuente):
        """Proveedor_Info_1 (`pi1_*`) contra `fuente` ('' = el bloque de Equifax, '_r' = el catastro), en las personas de `g`."""
        ruc_e, ruc_p = g["sri_ruc" + fuente], g.pi1_sri_ruc
        ambos = g[(ruc_e == 1) & (ruc_p == 1)]
        antig = (ambos["sri_antig" + fuente] - ambos.pi1_sri_antig).abs()
        # sri_susp: los dos faltantes, o los dos con el mismo año con fracción (a 0,1 años, un mes y medio).
        e_s, p_s = ambos["sri_susp" + fuente], ambos.pi1_sri_susp
        susp = (e_s.isna() & p_s.isna()) | ((e_s - p_s).abs() <= 0.1)
        return {"personas": len(g), "ruc_igual_pct": pct(ruc_e.fillna(-1) == ruc_p.fillna(-1)), "con_ruc_en_los_dos": len(ambos),
                "estado_igual_pct": pct(ambos["sri_estado" + fuente] == ambos.pi1_sri_estado),
                "obligado_igual_pct": pct(ambos["sri_obligado" + fuente].fillna(-1) == ambos.pi1_sri_obligado.fillna(-1)),
                "antiguedad_a_0_1_anios_pct": pct(antig <= 0.1), "suspension_igual_pct": pct(susp),
                "ruc_activo_igual_pct": pct((ruc_e == 1) & (g["sri_estado" + fuente] == "ACTIVO") == ((ruc_p == 1) & (g.pi1_sri_estado == "ACTIVO")))}

    activos = d[d.ruc_activo]
    reciente = d.t >= "2026-08-01"
    out = {"que_es": "Paridad de las entradas del sin buró con lo que arma producción desde el crudo de Proveedor_Info_1. Sólo agregados.",
           "cruce": cuenta | {"con_bloque_de_equifax_en_2026": len(t), "cruzan": len(d), "con_ruc_activo_segun_equifax": len(activos)},
           "edad_igual_pct": pct((d.edad - d.pi1_edad).abs() <= 1), "genero_igual_pct": pct(d.genero == d.pi1_genero),
           "contra_el_bloque_de_equifax": {"todos": comparar(d, ""), "con_ruc_activo_segun_equifax": comparar(activos, ""),
                                           "con_ruc_activo_desde_agosto": comparar(d[reciente & d.ruc_activo], "")},
           "catastro_contra_proveedor_info_1": {"todos": comparar(d, "_r"), "con_ruc_activo_segun_equifax": comparar(activos, "_r")}}
    # Qué le hace al mínimo del modelo (el final, sin buró): el vector del entrenamiento contra el de Proveedor_Info_1.
    carpeta = c.MODELOS / VERSIONES["sin buró"][0] / "completo" / f"nivel{VERSIONES['sin buró'][1]}"
    mod = c.ModeloGuardado(carpeta)
    delta = mod.manifiesto["calibracion"]["corrimientoLog90"]
    x = armar(d[d.ruc_activo & (d.sueldo > 0)].reset_index(drop=True))
    y = x.copy()
    for col in [v for v in mod.columnas if v.startswith("sri_") or v in ("edad", "genero")]:
        y[col] = x["pi1_" + col]
    a = np.exp(mod.predecir(x)[:, I10] - delta)
    b = np.exp(mod.predecir(y)[:, I10] - delta)
    sin_ruc_pi1 = (y.sri_ruc != 1).mean()
    out["efecto_en_el_minimo_del_sin_buro"] = {
        "modelo": VERSIONES["sin buró"][0], "personas": len(x), "variables_que_cambian": [v for v in mod.columnas if v.startswith("sri_") or v in ("edad", "genero")],
        "minimo_con_proveedor_info_1_sobre_el_del_entrenamiento_mediana": m.rd(np.median(b / a), 3),
        "a_10pct_pct": pct(np.abs(b / a - 1) <= 0.10), "a_20pct_pct": pct(np.abs(b / a - 1) <= 0.20),
        "diferencia_absoluta_mediana_usd": m.rd(np.median(np.abs(b - a)), 0), "diferencia_absoluta_p90_usd": m.rd(np.percentile(np.abs(b - a), 90), 0),
        "sin_ruc_en_proveedor_info_1_pct": m.rd(100 * sin_ruc_pi1, 1)}
    out["versiones"] = c.versiones()
    c.escribir_json(METRICAS / "adicional-paridad-de-las-entradas-2026-11.json", out)
    for kk, v in out.items():
        print(kk, json.dumps(v, ensure_ascii=False)[:900], flush=True)
    print(f"paridad lista en {time.time() - t0:.0f} s")


def main():
    if SOLO == "paridad":
        return paridad_de_las_entradas()
    medicion = None
    if SOLO in (None, "medir"):
        medicion = medir()
    if SOLO in (None, "entrenar"):
        if medicion is None:
            import json
            medicion = json.loads(MEDICION.read_text(encoding="utf-8"))
        entrenar(medicion)


if __name__ == "__main__":
    main()

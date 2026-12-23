"""DS-08 · Aprendizaje por refuerzo (Q-learning tabular) para política de inventario."""
from __future__ import annotations

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np

from nucleo import NoAplica, Falla, Dataset, SERIES, SUAVE, TEXTO, FONDO, BORDE

ID, NOMBRE = "DS-08", "Aprendizaje por refuerzo · inventario"
ORIGEN = "Q-learning tabular en numpy"
PREGUNTA = "¿Una política aprendida por refuerzo logra menor costo de inventario que una regla (s, S)?"

REMEDIO = ("las dos políticas se expresan respecto al promedio de los 12 meses previos: si la demanda sube de nivel, "
           "los pedidos suben con ella")

C_MANT = 1.0      # costo de mantener 1 unidad sobrante por período
C_QUIEBRE = 5.0   # costo de quiebre por unidad faltante
C_FIJO = 4.0      # costo fijo de emitir un pedido
INV_MAX = 24.0
PASO_INV = 2.0
N_INV = int(INV_MAX // PASO_INV) + 1
ACCIONES = np.array([0.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0, 16.0, 18.0, 20.0], dtype=float)


def _sub(x, n_max: int = 250) -> list:
    arr = list(x)
    if len(arr) <= n_max:
        return arr
    idx = np.linspace(0, len(arr) - 1, n_max, dtype=int)
    return [arr[i] for i in idx]


def _estado_inv(inv: float) -> int:
    return min(N_INV - 1, max(0, int(round(inv / PASO_INV))))


def _evaluar_ss(demanda: np.ndarray, s_min: float, s_max: float, factor: np.ndarray, inv_ini: float = 10.0):
    inv = inv_ini
    costos, invs, quiebres, disps = [], [], [], []
    for d, f in zip(demanda, factor):   # f = nivel reciente / 10: escala la regla
        q = max(0.0, s_max * f - inv) if inv <= s_min * f else 0.0
        disp = inv + q
        sobrante = max(0.0, disp - d)
        faltante = max(0.0, d - disp)
        costo = (C_FIJO if q > 0.0 else 0.0) + C_MANT * sobrante + C_QUIEBRE * faltante
        costos.append(costo)
        invs.append(sobrante)
        quiebres.append(faltante)
        disps.append(disp)
        inv = sobrante
    return np.asarray(costos), np.asarray(invs), np.asarray(quiebres), np.asarray(disps)


def _evaluar_q(demanda: np.ndarray, fases: np.ndarray, q_tabla: np.ndarray, factor: np.ndarray, inv_ini: float = 10.0):
    inv = inv_ini
    costos, invs, quiebres, disps = [], [], [], []
    for t, d in enumerate(demanda):
        s_i = _estado_inv(inv / factor[t])
        f_i = int(fases[t])
        q = float(ACCIONES[int(np.argmax(q_tabla[s_i, f_i]))]) * factor[t]
        disp = inv + q
        sobrante = max(0.0, disp - d)
        faltante = max(0.0, d - disp)
        costo = (C_FIJO if q > 0.0 else 0.0) + C_MANT * sobrante + C_QUIEBRE * faltante
        costos.append(costo)
        invs.append(sobrante)
        quiebres.append(faltante)
        disps.append(disp)
        inv = sobrante
    return np.asarray(costos), np.asarray(invs), np.asarray(quiebres), np.asarray(disps)


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    if ds.tipo != "flujo":
        raise NoAplica(
            f"'{ds.nombre}' es de tipo '{ds.tipo}' ({len(ds.serie)} datos): "
            "una política de reposición exige una serie de flujo (demanda), no precios, índices ni tasas."
        )
    if (ds.serie <= 0).any():
        raise NoAplica(f"'{ds.nombre}' tiene valores no positivos (mínimo {ds.serie.min():.2f}): exige demanda positiva.")
    n = len(ds.serie)
    if n < 30:
        raise NoAplica(f"{n} períodos, pide mínimo 30 para entrenar y evaluar políticas de inventario.")

    vals = ds.serie.to_numpy(dtype=float)
    indice = ds.serie.index
    nivel = None
    if corregido:   # promedio del último año ya cerrado: el pedido de un mes nunca ve su propia demanda
        nivel = ds.serie.rolling(ds.periodo).mean().shift(1).to_numpy(dtype=float)[ds.periodo:]
        vals, indice, n = vals[ds.periodo:], indice[ds.periodo:], n - ds.periodo
    n_train = int(round(0.70 * n))
    escala = float(np.mean(vals[:n_train])) / 10.0  # normaliza demanda media de entrenamiento a 10 u/período
    d_all = vals / escala
    factor = nivel / escala / 10.0 if corregido else np.ones(n)
    x_tr, x_te = factor[:n_train], factor[n_train:]
    d_tr, d_te = d_all[:n_train], d_all[n_train:]
    fases = ((indice.month.to_numpy(dtype=int) - 1) // 3)
    f_tr, f_te = fases[:n_train], fases[n_train:]
    fechas_te = indice[n_train:]

    # 1) Entrenar Q-learning tabular exclusivamente en el primer 70%
    rng = np.random.default_rng(42)
    q_tabla = np.zeros((N_INV, 4, len(ACCIONES)), dtype=float)
    n_episodios = 500
    gamma = 0.90

    for ep in range(n_episodios):
        frac = ep / max(1, n_episodios - 1)
        eps = 0.40 * (1.0 - frac) + 0.02
        alpha = 0.25 * (1.0 - frac) + 0.03
        inv = float(rng.integers(0, 18))
        for t in range(n_train):
            s_i = _estado_inv(inv / x_tr[t])
            f_i = int(f_tr[t])
            if rng.random() < eps:
                a_i = int(rng.integers(0, len(ACCIONES)))
            else:
                a_i = int(np.argmax(q_tabla[s_i, f_i]))
            q = float(ACCIONES[a_i]) * x_tr[t]
            disp = inv + q
            d = float(d_tr[t])
            sobrante = max(0.0, disp - d)
            faltante = max(0.0, d - disp)
            recomp = -((C_FIJO if q > 0.0 else 0.0) + C_MANT * sobrante + C_QUIEBRE * faltante)
            if t + 1 < n_train:
                s_nx = _estado_inv(sobrante / x_tr[t + 1])
                f_nx = int(f_tr[t + 1])
                objetivo = recomp + gamma * float(np.max(q_tabla[s_nx, f_nx]))
            else:
                objetivo = recomp
            q_tabla[s_i, f_i, a_i] += alpha * (objetivo - q_tabla[s_i, f_i, a_i])
            inv = sobrante

    if float(np.max(np.abs(q_tabla))) < 1e-6:
        raise Falla("La tabla Q no se movió del punto de partida (ceros): no aprendió política.")

    # 2) Optimizar política base (s, S) exactamente en el mismo 70% de entrenamiento
    mejor_costo_tr = np.inf
    s_opt, S_opt = 0, 10
    for s_cand in range(0, 22):
        for S_cand in range(max(s_cand + 1, 6), 28):
            c_tr, _, _, _ = _evaluar_ss(d_tr, float(s_cand), float(S_cand), x_tr)
            tot = float(np.sum(c_tr))
            if tot < mejor_costo_tr:
                mejor_costo_tr, s_opt, S_opt = tot, s_cand, S_cand

    # 3) Evaluar ambas políticas fuera de muestra en el último 30%
    c_rl, inv_rl, q_rl, h_rl = _evaluar_q(d_te, f_te, q_tabla, x_te)
    c_ss, inv_ss, q_ss, h_ss = _evaluar_ss(d_te, float(s_opt), float(S_opt), x_te)
    costo_rl = float(np.mean(c_rl))
    costo_ss = float(np.mean(c_ss))

    ahorro_pct = 100.0 * (1.0 - costo_rl / costo_ss)
    dem_tot_te = float(np.sum(d_te)) or 1.0
    serv_rl = 100.0 * (1.0 - float(np.sum(q_rl)) / dem_tot_te)
    serv_ss = 100.0 * (1.0 - float(np.sum(q_ss)) / dem_tot_te)

    titular = (
        f"Q-learning baja el costo de inventario {ahorro_pct:.1f}% frente a (s,S)=({s_opt},{S_opt}) "
        f"en prueba ({costo_rl:.2f} vs {costo_ss:.2f}/período)."
    )
    estado = "funciona"
    if ahorro_pct < 2.0:   # una ventaja menor a 2% no paga el trabajo de entrenar
        estado = "no aporta"
        titular = (
            f"{'Empate' if ahorro_pct > -2.0 else 'Gana la regla simple'}: Q-learning cuesta {costo_rl:.2f} por período y la regla (s,S)=({s_opt},{S_opt}) {costo_ss:.2f} "
            f"(ahorro de {ahorro_pct:.1f}%, pide 2%). La regla simple basta."
        )

    # Si ambas políticas cierran sin stock casi siempre, la demanda cambió de nivel: ganar así no es un resultado útil
    vacios = 100.0 * float(np.mean((inv_rl <= 1e-9) & (inv_ss <= 1e-9)))
    if vacios > 50.0:
        estado = "falla"
        titular = (
            f"Las dos políticas cierran sin stock en {vacios:.0f}% de los meses de prueba: la demanda subió de 10.0 a "
            f"{float(np.mean(d_te)):.1f} unidades. El {ahorro_pct:.1f}% de ahorro de Q-learning no es útil; hay que reentrenar."
        )

    avisos = [
        f"Se trata esta serie macro de flujo como demanda normalizada (10 u = {10*escala:,.0f} {ds.unidad}) "
        f"con costos mantener={C_MANT:g}, quiebre={C_QUIEBRE:g} y pedido fijo={C_FIJO:g}."
    ]

    # Figura: costo acumulado e inventario en el tramo de prueba (fechas reales)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.1))
    acum_rl = np.cumsum(c_rl)
    acum_ss = np.cumsum(c_ss)
    ax1.plot(fechas_te, acum_rl, color=SERIES[0], lw=2.0, label=f"Q-learning ({costo_rl:.2f}/per.)")
    ax1.plot(fechas_te, acum_ss, color=SERIES[3], ls="--", lw=1.7, label=f"(s,S)=({s_opt},{S_opt}) ({costo_ss:.2f}/per.)")
    loc1 = mdates.AutoDateLocator(minticks=4, maxticks=6)
    ax1.xaxis.set_major_locator(loc1)
    ax1.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc1))
    ax1.set_ylabel("Costo acumulado (unid. normalizadas)")
    ax1.set_title(f"Ahorro de Q-learning: {ahorro_pct:+.1f}% fuera de muestra (último 30%)")
    ax1.legend(loc="upper left")

    ax2.plot(fechas_te, d_te, color=SUAVE, lw=1.1, alpha=0.8, label="Demanda norm.")
    ax2.plot(fechas_te, inv_rl, color=SERIES[0], lw=1.8, label=f"Stock fin RL (serv. {serv_rl:.0f}%)")
    ax2.plot(fechas_te, inv_ss, color=SERIES[3], ls="--", lw=1.3, label=f"Stock fin (s,S) ({serv_ss:.0f}%)")
    loc2 = mdates.AutoDateLocator(minticks=4, maxticks=6)
    ax2.xaxis.set_major_locator(loc2)
    ax2.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc2))
    ax2.set_ylabel("Unidades normalizadas")
    ax2.set_title("Inventario al cierre frente a la demanda real")
    ax2.legend(loc="best")

    metricas = {
        "Costo medio RL (prueba)": round(costo_rl, 2),
        "Costo medio (s,S) (prueba)": round(costo_ss, 2),
        "Ahorro vs (s,S) (%)": round(ahorro_pct, 1),
        "Política (s, S) base": f"({s_opt}, {S_opt})",
        "Nivel de servicio RL (%)": round(serv_rl, 1),
        "Nivel de servicio (s,S) (%)": round(serv_ss, 1),
        "Períodos en prueba": int(len(d_te)),
    }
    datos = {
        "fechas_prueba": _sub([d.strftime("%Y-%m-%d") for d in fechas_te]),
        "demanda_norm": _sub(np.round(d_te, 4).tolist()),
        "costo_acum_rl": _sub(np.round(acum_rl, 2).tolist()),
        "costo_acum_ss": _sub(np.round(acum_ss, 2).tolist()),
        "inventario_rl": _sub(np.round(inv_rl, 3).tolist()),
        "inventario_ss": _sub(np.round(inv_ss, 3).tolist()),
        "disponible_rl": _sub(np.round(h_rl, 4).tolist()),
        "disponible_ss": _sub(np.round(h_ss, 4).tolist()),
        "s_opt": int(s_opt),
        "S_opt": int(S_opt),
        "factor_nivel": _sub(np.round(x_te, 6).tolist()),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos, "estado": estado}

"""QNT-03 · Regímenes ocultos con GaussianHMM propio (2 estados, Baum-Welch)."""
from __future__ import annotations

import matplotlib.dates as mdates
from matplotlib.patches import Patch
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from nucleo import BORDE, Dataset, FONDO, Falla, NoAplica, SERIES, SUAVE, TEXTO, sin_calendario

ID, NOMBRE = "QNT-03", "HMM · regímenes ocultos"
ORIGEN = "notebook 03_HMM_Regime_Switching/1_Finance_Concept_HMM"
PREGUNTA = "¿La serie alterna entre calma y tensión, y en qué régimen está hoy?"

REMEDIO = "se quita el patrón de calendario (mediana de cada mes o trimestre) antes de buscar regímenes"
MIN_OBS = 30
N_SEMILLAS = 10
N_ITER = 250
TOL = 1e-5
PISO_SIGMA = 0.05  # piso en escala estandarizada para evitar colapso de varianza en un dato


def _unidad_tiempo(freq: str) -> str:
    return {"D": "días", "MS": "meses", "QS": "trimestres"}.get(freq, "periodos")


def _fmt_duracion(d: float, n: int, unidad: str) -> str:
    if not np.isfinite(d) or d > n:
        return f">{n} {unidad}"
    return f"{d:.1f} {unidad}"


class _GaussianHMM2:
    """HMM gaussiano de 2 estados (Forward, Backward, Baum-Welch, Viterbi).

    Correcciones al notebook:
    1) Emisiones normalizadas por fila en log-espacio (evita subdesbordamiento en choques extremos).
    2) Inicializaciones variadas por semilla (el notebook fijaba semilla sin usar aleatoriedad).
    3) BIC con K^2 + 2K - 1 = 7 parámetros libres para K=2 (y 2 para K=1), no K^2 + 3K.
    """

    def __init__(self, mu: np.ndarray, sigma: np.ndarray, A: np.ndarray, pi: np.ndarray):
        self.mu = mu.astype(float).copy()
        self.sigma = np.maximum(sigma.astype(float), PISO_SIGMA)
        self.A = A.astype(float).copy()
        self.pi = pi.astype(float).copy()
        self.convergio = False
        self.movio = False
        self.log_lik = -np.inf
        self.alpha_ = np.empty((0, 2))
        self.gamma_ = np.empty((0, 2))

    def _emisiones(self, z: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        diff = (z[:, None] - self.mu[None, :]) / self.sigma[None, :]
        log_B = -0.5 * (np.log(2.0 * np.pi) + 2.0 * np.log(self.sigma[None, :]) + diff * diff)
        log_max = np.max(log_B, axis=1, keepdims=True)
        B = np.exp(log_B - log_max)
        return B, log_max[:, 0]

    def _forward(self, B: np.ndarray, log_max: np.ndarray) -> tuple[np.ndarray, np.ndarray, float]:
        T = len(B)
        alpha = np.empty((T, 2), dtype=float)
        scale = np.empty(T, dtype=float)
        a00, a01 = float(self.A[0, 0]), float(self.A[0, 1])
        a10, a11 = float(self.A[1, 0]), float(self.A[1, 1])

        p0 = float(self.pi[0] * B[0, 0])
        p1 = float(self.pi[1] * B[0, 1])
        s = p0 + p1 + 1e-300
        scale[0] = s
        a0, a1 = p0 / s, p1 / s
        alpha[0, 0], alpha[0, 1] = a0, a1

        for t in range(1, T):
            p0 = (a0 * a00 + a1 * a10) * float(B[t, 0])
            p1 = (a0 * a01 + a1 * a11) * float(B[t, 1])
            s = p0 + p1 + 1e-300
            scale[t] = s
            a0, a1 = p0 / s, p1 / s
            alpha[t, 0], alpha[t, 1] = a0, a1

        log_lik = float(np.sum(np.log(scale + 1e-300)) + np.sum(log_max))
        return alpha, scale, log_lik

    def _backward(self, B: np.ndarray, scale: np.ndarray) -> np.ndarray:
        T = len(B)
        beta = np.empty((T, 2), dtype=float)
        a00, a01 = float(self.A[0, 0]), float(self.A[0, 1])
        a10, a11 = float(self.A[1, 0]), float(self.A[1, 1])
        b0, b1 = 1.0, 1.0
        beta[T - 1, 0], beta[T - 1, 1] = b0, b1

        for t in range(T - 2, -1, -1):
            eb0 = float(B[t + 1, 0]) * b0
            eb1 = float(B[t + 1, 1]) * b1
            inv_s = 1.0 / (float(scale[t + 1]) + 1e-300)
            b0 = (a00 * eb0 + a01 * eb1) * inv_s
            b1 = (a10 * eb0 + a11 * eb1) * inv_s
            beta[t, 0], beta[t, 1] = b0, b1
        return beta

    def fit(self, z: np.ndarray) -> "_GaussianHMM2":
        p_ini = np.concatenate((self.mu, self.sigma, self.A.ravel()))
        ll_prev = -np.inf

        for it in range(N_ITER):
            B, log_max = self._emisiones(z)
            alpha, scale, ll = self._forward(B, log_max)
            beta = self._backward(B, scale)

            gamma = alpha * beta
            gamma /= gamma.sum(axis=1, keepdims=True) + 1e-300

            xi_sum = (alpha[:-1].T @ (B[1:] * beta[1:] / (scale[1:, None] + 1e-300))) * self.A
            self.pi = gamma[0] / (gamma[0].sum() + 1e-300)
            self.A = xi_sum / (gamma[:-1].sum(axis=0)[:, None] + 1e-300)
            self.A /= self.A.sum(axis=1, keepdims=True) + 1e-300

            peso = gamma.sum(axis=0) + 1e-300
            self.mu = (gamma * z[:, None]).sum(axis=0) / peso
            var = (gamma * (z[:, None] - self.mu[None, :]) ** 2).sum(axis=0) / peso
            self.sigma = np.maximum(np.sqrt(np.maximum(var, 0.0)), PISO_SIGMA)

            if it >= 1 and abs(ll - ll_prev) < TOL:
                self.convergio = True
                break
            ll_prev = ll

        # Sincronizar probabilidades y log-verosimilitud con los parámetros finales
        B, log_max = self._emisiones(z)
        alpha, scale, ll = self._forward(B, log_max)
        beta = self._backward(B, scale)
        gamma = alpha * beta
        gamma /= gamma.sum(axis=1, keepdims=True) + 1e-300

        self.alpha_ = alpha
        self.gamma_ = gamma
        self.log_lik = ll
        p_fin = np.concatenate((self.mu, self.sigma, self.A.ravel()))
        self.movio = bool(float(np.linalg.norm(p_fin - p_ini)) > 1e-5)
        return self

    def viterbi(self, z: np.ndarray) -> np.ndarray:
        T = len(z)
        diff = (z[:, None] - self.mu[None, :]) / self.sigma[None, :]
        log_B = -0.5 * (np.log(2.0 * np.pi) + 2.0 * np.log(self.sigma[None, :]) + diff * diff)
        log_A = np.log(np.maximum(self.A, 1e-300))
        log_pi = np.log(np.maximum(self.pi, 1e-300))

        delta = np.empty((T, 2), dtype=float)
        psi = np.zeros((T, 2), dtype=int)
        delta[0] = log_pi + log_B[0]

        for t in range(1, T):
            for j in range(2):
                c0 = delta[t - 1, 0] + log_A[0, j]
                c1 = delta[t - 1, 1] + log_A[1, j]
                if c0 >= c1:
                    psi[t, j] = 0
                    delta[t, j] = c0 + log_B[t, j]
                else:
                    psi[t, j] = 1
                    delta[t, j] = c1 + log_B[t, j]

        estados = np.zeros(T, dtype=int)
        estados[-1] = int(np.argmax(delta[-1]))
        for t in range(T - 2, -1, -1):
            estados[t] = psi[t + 1, estados[t + 1]]
        return estados


def _inicializar(z: np.ndarray, semilla: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    if semilla == 0:
        # Partición por magnitud: calma vs tensión
        med = float(np.median(np.abs(z)))
        bajo = z[np.abs(z) <= med]
        alto = z[np.abs(z) > med]
        mu = np.array([float(np.mean(bajo)) if len(bajo) else 0.0, float(np.mean(alto)) if len(alto) else 0.0])
        sig = np.array([
            max(float(np.std(bajo)) if len(bajo) else 0.4, 0.25),
            max(float(np.std(alto)) if len(alto) else 1.5, 0.8),
        ])
        A = np.array([[0.90, 0.10], [0.15, 0.85]])
        return mu, sig, A, np.array([0.5, 0.5])

    if semilla == 1:
        # Partición por signo/nivel (estilo notebook)
        med = float(np.median(z))
        bajo = z[z <= med]
        alto = z[z > med]
        mu = np.array([float(np.mean(bajo)) if len(bajo) else -0.5, float(np.mean(alto)) if len(alto) else 0.5])
        sig = np.array([
            max(float(np.std(bajo)) if len(bajo) else 0.7, 0.25),
            max(float(np.std(alto)) if len(alto) else 0.7, 0.25),
        ])
        A = np.array([[0.85, 0.15], [0.15, 0.85]])
        return mu, sig, A, np.array([0.5, 0.5])

    rng = np.random.default_rng(100 + semilla)
    mu = rng.normal(0.0, 0.5, size=2)
    sig = np.array([rng.uniform(0.3, 0.8), rng.uniform(1.1, 2.2)])
    d0, d1 = float(rng.uniform(0.70, 0.95)), float(rng.uniform(0.70, 0.95))
    A = np.array([[d0, 1.0 - d0], [1.0 - d1, d1]])
    return mu, sig, A, np.array([0.5, 0.5])


def _submuestrear(n: int, maximo: int = 250) -> np.ndarray:
    if n <= maximo:
        return np.arange(n, dtype=int)
    return np.unique(np.linspace(0, n - 1, maximo, dtype=int))


def _formatear_fechas(ax) -> None:
    loc = mdates.AutoDateLocator(minticks=4, maxticks=7)
    ax.xaxis.set_major_locator(loc)
    ax.xaxis.set_major_formatter(mdates.ConciseDateFormatter(loc))


def correr(ds: Dataset, panel: dict[str, Dataset], corregido: bool = False) -> dict:
    r = sin_calendario(ds.retornos(), ds.periodo) if corregido else ds.retornos()
    T = len(r)
    if T < MIN_OBS:
        raise NoAplica(f"{T} variaciones, se requieren al menos {MIN_OBS} para estimar HMM de 2 estados.")

    vals = r.to_numpy(dtype=float)
    mean_r = float(np.mean(vals))
    std_r = float(np.std(vals, ddof=0))
    if not np.isfinite(std_r) or std_r <= 0:
        raise NoAplica("Serie sin variación: no existen regímenes que separar.")

    z = (vals - mean_r) / std_r
    ll_1 = float(np.sum(-0.5 * (np.log(2.0 * np.pi) + z * z)))
    bic_1 = -2.0 * ll_1 + 2.0 * float(np.log(T))

    mejor: _GaussianHMM2 | None = None
    for s in range(N_SEMILLAS):
        mu0, sig0, A0, pi0 = _inicializar(z, s)
        m = _GaussianHMM2(mu0, sig0, A0, pi0).fit(z)
        if m.convergio and m.movio and np.isfinite(m.log_lik):
            if mejor is None or m.log_lik > mejor.log_lik:
                mejor = m

    if mejor is None:
        raise Falla(
            f"Baum-Welch no convergió con movimiento de parámetros en ninguna de las {N_SEMILLAS} semillas."
        )

    bic_2 = -2.0 * mejor.log_lik + 7.0 * float(np.log(T))
    if bic_2 >= bic_1:
        raise NoAplica(
            f"Un solo régimen explica mejor la serie: BIC(2) = {bic_2:.1f} ≥ BIC(1) = {bic_1:.1f}."
        )

    # Ordenar estados por volatilidad: 0 = Calma, 1 = Tensión
    orden = np.argsort(mejor.sigma)
    mejor.mu = mejor.mu[orden]
    mejor.sigma = mejor.sigma[orden]
    mejor.pi = mejor.pi[orden]
    mejor.A = mejor.A[np.ix_(orden, orden)]
    mejor.alpha_ = mejor.alpha_[:, orden]
    mejor.gamma_ = mejor.gamma_[:, orden]

    estados = mejor.viterbi(z)
    dur = np.array([
        1.0 / (1.0 - float(mejor.A[k, k])) if float(mejor.A[k, k]) < 1.0 - 1e-6 else float("inf")
        for k in range(2)
    ])
    prop = np.array([float(np.mean(estados == 0)), float(np.mean(estados == 1))])

    if np.any(dur <= 2.0):
        raise Falla(
            f"Régimen demasiado fugaz: duraciones medias {dur[0]:.1f} y {dur[1]:.1f} periodos (deben superar 2)."
        )
    if np.any(prop < 0.05):
        raise Falla(
            f"Régimen marginal: proporciones {prop[0] * 100:.1f}% y {prop[1] * 100:.1f}% del tiempo (mínimo 5%)."
        )

    mu_orig = mejor.mu * std_r + mean_r
    sig_orig = mejor.sigma * std_r
    if abs(sig_orig[1] - sig_orig[0]) / std_r < 0.05 and abs(mu_orig[1] - mu_orig[0]) / std_r < 0.10:
        raise Falla("Los dos estados convergieron a distribuciones casi idénticas.")

    nombres = ("Calma", "Tensión")
    prob_tens_act = float(mejor.alpha_[-1, 1])
    est_act_idx = 1 if prob_tens_act >= 0.5 else 0
    est_act = nombres[est_act_idx]
    prob_act = prob_tens_act if est_act_idx == 1 else (1.0 - prob_tens_act)

    u_tiempo = _unidad_tiempo(ds.frecuencia)
    unidad_ret = "pp" if ds.tipo == "tasa" else "%"
    ratio_vol = float(sig_orig[1] / max(sig_orig[0], 1e-6))

    avisos: list[str] = []
    if max(dur) > T:
        avisos.append("Uno de los regímenes muestra persistencia casi absorbente dentro de la muestra.")

    dur_calma_txt = _fmt_duracion(float(dur[0]), T, u_tiempo)
    dur_tens_txt = _fmt_duracion(float(dur[1]), T, u_tiempo)
    titular = (
        f"{ds.nombre}: hoy en régimen de {est_act.lower()} ({prob_act * 100:.0f}%); "
        f"en tensión la volatilidad es {ratio_vol:.1f}× mayor y dura ~{dur_tens_txt}."
    )
    titulo_fig = f"{ds.nombre}: hoy en {est_act.lower()} ({prob_act * 100:.0f}%, tensión {ratio_vol:.1f}× más volátil)"

    # Figura: nivel de la serie sombreado por régimen + probabilidad suavizada de tensión
    serie_alin = ds.serie.loc[r.index]
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.2), gridspec_kw={"height_ratios": [1.8, 1.0]})
    ax1.plot(serie_alin.index, serie_alin.to_numpy(dtype=float), color=SERIES[0], lw=1.4)

    inicio_tramo = 0
    for i in range(1, T + 1):
        if i == T or estados[i] != estados[inicio_tramo]:
            if estados[inicio_tramo] == 1:
                fin_fecha = serie_alin.index[min(i, T - 1)]
                ax1.axvspan(serie_alin.index[inicio_tramo], fin_fecha, color=SERIES[3], alpha=0.22, lw=0)
            inicio_tramo = i
    ax1.set_title(titulo_fig)
    ax1.set_ylabel(ds.unidad)
    ax1.legend(
        handles=[Patch(facecolor=SERIES[3], alpha=0.35, label="Régimen de tensión (Viterbi)")],
        loc="upper left",
    )
    _formatear_fechas(ax1)

    prob_suave = mejor.gamma_[:, 1]
    ax2.fill_between(r.index, 0.0, prob_suave, color=SERIES[3], alpha=0.32)
    ax2.plot(r.index, prob_suave, color=SERIES[3], lw=1.2)
    ax2.axhline(0.5, color=SUAVE, lw=0.9, ls="--")
    ax2.set_ylim(-0.03, 1.05)
    ax2.set_ylabel("Prob. tensión")
    ax2.set_title(
        f"Probabilidad suavizada de tensión (BIC mejora {bic_1 - bic_2:.1f} pts)",
        fontsize=9.5, color=SUAVE,
    )
    _formatear_fechas(ax2)

    idx_sub = _submuestrear(T, 250)
    metricas = {
        "Estado actual": f"{est_act} ({prob_act * 100:.0f}%)",
        "Mejora BIC (1→2)": round(bic_1 - bic_2, 1),
        f"Calma μ / σ ({unidad_ret})": f"{mu_orig[0]:+.2f} / {sig_orig[0]:.2f}",
        f"Tensión μ / σ ({unidad_ret})": f"{mu_orig[1]:+.2f} / {sig_orig[1]:.2f}",
        "Duración calma": dur_calma_txt,
        "Duración tensión": dur_tens_txt,
        "Tiempo en tensión (%)": round(prop[1] * 100.0, 1),
    }
    datos = {
        "fechas": [str(pd.Timestamp(r.index[i]).date()) for i in idx_sub],
        "prob_tension": [round(float(prob_suave[i]), 4) for i in idx_sub],
        "prob_filtrada_tension": [round(float(mejor.alpha_[i, 1]), 4) for i in idx_sub],
        "estados": [
            {
                "nombre": nombres[k],
                "media": round(float(mu_orig[k]), 4),
                "volatilidad": round(float(sig_orig[k]), 4),
                "duracion_media": round(float(dur[k]), 2) if np.isfinite(dur[k]) else None,
                "proporcion": round(float(prop[k]), 4),
            }
            for k in range(2)
        ],
        "matriz_transicion": [[round(float(v), 4) for v in fila] for fila in mejor.A],
        "duracion_media": [round(float(d), 2) if np.isfinite(d) else None for d in dur],
        "estado_actual": {
            "nombre": est_act,
            "prob_calma": round(1.0 - prob_tens_act, 4),
            "prob_tension": round(prob_tens_act, 4),
        },
        "bic_1": round(bic_1, 2),
        "bic_2": round(bic_2, 2),
    }
    return {"titular": titular, "metricas": metricas, "figura": fig, "datos": datos, "avisos": avisos}

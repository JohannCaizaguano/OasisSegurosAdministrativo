"""Genera las tres ilustraciones PNG (300 dpi) del Capítulo IV a partir de los resultados de HT-10.

Uso:
  uv run --with pandas --with numpy --with matplotlib \
    python3 infra/evaluacion/generar_graficos.py \
      --datos datos --csv docs/evaluacion/desempeno --salida docs/evaluacion/desempeno
"""
import argparse
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from matplotlib.ticker import FuncFormatter
from analisis_eficiencia import DURACION_MEDICION, leer_k6


def fmt_coma(decimales: int = 1):
    return FuncFormatter(lambda v, _: f'{v:.{decimales}f}'.replace('.', ','))

# Paleta sobria académica (alta legibilidad en pantalla e impresión)
AZUL_PRINCIPAL = '#1B4965'
AZUL_PUNTOS = '#5FA8D3'
ROJO_UMBRAL = '#C1121F'
DORADO_P95 = '#D97706'
GRIS_TEXTO = '#1F2937'
GRIS_REJILLA = '#E5E7EB'

# Bandas de Olsina (tonos suaves que contrastan con la barra principal)
BANDA_INSAT = '#F8D7DA'
BANDA_MARG = '#FFF3CD'
BANDA_SAT = '#D1E7DD'

OPS_ORDEN = ['OP1', 'OP2', 'OP3', 'OP4', 'OP6']
OPS_NOMBRES = {
    'OP1': 'OP1\nListar pólizas',
    'OP2': 'OP2\nRegistrar póliza',
    'OP3': 'OP3\nRegistrar pago',
    'OP4': 'OP4\nValidar pago',
    'OP6': 'OP6\nVerificar recibo',
}

MEDIDAS_NOMBRES = {
    'PTb-2-G': 'PTb-2-G · Adecuación respuesta (w = 0,20)',
    'PTb-4-G': 'PTb-4-G · Procesamiento completo (w = 0,10)',
    'PTb-5-G': 'PTb-5-G · Rendimiento medio (w = 0,40)',
    'PRu-1-G': 'PRu-1-G · Utilización procesador (w = 0,05)',
    'PRu-2-G': 'PRu-2-G · Utilización memoria (w = 0,10)',
    'PRu-3-G': 'PRu-3-G · Utilización disco (w = 0,15)',
}


def configurar_estilo():
    plt.rcParams.update({
        'font.family': 'DejaVu Sans',
        'font.size': 10,
        'axes.edgecolor': '#9CA3AF',
        'axes.linewidth': 0.8,
        'axes.labelcolor': GRIS_TEXTO,
        'xtick.color': GRIS_TEXTO,
        'ytick.color': GRIS_TEXTO,
        'text.color': GRIS_TEXTO,
        'figure.facecolor': 'white',
        'axes.facecolor': 'white',
    })


def cargar_tiempos_e2(datos_dir: Path) -> pd.DataFrame:
    partes = []
    for rep in sorted(Path(datos_dir, 'E2').glob('rep*')):
        inicio = pd.Timestamp(Path(rep, 'inicio.txt').read_text().strip())
        k = leer_k6(Path(rep, 'k6.json'), inicio)
        k['rep'] = rep.name
        partes.append(k)
    df = pd.concat(partes, ignore_index=True)
    return df[(df['status'] >= 200) & (df['status'] < 300) & df['op'].isin(OPS_ORDEN)].copy()


def grafico_4_1(df_e2: pd.DataFrame, tiempos_csv: Path, salida: Path):
    resumen = pd.read_csv(tiempos_csv)
    res_e2 = resumen[(resumen['escenario'] == 'E2') & (resumen['operacion'].isin(OPS_ORDEN))].set_index('operacion')

    rng = np.random.default_rng(20261228)
    fig, ax = plt.subplots(figsize=(9.5, 5.2), dpi=300)

    datos_cajas = []
    etiquetas_x = []
    p95_vals = []

    for idx, op in enumerate(OPS_ORDEN, start=1):
        serie = df_e2.loc[df_e2['op'] == op, 'espera'].to_numpy()
        n = int(res_e2.loc[op, 'n'])
        p95 = float(res_e2.loc[op, 'p95'])
        datos_cajas.append(serie)
        etiquetas_x.append(f"{OPS_NOMBRES[op]}\n(n = {n:,})".replace(',', ' '))
        p95_vals.append(p95)

        # Todos los puntos con dispersión horizontal controlada y baja opacidad
        jitter = rng.uniform(-0.22, 0.22, size=len(serie))
        ax.scatter(
            np.full(len(serie), idx) + jitter,
            serie,
            s=6,
            alpha=0.12 if len(serie) > 500 else 0.35,
            color=AZUL_PUNTOS,
            edgecolors='none',
            zorder=1,
            rasterized=True,
        )

    ax.boxplot(
        datos_cajas,
        positions=range(1, len(OPS_ORDEN) + 1),
        widths=0.38,
        showfliers=False,
        patch_artist=True,
        zorder=3,
        boxprops=dict(facecolor='white', edgecolor=AZUL_PRINCIPAL, linewidth=1.4, alpha=0.92),
        medianprops=dict(color=AZUL_PRINCIPAL, linewidth=2.0),
        whiskerprops=dict(color=AZUL_PRINCIPAL, linewidth=1.2),
        capprops=dict(color=AZUL_PRINCIPAL, linewidth=1.2),
    )

    # Marcas de P95 con etiqueta exacta
    pos_x = list(range(1, len(OPS_ORDEN) + 1))
    ax.scatter(
        pos_x,
        p95_vals,
        marker='D',
        s=52,
        color=DORADO_P95,
        edgecolors='white',
        linewidths=0.8,
        zorder=5,
        label='Percentil 95 (P95)',
    )
    for x, val in zip(pos_x, p95_vals):
        val_txt = f'{val:.3f}'.replace('.', ',')
        ax.annotate(
            f'P95 = {val_txt} s',
            xy=(x, val),
            xytext=(0, 12),
            textcoords='offset points',
            ha='center',
            va='bottom',
            fontsize=8.5,
            fontweight='bold',
            color='#92400E',
            bbox=dict(boxstyle='round,pad=0.2', facecolor='#FEF3C7', edgecolor='#F59E0B', lw=0.6),
            zorder=6,
        )

    # Línea de umbral 1,0 s
    ax.axhline(1.0, color=ROJO_UMBRAL, linestyle='--', linewidth=1.5, zorder=4, label='Umbral máximo permitido (1,00 s)')
    ax.text(
        len(OPS_ORDEN) + 0.45,
        1.015,
        'Umbral = 1,00 s',
        color=ROJO_UMBRAL,
        fontsize=8.5,
        fontweight='bold',
        ha='right',
        va='bottom',
    )

    ax.set_xticks(pos_x)
    ax.set_xticklabels(etiquetas_x, fontsize=9)
    ax.yaxis.set_major_formatter(fmt_coma(1))
    ax.set_ylabel('Tiempo de respuesta síncrono (s)', fontsize=10.5, fontweight='bold')
    ax.set_ylim(0, 1.12)
    ax.set_xlim(0.45, len(OPS_ORDEN) + 0.55)
    ax.yaxis.grid(True, linestyle=':', color=GRIS_REJILLA, zorder=0)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.legend(loc='upper left', frameon=True, facecolor='white', edgecolor=GRIS_REJILLA, fontsize=9)

    fig.tight_layout()
    fig.savefig(salida / 'ilustracion-4-1-tiempos-e2.png', dpi=300)
    plt.close(fig)


def grafico_4_2(medidas_csv: Path, salida: Path):
    df = pd.read_csv(medidas_csv)
    e2 = df[(df['escenario'] == 'E2') & (df['medida'] != 'Puntaje P')].copy()
    orden = ['PTb-2-G', 'PTb-4-G', 'PTb-5-G', 'PRu-1-G', 'PRu-2-G', 'PRu-3-G']
    e2['orden'] = e2['medida'].map({m: i for i, m in enumerate(orden)})
    e2 = e2.sort_values('orden', ascending=False)

    fig, ax = plt.subplots(figsize=(9.2, 4.6), dpi=300)

    etiquetas = [MEDIDAS_NOMBRES[m] for m in e2['medida']]
    valores = e2['s'].astype(float).to_numpy()
    y_pos = np.arange(len(etiquetas))

    barras = ax.barh(y_pos, valores, height=0.58, color=AZUL_PRINCIPAL, edgecolor='none', zorder=3)

    ax.axvline(60.0, color=ROJO_UMBRAL, linestyle='--', linewidth=1.6, zorder=4, label='Corte de nivel Satisfactorio (s = 60)')
    ax.axvspan(60.0, 100.0, color='#ECFDF5', alpha=0.55, zorder=0)

    for barra, val in zip(barras, valores):
        val_txt = f'{val:.2f}'.replace('.', ',')
        dentro = val >= 92.0
        ax.text(
            val - 1.5 if dentro else val + 1.0,
            barra.get_y() + barra.get_height() / 2,
            val_txt,
            va='center',
            ha='right' if dentro else 'left',
            fontsize=9.5,
            fontweight='bold',
            color='white' if dentro else GRIS_TEXTO,
            zorder=5,
        )

    ax.set_yticks(y_pos)
    ax.set_yticklabels(etiquetas, fontsize=9.5)
    ax.set_xlabel('Indicador elemental s (0 a 100)', fontsize=10.5, fontweight='bold')
    ax.set_xlim(0, 100)
    ax.set_xticks(range(0, 101, 20))
    ax.xaxis.grid(True, linestyle=':', color=GRIS_REJILLA, zorder=1)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.legend(loc='upper right', bbox_to_anchor=(1.0, 1.11), frameon=True, facecolor='white', edgecolor=GRIS_REJILLA, fontsize=9)

    fig.tight_layout()
    fig.savefig(salida / 'ilustracion-4-2-indicadores-e2.png', dpi=300)
    plt.close(fig)


def grafico_4_3(medidas_csv: Path, salida: Path):
    df = pd.read_csv(medidas_csv)
    fila = df[(df['escenario'] == 'E2') & (df['medida'] == 'Puntaje P')].iloc[0]
    puntaje = float(fila['X'])
    nivel = str(fila['cumple_umbral'])

    fig, ax = plt.subplots(figsize=(9.2, 3.0), dpi=300)

    # Bandas cualitativas de Olsina
    ax.barh([0], [40], left=0, height=0.52, color=BANDA_INSAT, edgecolor='none', zorder=1)
    ax.barh([0], [20], left=40, height=0.52, color=BANDA_MARG, edgecolor='none', zorder=1)
    ax.barh([0], [40], left=60, height=0.52, color=BANDA_SAT, edgecolor='none', zorder=1)

    # Etiquetas de las bandas
    ax.text(20, 0.34, 'Insatisfactorio\n[0, 40)', ha='center', va='bottom', fontsize=8.8, color='#842029', fontweight='bold')
    ax.text(50, 0.34, 'Marginal\n[40, 60)', ha='center', va='bottom', fontsize=8.8, color='#664D03', fontweight='bold')
    ax.text(80, 0.34, 'Satisfactorio\n[60, 100]', ha='center', va='bottom', fontsize=8.8, color='#0F5132', fontweight='bold')

    # Barra de bala del puntaje global P
    ax.barh([0], [puntaje], left=0, height=0.22, color=AZUL_PRINCIPAL, edgecolor='none', zorder=3)

    # Línea de corte en 60
    ax.plot([60, 60], [-0.30, 0.30], color=ROJO_UMBRAL, linewidth=2.2, linestyle='--', zorder=4)
    ax.text(60, -0.34, 'Corte = 60', ha='center', va='top', fontsize=8.8, color=ROJO_UMBRAL, fontweight='bold')

    # Marcador del puntaje obtenido
    ax.scatter([puntaje], [0], s=65, color=DORADO_P95, edgecolors='white', linewidths=1.0, zorder=5)
    p_txt = f'{puntaje:.2f}'.replace('.', ',')
    ax.annotate(
        f'P = {p_txt} ({nivel})',
        xy=(puntaje, 0),
        xytext=(puntaje - 14, -0.34),
        ha='center',
        va='top',
        fontsize=9.5,
        fontweight='bold',
        color=AZUL_PRINCIPAL,
        arrowprops=dict(arrowstyle='->', color=AZUL_PRINCIPAL, lw=1.1),
        zorder=6,
    )

    ax.set_xlim(0, 100)
    ax.set_ylim(-0.55, 0.58)
    ax.set_xticks(range(0, 101, 10))
    ax.set_yticks([0])
    ax.set_yticklabels(['Eficiencia de\ndesempeño (E2)'], fontsize=10, fontweight='bold')
    ax.set_xlabel('Puntaje global P (0 a 100)', fontsize=10.5, fontweight='bold')
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.spines['left'].set_visible(False)
    ax.tick_params(axis='y', length=0)

    fig.tight_layout()
    fig.savefig(salida / 'ilustracion-4-3-puntaje-global-e2.png', dpi=300)
    plt.close(fig)


def main():
    p = argparse.ArgumentParser(description='Genera los 3 gráficos PNG (300 dpi) de HT-10.')
    p.add_argument('--datos', default='datos')
    p.add_argument('--csv', default='docs/evaluacion/desempeno')
    p.add_argument('--salida', default='docs/evaluacion/desempeno')
    a = p.parse_args()

    configurar_estilo()
    salida = Path(a.salida)
    salida.mkdir(parents=True, exist_ok=True)

    df_e2 = cargar_tiempos_e2(Path(a.datos))
    grafico_4_1(df_e2, Path(a.csv, 'tiempos_por_operacion.csv'), salida)
    grafico_4_2(Path(a.csv, 'medidas_y_puntaje.csv'), salida)
    grafico_4_3(Path(a.csv, 'medidas_y_puntaje.csv'), salida)
    print('Gráficos generados en', salida)


if __name__ == '__main__':
    main()

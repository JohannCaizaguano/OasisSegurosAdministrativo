"""Cálculo de las medidas de eficiencia de desempeño del SRPP (ISO/IEC 25023:2016).
 
Uso:  python infra/evaluacion/analisis_eficiencia.py --datos ./datos --salida ./resultados

Es el script del Anexo B del trabajo de titulación (HT-10). Los archivos de --datos los generan
infra/k6/evaluacion.js (k6.json, inicio.txt), infra/evaluacion/exportar_prometheus.py (cpu, mem,
mem_api_worker, io) e infra/evaluacion/recibos.sql (recibos.csv).
 
Estructura esperada de --datos (una carpeta por repetición):
  datos/E1/rep1/k6.json          salida de k6 (--out json=k6.json), una línea por punto
  datos/E1/rep1/cpu.csv          timestamp,valor   (núcleos usados por los 5 contenedores)
  datos/E1/rep1/mem.csv          timestamp,valor   (bytes en uso de los 5 contenedores)
  datos/E1/rep1/mem_api_worker.csv  timestamp,valor (bytes en uso de api + worker)
  datos/E1/rep1/io.csv           timestamp,valor   (fracción de tiempo ocupado del disco)
  datos/E1/rep1/inicio.txt       marca ISO 8601 del inicio de la medición (tras el calentamiento)
  datos/E1/recibos.csv           id,repeticion,estado,creadoEn,ancladoEn
"""
import argparse
import json
from pathlib import Path
 
import numpy as np
import pandas as pd
from scipy import stats
 
SEMILLA = 20261228          # semilla fija: hace reproducible la selección de la muestra
N_MUESTRA = 385             # n = Z^2 p q / E^2 = 384,16 con Z = 1,96, p = q = 0,5 y E = 0,05; entero superior
DURACION_MEDICION = 300     # 5 min de medición por repetición, en segundos
OPS_SINCRONAS = ['OP1', 'OP2', 'OP3', 'OP4', 'OP6']
OBJETIVO_RESPUESTA = 1.0    # s (EC-01, EC-02)
OBJETIVO_ANCLAJE = 30.0     # s (EC-03)
P95_ANCLAJE_MAX = 60.0      # s (EC-03)
LAMBDA = {'E1': 5.1, 'E2': 20.2}   # tasa ofrecida con las validaciones, solicitudes/s
VCPU = 4
MEMORIA_TOTAL = 8 * 1024 ** 3     # 8 GB en bytes
LIMITE_API_WORKER = 1 * 1024 ** 3 # 1 GB (EC-09)
UMBRAL_RECURSOS = 0.70
PESOS = {'PTb-2-G': 0.20, 'PTb-4-G': 0.10, 'PTb-5-G': 0.40,
         'PRu-1-G': 0.05, 'PRu-2-G': 0.10, 'PRu-3-G': 0.15}
 
rng = np.random.default_rng(SEMILLA)
 
 
# --------------------------------------------------------------------------- lectura
def leer_k6(ruta, inicio):
    """Devuelve una fila por solicitud con operación, estado HTTP y http_req_waiting (s)."""
    filas = []
    with open(ruta, encoding='utf-8') as f:
        for linea in f:
            p = json.loads(linea)
            if p.get('type') != 'Point' or p.get('metric') != 'http_req_waiting':
                continue
            d = p['data']
            t = pd.Timestamp(d['time'])
            if t < inicio or t >= inicio + pd.Timedelta(seconds=DURACION_MEDICION):
                continue  # descarta el minuto de calentamiento
            filas.append({'op': d['tags'].get('op'), 'status': int(d['tags'].get('status', 0)),
                          'espera': d['value'] / 1000.0, 'tiempo': t})
    return pd.DataFrame(filas)
 
 
def leer_serie(ruta, inicio):
    s = pd.read_csv(ruta, parse_dates=['timestamp'])
    fin = inicio + pd.Timedelta(seconds=DURACION_MEDICION)
    return s[(s['timestamp'] >= inicio) & (s['timestamp'] < fin)].reset_index(drop=True)
 
 
def cargar(datos):
    sol, rec, cpu, mem, mapi, io = [], [], [], [], [], []
    for esc in ('E1', 'E2'):
        r = pd.read_csv(Path(datos, esc, 'recibos.csv'), parse_dates=['creadoEn', 'ancladoEn'])
        r['escenario'] = esc
        rec.append(r)
        for rep in sorted(Path(datos, esc).glob('rep*')):
            inicio = pd.Timestamp(Path(rep, 'inicio.txt').read_text().strip())
            k = leer_k6(Path(rep, 'k6.json'), inicio)
            k['escenario'], k['rep'] = esc, rep.name
            k['minuto'] = ((k['tiempo'] - inicio).dt.total_seconds() // 60).astype(int)
            sol.append(k)
            for lista, nombre in ((cpu, 'cpu'), (mem, 'mem'), (mapi, 'mem_api_worker'), (io, 'io')):
                s = leer_serie(Path(rep, f'{nombre}.csv'), inicio)
                s['escenario'], s['rep'] = esc, rep.name
                lista.append(s)
    return (pd.concat(sol), pd.concat(rec), pd.concat(cpu), pd.concat(mem),
            pd.concat(mapi), pd.concat(io))
 
 
def muestra(df):
    """Muestreo aleatorio simple de 385 elementos; si el marco es menor, se toman todos."""
    if len(df) <= N_MUESTRA:
        return df
    idx = rng.choice(len(df), size=N_MUESTRA, replace=False)
    return df.iloc[np.sort(idx)]
 
 
def describir(x):
    x = np.asarray(x, dtype=float)
    return {'n': len(x), 'min': x.min(), 'max': x.max(), 'media': x.mean(),
            'mediana': np.median(x), 'de': x.std(ddof=1),
            'asimetria': stats.skew(x, bias=False),
            'curtosis': stats.kurtosis(x, fisher=True, bias=False),
            'p95': np.percentile(x, 95),
            'ic95_media': stats.t.interval(0.95, len(x) - 1, loc=x.mean(), scale=stats.sem(x))}
 
 
# --------------------------------------------------------------------------- medidas
def medidas_escenario(esc, sol, rec, cpu, mem, mapi, io):
    res, detalle = {}, []
    s_esc = sol[sol.escenario == esc]
 
    # PTb-1-G y PTb-2-G por operación síncrona (solo respuestas 2xx)
    ptb2, muestras_op = {}, {}
    for op in OPS_SINCRONAS:
        marco = s_esc[(s_esc.op == op) & (s_esc.status.between(200, 299))]
        m = muestra(marco)
        d = describir(m.espera)
        muestras_op[op] = m.espera.to_numpy()
        ptb2[op] = d['p95'] / OBJETIVO_RESPUESTA
        detalle.append({'escenario': esc, 'operacion': op, **d,
                        'PTb-1-G': d['media'], 'PTb-2-G': ptb2[op]})
    res['PTb-2-G'] = max(ptb2.values())          # se usa la operación con mayor X
    res['PTb-2-G_op'] = max(ptb2, key=ptb2.get)
    res['PTb-2-G_por_op'] = ptb2
 
    # PTb-3-G y PTb-4-G: todos los recibos anclados del escenario
    r = rec[(rec.escenario == esc) & rec.ancladoEn.notna()]
    anclaje = (r.ancladoEn - r.creadoEn).dt.total_seconds()
    res['PTb-3-G'] = anclaje.mean()
    res['PTb-3-G_ic95'] = stats.t.interval(0.95, len(anclaje) - 1, loc=anclaje.mean(), scale=stats.sem(anclaje))
    res['PTb-3-G_p95'] = np.percentile(anclaje, 95)
    res['PTb-4-G'] = res['PTb-3-G'] / OBJETIVO_ANCLAJE
    res['PTb-4-G_cumple_p95'] = res['PTb-3-G_p95'] <= P95_ANCLAJE_MAX
    res['recibos_no_anclados'] = int(((rec.escenario == esc) & rec.ancladoEn.isna()).sum())
 
    # PTb-5-G: solicitudes síncronas 2xx por minuto / 60 s, n = 25 minutos
    ok = s_esc[s_esc.status.between(200, 299)]
    por_min = ok.groupby(['rep', 'minuto']).size() / 60.0
    res['PTb-5-G'] = por_min.mean()
    res['PTb-5-G_n'] = len(por_min)
 
    # PRu-1-G, PRu-2-G y PRu-3-G: muestra de 385 segundos de los 1 500
    cpu_m = muestra(cpu[cpu.escenario == esc]).valor.to_numpy() / VCPU
    mem_m = muestra(mem[mem.escenario == esc]).valor.to_numpy() / MEMORIA_TOTAL
    io_m = muestra(io[io.escenario == esc]).valor.to_numpy()
    res['PRu-1-G'], res['PRu-2-G'], res['PRu-3-G'] = cpu_m.mean(), mem_m.mean(), io_m.mean()
    res['PRu-2-G_api_worker_max_GB'] = mapi[mapi.escenario == esc].valor.max() / 1024 ** 3
    # muestras que usa el contraste de la hipótesis
    res['_muestras'] = {'PTb-2-G': muestras_op, 'PTb-4-G': anclaje.to_numpy(),
                        'PTb-5-G': por_min.to_numpy(), 'PRu-1-G': cpu_m,
                        'PRu-2-G': mem_m, 'PRu-3-G': io_m}
    return res, detalle
 
 
def criterio(medida, x, lam=None):
    """Indicador elemental s (0 a 100): vale 100 en el ideal y 60 en el umbral (Tabla 3-9)."""
    if medida in ('PTb-2-G', 'PTb-4-G'):
        s = 100 - 40 * x
    elif medida == 'PTb-5-G':
        s = 60 + 800 * (x / lam - 0.95)
    else:
        s = 100 - 40 * x / UMBRAL_RECURSOS
    return float(np.clip(s, 0, 100))
 
 
def cumple(medida, res, esc):
    x = res[medida]
    if medida == 'PTb-2-G':
        return x <= 1
    if medida == 'PTb-4-G':
        return x <= 1 and res['PTb-4-G_cumple_p95']
    if medida == 'PTb-5-G':
        return x >= 0.95 * LAMBDA[esc]
    if medida == 'PRu-2-G':
        return x <= UMBRAL_RECURSOS and res['PRu-2-G_api_worker_max_GB'] <= 1.0
    return x <= UMBRAL_RECURSOS
 
 
def nivel(p, todas):
    if p >= 60 and todas:
        return 'Satisfactorio'
    if p >= 40:
        return 'Marginal'
    return 'Insatisfactorio'
 
 
# --------------------------------------------------------------------------- hipótesis
def hipotesis(res_e2, p_e2):
    """Hi de la Tabla 3-12 en E2: P >= 60 y cada medida alcanza su umbral.

    La hipótesis pronostica que el sistema alcanza un umbral y no compara dos situaciones, así que se
    contrasta por comparación directa de cada valor con su umbral (capítulo III, apartado 3.1.4), sin
    prueba estadística de diferencias. Las medias se informan con su intervalo de confianza del 95 %.
    """
    m = res_e2['_muestras']
    filas = []
    for op, x in m['PTb-2-G'].items():
        d = describir(x)
        filas.append({'medida': 'PTb-2-G', 'condicion': f'{op}: P95 / 1 s <= 1',
                      'valor': res_e2['PTb-2-G_por_op'][op], 'ic95_media': d['ic95_media'],
                      'cumple': res_e2['PTb-2-G_por_op'][op] <= 1})
    filas.append({'medida': 'PTb-4-G', 'condicion': 'media / 30 s <= 1',
                  'valor': res_e2['PTb-4-G'], 'ic95_media': res_e2['PTb-3-G_ic95'],
                  'cumple': res_e2['PTb-4-G'] <= 1})
    filas.append({'medida': 'PTb-4-G', 'condicion': 'P95 <= 60 s',
                  'valor': res_e2['PTb-3-G_p95'], 'cumple': bool(res_e2['PTb-4-G_cumple_p95'])})
    filas.append({'medida': 'PTb-5-G', 'condicion': '>= 0,95 lambda',
                  'valor': res_e2['PTb-5-G'], 'cumple': res_e2['PTb-5-G'] >= 0.95 * LAMBDA['E2']})
    for med in ('PRu-1-G', 'PRu-2-G', 'PRu-3-G'):
        filas.append({'medida': med, 'condicion': '<= 0,70', 'valor': res_e2[med],
                      'cumple': res_e2[med] <= UMBRAL_RECURSOS})
    maximo = res_e2['PRu-2-G_api_worker_max_GB']  # EC-09: máximo de los 1 500 s
    filas.append({'medida': 'PRu-2-G', 'condicion': 'API + worker <= 1 GB (máximo)',
                  'valor': maximo, 'cumple': maximo <= 1.0})
    apoya = p_e2 >= 60 and all(f['cumple'] for f in filas)
    filas.append({'medida': 'Hi', 'condicion': 'P >= 60 y todas las condiciones',
                  'valor': p_e2, 'cumple': bool(apoya)})
    return filas


# --------------------------------------------------------------------------- principal
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--datos', required=True)
    ap.add_argument('--salida', default='resultados')
    a = ap.parse_args()
    Path(a.salida).mkdir(parents=True, exist_ok=True)
 
    sol, rec, cpu, mem, mapi, io = cargar(a.datos)
    resumen, detalle_total = [], []
    resultados = {}
    for esc in ('E1', 'E2'):
        res, det = medidas_escenario(esc, sol, rec, cpu, mem, mapi, io)
        detalle_total += det
        s = {m: criterio(m, res[m], LAMBDA[esc]) for m in PESOS}
        p = sum(PESOS[m] * s[m] for m in PESOS)
        todas = all(cumple(m, res, esc) for m in PESOS)
        resultados[esc] = (res, p)
        for m in PESOS:
            resumen.append({'escenario': esc, 'medida': m, 'X': res[m], 's': s[m],
                            'peso': PESOS[m], 'cumple_umbral': cumple(m, res, esc)})
        resumen.append({'escenario': esc, 'medida': 'Puntaje P', 'X': p, 's': None,
                        'peso': 1.0, 'cumple_umbral': nivel(p, todas)})
        print(f'{esc}: P = {p:.2f}  nivel = {nivel(p, todas)}  (nivel oficial: E2)')
 
    pd.DataFrame(detalle_total).to_csv(Path(a.salida, 'tiempos_por_operacion.csv'), index=False)
    pd.DataFrame(resumen).to_csv(Path(a.salida, 'medidas_y_puntaje.csv'), index=False)
    h = hipotesis(*resultados['E2'])
    pd.DataFrame(h).to_csv(Path(a.salida, 'hipotesis.csv'), index=False)
    for fila in h:
        print(fila)
 
if __name__ == '__main__':
    main()

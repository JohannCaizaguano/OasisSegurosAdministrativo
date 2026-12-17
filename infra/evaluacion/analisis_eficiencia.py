"""Cálculo de las medidas de eficiencia de desempeño del SRPP (ISO/IEC 25023:2016).

Enfoque descriptivo contra umbrales conforme a la Guía de Resultados v2.0.0 (Ing. Diego García)
y al apartado 3.1.4 de la tesis (sin pruebas inferenciales ni valores p).

Uso:  python analisis_eficiencia.py --datos ./datos --salida ./resultados

Estructura esperada de --datos (una carpeta por repetición):
  datos/E1/rep1/k6.json          salida de k6 (--out json=k6.json), una línea por punto
  datos/E1/rep1/cpu.csv          timestamp,valor   (núcleos usados por los 5 contenedores)
  datos/E1/rep1/mem.csv          timestamp,valor   (bytes en uso de los 5 contenedores)
  datos/E1/rep1/mem_api_worker.csv  timestamp,valor (bytes en uso de api + worker)
  datos/E1/rep1/io.csv           timestamp,valor   (fracción de tiempo ocupado del disco)
  datos/E1/rep1/inicio.txt       marca ISO 8601 del inicio de la medición (tras el calentamiento)
  datos/E1/recibos.csv           id,repeticion,estado,creado_en,anclado_en (o creadoEn,ancladoEn)
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

DURACION_MEDICION = 300     # 5 min de medición por repetición, en segundos
OPS_SINCRONAS = ['OP1', 'OP2', 'OP3', 'OP4', 'OP6']
OBJETIVO_RESPUESTA = 1.0    # s (EC-01, EC-02)
OBJETIVO_ANCLAJE = 30.0     # s (EC-03)
P95_ANCLAJE_MAX = 60.0      # s (EC-03)
LAMBDA = {'E1': 5.1, 'E2': 20.2}   # tasa ofrecida con las validaciones, solicitudes/s
VCPU = 2
MEMORIA_TOTAL = 2 * 1024 ** 3     # 2 GB en bytes
LIMITE_API_WORKER = 1 * 1024 ** 3 # 1 GB (EC-09)
UMBRAL_RECURSOS = 0.70
PESOS = {'PTb-2-G': 0.20, 'PTb-4-G': 0.10, 'PTb-5-G': 0.40,
         'PRu-1-G': 0.05, 'PRu-2-G': 0.10, 'PRu-3-G': 0.15}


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


def leer_recibos(ruta):
    r = pd.read_csv(ruta)
    # Normaliza nombres de columnas (soporta snake_case vigente y camelCase previo)
    r = r.rename(columns={'creadoEn': 'creado_en', 'ancladoEn': 'anclado_en'})
    r['creado_en'] = pd.to_datetime(r['creado_en'], format='ISO8601', utc=True)
    r['anclado_en'] = pd.to_datetime(r['anclado_en'], format='ISO8601', utc=True)
    return r


def cargar(datos):
    sol, rec, cpu, mem, mapi, io = [], [], [], [], [], []
    for esc in ('E1', 'E2'):
        r = leer_recibos(Path(datos, esc, 'recibos.csv'))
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


def describir(x):
    """Estadística descriptiva de los valores medidos (sin pruebas ni intervalos)."""
    x = np.asarray(x, dtype=float)
    return {'n': len(x), 'min': x.min(), 'max': x.max(), 'media': x.mean(),
            'mediana': np.median(x), 'de': x.std(ddof=1),
            'p95': np.percentile(x, 95)}


# --------------------------------------------------------------------------- medidas
def medidas_escenario(esc, sol, rec, cpu, mem, mapi, io):
    res, detalle = {}, []
    s_esc = sol[sol.escenario == esc]

    # PTb-1-G y PTb-2-G por operación síncrona (solo respuestas 2xx)
    ptb2 = {}
    for op in OPS_SINCRONAS:
        marco = s_esc[(s_esc.op == op) & (s_esc.status.between(200, 299))]
        d = describir(marco.espera)
        errores = int(((s_esc.op == op) & ~s_esc.status.between(200, 299)).sum())
        ptb2[op] = d['p95'] / OBJETIVO_RESPUESTA
        detalle.append({'escenario': esc, 'operacion': op, **d, 'errores': errores,
                        'PTb-1-G': d['media'], 'PTb-2-G': ptb2[op]})
    res['PTb-2-G'] = max(ptb2.values())          # se usa la operación con mayor X
    res['PTb-2-G_op'] = max(ptb2, key=ptb2.get)
    res['PTb-2-G_por_op'] = ptb2

    # PTb-3-G y PTb-4-G: todos los recibos anclados del escenario
    r = rec[(rec.escenario == esc) & rec.anclado_en.notna()]
    anclaje = (r.anclado_en - r.creado_en).dt.total_seconds()
    res['PTb-3-G'] = anclaje.mean()
    res['PTb-3-G_p95'] = np.percentile(anclaje, 95)
    res['PTb-4-G'] = res['PTb-3-G'] / OBJETIVO_ANCLAJE
    res['PTb-4-G_cumple_p95'] = res['PTb-3-G_p95'] <= P95_ANCLAJE_MAX
    res['recibos_no_anclados'] = int(((rec.escenario == esc) & rec.anclado_en.isna()).sum())

    # PTb-5-G: solicitudes síncronas 2xx por minuto / 60 s, n = 25 minutos
    ok = s_esc[s_esc.status.between(200, 299)]
    por_min = ok.groupby(['rep', 'minuto']).size() / 60.0
    res['PTb-5-G'] = por_min.mean()
    res['PTb-5-G_n'] = len(por_min)

    # PRu-1-G, PRu-2-G y PRu-3-G: los 1 500 segundos de medición del escenario
    cpu_m = cpu[cpu.escenario == esc].valor.to_numpy() / VCPU
    mem_m = mem[mem.escenario == esc].valor.to_numpy() / MEMORIA_TOTAL
    io_m = io[io.escenario == esc].valor.to_numpy()
    res['PRu-1-G'], res['PRu-2-G'], res['PRu-3-G'] = cpu_m.mean(), mem_m.mean(), io_m.mean()
    res['PRu-2-G_api_worker_max_GB'] = mapi[mapi.escenario == esc].valor.max() / 1024 ** 3
    for nombre, x in (('OP5 anclaje (s)', anclaje), ('PTb-5-G por minuto (sol/s)', por_min),
                      ('CPU (proporción)', cpu_m), ('Memoria (proporción)', mem_m),
                      ('Disco (proporción)', io_m)):
        detalle.append({'escenario': esc, 'operacion': nombre, **describir(x)})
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
    """Hi de la Tabla 3-12 en E2: P >= 60 y cada medida alcanza su umbral (comparación directa)."""
    filas = []
    for op, x in res_e2['PTb-2-G_por_op'].items():
        filas.append({'medida': 'PTb-2-G', 'condicion': f'{op}: X <= 1',
                      'valor': x, 'cumple': bool(x <= 1)})
    filas.append({'medida': 'PTb-4-G', 'condicion': 'X <= 1 (media <= 30 s)',
                  'valor': res_e2['PTb-4-G'], 'cumple': bool(res_e2['PTb-4-G'] <= 1)})
    filas.append({'medida': 'PTb-4-G', 'condicion': 'P95 <= 60 s',
                  'valor': res_e2['PTb-3-G_p95'], 'cumple': bool(res_e2['PTb-4-G_cumple_p95'])})
    filas.append({'medida': 'PTb-5-G', 'condicion': 'X >= 0,95 lambda',
                  'valor': res_e2['PTb-5-G'],
                  'cumple': bool(res_e2['PTb-5-G'] >= 0.95 * LAMBDA['E2'])})
    for med in ('PRu-1-G', 'PRu-2-G', 'PRu-3-G'):
        filas.append({'medida': med, 'condicion': 'X <= 0,70',
                      'valor': res_e2[med], 'cumple': bool(res_e2[med] <= UMBRAL_RECURSOS)})
    maximo = res_e2['PRu-2-G_api_worker_max_GB']  # EC-09: máximo de los 1 500 s
    filas.append({'medida': 'PRu-2-G', 'condicion': 'API + worker <= 1 GB (máximo)',
                  'valor': maximo, 'cumple': bool(maximo <= 1.0)})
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

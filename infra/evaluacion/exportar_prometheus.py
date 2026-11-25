"""Exporta de Prometheus las series de uso de recursos de una repetición (HT-10).

Uso:  python infra/evaluacion/exportar_prometheus.py --prometheus http://localhost:9090 \\
          --inicio 2026-12-29T03:00:00Z --carpeta datos/E2/rep1 [--disco sda] [--proyecto oasis]

--inicio es el contenido de inicio.txt (inicio de la medición); se exportan los 5 min de medición
con paso de 1 s. Escribe cpu.csv (núcleos usados por los cinco contenedores del SRPP), mem.csv
(bytes en uso de los cinco contenedores), mem_api_worker.csv (bytes de api + worker) e io.csv
(fracción de tiempo ocupado del disco). Solo usa la biblioteca estándar.
"""
import argparse
import csv
import json
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

MEDICION_S = 300


def consultas(proyecto, disco):
    srpp = f'name=~"{proyecto}-(web|api|worker|postgres|redis)-[0-9]+"'
    api_worker = f'name=~"{proyecto}-(api|worker)-[0-9]+"'
    return {
        'cpu': f'sum(rate(container_cpu_usage_seconds_total{{{srpp}}}[5s]))',
        'mem': f'sum(container_memory_working_set_bytes{{{srpp}}})',
        'mem_api_worker': f'sum(container_memory_working_set_bytes{{{api_worker}}})',
        'io': f'rate(node_disk_io_time_seconds_total{{device="{disco}"}}[5s])',
    }


def rango(prometheus, consulta, inicio, fin):
    params = urllib.parse.urlencode({'query': consulta, 'start': inicio.timestamp(),
                                     'end': fin.timestamp(), 'step': '1s'})
    with urllib.request.urlopen(f'{prometheus}/api/v1/query_range?{params}', timeout=60) as r:
        cuerpo = json.load(r)
    if cuerpo.get('status') != 'success' or not cuerpo['data']['result']:
        raise SystemExit(f'Prometheus no devolvió datos para: {consulta}')
    return cuerpo['data']['result'][0]['values']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--prometheus', default='http://localhost:9090')
    ap.add_argument('--inicio', required=True)
    ap.add_argument('--carpeta', required=True)
    ap.add_argument('--disco', default='sda')
    ap.add_argument('--proyecto', default='oasis')
    a = ap.parse_args()
    inicio = datetime.fromisoformat(a.inicio.replace('Z', '+00:00')).astimezone(timezone.utc)
    fin = inicio + timedelta(seconds=MEDICION_S)
    Path(a.carpeta).mkdir(parents=True, exist_ok=True)
    for nombre, consulta in consultas(a.proyecto, a.disco).items():
        valores = rango(a.prometheus, consulta, inicio, fin)
        with open(Path(a.carpeta, f'{nombre}.csv'), 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f)
            w.writerow(['timestamp', 'valor'])
            for t, v in valores:
                w.writerow([datetime.fromtimestamp(float(t), timezone.utc).isoformat(), v])
        print(f'{nombre}: {len(valores)} muestras')


if __name__ == '__main__':
    main()

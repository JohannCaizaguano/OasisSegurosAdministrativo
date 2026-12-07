# Evaluación de la eficiencia de desempeño (HT-10)

Herramientas para medir el SRPP con ISO/IEC 25023:2016 tal como lo define el capítulo III del
trabajo de titulación (apartados 3.1.3 a 3.1.5). La evaluación se ejecuta en el sprint 7 sobre la
nueva `v1.0.0`, que se etiqueta al terminar el código del S7 y se congela durante la medición. El
piloto, las diez repeticiones en el orden de `sortear_orden.py` y el análisis quedan **por reprogramar**
hasta que el VPS esté disponible; no se han registrado resultados. El entorno previsto es el de la
tabla 3-4 del trabajo de titulación (VPS OVHcloud, k6 en un equipo externo).

| Archivo                     | Qué hace                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `../k6/evaluacion.js`       | Escenarios E1 y E2 con tasa de llegada constante sobre OP1, OP2, OP3, OP4 y OP6               |
| `compose.evaluacion.yaml`   | Prometheus cada 1 s y límite global del API de 1 800 solicitudes por minuto                   |
| `prometheus.evaluacion.yml` | Configuración de Prometheus que monta el archivo anterior                                     |
| `sortear_orden.py`          | Orden sorteado (semilla fija) de las diez repeticiones                                        |
| `exportar_prometheus.py`    | `cpu.csv`, `mem.csv`, `mem_api_worker.csv` e `io.csv` de cada repetición                      |
| `recibos.sql`               | `recibos.csv` (creadoEn y ancladoEn) para OP5                                                 |
| `analisis_eficiencia.py`    | Muestras de 385, medidas, criterios elementales, puntaje P, nivel y contraste de la hipótesis |

## Operaciones y escenarios

| Código | Operación                      | Punto de acceso                            |
| ------ | ------------------------------ | ------------------------------------------ |
| OP1    | Listar pólizas con filtros     | `GET /api/v1/polizas`                      |
| OP2    | Registrar una póliza           | `POST /api/v1/polizas`                     |
| OP3    | Registrar el pago de una prima | `POST /api/v1/pagos`                       |
| OP4    | Validar un pago registrado     | `PATCH /api/v1/pagos/:id/validar`          |
| OP5    | Anclar el recibo en la red     | Worker de la cola `anclaje-recibos`        |
| OP6    | Verificar un recibo            | `GET /api/v1/recibos/:codigo/verificacion` |

| Escenario        | Tasa de OP1, OP2, OP3 y OP6 | Validaciones (OP4)              | Duración por repetición                    | Repeticiones |
| ---------------- | --------------------------- | ------------------------------- | ------------------------------------------ | ------------ |
| E1. Carga base   | 5 solicitudes/s             | 1 cada 10 s (30 por repetición) | 1 min de calentamiento y 5 min de medición | 5            |
| E2. Carga máxima | 20 solicitudes/s            | 1 cada 5 s (60 por repetición)  | 1 min de calentamiento y 5 min de medición | 5            |

E2 reproduce el escenario de calidad EC-01 y es el que decide el nivel de aceptación y la hipótesis.
Los pagos que valida OP4 se crean en el `setup()` de k6, antes del calentamiento, y las validaciones
empiezan al terminar este.

## Procedimiento por repetición

1. Sortear el orden una sola vez: `python infra/evaluacion/sortear_orden.py`.
2. En el VPS: reiniciar el sistema con los tres archivos de compose, cargar los mismos datos
   sintéticos, comprobar que la cola de anclaje está vacía y que Prometheus recolecta.
3. Desde el equipo externo, con k6 v1.0.0 (imagen `grafana/k6:1.0.0`):
   `k6 run -e ESCENARIO=E2 -e BASE_URL=... -e EMAIL=... -e PASSWORD=... -e SALIDA=datos/E2/rep1 --out json=datos/E2/rep1/k6.json infra/k6/evaluacion.js`
4. Esperar a que los recibos pendientes se anclen y, en el VPS, exportar las series con
   `exportar_prometheus.py` (Prometheus solo está en la red interna; comando en
   `docs/despliegue.md`, §7.3) y los recibos con `recibos.sql` hacia `datos/E2/recibos.csv`.
5. Al terminar las diez: `pip install -r infra/evaluacion/requirements.txt` y
   `python infra/evaluacion/analisis_eficiencia.py --datos datos --salida docs/evaluacion/desempeno`.
6. Levantar de nuevo el sistema sin `compose.evaluacion.yaml` (límite y recolección normales).

## Umbrales

PTb-2-G ≤ 1 (p95 ≤ 1 s, EC-01 y EC-02); PTb-4-G ≤ 1 (media ≤ 30 s) y p95 ≤ 60 s (EC-03);
PTb-5-G ≥ 0,95 λ (4,85 y 19,19 solicitudes/s); PRu-1-G, PRu-2-G y PRu-3-G ≤ 0,70, y API + worker
≤ 1 GB (EC-09). Puntaje P = 0,20 s(PTb-2-G) + 0,10 s(PTb-4-G) + 0,40 s(PTb-5-G) + 0,05 s(PRu-1-G) +
0,10 s(PRu-2-G) + 0,15 s(PRu-3-G); satisfactorio con P ≥ 60 y todas las medidas en su umbral.

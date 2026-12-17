# Resultados oficiales — Evaluación de eficiencia de desempeño (HT-10)

- **Versión evaluada**: `v1.0.0` (congelada, commit `35ef1e5`)
- **Entorno**: VPS Ubuntu 24.04 LTS (`2 vCPU`, `2 GB RAM`, `30 GB NVMe`, `https://www.oasisseguros.dev`, monitoreo externo con `Prometheus v3.7.3` y `k6 v1.0.0`) + Polygon PoS Amoy (`0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`)
- **Fecha de ejecución**: `2026-12-17` (`02:12:11Z` – `03:18:00Z`, 10 repeticiones oficiales en orden sorteado)
- **Norma y metodología**: ISO/IEC 25023:2016 + evaluación descriptiva contra umbrales (todas las ejecuciones válidas de la ventana de medición, sin submuestreo)

## Archivos del paquete de evidencia

- `tiempos_por_operacion.csv`: estadísticos descriptivos por escenario y operación (`n`, `min`, `max`, `media`, `mediana`, `de`, `p95`, `errores`, `PTb-1-G`, `PTb-2-G`).
- `medidas_y_puntaje.csv`: valores `X`, indicadores elementales `s`, pesos `w` y puntaje global `P` en E1 y E2.
- `hipotesis.csv`: verificación de las 12 condiciones de umbral y decisión sobre `Hi`.
- `orden_sorteado.txt`: secuencia aleatoria reproducible (semilla `20261228`).
- `bitacora_ejecuciones.md`: fechas/horas UTC exactas, recibos anclados, errores y saldo POL por repetición.
- `ilustracion-4-1-tiempos-e2.png`: diagrama de caja con puntos por operación síncrona en E2, P95 y umbral `1,00 s` (300 dpi).
- `ilustracion-4-2-indicadores-e2.png`: barras horizontales de los indicadores elementales `s` en E2 frente al corte `s = 60` (300 dpi).
- `ilustracion-4-3-puntaje-global-e2.png`: gráfico de bala del puntaje global `P` en E2 sobre las bandas de Olsina (300 dpi).

## Cobertura de ejecuciones y errores

| Escenario                                 | Síncronas previstas | Síncronas registradas (`2xx`) | Errores no-`2xx` en medición | Anclajes `OP5` (`ANCLADO`) |
| :---------------------------------------- | :-----------------: | :---------------------------: | :--------------------------: | :------------------------: |
| **E1** (carga base, 5 sol/s + OP4/10 s)   |       `7 650`       |       `7 650` (`100 %`)       |             `0`              |   `150 / 150` (`100 %`)    |
| **E2** (carga máxima, 20 sol/s + OP4/5 s) |      `30 300`       |      `30 300` (`100 %`)       |             `0`              |   `300 / 300` (`100 %`)    |

## Tiempos por operación síncrona (`PTb-1-G` y `PTb-2-G`, umbral `<= 1,00 s`)

| Operación                  | E1 `n`  | E1 media (`PTb-1-G`) | E1 P95 (`PTb-2-G`) | E2 `n`  | E2 media (`PTb-1-G`) | E2 P95 (`PTb-2-G`) |
| :------------------------- | :-----: | :------------------: | :----------------: | :-----: | :------------------: | :----------------: |
| **OP1** (Listar pólizas)   | `1 875` |      `0,1302 s`      |     `0,1656 s`     | `7 500` |      `0,1233 s`      |     `0,1485 s`     |
| **OP2** (Registrar póliza) | `1 875` |      `0,1047 s`      |     `0,1352 s`     | `7 500` |      `0,0953 s`      |     `0,1167 s`     |
| **OP3** (Registrar pago)   | `1 875` |      `0,1010 s`      |     `0,1330 s`     | `7 500` |      `0,0915 s`      |     `0,1110 s`     |
| **OP4** (Validar pago)     |  `150`  |      `0,1393 s`      |     `0,2130 s`     |  `300`  |      `0,1326 s`      |     `0,1748 s`     |
| **OP6** (Verificar recibo) | `1 875` |      `0,1237 s`      |     `0,1442 s`     | `7 500` |      `0,1152 s`      |     `0,1302 s`     |

## Medidas agregadas, recursos y puntaje global

| Medida                             | Peso `w` |                  E1 `X`                   |  E1 `s`  |                  E2 `X`                   |  E2 `s`  |           Umbral            | Cumple |
| :--------------------------------- | :------: | :---------------------------------------: | :------: | :---------------------------------------: | :------: | :-------------------------: | :----: |
| **PTb-2-G** (peor P95 síncrono)    |  `0,20`  |                `0,2130 s`                 | `91,48`  |                `0,1748 s`                 | `93,01`  |         `<= 1,00 s`         |   Sí   |
| **PTb-4-G** (retorno `OP5` / 30 s) |  `0,10`  | `0,1536` _(media `4,61 s`, P95 `4,89 s`)_ | `93,86`  | `0,1509` _(media `4,53 s`, P95 `4,72 s`)_ | `93,97`  |  `X <= 1` y `P95 <= 60 s`   |   Sí   |
| **PTb-5-G** (rendimiento)          |  `0,40`  |               `5,10 sol/s`                | `100,00` |               `20,20 sol/s`               | `100,00` | `>= 0,95 λ` (`19,19 sol/s`) |   Sí   |
| **PRu-1-G** (CPU, 2 vCPU)          |  `0,05`  |            `0,0955` (`9,55 %`)            | `94,54`  |           `0,2612` (`26,12 %`)            | `85,08`  |     `<= 0,70` (`70 %`)      |   Sí   |
| **PRu-2-G** (Memoria, 2 GB)        |  `0,10`  |           `0,2479` (`24,79 %`)            | `85,84`  |           `0,2630` (`26,30 %`)            | `84,97`  |     `<= 0,70` (`70 %`)      |   Sí   |
| **PRu-3-G** (Disco E/S, `sda`)     |  `0,15`  |            `0,0139` (`1,39 %`)            | `99,21`  |            `0,0106` (`1,06 %`)            | `99,40`  |     `<= 0,70` (`70 %`)      |   Sí   |

- **Pico máximo de memoria `API + worker` en E2**: `0,4180 GB` (`428,0 MiB`, umbral `<= 1,00 GB`).
- **Puntaje global `P` en E1**: `95,87` (**Satisfactorio**).
- **Puntaje global `P` en E2 (oficial)**: `95,66` (**Satisfactorio**).
- **Decisión sobre la hipótesis**: **los datos apoyan la Hi** (`12/12` condiciones cumplidas y `P = 95,66 >= 60`).

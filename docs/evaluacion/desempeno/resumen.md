# Resultados oficiales — Evaluación de eficiencia de desempeño (HT-10)

- **Versión evaluada**: `v1.0.0` (congelada, commit `4b71391`)
- **Entorno**: Azure VM `Standard_B4ls_v2` (4 vCPU, 8 GB RAM, `https://www.oasisseguros.dev`) + Polygon PoS Amoy (`0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`)
- **Fecha de ejecución**: `2026-12-14` (`15:34:03Z` – `16:42:11Z`, 10 repeticiones oficiales en orden sorteado)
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
| **OP1** (Listar pólizas)   | `1 875` |      `0,2108 s`      |     `0,2780 s`     | `7 500` |      `0,1800 s`      |     `0,1911 s`     |
| **OP2** (Registrar póliza) | `1 875` |      `0,2051 s`      |     `0,2762 s`     | `7 500` |      `0,1683 s`      |     `0,1773 s`     |
| **OP3** (Registrar pago)   | `1 875` |      `0,2049 s`      |     `0,2766 s`     | `7 500` |      `0,1673 s`      |     `0,1763 s`     |
| **OP4** (Validar pago)     |  `150`  |      `0,2201 s`      |     `0,3010 s`     |  `300`  |      `0,1785 s`      |     `0,1985 s`     |
| **OP6** (Verificar recibo) | `1 875` |      `0,3298 s`      |     `0,4156 s`     | `7 500` |      `0,2844 s`      |     `0,2967 s`     |

## Medidas agregadas, recursos y puntaje global

| Medida                             | Peso `w` |                  E1 `X`                   |  E1 `s`  |                  E2 `X`                   |  E2 `s`  |           Umbral           | Cumple |
| :--------------------------------- | :------: | :---------------------------------------: | :------: | :---------------------------------------: | :------: | :------------------------: | :----: |
| **PTb-2-G** (peor P95 síncrono)    |  `0,20`  |                `0,4156 s`                 | `83,38`  |                `0,2967 s`                 | `88,13`  |        `<= 1,00 s`         |   Sí   |
| **PTb-4-G** (retorno `OP5` / 30 s) |  `0,10`  | `0,1161` _(media `3,48 s`, P95 `5,49 s`)_ | `95,36`  | `0,0958` _(media `2,88 s`, P95 `5,98 s`)_ | `96,17`  |  `X <= 1` y `P95 <= 60 s`  |   Sí   |
| **PTb-5-G** (rendimiento)          |  `0,40`  |               `5,10 sol/s`                | `100,00` |               `20,20 sol/s`               | `100,00` | `>= 0,95 λ` (`19,0 sol/s`) |   Sí   |
| **PRu-1-G** (CPU, 4 vCPU)          |  `0,05`  |            `0,0288` (`2,88 %`)            | `98,35`  |            `0,0764` (`7,64 %`)            | `95,64`  |     `<= 0,70` (`70 %`)     |   Sí   |
| **PRu-2-G** (Memoria, 8 GB)        |  `0,10`  |            `0,0763` (`7,63 %`)            | `95,64`  |            `0,0804` (`8,04 %`)            | `95,40`  |     `<= 0,70` (`70 %`)     |   Sí   |
| **PRu-3-G** (Disco E/S, `sda`)     |  `0,15`  |            `0,0215` (`2,15 %`)            | `98,77`  |            `0,0488` (`4,88 %`)            | `97,21`  |     `<= 0,70` (`70 %`)     |   Sí   |

- **Pico máximo de memoria `API + worker` en E2**: `0,4212 GB` (`421,2 MiB`, umbral `<= 1,00 GB`).
- **Puntaje global `P` en E1**: `95,51` (**Satisfactorio**).
- **Puntaje global `P` en E2 (oficial)**: `96,15` (**Satisfactorio**).
- **Decisión sobre la hipótesis**: **los datos apoyan la Hi** (`12/12` condiciones cumplidas y `P = 96,15 >= 60`).

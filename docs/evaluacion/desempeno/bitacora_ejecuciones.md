# Bitácora de ejecuciones — Evaluación de eficiencia de desempeño (HT-10)

- **Versión evaluada**: `v1.0.0` (congelada, commit `35ef1e5`)
- **Entorno**: VPS Ubuntu 24.04 LTS (`2 vCPU`, `2 GB RAM`, `30 GB NVMe`, `www.oasisseguros.dev`, monitoreo externo con `Prometheus v3.7.3`) + Polygon PoS Amoy (`0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`)
- **Semilla de orden sorteado**: `20261228` (`orden_sorteado.txt`)
- **Herramienta de carga**: `k6 v1.0.0` desde equipo externo

|  #  | Escenario | Repetición | Inicio UTC             | Inicio medición (`inicio.txt`) | Fin UTC                | Recibos ANCLADO | HTTP no-2xx | Saldo POL tras rep | Incidencias     |
| :-: | :-------: | :--------: | :--------------------- | :----------------------------- | :--------------------- | :-------------: | :---------: | :----------------: | :-------------- |
|  1  |    E1     |    rep3    | `2026-12-17T02:12:11Z` | `2026-12-17T02:13:17.691Z`     | `2026-12-17T02:18:18Z` |      30/30      |      0      |     6,5655 POL     | sin incidencias |
|  2  |    E1     |    rep1    | `2026-12-17T02:18:45Z` | `2026-12-17T02:19:52.476Z`     | `2026-12-17T02:24:53Z` |      30/30      |      0      |     6,4039 POL     | sin incidencias |
|  3  |    E2     |    rep3    | `2026-12-17T02:25:20Z` | `2026-12-17T02:26:34.765Z`     | `2026-12-17T02:31:35Z` |      60/60      |      0      |     6,0806 POL     | sin incidencias |
|  4  |    E2     |    rep4    | `2026-12-17T02:32:03Z` | `2026-12-17T02:33:17.744Z`     | `2026-12-17T02:38:18Z` |      60/60      |      0      |     5,7573 POL     | sin incidencias |
|  5  |    E1     |    rep5    | `2026-12-17T02:38:42Z` | `2026-12-17T02:39:48.777Z`     | `2026-12-17T02:44:49Z` |      30/30      |      0      |     5,5957 POL     | sin incidencias |
|  6  |    E1     |    rep4    | `2026-12-17T02:45:21Z` | `2026-12-17T02:46:28.099Z`     | `2026-12-17T02:51:28Z` |      30/30      |      0      |     5,4341 POL     | sin incidencias |
|  7  |    E2     |    rep1    | `2026-12-17T02:51:55Z` | `2026-12-17T02:53:08.920Z`     | `2026-12-17T02:58:09Z` |      60/60      |      0      |     5,1108 POL     | sin incidencias |
|  8  |    E1     |    rep2    | `2026-12-17T02:58:34Z` | `2026-12-17T02:59:39.955Z`     | `2026-12-17T03:04:40Z` |      30/30      |      0      |     4,9492 POL     | sin incidencias |
|  9  |    E2     |    rep5    | `2026-12-17T03:05:05Z` | `2026-12-17T03:06:18.682Z`     | `2026-12-17T03:11:19Z` |      60/60      |      0      |     4,6259 POL     | sin incidencias |
| 10  |    E2     |    rep2    | `2026-12-17T03:11:45Z` | `2026-12-17T03:13:00.003Z`     | `2026-12-17T03:18:00Z` |      60/60      |      0      |     4,3026 POL     | sin incidencias |

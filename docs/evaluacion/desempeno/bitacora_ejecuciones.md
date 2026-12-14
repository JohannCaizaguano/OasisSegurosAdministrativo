# Bitácora de ejecuciones — Evaluación de eficiencia de desempeño (HT-10)

- **Versión evaluada**: `v1.0.0` (congelada, commit `4b71391`)
- **Entorno**: Azure VM `Standard_B4ls_v2` (4 vCPU, 8 GB RAM, `www.oasisseguros.dev`) + Polygon PoS Amoy (`0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`)
- **Semilla de orden sorteado**: `20261228` (`orden_sorteado.txt`)
- **Herramienta de carga**: `k6 v1.0.0` desde equipo externo

|  #  | Escenario | Repetición | Inicio UTC             | Inicio medición (`inicio.txt`) | Fin UTC                | Recibos ANCLADO |       HTTP no-2xx       | Saldo POL tras rep | Incidencias                                  |
| :-: | :-------: | :--------: | :--------------------- | :----------------------------- | :--------------------- | :-------------: | :---------------------: | :----------------: | :------------------------------------------- |
|  1  |    E1     |    rep3    | `2026-12-14T15:34:03Z` | `2026-12-14T15:35:12.824Z`     | `2026-12-14T15:40:13Z` |      30/30      | 1 (tick límite OP4 #31) |     4.9533 POL     | 1 llamada límite OP4 fuera de las 30 válidas |
|  2  |    E1     |    rep1    | `2026-12-14T15:41:14Z` | `2026-12-14T15:42:24.856Z`     | `2026-12-14T15:47:25Z` |      30/30      |            0            |     4.8028 POL     | sin incidencias                              |
|  3  |    E2     |    rep3    | `2026-12-14T15:47:56Z` | `2026-12-14T15:49:15.564Z`     | `2026-12-14T15:54:15Z` |      60/60      |            0            |     4.5044 POL     | sin incidencias                              |
|  4  |    E2     |    rep4    | `2026-12-14T15:54:47Z` | `2026-12-14T15:56:08.453Z`     | `2026-12-14T16:01:08Z` |      60/60      |            0            |     4.2060 POL     | sin incidencias                              |
|  5  |    E1     |    rep5    | `2026-12-14T16:01:42Z` | `2026-12-14T16:02:53.560Z`     | `2026-12-14T16:07:54Z` |      30/30      |            0            |     4.0484 POL     | sin incidencias                              |
|  6  |    E1     |    rep4    | `2026-12-14T16:08:26Z` | `2026-12-14T16:09:37.438Z`     | `2026-12-14T16:14:37Z` |      30/30      |            0            |     3.8843 POL     | sin incidencias                              |
|  7  |    E2     |    rep1    | `2026-12-14T16:15:10Z` | `2026-12-14T16:16:34.116Z`     | `2026-12-14T16:21:34Z` |      60/60      |            0            |     3.5561 POL     | sin incidencias                              |
|  8  |    E1     |    rep2    | `2026-12-14T16:22:13Z` | `2026-12-14T16:23:23.739Z`     | `2026-12-14T16:28:24Z` |      30/30      |            0            |     3.3920 POL     | sin incidencias                              |
|  9  |    E2     |    rep5    | `2026-12-14T16:28:58Z` | `2026-12-14T16:30:20.097Z`     | `2026-12-14T16:35:20Z` |      60/60      |            0            |     3.0638 POL     | sin incidencias                              |
| 10  |    E2     |    rep2    | `2026-12-14T16:35:52Z` | `2026-12-14T16:37:11.157Z`     | `2026-12-14T16:42:11Z` |      60/60      |            0            |     2.7356 POL     | sin incidencias                              |

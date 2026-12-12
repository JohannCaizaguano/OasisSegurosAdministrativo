# Registros de sprint

El proyecto se organiza en 8 sprints de dos semanas (S1 a S8) entre el 07/09/2026 y el 23/12/2026,
con la asignación de la tabla 6-1 de [PRODUCT_BACKLOG.md](../referencia/PRODUCT_BACKLOG.md). Cada
sprint tiene un plan (`sprint-sN-plan.md`, el Sprint Backlog) y, al cerrarse, un informe
(`sprint-sN.md`). Un sprint se ejecuta en etapas secuenciales (A, B y, si se agrega trabajo a
mitad del sprint, C), cada una con su commit; las decisiones (D) y las tareas (T) se numeran de
forma continua en todo el plan.

| Sprint | Fechas             | Historias                                                                          | Plan                                             | Informe                        | Estado                                                                                                                                                                                                                               |
| ------ | ------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1     | 07/09 – 18/09/2026 | HT-01, HT-03, HT-02, HU-45                                                         | `sprint-s1-plan.md`                              | `sprint-s1.md`                 | Cerrado                                                                                                                                                                                                                              |
| S2     | 21/09 – 02/10/2026 | HU-01, HU-02, HU-03, HU-06, HU-32, HT-04, HU-04, HU-07, HU-11                      | `sprint-s2-plan.md`                              | `sprint-s2.md`                 | Cerrado                                                                                                                                                                                                                              |
| S3     | 05/10 – 16/10/2026 | HU-08, HU-09, HU-12, HU-13, HU-14, HT-13                                           | `sprint-s3-plan.md`                              | `sprint-s3.md`                 | Cerrado; HT-13 pasa a S4 como deuda                                                                                                                                                                                                  |
| S4     | 19/10 – 30/10/2026 | HT-13, HU-16, HU-18, HU-19, HU-35, HU-37, HT-14, HU-22, HU-23, HU-42, HT-15        | `sprint-s4-plan.md`, `sprint-s4-etapa-c-plan.md` | `sprint-s4.md`                 | Cerrado; HT-15.1 pasa al S7 (autor, Amoy); Etapa C (§13) pendiente de la aprobación del autor                                                                                                                                        |
| S5     | 02/11 – 13/11/2026 | HU-24, HU-25, HU-26, HT-16, HU-28, HU-36, HU-20, HU-38, HU-51                      | `sprint-s5-plan.md`                              | `sprint-s5.md`                 | Cerrado el 12/11/2026 y aceptado por el Product Owner; T22 pendiente del autor                                                                                                                                                       |
| S6     | 16/11 – 27/11/2026 | HU-05, HU-10, HU-15, HU-33, HU-34, HU-53, HT-12, HU-27, HU-29, HU-39               | `sprint-s6-plan.md`                              | `sprint-s6.md`                 | Cerrado el 27/11/2026; pendientes del autor pasan al S7; rama `feat/sprint-s6-portal-importacion`                                                                                                                                    |
| S7     | 30/11 – 11/12/2026 | HT-05, HT-06, HT-07, HT-10, HT-17, HT-18, HT-19, HU-60, HU-65, HU-66, HU-67, HU-71 | `sprint-s7-plan.md`                              | [`sprint-s7.md`](sprint-s7.md) | En curso — desarrollo local, contenedores y herramientas de evaluación completados (`v1.0.0` local); despliegue remoto (HT-06) y evaluación ISO/IEC 25023 (HT-10) pendientes de infraestructura (H4 y H6 por reprogramar con el VPS) |
| S8     | 14/12 – 25/12/2026 | HU-50, HU-31, HT-09, HT-08, HT-11, HU-52, HU-62, HU-68                             | `sprint-s8-plan.md`                              | —                              | Planificado; cierre objetivo el 23/12/2026, sujeto a la evaluación                                                                                                                                                                   |

## Replanificación documental del 06/12/2026

El backlog oficial queda en 68 elementos (49 HU y 19 HT) y 405 horas: S1–S6 conservan 48 elementos y
293 h; S7 tiene 12 elementos y 56 h; S8 tiene 8 elementos y 56 h. Se retiran catorce historias del
alcance documental vigente, se incorporan diez nuevas y HU-52 pasa al S8. No quedan elementos pendientes de asignación. La capacidad total es 430 h y la holgura acumulada de S1–S6 es 25 h; S7 y S8
usan toda su capacidad. Al cierre del S6 hay 47 elementos y 290 h terminados, por lo que quedan 21
elementos y 115 h pendientes, incluida HT-15. La nueva v1.0.0 se etiqueta al terminar el código del
S7 y se congela durante la medición; despliegue y evaluación quedan por reprogramar según la
disponibilidad del VPS.

Las ramas y los commits de S1 a S3 conservan los nombres con que se crearon, uno por etapa
(`feat/sprint-01-…` a `feat/sprint-05-…`); cada informe indica qué rama y qué commit corresponde a
cada etapa.

## Esfuerzo estimado y real

Horas reales estimadas por el autor a partir de la parte de la capacidad de cada sprint dedicada
al proyecto, porque no se registraron las horas trabajadas (tabla 3-45 del trabajo de titulación).
Los informes de sprint siguen reportando solo horas de backlog.

| Sprint      | Horas estimadas | Horas reales                       | % de lo estimado |
| ----------- | --------------- | ---------------------------------- | ---------------- |
| S1          | 46              | 31,5                               | 68,5 %           |
| S2          | 47              | 29,0                               | 61,7 %           |
| S3          | 49              | 35,5                               | 72,4 %           |
| S4          | 54              | 49,8                               | 92,2 %           |
| S5          | 43              | 32,0                               | 74,4 %           |
| Total S1–S5 | 239             | 177,8                              | 74,4 %           |
| S6          | 54              | se registran en la revisión del S7 | —                |

Al cierre del S6 quedaban 146 h del alcance anterior (la HT-15 sigue pendiente). Tras la
replanificación del 06/12/2026 quedan 115 h: 56 para el S7, 56 para el S8 y 3 de HT-15.

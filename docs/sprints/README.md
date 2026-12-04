# Registros de sprint

El proyecto se organiza en 8 sprints de dos semanas (S1 a S8) entre el 07/09/2026 y el 23/12/2026,
con la asignación de la tabla 6-1 de [PRODUCT_BACKLOG.md](../referencia/PRODUCT_BACKLOG.md). Cada
sprint tiene un plan (`sprint-sN-plan.md`, el Sprint Backlog) y, al cerrarse, un informe
(`sprint-sN.md`). Un sprint se ejecuta en etapas secuenciales (A, B y, si se agrega trabajo a
mitad del sprint, C), cada una con su commit; las decisiones (D) y las tareas (T) se numeran de
forma continua en todo el plan.

| Sprint | Fechas             | Historias                                                                   | Plan                                             | Informe        | Estado                                                                                            |
| ------ | ------------------ | --------------------------------------------------------------------------- | ------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------- |
| S1     | 07/09 – 18/09/2026 | HT-01, HT-03, HT-02, HU-45                                                  | `sprint-s1-plan.md`                              | `sprint-s1.md` | Cerrado                                                                                           |
| S2     | 21/09 – 02/10/2026 | HU-01, HU-02, HU-03, HU-06, HU-32, HT-04, HU-04, HU-07, HU-11               | `sprint-s2-plan.md`                              | `sprint-s2.md` | Cerrado                                                                                           |
| S3     | 05/10 – 16/10/2026 | HU-08, HU-09, HU-12, HU-13, HU-14, HT-13                                    | `sprint-s3-plan.md`                              | `sprint-s3.md` | Cerrado; HT-13 pasa a S4 como deuda                                                               |
| S4     | 19/10 – 30/10/2026 | HT-13, HU-16, HU-18, HU-19, HU-35, HU-37, HT-14, HU-22, HU-23, HU-42, HT-15 | `sprint-s4-plan.md`, `sprint-s4-etapa-c-plan.md` | `sprint-s4.md` | Cerrado; HT-15.1 pasa al S7 (autor, Amoy); Etapa C (§13) pendiente de la aprobación del autor     |
| S5     | 02/11 – 13/11/2026 | HU-24, HU-25, HU-26, HT-16, HU-28, HU-36, HU-20, HU-38, HU-51               | `sprint-s5-plan.md`                              | `sprint-s5.md` | Cerrado el 12/11/2026 y aceptado por el Product Owner; T22 pendiente del autor                    |
| S6     | 16/11 – 27/11/2026 | HU-05, HU-10, HU-15, HU-33, HU-34, HU-53, HT-12, HU-27, HU-29, HU-39        | `sprint-s6-plan.md`                              | `sprint-s6.md` | Cerrado el 27/11/2026; pendientes del autor pasan al S7; rama `feat/sprint-s6-portal-importacion` |
| S7     | 30/11 – 11/12/2026 | HT-05, HT-06, HT-07, HT-10                                                  | `sprint-s7-plan.md`                              | —              | En curso                                                                                          |
| S8     | 14/12 – 25/12/2026 | HU-50, HU-31, HT-09, HT-08, HT-11                                           | `sprint-s8-plan.md`                              | —              | Planificado; el proyecto cierra el 23/12/2026                                                     |
| S9     | —                  | —                                                                           | `sprint-s9-plan.md` (solo el aviso de retiro)    | —              | Retirado (replanificación del 04/12/2026)                                                         |

## Replanificación del 04/12/2026

El proyecto pasa de 9 a 8 sprints y cierra el 23/12/2026 en lugar del 08/01/2027. S1 a S6 no
cambian (293 h). El S7 es «Liberación y evaluación» (HT-05, HT-06, HT-07 y HT-10; 48 h) y el S8,
«Pagos notificados, aceptación y entrega» (HU-50, HU-31, HT-09, HT-08 y HT-11; 43 h). Con la
aceptación del Product Owner, 15 elementos (74 h) pasan a una versión posterior: HU-17, HU-21,
HU-30, HU-40, HU-46, HU-47, HU-41, HU-43, HU-44, HU-52 y HU-54 a HU-58. Se planifican 57 de los 72
elementos del backlog v1.9 (384 h; el alcance original era de 67 elementos y 436 h) con 430 h de
capacidad y 46 h de holgura. La justificación es la regla del plan para los riesgos «fecha de cierre
sin margen» y «desvío acumulado»: se difieren primero las BAJA y se renegocian las MEDIA con el
Product Owner. Es la segunda materialización del riesgo R5 (la primera fue el 07/10/2026). Lo que
hay en `main` al cerrar el S6 se etiqueta `v1.0.0` y es la versión evaluada; lo del S8 sale como
`v1.1.0`. Los pendientes del autor del S4 y del S6 pasan al S7.

Las ramas y los commits de S1 a S3 conservan los nombres con que se crearon, uno por etapa
(`feat/sprint-01-…` a `feat/sprint-05-…`); cada informe indica qué rama y qué commit corresponde a
cada etapa.

## Esfuerzo estimado y real

Horas reales estimadas por el autor a partir de la parte de la capacidad de cada sprint dedicada
al proyecto, porque no se registraron las horas trabajadas (tabla 3-40 del trabajo de titulación).
Los informes de sprint siguen reportando solo horas de backlog.

| Sprint | Horas estimadas | Horas reales | % de lo estimado |
| ------ | --------------- | ------------ | ---------------- |
| S1     | 46              | 31,5         | 68,5 %           |
| S2     | 47              | 29,0         | 61,7 %           |
| S3     | 49              | 35,5         | 72,4 %           |
| S4     | 54              | 49,8         | 92,2 %           |
| S5     | 43              | 32,0         | 74,4 %           |
| Total  | 239             | 177,8        | 74,4 %           |

Al cierre del S5 quedaban 200 h del Product Backlog, 3 h más que las planificadas, porque la HT-15
sigue pendiente.

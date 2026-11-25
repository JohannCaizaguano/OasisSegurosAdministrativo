# Sprint S6 — Implementación de Claroscuro v2 (plan complementario)

- **Encargo:** pedido del autor el 22/11/2026. Lleva la SPA al diseño final aprobado el 05/11/2026
  ([ADR-030](../adr/ADR-030-colores-alineados-con-la-landing.md) y
  [ADR-031](../adr/ADR-031-diseno-final-claroscuro-v2.md)), que el S5 dejó «aprobado, no
  implementado». La base es el inventario de [`docs/diseno/README.md`](../diseno/README.md).
- **Historias:** ninguna nueva. Refina HT-13 Sistema de diseño y las pantallas que ya entregaron
  S2–S5. Las historias de S6 ([sprint-s6-plan.md](sprint-s6-plan.md)) siguen siendo el alcance
  funcional del sprint.
- **Horas:** no suman al backlog (D23 de S6); el tamaño se da en tallas (S, M, L) en la sección 4.
- **Fechas:** dentro del S6 (16/11 – 27/11/2026, tabla 6-1). El plan no fija fechas por etapa; el autor
  decide en D0 qué etapas caben y cuáles pasan al S7.
- **Rama:** `feat/sprint-s6-diseno-claroscuro-v2`, aparte de `feat/sprint-s6-portal-importacion`.
  Un solo commit y un solo PR por rama. **Sin push ni PR**: los hace el autor.
- **Ejecuta:** la sesión principal con `subagent-driven-development` y los agentes de
  `.opencode/agents/` (modelo sonnet). Las reglas de ejecución son las de la sección 0 de
  [sprint-s6-plan.md](sprint-s6-plan.md).

Este plan sigue el molde de [sprint-s4-etapa-c-plan.md](sprint-s4-etapa-c-plan.md). Las reglas
generales están en `AGENTS.md`, el mapa técnico en `CLAUDE.md` y las reglas de los módulos del API en
`apps/api/src/modules/README.md`. Si algo de este plan contradice `docs/referencia/`, gana la
referencia: detente y repórtalo.

## 0. Reglas de ejecución

1. **El diseño aún no está congelado.** El autor sigue revisando el prototipo. Ningún agente arranca
   una etapa por su cuenta: la sesión principal pide el «congelado» de la etapa D0 y, después, el
   «aprobado» de cada punto de control (D1, D3, D5). Si el autor cambia el diseño, cambian primero
   `apps/web/DESIGN.md` y el prototipo, y de ahí el código. Gana `DESIGN.md` sobre el prototipo.
2. **Cada etapa deja la SPA en verde y entregable.** Las etapas D1 a D4 son reversibles por separado:
   si el autor cambia de idea a mitad de camino, lo ya hecho no se tira.
3. **Sin dependencias nuevas** (ponytail): `lucide-react`, Radix y HTML nativo. Si una pantalla pide
   algo más, se anota y decide el autor.
4. **Solo interfaz.** Los cambios de API o del esquema se limitan a D5 y a lo que tenga
   historia en `PRODUCT_BACKLOG.md`; lo demás se difiere. Un cambio fuera de la carpeta del agente se
   reporta, no se hace.
5. **Pruebas:** TDD en la lógica nueva; las pruebas que hoy miran clases se actualizan en la misma
   tarea que cambia la clase. Mientras se itera se corren solo las afectadas; la suite completa,
   `diseno.spec.ts` y Playwright, una vez al cierre.
6. **Impeccable** para todo el trabajo visual, sobre `apps/web/DESIGN.md`. No se improvisa nada que
   el documento ya defina.

### 0.1 Agentes

| Agente            | Edita                                              | Etapas |
| ----------------- | -------------------------------------------------- | ------ |
| sesión principal  | ledger, capturas, puntos de control y commit       | D0–D6  |
| `frontend-spa`    | `apps/web/src/` (salvo `contratos/`)               | D1–D5  |
| `contrato-shared` | `packages/shared/src/` y `apps/web/src/contratos/` | D5     |
| `backend-api`     | `apps/api/src/` y `apps/api/prisma/`               | D5     |
| `verificador`     | `apps/api/test/` y `apps/web/e2e/`                 | D6     |
| `documentacion`   | `docs/`, `CLAUDE.md`, `AGENTS.md` y los `README`   | D0, D6 |
| `revisor`         | nada (solo lectura)                                | D6     |

## 1. Alcance: todo lo que Claroscuro v2 cambia y hoy no está en el código

Fuente: inventario de `docs/diseno/README.md` (secciones 1 a 4). Cada fila va a una etapa.

| Bloque                  | Qué se implementa                                                                                                                                                                                                                                                                                                                                           | Etapa |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Tokens                  | Paleta de la landing en `index.css` (hueso `#f0efed`, tinta `#1e1e1e`, ladrillo, enlace `#8a6630`, noche `#1e1e1e`), `--primary-hover`, sombras y filo de noche                                                                                                                                                                                             | D1    |
| Botón                   | `primary` en tinta; variante `dorado` solo sobre noche; quitar `shadow-oro-login`; `PanelCliente` y `LoginPage` ajustados                                                                                                                                                                                                                                   | D1    |
| Contraste y pruebas     | Recalcular contrastes en `diseno.spec.ts` y en las pruebas que miran clases (`Button`, `RielPersonal`, `AppLayout`)                                                                                                                                                                                                                                         | D1    |
| Navegación del personal | `CabeceraPersonal` (línea fija), `BuscadorGlobal`, `MenuAvisos`; riel reordenado y agrupado (Inicio, Clientes, Pólizas, Pagos, Cartera, Recibos, Reportes y Admin.; «Reportes» entra cuando exista, S8) y sin avatar. «Verificar recibo» deja de ser un ítem: el verificador queda arriba de Recibos; Aseguradoras, Usuarios y Bitácora pasan al hub Admin. | D2    |
| Listas                  | `FranjaCifras`, `ListaDatos` con celda de identidad y avatar, `RamosApilados`, plazo en texto, «En mora» junto al estado, columnas secundarias ocultas bajo 760 px                                                                                                                                                                                          | D2    |
| Paginación              | `Paginacion` con números, «Mostrando a–b de n» y 8 filas por página en todas las listas                                                                                                                                                                                                                                                                     | D2    |
| Ventanas modales        | `VentanaDetalle` de cliente y póliza con `LineaTiempo` y cuotas; `DialogoCliente` y `DialogoPoliza` con ayuda de campo, validación y vista previa del plan                                                                                                                                                                                                  | D3    |
| Pantallas del personal  | Clientes, Pólizas, Pagos, Cartera y Recibos con franja, buscador y verificador arriba; Inicio con `RegistroRapido`, por validar y vencimientos de la semana                                                                                                                                                                                                 | D3    |
| Cuenta                  | `MiCuenta` (datos, contraseña con requisitos en vivo, sesiones) y «Cuenta» del portal (mis datos y cambiar contraseña)                                                                                                                                                                                                                                      | D4    |
| Ingreso                 | Pie legal; recuperar con un paso real y bloqueo tras 5 intentos (visual; la lógica es de S7)                                                                                                                                                                                                                                                                | D4    |
| Administración          | Hub **Admin.** con pestañas (Usuarios, Anclaje, Sistema, Bitácora, Catálogos, Seguridad) que reúne `UsuariosPage`, `BitacoraPage`, `AseguradorasPage` y `SaludAnclaje`; la pestaña `SistemaAdmin` (servicios, tareas programadas, recordatorios) es propuesta, sujeta a D5                                                                                  | D4    |
| Brechas de datos        | Solo las que tengan historia (D5)                                                                                                                                                                                                                                                                                                                           | D5    |
| Capturas y PDF          | `imprimir.mjs --spa <carpeta>` con capturas de la SPA; `README` de diseño y notas de `AGENTS.md` y `CLAUDE.md`                                                                                                                                                                                                                                              | D6    |

**Decisiones del diseño que no se reabren** (`docs/diseno/README.md` §5): sin selección múltiple, sin
«Siniestros», sin recordatorios por SMS, hueso como fondo de trabajo y ventana modal en lugar de hoja
lateral. Si el autor las cambia en D0, se anota aquí.

**Fuera de alcance:** cualquier pantalla que el prototipo muestre y el backlog no pida (exportar listas
a CSV distintas de HU-21, selector de idioma, etc.); se anotan como deuda en el informe.

## 2. Relación con el plan funcional de S6

Las tareas de interfaz de S6 (T16 a T20: cuentas y política, ficha, importación, solicitudes, portal)
crean pantallas nuevas. Si salen antes que la v2, se construyen con el diseño del S4 y se rehacen.

**Decisión pendiente del autor (D0.3):**

| Opción                                                           | Efecto                                                                                         |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A. D1 y D2 primero, luego T16–T20 sobre la base v2 (recomendada) | Las pantallas nuevas nacen en v2; la ficha de T17 es la `VentanaDetalle` de D3. Sin retrabajo. |
| B. S6 funcional primero, v2 después                              | S6 no se retrasa por el diseño; T16–T20 se rehacen en D3–D4, con costo duplicado.              |
| C. Solo D1 (tokens y botón) antes de T16–T20; el resto, después  | T16–T20 heredan paleta y botón sin esperar los componentes; el layout se ajusta luego.         |

Con cualquier opción, T16–T20 de [sprint-s6-plan.md](sprint-s6-plan.md) deben leer «botón principal»
(tinta) donde hoy dicen «botón dorado»: el dorado queda solo para paneles de noche.

## 3. Etapas

### D0. Congelado del diseño (sesión principal y `documentacion`)

1. El autor revisa el prototipo (`docs/diseno/prototipo/index.html`) y lista lo que cambia. Cada
   cambio actualiza `DESIGN.md`, el sidecar `.impeccable/design.json`, el prototipo y las capturas
   antes de tocar la SPA.
2. Si el cambio altera una decisión de ADR-030 o ADR-031, se escribe un ADR corto nuevo (siguiente
   número libre) y se agrega a la tabla 11-1 de `ARQUITECTURA.md` y a `docs/adr/README.md`.
3. El autor elige la opción A, B o C de la sección 2 y confirma qué propuestas del prototipo entran
   (`SistemaAdmin`, recordatorios, exportar).
4. **Salida:** «diseño congelado» del autor. Sin él no empieza D1.

### D1. Tokens y botón (`frontend-spa`, talla S)

- **Archivos:** `src/index.css`, `components/ui/button.tsx` (+test), `PanelCliente.tsx`,
  `LoginPage.tsx`, `e2e/diseno.spec.ts` y las pruebas de contraste.
- **Hecho cuando:** los valores de `docs/diseno/README.md` («Tokens finales») están en `index.css`;
  `primary` es tinta con hover `#3a3631`; `dorado` existe y solo lo usa el héroe de noche; el enlace
  sobre el lienzo da 4,5:1; `bg-red-500` y `bg-white` siguen sin generar CSS.
- **Pruebas primero:** `Button` expone las variantes `primary` y `dorado`; ninguna pantalla con fondo
  claro usa `dorado`.

### D2. Navegación y listas (`frontend-spa`, talla L)

- **Archivos:** `components/layout/` (`CabeceraPersonal`, `BuscadorGlobal`, `MenuAvisos`,
  `RielPersonal`, `AppLayout`, `MenuUsuario`), `components/` (`FranjaCifras`, `ListaDatos`,
  `Paginacion`, `RamosApilados`; `TablaDatos` migra o se retira), las listas de `features/`.
- **Orden interno:** `Paginacion` y `ListaDatos` primero (las usan todas las listas), después
  `FranjaCifras`, y al final la cabecera con buscador y avisos.
- **Buscador y avisos:** en esta etapa se alimentan de lo que el API ya ofrece (listas con `q`,
  conteos de pagos por validar, cuotas vencidas y anclaje). Una ruta nueva solo si D5 la
  autoriza.
- **Hecho cuando:** el personal navega con el riel reordenado; todas las listas paginan con números
  y 8 filas; en 360 px no hay desborde; el foco es visible y los objetivos del portal siguen en
  44 × 44 px.
- **Pruebas primero:** `Paginacion` (números, «Mostrando a–b de n», límites); `ListaDatos` (identidad,
  plazo, «En mora»); `RielPersonal` (orden y sin avatar); `FranjaCifras` filtra su lista.
- **Punto de control D1–D2 (sesión principal):** capturas a 1280 y 360 px del inicio y de las listas;
  espera el «aprobado» del autor.

### D3. Ventanas, formularios y pantallas del personal (`frontend-spa`, talla L)

- **Archivos:** `features/clientes/`, `features/polizas/`, `features/pagos/`, `features/cartera/`,
  `features/recibos/`, `features/dashboard/`, `components/VentanaDetalle.tsx`,
  `components/LineaTiempo.tsx`.
- **Ventana de cliente y de póliza:** modal con actividad y cuotas; reemplaza `PolizaDetallePage` y la
  ficha en página (la ficha de HU-10 de S6 nace aquí si se eligió la opción A). `PlanCuotasDialog` se
  integra en la ventana de póliza.
- **Diálogos de alta:** `DialogoCliente` y `DialogoPoliza` con ayuda de campo, validación de cédula o
  RUC (`@oasis/shared`) y vista previa del plan con `proponerPlanCuotas`.
- **Inicio:** `RegistroRapido` (la página completa de pago sigue para adjuntar comprobante), por
  validar y vencimientos de la semana desde `GET /cuotas`.
- **Hecho cuando:** las rutas viejas redirigen a la ventana o se retiran sin enlaces rotos; los
  filtros de Pagos y Cartera siguen en la URL (`useFiltrosEnUrl`).
- **Pruebas primero:** la ventana abre y cierra con Esc sin perder el combobox abierto; el diálogo
  de póliza muestra la vista previa y bloquea con plan que no cuadra (RN-15).
- **Punto de control D3:** capturas de Clientes, Pólizas, Pagos, Cartera, Recibos e Inicio; espera
  «aprobado».

### D4. Cuenta, ingreso y administración (`frontend-spa`, talla M)

- **Hub de administración:** una página **Admin.** con las pestañas del diseño; cada pestaña reutiliza la página que ya existe. Las rutas viejas (`/usuarios`, `/bitacora`, `/aseguradoras` y `/recibos/verificar`) redirigen al hub o a Recibos, sin enlaces rotos. Solo se muestran las pestañas que el API soporta hoy.
- **Archivos:** `features/auth/`, `features/usuarios/` (`MiCuenta`, `SesionesAbiertas`), `features/auditoria/` y `features/aseguradoras/` (pestañas del hub),
  `features/portal/` (cuenta del cliente), `features/dashboard/` (`SistemaAdmin`), `router.tsx`,
  `MenuUsuario.tsx` y `BarraInferiorCliente.tsx`.
- **Alcance real:** solo lo que el API soporta hoy. Segundo factor, recuperar contraseña de verdad y
  la lista de sesiones llegan en S7/S8 (ADR-027, HU-52): aquí se construye el diseño con los datos
  actuales y las secciones que dependen de ellos se marcan con `ponytail:` o se omiten.
- **Pruebas primero:** los requisitos de la contraseña se evalúan en vivo con los esquemas de
  `@oasis/shared`; el CLIENTE no ve nada de administración.

### D5. Brechas de API y datos (`contrato-shared` y `backend-api`, talla S, condicional)

Solo si el autor lo autoriza en D0 y la historia está en el backlog. Cada ruta lleva `@Roles`, y las
mutaciones `@Auditar`.

| Brecha                              | Historia o destino                                                | Decisión por defecto                                                   |
| ----------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Búsqueda global                     | HU-09 solo clientes (S3); la búsqueda sin tildes llega en S6 (D8) | Buscar con las listas existentes (`q`); pólizas y recibos sin historia |
| Avisos de la campana                | Se derivan de conteos existentes                                  | Sin ruta nueva                                                         |
| Dirección del cliente               | Sin historia                                                      | Diferir                                                                |
| Cargo del usuario                   | Sin historia                                                      | Diferir                                                                |
| Sesiones abiertas                   | HU-52 (S8) y ADR-016                                              | Diferir a S8                                                           |
| Estado de servicios y tareas a mano | Sin historia; HU-37 (S4) ya corre solo y HU-40 (S9) es el aviso   | Diferir                                                                |
| Recordatorios de cuota              | HU-40 (S9)                                                        | Diferir a S9                                                           |
| Exportar listas                     | HU-21 (S8) solo pagos                                             | Diferir                                                                |

### D6. Evidencia, documentación y cierre (`verificador`, `revisor`, `documentacion`, sesión principal)

1. `verificador`: `PANTALLAS` de `e2e/diseno.spec.ts` suma Clientes, Pólizas, Mi cuenta y Sistema;
   axe `wcag2a`/`wcag2aa` con la paleta nueva; sin desborde a 360 px; recursos del mismo origen.
   Corre Playwright completo.
2. `revisor`: una ronda sobre la rama contra este plan, `DESIGN.md` y las reglas de AGENTS.md.
3. **Definición de Terminado:** `pnpm lint`, `format:check`, `typecheck`, `deps:check`, `test`,
   `build`, e2e del API y de la SPA, y Compose, en verde. Comparar el tamaño del chunk contra el
   cierre del S5 y reportarlo.
4. Capturas de la SPA con `imprimir.mjs --spa`, para el PDF de `docs/diseno/`.
5. `documentacion`: `CLAUDE.md` y `AGENTS.md` dejan de decir «aprobado, no implementado» y el mapa
   técnico de la SPA describe los componentes nuevos; `apps/web/DESIGN.md` quita su aviso de «SPA
   sin implementar»; ADR-030 y ADR-031 pasan a «implementado»; `docs/diseno/README.md` pasa de
   «sin implementar» a «implementado» y retira el inventario; el informe del sprint recoge este
   trabajo como «trabajo fuera del plan», con evidencia, desvíos y deuda.
6. Un solo commit (`feat(web)`, descripción en español). El autor hace el push y el PR.

## 4. Orden, tamaño y dependencias

| Etapa | Depende de         | Talla | Punto de control del autor |
| ----- | ------------------ | ----- | -------------------------- |
| D0    | —                  | S     | «diseño congelado»         |
| D1    | D0                 | S     | —                          |
| D2    | D1                 | L     | «aprobado» D1–D2           |
| D3    | D2                 | L     | «aprobado» D3              |
| D4    | D2 (y D3 en rutas) | M     | —                          |
| D5    | D0 (condicional)   | S     | —                          |
| D6    | D3, D4, D5         | M     | «aprobado» final           |

D4 y D5 pueden correr en paralelo con D3 si tocan carpetas distintas. Con la opción A, D1 y D2 son
el único camino crítico antes de S6 T16–T20.

## 5. Riesgos

| Riesgo                                                                                                  | Mitigación                                                                                      |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| El autor cambia el diseño después de D2                                                                 | Congelado en D0 y puntos de control; los cambios entran por `DESIGN.md` primero                 |
| La v2 y S6 chocan en las mismas pantallas (ficha, portal, cuenta)                                       | Decisión A/B/C en D0.3 y la nota de la sección 2                                                |
| Las pruebas que miran clases se rompen en cadena                                                        | Se actualizan en la tarea que cambia la clase; D1 corre `Button`, riel y layout antes de seguir |
| El prototipo muestra datos que el API no tiene (cargo, dirección, sesiones)                             | D5: diferir lo que no tenga historia; no inventar campos                                        |
| Crecimiento del chunk de la SPA (860,97 kB al cierre del S5)                                            | Medir en D6; sin `lazy` hasta tener un número que lo justifique                                 |
| La fase no cabe en lo que queda del S6 (el sprint termina el 27/11)                                     | D0 fija la línea de corte; D1 y D2 son reversibles por separado y D3 a D6 pueden pasar al S7    |
| Reagrupar el riel rompe enlaces y e2e (`/usuarios`, `/bitacora`, `/aseguradoras`, `/recibos/verificar`) | Redirecciones en D4 y revisión de `diseno.spec.ts` y de las rutas en D6                         |
| El alcance crece solo (pedido tras pedido de ajuste visual)                                             | Un pedido que agranda el trabajo se estima antes y decide el autor (lección de S4, etapa C)     |

## 6. Prompt de arranque

```
Ejecuta docs/sprints/sprint-s6-diseno-plan.md. Lee antes AGENTS.md, CLAUDE.md,
apps/web/DESIGN.md y docs/diseno/README.md. Empieza por D0: pídeme el «diseño congelado» y mi
elección A/B/C de la sección 2; no escribas código antes. Luego sigue las etapas en orden, cada una
con el agente de su área (model sonnet), y detente en cada punto de control hasta que diga
«aprobado». Sin push ni PR.
```

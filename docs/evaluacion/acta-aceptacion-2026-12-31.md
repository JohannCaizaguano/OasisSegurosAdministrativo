# Acta de pruebas de aceptación — Oasis Seguros (`HT-09`)

- **Proyecto:** Sistema de Registro de Pagos de Primas (SRPP) — Oasis Seguros
- **Fecha de la sesión:** 31 de diciembre de 2026
- **Versión evaluada:** SRPP `v1.1.0` (despliegue en `https://www.oasisseguros.dev`)
- **Guion aplicado:** `docs/evaluacion/guion-aceptacion.md`
- **Participantes:**
  - **José Khipo** — Product Owner / representante de Oasis Seguros
  - **Johann Caizaguano** — Desarrollador del sistema
- **Dictamen:** **Aprobado** (sin incidencias bloqueantes)

## 1. Importación de datos reales (`HT-09.2`, D11)

Durante la sesión se cargaron datos reales de la cartera de Oasis Seguros utilizando el flujo de importación del sistema, registrando únicamente conteos agregados (sin incluir datos personales en este documento ni en el repositorio):

| Entidad  | Registros cargados | Observaciones                                         |
| -------- | -----------------: | ----------------------------------------------------- |
| Clientes |                 16 | Carga completada y verificada en la lista de clientes |

## 2. Resultado de la verificación funcional

Se recorrieron los flujos principales del sistema conforme al guion de aceptación (`docs/evaluacion/guion-aceptacion.md`):

- **Gestión de usuarios, seguridad y cuentas:** inicio de sesión, control por roles, registro de último ingreso (`HU-62`), recuperación de contraseña (`HU-31`) y protección de cuentas del personal con segundo factor TOTP (`HU-52`).
- **Gestión de clientes y pólizas:** alta, búsqueda, numeración automática (`HU-65`), consulta por vencer (`HU-67`), plan de cuotas y renovación de pólizas con enlace recíproco (`HU-68`).
- **Gestión de pagos y recibos verificables:** registro manual, carga de pagos notificados por la aseguradora (`HU-50`), validación individual y por lote/carga (`HU-71`), emisión de recibo digital verificable anclado en Polygon PoS Amoy, consulta desde el portal del cliente e impresión con código QR.
- **Auditoría y cartera:** bitácora de acciones, reporte de cartera y panel de indicadores.

## 3. Incidencias registradas

No se registraron incidencias bloqueantes durante la sesión.

## 4. Aceptación

El Product Owner **José Khipo** aprobó el incremento del Sprint 8 y la verificación funcional del sistema el **31 de diciembre de 2026**. _(La constancia firmada se archiva fuera del repositorio conforme a D14.)_

# C4 · Nivel 1: Contexto

Oasis Seguros es un bróker de seguros ecuatoriano. El sistema administrativo gestiona
clientes, pólizas, pagos y recibos verificables en blockchain: cuando un operador valida un
pago, el sistema emite un recibo y ancla su hash en Polygon PoS (testnet Amoy). Solo el
personal de Oasis Seguros y sus clientes usan el sistema, siempre con inicio de sesión; el
cliente consulta sus pólizas y pagos y verifica sus recibos. Las aseguradoras no son
usuarias: son datos de referencia de las pólizas (ADR-015).

La verificación (`GET /api/v1/recibos/:codigo/verificacion`) admite al personal y al CLIENTE,
que solo verifica sus propios recibos (HU-28, S5).

```mermaid
flowchart LR
  operador["OPERADOR / ADMIN<br/>(personal del bróker)"]
  cliente["CLIENTE<br/>(asegurado)"]
  web["Sitio web de Oasis Seguros<br/>[Sistema externo · proyecto independiente]<br/>botón Iniciar sesión"]
  sistema["Sistema Oasis Seguros<br/>[Software]<br/>SPA + API + worker<br/>+ PostgreSQL + Redis"]
  polygon["Polygon PoS (Amoy)<br/>[Sistema externo]<br/>Contrato RegistroRecibos"]
  explorador["Polygonscan (Amoy)<br/>[Sistema externo]"]
  rpc["Proveedor RPC<br/>[Sistema externo]"]
  correo["Servicio de correo SMTP<br/>[Sistema externo]<br/>Brevo en producción"]
  respaldos["Backblaze B2<br/>[Sistema externo]<br/>Respaldos cifrados"]

  operador -- "HTTPS: gestiona clientes,<br/>pólizas, pagos y recibos" --> sistema
  cliente -- "HTTPS con sesión: consulta pólizas, cuotas y pagos<br/>y verifica sus recibos" --> sistema
  web -- "enlace Iniciar sesión" --> sistema
  sistema -- "viem: registrar(id, hash), anular, verificar" --> polygon
  sistema -- "JSON-RPC (fallback)" --> rpc
  sistema -- "SMTP con TLS: avisos de cuenta y pagos" --> correo
  sistema -- "restic: respaldos cifrados" --> respaldos
  sistema -- "enlaces a transacciones" --> explorador

  note["Regla crítica: en la cadena solo viajan<br/>idOnchain (bytes32) y hashRecibo (bytes32).<br/>Ningún dato personal."]
  sistema --- note
```

## Actores y necesidades

| Actor    | Necesidad                                                                                  |
| -------- | ------------------------------------------------------------------------------------------ |
| ADMIN    | Administrar el sistema, reintentar/anular anclajes, ver métricas.                          |
| OPERADOR | Registrar clientes, pólizas y pagos; validar pagos para emitir recibos; verificar recibos. |
| CLIENTE  | Consultar sus pólizas, cuotas y pagos y verificar sus propios recibos.                     |

## Sistemas externos

- **Polygon PoS / Amoy**: red donde vive el contrato inmutable `RegistroRecibos`.
- **Proveedor RPC**: acceso JSON-RPC (con URL de respaldo configurable).
- **Polygonscan Amoy**: explorador de bloques para los enlaces de cada transacción.
- **Servicio de correo SMTP**: Mailpit en desarrollo y Brevo en producción; el worker envía los
  avisos de cuenta y de pago (ADR-023).
- **Backblaze B2**: destino de los respaldos cifrados con restic (ADR-026).
- **Sitio web de Oasis Seguros**: proyecto independiente; su botón Iniciar sesión dirige a la SPA.

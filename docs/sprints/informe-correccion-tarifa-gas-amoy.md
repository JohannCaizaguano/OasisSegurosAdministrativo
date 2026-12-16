# Corrección de la tarifa de gas en Polygon Amoy

- **Fecha de verificación:** 16/12/2026.
- **Archivo corregido:** `apps/api/src/modules/recibos/infrastructure/blockchain/viem-registro-recibos.adapter.ts`.
- **Pruebas nuevas:** `apps/api/src/modules/recibos/infrastructure/blockchain/viem-registro-recibos.adapter.spec.ts`.
- **Versión:** se mantiene `v1.0.0` (sección 5).

## 1. Problema

`enviarRegistro` y `anular` enviaban la transacción con
`wallet.writeContract({ maxFeePerGas: parseGwei(String(opciones.maxFeePerGasGwei)) })` sin
`maxPriorityFeePerGas`. Con `MAX_FEE_PER_GAS_GWEI=65` y un RPC que sugería una propina de
`176.938822139` gwei, viem rechazaba el envío con:

```text
ContractFunctionExecutionError: maxFeePerGas cannot be less than the maxPriorityFeePerGas (176.938822139 gwei)
```

## 2. Cambio aplicado

En ambos métodos el adaptador:

1. Calcula `maxFeePerGas` desde `opciones.maxFeePerGasGwei`.
2. Obtiene la propina sugerida con `publicClient.estimateFeesPerGas()`; si la llamada falla o no
   devuelve `maxPriorityFeePerGas`, usa `1n` wei como propina mínima.
3. Lee `baseFeePerGas` del último bloque con `getBlock({ blockTag: 'latest' })`; si falla, el
   tope queda en `maxFeePerGas`.
4. Acota `maxPriorityFeePerGas` para que no supere `maxFeePerGas` ni
   `maxFeePerGas - baseFee` cuando `baseFee < maxFeePerGas`, con un mínimo positivo de `1n` wei.
5. Pasa `maxFeePerGas` y `maxPriorityFeePerGas` a `wallet.writeContract(...)`, en
   `enviarRegistro` y `anular`.

No cambian puertos, variables de entorno, contrato ni versión.

**Rendimiento:** sin cambios en el gas on-chain ni en el contrato. En el worker se agregan dos
lecturas RPC (`estimateFeesPerGas` y `getBlock`) antes de firmar, despreciables frente a la espera
de confirmación.

## 3. Pruebas y verificación local

| Comprobación                                          | Resultado                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm --filter @oasis/api test viem-registro-recibos` | 6/6 pruebas en verde                                          |
| `pnpm --filter @oasis/api test`                       | 137 suites / 785 pruebas en verde                             |
| `pnpm lint`                                           | 0 errores (3 avisos previos de `react-refresh` en `apps/web`) |
| `pnpm typecheck`                                      | 4 paquetes en verde (ejecutado aislado)                       |
| `pnpm deps:check`                                     | 0 violaciones (501 módulos, 2 111 dependencias)               |
| `pnpm build`                                          | verde                                                         |

Las 6 pruebas de `viem-registro-recibos.adapter.spec.ts` cubren: propina normal conservada; pico de
propina acotado en `enviarRegistro`; pico de propina acotado en `anular`; acotado por `baseFee`;
fallback sin `maxPriorityFeePerGas`; fallback cuando `estimateFeesPerGas` no está soportado.

Los archivos de este cambio y este informe cumplen Prettier; `pnpm format:check` global no queda
limpio por archivos del autor fuera del alcance (`docs/despliegue.md` y scripts temporales).

## 4. Verificación real en Polygon Amoy (16/12/2026)

Ejecutada con el adaptador real, `MAX_FEE_PER_GAS_GWEI=65` y el contrato vigente.

| Campo               | Valor                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| Red / chainId       | Polygon Amoy / `80002`                                                                               |
| Contrato            | `0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`                                                         |
| Cuenta operadora    | `0xc2e786e2dcf1c516539e4b3183e4e5b2e0fd6f21`                                                         |
| `idOnchain`         | `0xa103ceb4706ac638935b0ab304b926071d2c59aef31b8b62007491ee53b21d39`                                 |
| `hashRecibo`        | `0x4ae120f835f6de7ebd72ef5a22574c1528c39e8885f1fc5f716e47aa4aa6188b`                                 |
| `txHash`            | `0x95970e734d0fe36a124262e00c066d8edbfdba6f98b44eccb69d94208ac3eb02`                                 |
| Explorador          | <https://amoy.polygonscan.com/tx/0x95970e734d0fe36a124262e00c066d8edbfdba6f98b44eccb69d94208ac3eb02> |
| Estado              | Confirmada                                                                                           |
| `blockNumber`       | `55610627`                                                                                           |
| `gasUsed`           | `84230`                                                                                              |
| `effectiveGasPrice` | `65` gwei                                                                                            |
| Costo real          | `0.00547495` POL                                                                                     |

**Contexto de red:** `baseFeePerGas` de `30` gwei y propina sugerida por el RPC de `37,76` gwei; con
tope de `65` gwei el adaptador acotó la propina a `35` gwei, por lo que el gas efectivo quedó en el
tope de `65` gwei.

**Cálculo del costo:** `84 230 × 65 gwei = 5 474 950 gwei = 0,00547495 POL`.

**Comparación:** `gasUsed` de `84 230` frente a `~84 500` estimado y `84 242` histórico; costo de
`0,00547495` POL dentro del rango esperado de `0,0047`–`0,0055` POL.

## 5. Alcance y versión

La corrección se limita al adaptador y a su prueba unitaria; no se modificó la versión `v1.0.0` ni
se creó la etiqueta `v1.0.1`.

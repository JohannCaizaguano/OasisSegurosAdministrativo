import { parseGwei } from 'viem';
import { polygonAmoy } from 'viem/chains';

import type { ConfiguracionCadenaPort } from '../../application/ports/configuracion-cadena.port';
import { ViemRegistroRecibosAdapter } from './viem-registro-recibos.adapter';

const CONTRATO = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const ID_ONCHAIN = `0x${'11'.repeat(32)}` as const;
const HASH = `0x${'22'.repeat(32)}` as const;
const TX_HASH = `0x${'33'.repeat(32)}` as const;

function crear(opciones?: { estimateFeesPerGas?: jest.Mock; getBlock?: jest.Mock }) {
  const publicClient = {
    simulateContract: jest.fn().mockResolvedValue({ request: {} }),
    estimateFeesPerGas:
      opciones?.estimateFeesPerGas ??
      jest.fn().mockResolvedValue({
        maxFeePerGas: parseGwei('70'),
        maxPriorityFeePerGas: parseGwei('2'),
      }),
    getBlock: opciones?.getBlock ?? jest.fn().mockResolvedValue({ baseFeePerGas: parseGwei('30') }),
  };
  const writeContract = jest.fn().mockResolvedValue(TX_HASH);
  const walletClient = {
    account: { address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' },
    writeContract,
  };
  const cadena: ConfiguracionCadenaPort = {
    chainId: 80002,
    maxFeePerGasGwei: 65,
    explorerBaseUrl: '',
    obtenerContractAddress: () => CONTRATO,
    contractAddressSiExiste: () => CONTRATO,
  };
  const adapter = new ViemRegistroRecibosAdapter(
    publicClient as never,
    walletClient as never,
    cadena,
    polygonAmoy,
  );
  return { adapter, writeContract };
}

describe('ViemRegistroRecibosAdapter', () => {
  it('conserva la propina sugerida cuando está dentro del margen de maxFeePerGas', async () => {
    const { adapter, writeContract } = crear();

    await adapter.enviarRegistro(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 });

    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: parseGwei('2'),
      }),
    );
  });

  it('acota la propina a maxFeePerGas cuando el RPC sugiere una tarifa pico al registrar', async () => {
    const { adapter, writeContract } = crear({
      estimateFeesPerGas: jest.fn().mockResolvedValue({
        maxFeePerGas: parseGwei('190'),
        maxPriorityFeePerGas: parseGwei('176.938822139'),
      }),
      getBlock: jest.fn().mockResolvedValue({ baseFeePerGas: null }),
    });

    await expect(
      adapter.enviarRegistro(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 }),
    ).resolves.toEqual({ txHash: TX_HASH });
    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: parseGwei('65'),
      }),
    );
  });

  it('acota la propina a maxFeePerGas cuando el RPC sugiere una tarifa pico al anular', async () => {
    const { adapter, writeContract } = crear({
      estimateFeesPerGas: jest.fn().mockResolvedValue({
        maxFeePerGas: parseGwei('190'),
        maxPriorityFeePerGas: parseGwei('176.938822139'),
      }),
      getBlock: jest.fn().mockResolvedValue({ baseFeePerGas: null }),
    });

    await expect(adapter.anular(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 })).resolves.toEqual({
      txHash: TX_HASH,
    });
    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: parseGwei('65'),
      }),
    );
  });

  it('acota la propina a maxFeePerGas - baseFee cuando el baseFee deja poco margen', async () => {
    const { adapter, writeContract } = crear({
      getBlock: jest.fn().mockResolvedValue({ baseFeePerGas: parseGwei('64') }),
    });

    await adapter.enviarRegistro(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 });

    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: parseGwei('1'),
      }),
    );
  });

  it('usa una propina mínima positiva cuando estimateFeesPerGas no devuelve maxPriorityFeePerGas', async () => {
    const { adapter, writeContract } = crear({
      estimateFeesPerGas: jest.fn().mockResolvedValue({ gasPrice: parseGwei('70') }),
    });

    await adapter.enviarRegistro(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 });

    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: 1n,
      }),
    );
  });

  it('usa una propina mínima positiva cuando estimateFeesPerGas no está soportado', async () => {
    const { adapter, writeContract } = crear({
      estimateFeesPerGas: jest.fn().mockRejectedValue(new Error('método no soportado')),
    });

    await adapter.enviarRegistro(ID_ONCHAIN, HASH, { maxFeePerGasGwei: 65 });

    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        maxFeePerGas: parseGwei('65'),
        maxPriorityFeePerGas: 1n,
      }),
    );
  });
});

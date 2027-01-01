import { OtplibTotpAdapter, type OtplibApi } from './otplib-totp.adapter';

describe('OtplibTotpAdapter (HU-52)', () => {
  const apiSimulada: OtplibApi = {
    generateSecret: jest.fn().mockReturnValue('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'),
    generateURI: jest
      .fn()
      .mockImplementation(
        ({ issuer, label, secret }: { issuer: string; label: string; secret: string }) =>
          `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`,
      ),
    verifySync: jest.fn().mockImplementation(({ token }: { secret: string; token: string }) => ({
      valid: token === '123456',
    })),
  };

  const adapter = new OtplibTotpAdapter(() => apiSimulada);

  it('genera un secreto TOTP, una URL otpauth con emisor Oasis Seguros y valida códigos de 6 dígitos', () => {
    const secreto = adapter.generarSecreto();
    const uri = adapter.generarUri('admin@oasis.ec', secreto);

    expect(secreto).toBe('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('Oasis%20Seguros');
    expect(uri).toContain(secreto);

    expect(adapter.verificarCodigo(secreto, '123456')).toBe(true);
    expect(adapter.verificarCodigo(secreto, '000000')).toBe(false);
    // Rechaza formatos que no son de 6 dígitos antes de llamar a otplib.
    expect(adapter.verificarCodigo(secreto, 'ABCD-EFGH')).toBe(false);
  });

  it('genera 8 códigos de recuperación en formato XXXX-XXXX', () => {
    const codigos = adapter.generarCodigosRecuperacion();

    expect(codigos).toHaveLength(8);
    for (const codigo of codigos) {
      expect(codigo).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    }
    expect(new Set(codigos).size).toBe(8);
  });
});

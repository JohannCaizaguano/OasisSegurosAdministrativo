import { enmascararDestinatario, escapar, fechaParaCorreo } from './correo';

describe('escapar', () => {
  it('convierte los caracteres que rompen el HTML en entidades', () => {
    expect(escapar(`<script>alert("x")</script> & 'dos'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;dos&#39;',
    );
  });

  it('deja intacto el texto sin caracteres especiales', () => {
    expect(escapar('Pago rechazado por el banco')).toBe('Pago rechazado por el banco');
  });
});

describe('fechaParaCorreo', () => {
  it('pasa una fecha ISO a dd/mm/aaaa sin usar Date', () => {
    expect(fechaParaCorreo('2026-11-03')).toBe('03/11/2026');
    expect(fechaParaCorreo('2026-11-03T15:20:00.000Z')).toBe('03/11/2026');
  });
});

describe('enmascararDestinatario', () => {
  it('conserva la primera letra y el dominio', () => {
    expect(enmascararDestinatario('juan.perez@dominio.com')).toBe('j***@dominio.com');
    expect(enmascararDestinatario('a@b.ec')).toBe('a***@b.ec');
  });

  it('no falla con un valor que no es un correo', () => {
    expect(enmascararDestinatario('sin-arroba')).toBe('***');
  });
});

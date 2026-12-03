import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Textarea } from './textarea';

function area(props: Parameters<typeof Textarea>[0] = {}) {
  render(<Textarea aria-label="Motivo" {...props} />);
  return screen.getByRole('textbox') as HTMLTextAreaElement;
}

describe('Textarea (Claroscuro v2)', () => {
  it('es un área de texto con la caja y el foco de los campos', () => {
    const campo = area({ rows: 3 });
    expect(campo.tagName).toBe('TEXTAREA');
    expect(campo.className).toContain('min-h-input');
    expect(campo.className).toContain('border-input');
    expect(campo.className).toContain('focus-visible:shadow-[0_0_0_4px_var(--anillo-campo)]');
    expect(campo.rows).toBe(3);
  });

  it('acepta aria-invalid y conserva la marca de error del campo', () => {
    const campo = area({ 'aria-invalid': true });
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo.className).toContain('aria-invalid:border-destructive');
  });

  it('recibe el foco y lo suelta sin perder el foco visible del campo', () => {
    const campo = area();
    campo.focus();
    expect(campo).toHaveFocus();
    expect(campo.className).toContain('focus-visible:outline-none');
    campo.blur();
    expect(campo).not.toHaveFocus();
  });

  it('deja que el uso concreto ajuste el alto y el redimensionado con className', () => {
    const campo = area({ className: 'min-h-24 resize-y' });
    expect(campo.className).toContain('min-h-24');
    expect(campo.className).toContain('resize-y');
    expect(campo.className).not.toContain('min-h-input');
  });
});

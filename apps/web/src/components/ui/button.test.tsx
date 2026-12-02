import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './button';

const VARIANTES = ['primary', 'secondary', 'quiet', 'danger-outline', 'danger', 'link'] as const;
const DORADO = 'dorado';
const SOMBRA_LOGIN = ['shadow', 'oro', 'login'].join('-');

function clasesDe(variant: (typeof VARIANTES)[number] | typeof DORADO, size?: 'login') {
  const { container } = render(<Button variant={variant} size={size} />);
  return container.firstElementChild?.className ?? '';
}

describe('Button (Claroscuro v2)', () => {
  it('primary es tinta sobre fondo claro, con su hover y sin oro', () => {
    const clases = clasesDe('primary');
    expect(clases).toContain('bg-primary');
    expect(clases).toContain('text-primary-foreground');
    expect(clases).toContain('hover:bg-primary-hover');
    expect(clases).not.toContain('gold-gradient');
    expect(clases).not.toContain('shadow-oro');
  });

  it('el primary del ingreso también es tinta, sin la sombra dorada de login', () => {
    expect(clasesDe('primary', 'login')).not.toContain(SOMBRA_LOGIN);
  });

  it('dorado lleva el degradado y la sombra de la acción dorada', () => {
    const clases = clasesDe(DORADO);
    expect(clases).toContain('bg-[image:var(--gold-gradient)]');
    expect(clases).toContain('text-sidebar-primary-foreground');
    expect(clases).toContain('shadow-oro');
    expect(clases).toContain('hover:brightness-106');
  });

  it('ninguna variante usa la sombra dorada de login', () => {
    for (const variant of [...VARIANTES, DORADO] as const) {
      expect(clasesDe(variant), variant).not.toContain(SOMBRA_LOGIN);
    }
  });

  it('solo los paneles de noche (héroe del portal, por validar y resumen de la póliza) montan la variante dorada', () => {
    const needle = `variant="${DORADO}"`;
    const archivos = import.meta.glob<string>('/src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const conDorado = Object.entries(archivos)
      .filter(([, contenido]) => contenido.includes(needle))
      .map(([ruta]) => ruta);
    expect(conDorado.sort()).toEqual([
      '/src/features/dashboard/components/HeroePortal.tsx',
      '/src/features/dashboard/components/PorValidar.tsx',
      '/src/features/polizas/pages/PolizaDetallePage.tsx',
    ]);
  });
});

import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';

interface Props {
  /** Lista de la entidad: a dónde va un enlace directo o un QR, sin historial de la app. */
  a: string;
}

/**
 * «Volver» de las páginas de detalle (ADR-034): regresa a la vista anterior si se llegó desde la
 * aplicación y, si se entró por enlace directo o por el QR del recibo, va a su lista.
 */
export function BotonVolver({ a }: Props) {
  const navegar = useNavigate();
  const { key } = useLocation();

  return (
    <Button
      type="button"
      variant="secondary"
      aria-label="Volver"
      onClick={() => {
        if (window.history.length > 1 && key !== 'default') {
          navegar(-1);
        } else {
          navegar(a);
        }
      }}
      className="max-riel:size-control max-riel:px-0"
    >
      <ArrowLeft aria-hidden="true" />
      <span className="max-riel:sr-only">Volver</span>
    </Button>
  );
}

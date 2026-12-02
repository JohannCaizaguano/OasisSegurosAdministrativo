import { Component, type ErrorInfo, type ReactNode } from 'react';
import { House, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

import { PaginaSistema } from './PaginaSistema';

interface Estado {
  error: Error | null;
}

/**
 * Frontera de error: evita que una excepción de render deje la SPA en blanco.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, Estado> {
  override state: Estado = { error: null };

  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error no controlado en la interfaz', error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    const mensaje =
      error.message || 'Ocurrió un error inesperado. Puede reintentar o volver al inicio.';
    return (
      <PaginaSistema
        cifra="Ups"
        titulo="Algo salió mal en la interfaz"
        frase={
          <p role="alert" className="mx-auto max-w-prose">
            {mensaje}
          </p>
        }
      >
        <Button type="button" onClick={() => this.setState({ error: null })}>
          <RefreshCw aria-hidden="true" />
          Reintentar
        </Button>
        <Button asChild variant="secondary">
          <Link viewTransition to="/">
            <House aria-hidden="true" />
            Ir al inicio
          </Link>
        </Button>
      </PaginaSistema>
    );
  }
}

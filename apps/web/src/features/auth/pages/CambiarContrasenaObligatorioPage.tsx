import { KeyRound } from 'lucide-react';
import { Navigate } from 'react-router-dom';

import { PaginaObligatoria } from '@/components/layout/PaginaObligatoria';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormularioContrasena } from '@/features/auth/components/FormularioContrasena';
import { useSesionActual } from '@/features/auth/hooks';

/**
 * Primer ingreso (D2): la cuenta nace con una contraseña temporal y no se puede usar nada más
 * hasta cambiarla. Cuando el aviso desaparece —el cambio entrega tokens nuevos—, la guarda lleva
 * a la política o al inicio.
 */
export function CambiarContrasenaObligatorioPage() {
  const sesion = useSesionActual();

  if (sesion.data && !sesion.data.debeCambiarContrasena) {
    return <Navigate to="/" replace />;
  }

  return (
    <PaginaObligatoria
      titulo="Cambie su contraseña"
      descripcion="Es su primer ingreso: reemplace la contraseña temporal que le entregó Oasis Seguros por una suya. La temporal dejará de servir y, después de este paso, le pediremos aceptar la política de tratamiento de datos."
    >
      <Card className="animate-panel">
        <CardHeader className="flex-row items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
          >
            <KeyRound className="size-6" />
          </span>
          <div className="grid min-w-0 gap-1">
            <CardTitle>Contraseña nueva</CardTitle>
            <CardDescription>
              Mínimo 12 caracteres, con mayúscula, minúscula y un número. Al guardarla se cerrarán
              sus otras sesiones.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <FormularioContrasena />
        </CardContent>
      </Card>
    </PaginaObligatoria>
  );
}

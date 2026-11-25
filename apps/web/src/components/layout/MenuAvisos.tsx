import { Bell, CalendarClock, CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCartera } from '@/features/cartera/hooks';
import { usePagosPorValidar } from '@/features/pagos/hooks';

/**
 * Campana de avisos de la cabecera del personal (DESIGN.md §Cabecera del personal): solo lo que el
 * API ya cuenta —pagos por validar y cuotas vencidas—, cada línea con su lista ya filtrada.
 * ponytail: los recibos que requieren atención y el saldo de anclaje llegan cuando la SPA tenga ese
 * dato; no se inventan avisos.
 */
export function MenuAvisos() {
  const porValidar = usePagosPorValidar(true).data?.meta.total ?? 0;
  const vencidas = useCartera({ page: 1, pageSize: 1, vista: 'VENCIDAS' }).data?.meta.total ?? 0;
  const pendientes = porValidar + vencidas;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={pendientes > 0 ? `Avisos: ${pendientes} pendientes` : 'Avisos'}
        data-testid="menu-avisos"
        className="relative grid size-control shrink-0 place-items-center rounded-full bg-card text-foreground shadow-sm hover:bg-secondary"
      >
        <Bell aria-hidden="true" className="size-[21px]" />
        {pendientes > 0 ? (
          <span
            aria-hidden="true"
            data-testid="punto-aviso"
            className="absolute top-2 right-2 size-[9px] rounded-full border-2 border-card bg-estado-error"
          />
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-32px))] p-2 shadow-lg">
        <DropdownMenuLabel>Avisos</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {pendientes === 0 ? (
          <p className="px-3 py-3 text-cuerpo text-muted-foreground">Nada pendiente</p>
        ) : (
          <>
            {porValidar > 0 ? (
              <DropdownMenuItem asChild>
                <Link
                  to="/pagos?estado=REGISTRADO"
                  aria-label={`Pagos por validar, ${porValidar}`}
                  className="min-h-[52px] gap-3"
                >
                  <CreditCard aria-hidden="true" className="text-muted-foreground" />
                  <span className="flex-1">Pagos por validar</span>
                  <span aria-hidden="true" className="cifra font-bold">
                    {porValidar}
                  </span>
                </Link>
              </DropdownMenuItem>
            ) : null}
            {vencidas > 0 ? (
              <DropdownMenuItem asChild>
                <Link
                  to="/cartera?vista=VENCIDAS"
                  aria-label={`Cuotas vencidas, ${vencidas}`}
                  className="min-h-[52px] gap-3"
                >
                  <CalendarClock aria-hidden="true" className="text-muted-foreground" />
                  <span className="flex-1">Cuotas vencidas</span>
                  <span aria-hidden="true" className="cifra font-bold">
                    {vencidas}
                  </span>
                </Link>
              </DropdownMenuItem>
            ) : null}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

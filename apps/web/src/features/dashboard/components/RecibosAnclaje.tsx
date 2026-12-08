import type { IndicadoresPersonal } from '@oasis/shared';
import {
  ArrowRight,
  CheckCircle2,
  Hourglass,
  ReceiptText,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

import { EnlaceVerTodo, IconoCaja, TarjetaPanel } from './TarjetaPanel';

function Dato({
  Icono,
  titulo,
  valor,
  pie,
  enlace,
  tono,
}: {
  Icono: LucideIcon;
  titulo: string;
  valor: number;
  pie: string;
  /** HU-59: cada cifra abre la lista de recibos en ese paso de su línea de tiempo. */
  enlace: string;
  tono: string;
}) {
  const mostrado = useCifraAnimada(valor) ?? valor;

  return (
    <li>
      <Link
        viewTransition
        to={enlace}
        className="group fila-interactiva grid h-full content-start gap-2 rounded-md p-2 active:scale-[.99] riel:p-3"
      >
        <span className="flex items-start justify-between">
          <IconoCaja
            Icono={Icono}
            className={cn('transition-transform duration-200 group-hover:scale-[1.08]', tono)}
          />
          <ArrowRight
            aria-hidden="true"
            className="size-4 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
          />
        </span>
        <span className="text-label font-semibold">{titulo}</span>
        <span className="cifra text-[26px] leading-none font-bold riel:text-[32px]">
          <span aria-hidden="true">{Math.round(mostrado)}</span>
          <span className="sr-only">{valor}</span>
        </span>
        <span className="text-caption text-muted-foreground">{pie}</span>
      </Link>
    </li>
  );
}

/** Estado del anclaje de los recibos: solo el ADMIN lo ve (RF de HU-42). */
export function RecibosAnclaje({ recibos }: { recibos: IndicadoresPersonal['recibos'] }) {
  const fallaron = recibos.fallidos > 0;

  return (
    <TarjetaPanel
      titulo="Recibos en la cadena"
      id="titulo-recibos-anclaje"
      Icono={ReceiptText}
      acciones={<EnlaceVerTodo to="/recibos">Ver los recibos</EnlaceVerTodo>}
    >
      <ul className="-mx-2 -mb-2 grid grid-cols-3 gap-1 riel:-mx-3 riel:-mb-3">
        <Dato
          Icono={CheckCircle2}
          titulo="Verificables"
          valor={recibos.anclados}
          pie="Anclados en la cadena"
          enlace="/recibos?estado=ANCLADO"
          tono="bg-estado-exito-fondo text-estado-exito"
        />
        <Dato
          Icono={Hourglass}
          titulo="En proceso"
          valor={recibos.enProceso}
          pie="Esperando su anclaje"
          enlace="/recibos?estados=ENVIADO,PENDIENTE_ANCLAJE"
          tono="bg-estado-proceso-fondo text-estado-proceso"
        />
        <Dato
          Icono={TriangleAlert}
          titulo="Requieren atención"
          valor={recibos.fallidos}
          pie={fallaron ? 'El anclaje falló: revíselos' : 'Ninguno falló'}
          enlace="/recibos?estado=FALLIDO"
          tono={fallaron ? 'bg-estado-error-fondo text-estado-error' : ''}
        />
      </ul>
      <p className="text-caption text-muted-foreground">
        El detalle de cada recibo muestra su línea de tiempo: creado → enviado → anclado, fallido o
        anulado.
      </p>
    </TarjetaPanel>
  );
}

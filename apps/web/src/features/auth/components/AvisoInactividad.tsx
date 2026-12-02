import { AVISO_INACTIVIDAD_MS } from '@oasis/shared';
import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

import { useInactividad } from '../hooks';

const TOTAL_SEGUNDOS = AVISO_INACTIVIDAD_MS / 1_000;
const RADIO = 34;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

/** Anillo que se vacía con la cuenta regresiva; decorativo: el texto del diálogo da la cifra. */
function AnilloCuenta({ segundos }: { segundos: number }) {
  const fraccion = Math.max(0, Math.min(1, segundos / TOTAL_SEGUNDOS));
  const urgente = segundos <= 10;
  return (
    <div
      aria-hidden="true"
      data-testid="anillo-inactividad"
      data-fraccion={fraccion}
      className="relative mx-auto grid size-24 place-items-center"
    >
      <svg viewBox="0 0 80 80" className="absolute inset-0 size-full -rotate-90">
        <circle
          cx="40"
          cy="40"
          r={RADIO}
          fill="none"
          strokeWidth="6"
          className="stroke-secondary"
        />
        <circle
          cx="40"
          cy="40"
          r={RADIO}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={CIRCUNFERENCIA}
          strokeDashoffset={CIRCUNFERENCIA * (1 - fraccion)}
          className={cn(
            'transition-[stroke-dashoffset,stroke] duration-1000 ease-linear',
            urgente ? 'stroke-estado-error' : 'stroke-foreground',
          )}
        />
      </svg>
      <span className="grid justify-items-center leading-none">
        <span
          className={cn(
            'cifra text-cifra font-bold transition-colors duration-300',
            urgente && 'text-estado-error',
          )}
        >
          {segundos}
        </span>
        <span className="text-mini text-muted-foreground">segundos</span>
      </span>
    </div>
  );
}

/** Aviso de cierre por inactividad (HU-32): aparece en todas las pestañas y "Continuar" mantiene la sesión. */
export function AvisoInactividad() {
  const { segundosRestantes, continuar, cerrarSesion } = useInactividad();
  const botonContinuar = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={segundosRestantes !== null}
      onOpenChange={(abierto) => {
        if (!abierto) {
          continuar();
        }
      }}
    >
      <DialogContent
        role="alertdialog"
        className="max-w-[420px]"
        aria-describedby="aviso-inactividad"
        onOpenAutoFocus={(evento) => {
          evento.preventDefault();
          botonContinuar.current?.focus();
        }}
      >
        {segundosRestantes !== null ? <AnilloCuenta segundos={segundosRestantes} /> : null}
        <DialogHeader className="pr-0 text-center">
          <DialogTitle>¿Sigue ahí?</DialogTitle>
          {/* Sin aria-live: el lector la anuncia al abrir, no cada segundo. */}
          <DialogDescription id="aviso-inactividad">
            Su sesión se cerrará por inactividad en {segundosRestantes} s. Pulse «Continuar» para
            seguir trabajando.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={cerrarSesion}>
            Cerrar sesión
          </Button>
          <Button ref={botonContinuar} onClick={continuar}>
            Continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

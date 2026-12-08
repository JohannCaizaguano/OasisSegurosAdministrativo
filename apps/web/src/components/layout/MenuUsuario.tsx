import {
  ChevronDown,
  ChevronsUpDown,
  CircleUserRound,
  ClipboardList,
  KeyRound,
  LogOut,
} from 'lucide-react';
import type { CSSProperties, ComponentProps } from 'react';
import { Link } from 'react-router-dom';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLogout } from '@/features/auth/hooks';
import { useAuthStore } from '@/lib/auth-store';
import { cn } from '@/lib/utils';

import { iniciales, ROL_EN_PALABRAS } from './cuenta';

const AVATAR = {
  // El oro solo vive sobre la noche; sobre el lienzo el avatar va en tinta.
  noche: 'bg-sidebar-primary text-sidebar-primary-foreground',
  claro: 'bg-primary text-primary-foreground',
};

function useCuenta() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const nombre = usuario?.nombre ?? 'Usuario';
  const cargo = usuario?.cargo?.trim() || null;
  return {
    nombre,
    email: usuario?.email ?? '',
    rol: usuario ? ROL_EN_PALABRAS[usuario.rol] : '',
    cargo,
    iniciales: iniciales(nombre),
    esCliente: usuario?.rol === 'CLIENTE',
  };
}

const ICONO_ITEM =
  'grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground transition-colors duration-150';

/** Lo que abre cualquier disparador de la cuenta: cabecera con avatar, contraseña y salida. */
function ContenidoCuenta(props: ComponentProps<typeof DropdownMenuContent>) {
  const { nombre, email, rol, cargo, iniciales: letras, esCliente } = useCuenta();
  const logout = useLogout();

  return (
    <DropdownMenuContent
      {...props}
      className={cn('w-[min(300px,calc(100vw-32px))]', props.className)}
    >
      <div className="flex items-center gap-3 px-3 pt-3 pb-3.5">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-title font-bold text-primary-foreground ring-4 ring-secondary"
        >
          {letras}
        </span>
        <div className="min-w-0">
          <p className="truncate text-cuerpo leading-tight font-semibold">{nombre}</p>
          <p className="truncate text-caption text-muted-foreground">{email}</p>
          {cargo ? <p className="truncate text-caption text-muted-foreground">{cargo}</p> : null}
          <p className="mt-1 inline-flex rounded-full bg-secondary px-2 py-px text-mini font-semibold text-muted-foreground">
            {rol}
          </p>
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        asChild
        className="group animate-fila escalonado gap-3"
        style={{ '--i': 1 } as CSSProperties}
      >
        <Link
          viewTransition
          to={esCliente ? '/portal/cuenta' : '/cuenta'}
          data-testid="enlace-mi-cuenta"
        >
          <span className={cn(ICONO_ITEM, 'group-focus:bg-card group-focus:text-foreground')}>
            <CircleUserRound aria-hidden="true" className="size-[18px]" />
          </span>
          Mi cuenta
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem
        asChild
        className="group animate-fila escalonado gap-3"
        style={{ '--i': 2 } as CSSProperties}
      >
        <Link
          viewTransition
          to={esCliente ? '/portal/cuenta#contrasena' : '/cuenta#contrasena'}
          data-testid="enlace-cambiar-contrasena"
        >
          <span className={cn(ICONO_ITEM, 'group-focus:bg-card group-focus:text-foreground')}>
            <KeyRound aria-hidden="true" className="size-[18px]" />
          </span>
          Cambiar contraseña
        </Link>
      </DropdownMenuItem>
      {esCliente ? (
        <DropdownMenuItem
          asChild
          className="group animate-fila escalonado gap-3"
          style={{ '--i': 3 } as CSSProperties}
        >
          <Link viewTransition to="/portal/solicitudes" data-testid="enlace-mis-solicitudes">
            <span className={cn(ICONO_ITEM, 'group-focus:bg-card group-focus:text-foreground')}>
              <ClipboardList aria-hidden="true" className="size-[18px]" />
            </span>
            Mis solicitudes
          </Link>
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem
        data-testid="boton-logout"
        className="group animate-fila escalonado gap-3 text-destructive focus:bg-estado-error-fondo"
        style={{ '--i': 4 } as CSSProperties}
        onSelect={() => {
          // `useLogout` limpia el estado; el guard de ruta redirige solo.
          logout.mutate(null);
        }}
      >
        <span className={cn(ICONO_ITEM, 'text-destructive group-focus:bg-card')}>
          <LogOut aria-hidden="true" className="size-[18px]" />
        </span>
        Cerrar sesión
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

/** Avatar con el menú de la cuenta; `superficie` dice si vive sobre la noche o sobre el lienzo. */
export function MenuUsuario({ superficie = 'noche' }: { superficie?: 'noche' | 'claro' }) {
  const { nombre, rol, cargo, iniciales: letras } = useCuenta();
  const subtitulo = cargo ? `${rol} · ${cargo}` : rol;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="group flex min-h-control shrink-0 items-center gap-2.5 rounded-full outline-offset-2 riel:pr-2"
        data-testid="menu-usuario"
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-control place-items-center rounded-full text-label font-bold transition-transform duration-150 group-active:scale-95',
            AVATAR[superficie],
          )}
        >
          {letras}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            'hidden min-w-0 max-w-[240px] text-left riel:block',
            superficie === 'noche' ? 'text-sidebar-foreground' : 'text-foreground',
          )}
        >
          <span className="block truncate text-label leading-tight font-semibold">{nombre}</span>
          <span
            className={cn(
              'block truncate text-caption leading-tight',
              superficie === 'noche' ? 'text-sidebar-muted' : 'text-muted-foreground',
            )}
          >
            {subtitulo}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'hidden size-4 shrink-0 transition-transform duration-150 group-data-[state=open]:rotate-180 riel:block',
            superficie === 'noche' ? 'text-sidebar-muted' : 'text-muted-foreground',
          )}
        />
        <span className="sr-only">Cuenta de {nombre}</span>
      </DropdownMenuTrigger>
      <ContenidoCuenta align="end" />
    </DropdownMenu>
  );
}

/**
 * La cuenta al pie del riel de escritorio: tarjeta con avatar dorado, nombre y rol, o solo el
 * avatar con el riel contraído. Abre el mismo menú que el avatar de la cabecera del teléfono.
 */
export function TarjetaUsuario({ contraido }: { contraido: boolean }) {
  const { nombre, rol, cargo, iniciales: letras } = useCuenta();
  const subtitulo = cargo ? `${rol} · ${cargo}` : rol;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="menu-usuario"
        className={cn(
          'group flex min-h-control items-center rounded-lg text-left transition-colors duration-150 hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent',
          contraido
            ? 'mx-auto size-control justify-center rounded-full'
            : 'w-full gap-3 py-2 pr-3 pl-4',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-control shrink-0 place-items-center rounded-full text-label font-bold ring-2 ring-sidebar-accent transition-transform duration-150 group-hover:ring-sidebar-primary/40 group-active:scale-95',
            AVATAR.noche,
          )}
        >
          {letras}
        </span>
        {contraido ? (
          <span className="sr-only">Cuenta de {nombre}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1 animate-[fade_200ms_ease_200ms_both]">
              <span className="block truncate text-label leading-tight font-semibold text-sidebar-foreground">
                <span className="sr-only">Cuenta de </span>
                {nombre}
              </span>
              <span className="block truncate text-caption leading-tight text-sidebar-muted">
                {subtitulo}
              </span>
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="size-4 shrink-0 text-sidebar-muted transition-colors duration-150 group-hover:text-sidebar-foreground"
            />
          </>
        )}
      </DropdownMenuTrigger>
      <ContenidoCuenta side="right" align="end" sideOffset={10} />
    </DropdownMenu>
  );
}

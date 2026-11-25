import { Link } from 'react-router-dom';

import { Encabezado } from '@/components/layout/Encabezado';
import { AseguradorasPage } from '@/features/aseguradoras/pages/AseguradorasPage';
import { BitacoraPage } from '@/features/auditoria/pages/BitacoraPage';
import { UsuariosPage } from '@/features/usuarios/pages/UsuariosPage';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

type Pestana = 'usuarios' | 'bitacora' | 'aseguradoras';

const PESTANAS: { id: Pestana; texto: string }[] = [
  { id: 'usuarios', texto: 'Usuarios' },
  { id: 'bitacora', texto: 'Bitácora' },
  { id: 'aseguradoras', texto: 'Aseguradoras' },
];

const POR_DEFECTO: Pestana = 'usuarios';

/**
 * Hub **Admin.** (DESIGN.md §Administración): pestañas de píldora que montan las páginas que ya
 * existen, sin copiar su lógica. La pestaña activa vive en la URL para poder recargar y compartir;
 * las rutas viejas siguen vivas hasta D4.
 */
export function AdminPage() {
  const filtros = useFiltrosEnUrl<'pestana'>();
  const activa = PESTANAS.find(({ id }) => id === filtros.leer('pestana'))?.id ?? POR_DEFECTO;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Admin."
        descripcion="Usuarios del personal, bitácora y aseguradoras del bróker en un solo lugar."
      />

      <nav aria-label="Secciones de administración" className="flex flex-wrap gap-2">
        {PESTANAS.map((pestana) => {
          const elegida = pestana.id === activa;
          return (
            <Link
              key={pestana.id}
              to={`/admin?pestana=${pestana.id}`}
              replace
              aria-current={elegida ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-control items-center rounded-full px-4 text-label font-semibold transition-colors',
                elegida
                  ? 'bg-foreground text-background'
                  : 'bg-card text-foreground shadow-sm hover:bg-secondary',
              )}
            >
              {pestana.texto}
            </Link>
          );
        })}
      </nav>

      {/* min-w-0: las tablas de las pestañas no deben estirar la pista del grid. */}
      <div className="min-w-0">
        {activa === 'usuarios' ? <UsuariosPage /> : null}
        {activa === 'bitacora' ? <BitacoraPage /> : null}
        {activa === 'aseguradoras' ? <AseguradorasPage /> : null}
      </div>
    </div>
  );
}

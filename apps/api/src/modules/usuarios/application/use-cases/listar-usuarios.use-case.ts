import type {
  FiltrosUsuarios,
  PaginaUsuarios,
  UsuariosRepositoryPort,
} from '../ports/usuarios.repository.port';

export class ListarUsuariosUseCase {
  constructor(private readonly usuarios: UsuariosRepositoryPort) {}

  ejecutar(filtros: FiltrosUsuarios): Promise<PaginaUsuarios> {
    return this.usuarios.listar(filtros);
  }
}

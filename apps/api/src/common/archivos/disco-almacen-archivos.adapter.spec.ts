import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_TAMANO_ARCHIVO_BYTES } from '@oasis/shared';

import { ArchivoDemasiadoGrandeError, ValidacionError } from '../../shared-kernel/domain-error';
import type { AppConfig } from '../../config/app.config';
import { DiscoAlmacenArchivosAdapter } from './disco-almacen-archivos.adapter';

const PDF_VALIDO = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const JPG_VALIDO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_VALIDO = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('DiscoAlmacenArchivosAdapter', () => {
  let raiz: string;
  let adapter: DiscoAlmacenArchivosAdapter;

  beforeEach(async () => {
    raiz = await mkdtemp(join(tmpdir(), 'oasis-archivos-'));
    adapter = new DiscoAlmacenArchivosAdapter({ archivosDir: raiz } as AppConfig);
  });

  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true });
  });

  it('guarda y lee un PDF válido con nombre UUID', async () => {
    const guardado = await adapter.guardar(PDF_VALIDO, 'polizas');

    expect(guardado.tipoMime).toBe('application/pdf');
    expect(guardado.tamanoBytes).toBe(PDF_VALIDO.length);
    expect(guardado.rutaAlmacen).toMatch(/^polizas\/[0-9a-f-]{36}\.pdf$/);

    const leido = await adapter.leer(guardado.rutaAlmacen);
    expect(leido.equals(PDF_VALIDO)).toBe(true);
  });

  it('detecta magic bytes de JPG y PNG', async () => {
    const jpg = await adapter.guardar(JPG_VALIDO);
    const png = await adapter.guardar(PNG_VALIDO);

    expect(jpg.tipoMime).toBe('image/jpeg');
    expect(jpg.rutaAlmacen).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(png.tipoMime).toBe('image/png');
    expect(png.rutaAlmacen).toMatch(/^[0-9a-f-]{36}\.png$/);
  });

  it('rechaza archivos vacíos', async () => {
    await expect(adapter.guardar(Buffer.alloc(0))).rejects.toThrow(ValidacionError);
  });

  it('rechaza magic bytes no permitidos (archivo falsificado)', async () => {
    const texto = Buffer.from('<html>no soy pdf</html>');
    await expect(adapter.guardar(texto)).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { campo: 'archivo', motivo: 'TIPO_ARCHIVO_INVALIDO' },
    });
  });

  it('rechaza archivos mayores a 5 MB con 413', async () => {
    const grande = Buffer.alloc(MAX_TAMANO_ARCHIVO_BYTES + 1);
    PDF_VALIDO.copy(grande);

    await expect(adapter.guardar(grande)).rejects.toThrow(ArchivoDemasiadoGrandeError);
  });

  it('rechaza path traversal al leer, eliminar o guardar', async () => {
    await expect(adapter.leer('../secreto.pdf')).rejects.toThrow(ValidacionError);
    await expect(adapter.leer('/etc/passwd')).rejects.toThrow(ValidacionError);
    await expect(adapter.eliminar('../../fuera.pdf')).rejects.toThrow(ValidacionError);
    await expect(adapter.guardar(PDF_VALIDO, '../escape')).rejects.toThrow(ValidacionError);
  });

  it('elimina un archivo guardado y tolera eliminar uno inexistente', async () => {
    const guardado = await adapter.guardar(PDF_VALIDO, 'polizas');
    await adapter.eliminar(guardado.rutaAlmacen);

    await expect(adapter.leer(guardado.rutaAlmacen)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    await expect(adapter.eliminar(guardado.rutaAlmacen)).resolves.toBeUndefined();
  });
});

# ADR-035 · Numeración automática de pólizas

- **Estado**: aceptado
- **Fecha**: 2026-12-06
- **Sprint**: S7

## Contexto

HU-12 exigía digitar un número único y permitía editarlo. Esa entrada manual podía producir errores y
duplicados; además, HU-34 y HU-50 lo utilizaban para cruzar archivos con las pólizas. HU-65 incorpora
la asignación automática con formato `POL-AAAA-NNNNN` y exige conservar los números ya registrados.

## Decisión

- El sistema asigna el número al crear cada póliza, incluida cada fila válida de HU-34. El operador no
  lo escribe y no puede modificarlo desde la SPA o el API.
- `AAAA` es el año de creación y `NNNNN` un correlativo de cinco cifras. La asignación se realiza dentro
  de la transacción de creación, con bloqueo del contador anual para que dos creaciones concurrentes no
  reciban el mismo número ni dejen huecos entre las operaciones que compiten. La restricción única de la
  base se conserva como última defensa.
- Las pólizas históricas conservan su número aunque tenga otro formato.
- HU-50 identifica la póliza por aseguradora, identificación del cliente y ramo. Si esa combinación
  devuelve más de una póliza, el operador elige una antes de confirmar la carga.

## Alternativas descartadas

- **Conservar el número manual:** mantiene el riesgo de digitación y obliga a validar duplicados en cada
  canal de ingreso.
- **Usar el número emitido por la aseguradora:** no todas las notificaciones lo incluyen y puede variar
  entre compañías; el identificador interno debe ser único y estable.
- **Guardar un código interno además del número externo:** añade una segunda numeración que el personal
  tendría que distinguir sin resolver el cruce cuando el archivo no trae el externo.
- **Cruzar HU-50 solo por monto y fecha:** dos pólizas pueden compartir esos valores; la aseguradora, el
  cliente y el ramo reducen mejor las coincidencias, aunque no eliminan la ambigüedad.

## Consecuencias

- Positivas: se evita la digitación del identificador, se preserva la trazabilidad de las renovaciones y
  la importación deja de depender de una columna que el sistema puede generar.
- Negativas: el contador anual necesita una migración y pruebas de concurrencia. El cruce de HU-50 puede
  requerir selección manual cuando un cliente tenga dos pólizas del mismo ramo en una aseguradora.
- HU-68 reutiliza la numeración automática y guarda el enlace con la póliza anterior; no reutiliza su
  número ni reabre la póliza vencida.

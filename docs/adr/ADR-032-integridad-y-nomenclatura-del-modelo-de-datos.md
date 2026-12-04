# ADR-032 · Integridad declarativa y nomenclatura física del modelo de datos

- **Estado**: aceptado
- **Fecha**: 2026-11
- **Sprint**: S6

## Contexto

El modelo de datos se auditó con la teoría de RODRÍGUEZ FLORES y BASTIDAS GUACHO (2026), _Diseño de
base de datos: fundamentos teóricos y prácticos_ (§4.1, §5.1, §5.2 y Tabla 3-1), y con buenas
prácticas de PostgreSQL y Prisma. Las 11 tablas estaban en 3FN/BCNF, pero el informe
`docs/bd/auditoria-modelo-datos.md` registró 18 hallazgos. Los principales:

- Las reglas de dominio solo las validaba la aplicación: no había ningún `CHECK`.
- `AplicacionPago`, que transforma la relación N:M «Se aplica a» entre pago y cuota, tenía una clave
  sustituta y admitía pares repetidos. Además, un pago podía aplicarse a una cuota de otra póliza.
- La especialización de cliente en persona natural o jurídica no tenía discriminante. Las relaciones
  exclusivas «Valida» y «Rechaza» de un pago no tenían restricción de exclusión.
- La nomenclatura física (PascalCase y camelCase) no seguía la Tabla 3-1 del libro.

## Decisión

La migración `20261124000000_integridad_mere` aplica:

1. **Nomenclatura (Tabla 3-1):**
   - Tablas, columnas y tipos enumerados en snake_case y en singular.
   - Restricciones con prefijo `pk_`, `fk_`, `uq_`, `idx_` o `ck_`.
   - Prisma conserva los nombres de modelos y campos con `@@map` y `@map`, así que el cliente generado
     no cambia. Solo se reescribe el SQL crudo de `aplicarACuotas` y del bloqueo de cuotas de pólizas.
2. **`aplicacion_pago` (§5.1.2):**
   - Clave primaria compuesta `(pago_id, cuota_id)`.
   - Columna `poliza_id` usada en dos claves foráneas compuestas, hacia `pago(id, poliza_id)` y
     `cuota(id, poliza_id)`. Así, un pago solo cubre cuotas de su misma póliza.
3. **Especialización de cliente (§4.1.11, §5.1.11, método M1):** columna `tipo_persona` (NATURAL o
   JURIDICA). Se asigna con la regla que ya aplica el formulario: con razón social es persona
   jurídica.
4. **Restricciones `CHECK`:**
   - Montos positivos, vigencia válida y `0 <= valor_pagado <= valor`.
   - Coherencia del estado del pago con su validación o su rechazo (relación exclusiva, §4.1.10).
   - Especialización de cliente y formato de la identificación (RN-11).
   - Usuario CLIENTE vinculado a su cliente, y solo él.
   - Formato hexadecimal de los datos del anclaje.
5. **Unicidad:** `token_hash`, `id_onchain`, `hash_recibo` y `(chain_id, tx_hash)`.
6. **Otros cambios:**
   - Todas las claves foráneas pasan a `ON DELETE RESTRICT` (RN-09); antes las opcionales eran
     `SET NULL`.
   - Las marcas de tiempo pasan a `timestamptz`.
   - `aseguradora` recibe la columna `activo`.

Antes de aplicar cada restricción, la migración comprueba los datos existentes y aborta con un
mensaje si encuentra alguno que la incumpla.

## Consecuencias

- La base protege las reglas aunque falle la aplicación, y la tesis puede mostrar que cada
  cardinalidad y cada restricción del modelo conceptual tiene su contraparte en el modelo físico.
- Prisma no declara los `CHECK`. Se documentan con la etiqueta `CHECK` en los comentarios `///` de
  cada modelo y viven solo en la migración. `prisma migrate dev` no los elimina, porque no los
  compara.
- Un cambio de cliente que deje una combinación incoherente (por ejemplo, RUC sin razón social)
  ahora lo rechaza la base, en lugar de guardarse.
- Las consultas SQL escritas a mano en scripts locales (por ejemplo, `infra/evaluacion/recibos.sql`)
  deben usar los nombres nuevos.

## Alternativas descartadas

- **Conservar la clave sustituta en `aplicacion_pago` con un `UNIQUE (pago_id, cuota_id)`:**
  también evita duplicados, pero no sigue la regla de transformación de la N:M, y el `id` no lo usa
  ningún módulo.
- **Mantener los nombres de Prisma y declararlos como convención:** se descartó porque el cambio solo
  afecta a dos consultas crudas y alinea el modelo físico con la teoría usada en la tesis.
- **Índice único parcial `WHERE tx_hash IS NOT NULL`:** Prisma no lo representa y lo eliminaría en
  la siguiente migración. Un `UNIQUE` normal basta, porque en PostgreSQL los NULL no chocan entre sí.

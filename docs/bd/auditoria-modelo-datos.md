# Auditoría del modelo de datos — SRPP Oasis Seguros

Fecha: 24-11-2026
Objeto: `repo_actual/apps/api/prisma/schema.prisma` (commit 4110815, 22-11-2026) y sus 5 migraciones.
Criterios: RODRÍGUEZ FLORES y BASTIDAS GUACHO (2026), §4.1, §5.1, §5.2 y Tabla 3-1 (skill `diseno-bd-rodriguez-bastidas`), más las buenas prácticas de PostgreSQL y Prisma (skill `buenas-practicas-bd-postgresql-prisma`).
Marcas: **[VERIFICAR]** = regla que debe confirmar el bróker antes de aplicarla.

### Reglas confirmadas por el usuario (24-11-2026)

| Pregunta                                                 | Respuesta              | Efecto                                                       |
| -------------------------------------------------------- | ---------------------- | ------------------------------------------------------------ |
| ¿Atiende personas jurídicas?                             | Sí, también empresas   | H05 se aplica: especialización disjunta y total de CLIENTE   |
| ¿Toda póliza tiene al menos una cuota?                   | Sí                     | CUOTA (1,n) en _Se fracciona en_                             |
| ¿Puede haber clientes sin póliza?                        | Sí, los que se cotizan | PÓLIZA (0,n) en _Contrata_                                   |
| ¿Un usuario CLIENTE está siempre vinculado a un cliente? | Sí                     | H09 se aplica: `ck_usuario_rol_cliente`                      |
| ¿El número de póliza es único?                           | Único en general       | H14 descartado: se mantiene `numero @unique`                 |
| ¿Pasar a snake_case?                                     | Sí                     | H06/D1: se aplica `@@map`/`@map` y se reescribe el SQL crudo |

Pendientes: H08 (formato del hash del recibo), H15 (correo duplicado) y H17 (teléfono), los tres de severidad media o baja.

---

## 1. Diagnóstico general

El modelo es sólido para un proyecto de pregrado. Estos puntos ya están bien:

- 11 tablas.
- Claves sustitutas `uuid` usadas de forma uniforme.
- Dinero en `Decimal(12,2)`.
- Fechas de negocio en `date`.
- Índice en cada clave foránea.
- Claves naturales únicas: identificación del cliente, RUC de la aseguradora, número de póliza y `(polizaId, numero)` de la cuota.
- Catálogos con `activo` en lugar de borrado.
- Sin borrado en cascada, según la regla de negocio RN-09.
- Bitácora inmutable protegida por trigger.

Las debilidades son de tres tipos:

1. **Reglas de dominio que solo valida la aplicación.** No existe ni un `CHECK` en las migraciones, así que la base de datos acepta montos negativos, fechas invertidas o un pago "VALIDADO" sin validador.
2. **Dos relaciones cuya teoría no está bien reflejada:** la N:M entre pago y cuota (`AplicacionPago`) y la especialización de cliente en persona natural o jurídica.
3. **Nomenclatura física:** tablas en PascalCase y columnas en camelCase, frente a la convención snake_case de la Tabla 3-1 del libro.

---

## 2. Hallazgos

Severidad: **A** = alta (pone en riesgo la integridad o contradice la teoría de forma visible para el jurado), **M** = media, **B** = baja.

| ID  | Nivel               | Elemento                                                       | Problema                                                                                                                                                                                                                                                                                       | Regla                                                                             | Corrección                                                                                                                                                                                                                                             | Sev.                 |
| --- | ------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| H01 | Lógico              | `AplicacionPago`                                               | Es la transformación de una N:M (pago _se aplica a_ cuota, con el atributo propio `monto`), pero su clave es un `id` suelto sin unicidad de `(pagoId, cuotaId)`. Admite dos filas para el mismo par.                                                                                           | §5.1.2: la tabla de la N:M tiene como PK la concatenación de los identificadores. | PK compuesta `(pago_id, cuota_id)`, o como mínimo `@@unique([pagoId, cuotaId])`.                                                                                                                                                                       | A                    |
| H02 | Lógico              | `Pago` ↔ `Cuota`                                               | Un pago de la póliza X puede aplicarse a una cuota de la póliza Y. El camino `Pago→Poliza` y el camino `AplicacionPago→Cuota→Poliza` no están obligados a coincidir.                                                                                                                           | Integridad referencial; restricción entre relaciones (§5.1.10, por analogía).     | Agregar `polizaId` a `AplicacionPago` con dos FK compuestas: `(pagoId, polizaId)→Pago(id, polizaId)` y `(cuotaId, polizaId)→Cuota(id, polizaId)`.                                                                                                      | A                    |
| H03 | Físico              | Montos y fechas                                                | No hay `CHECK` en ninguna tabla.                                                                                                                                                                                                                                                               | Buenas prácticas §1; dominio del atributo (§4.1.3).                               | `primaTotal > 0`, `valor > 0`, `0 <= valorPagado <= valor`, `monto > 0`, `fechaFin > fechaInicio`, `numero >= 1`, `intentos >= 0`.                                                                                                                     | A                    |
| H04 | Conceptual / Lógico | `Pago`: valida / rechaza                                       | Las relaciones _Valida_ y _Rechaza_ son **exclusivas**: un pago se valida o se rechaza, nunca ambas. Nada lo impide, y tampoco se exige coherencia entre `estado` y las columnas de autor, fecha y motivo.                                                                                     | §4.1.10 y §5.1.10: relación exclusiva con su restricción de exclusión.            | `CHECK` por estado (ver §5): REGISTRADO sin validación ni rechazo; VALIDADO con `validadoPorId` y `validadoEn`; RECHAZADO con `rechazadoPorId`, `rechazadoEn` y `motivoRechazo`.                                                                       | A                    |
| H05 | Conceptual / Lógico | `Cliente`                                                      | Es una **especialización** implícita (persona natural / persona jurídica) resuelta con el método M1 (una tabla), pero sin atributo discriminante explícito ni restricción. Además, `tipoIdentificacion` **no** sirve de discriminante: en Ecuador una persona natural también puede tener RUC. | §4.1.11 (disjunta y total, definida por atributo) y §5.1.11, M1.                  | Agregar `tipoPersona` (NATURAL / JURIDICA) y un `CHECK`: natural → `nombres` y `apellidos` no nulos; jurídica → `razonSocial` no nulo. `CHECK` de longitud: cédula 10 dígitos, RUC 13 dígitos. **[VERIFICAR]** si Oasis atiende personas jurídicas.    | A                    |
| H06 | Físico              | Todas las tablas                                               | Tablas en PascalCase y columnas en camelCase, sin prefijos `pk_`/`fk_`/`idx_`.                                                                                                                                                                                                                 | Tabla 3-1 del libro: snake_case y prefijos.                                       | `@@map("poliza")`, `@map("cliente_id")` y nombres de restricción con `map:`. Implica reescribir el SQL crudo de los repositorios de pagos y pólizas (≈31 consultas `$queryRaw`/`$executeRaw`) y los triggers. Ver decisión D1.                         | M                    |
| H07 | Físico              | `DateTime` con hora                                            | Se guardan como `TIMESTAMP(3)` **sin** zona horaria.                                                                                                                                                                                                                                           | Buenas prácticas §2.                                                              | `@db.Timestamptz(3)` en `createdAt`, `updatedAt`, `validadoEn`, `rechazadoEn`, `expiraEn`, `usadoEn`, `creadoEn`, `enviadoEn`, `ancladoEn` y `politicaAceptadaEn`. Migrar con `USING col AT TIME ZONE 'UTC'`, porque Prisma ya escribe en UTC.         | M                    |
| H08 | Físico              | `Recibo`                                                       | `idOnchain`, `hashRecibo` y `txHash` no son únicos y no tienen formato verificado.                                                                                                                                                                                                             | Buenas prácticas §6.                                                              | `UNIQUE(idOnchain)`, `UNIQUE(hashRecibo)`, índice único parcial `(chainId, txHash) WHERE txHash IS NOT NULL`, y `CHECK` con expresión regular para `hashRecibo`, `txHash` y `contractAddress` **[VERIFICAR]** si el hash del recibo va con o sin `0x`. | M                    |
| H09 | Lógico              | `Usuario` ↔ `Cliente`                                          | 1:1 opcional en ambos lados. No se exige que el rol CLIENTE tenga `clienteId` ni que ADMIN/OPERADOR no lo tengan.                                                                                                                                                                              | §5.1.4 (1:1) más restricción de dominio.                                          | `CHECK ((rol = 'CLIENTE') = (clienteId IS NOT NULL))` **[VERIFICAR]** si puede existir un usuario CLIENTE aún sin vincular.                                                                                                                            | M                    |
| H10 | Físico              | FK opcionales                                                  | `Usuario.clienteId` y los tres usuarios de `Pago` tienen `ON DELETE SET NULL` (valor por defecto de Prisma). Borrar un usuario borraría en silencio quién validó un pago, contra RN-09 y la trazabilidad.                                                                                      | Buenas prácticas §1: acción referencial elegida a propósito.                      | `onDelete: Restrict` explícito en las cuatro relaciones.                                                                                                                                                                                               | M                    |
| H11 | Físico              | `TokenRecuperacion.tokenHash`                                  | Tiene índice, pero no es único.                                                                                                                                                                                                                                                                | Integridad.                                                                       | `@unique`.                                                                                                                                                                                                                                             | M                    |
| H12 | Conceptual          | `Cuota`                                                        | Es una **entidad débil** de `Poliza`: depende de ella por existencia y por identificador (número de cuota dentro de la póliza).                                                                                                                                                                | §4.1.8.2 y §5.1.8.                                                                | En el MERE va con doble rectángulo y doble rombo. En el físico se mantiene la clave sustituta `id` más `UNIQUE(polizaId, numero)` como identificador alternativo. Se justifica en la tesis (decisión D2).                                              | M (de documentación) |
| H13 | Conceptual          | `Cuota.valorPagado`, `Cuota.estado`, `Poliza.estado = VENCIDA` | Son atributos **derivados**: `valorPagado` es la suma de `AplicacionPago.monto` y el estado VENCIDA se deriva de la fecha. Se almacenan.                                                                                                                                                       | §4.1.3 (óvalo punteado) y §5.1.7.                                                 | En el MERE van con óvalo punteado. En el físico se conservan por rendimiento y se justifican (decisión D3), con el `CHECK` de H03 sobre `valorPagado`.                                                                                                 | B                    |
| H14 | Lógico              | `Poliza.numero`                                                | Es único en todo el sistema. En la práctica el número lo asigna cada aseguradora y podría repetirse entre aseguradoras.                                                                                                                                                                        | Identificador alternativo (§5.1.1).                                               | `@@unique([aseguradoraId, numero])` en lugar de `numero @unique` **[VERIFICAR]**.                                                                                                                                                                      | B                    |
| H15 | Lógico              | `Cliente.email` / `Usuario.email`                              | Para un usuario CLIENTE el correo está dos veces y puede divergir.                                                                                                                                                                                                                             | 3FN: redundancia controlada.                                                      | Documentarlo como dos datos distintos (correo de contacto y credencial de acceso), o tomar el del cliente. **[VERIFICAR]**                                                                                                                             | B                    |
| H16 | Físico              | `Aseguradora`                                                  | Es el único catálogo sin `activo`.                                                                                                                                                                                                                                                             | Consistencia con RN-09.                                                           | `activo Boolean @default(true)`.                                                                                                                                                                                                                       | B                    |
| H17 | Conceptual          | `Cliente.telefono`                                             | Un solo teléfono. Si el bróker registra varios, sería un atributo multivaluado.                                                                                                                                                                                                                | §4.1.3 y §5.1.6.                                                                  | Mantener monovaluado salvo que el bróker diga lo contrario **[VERIFICAR]**.                                                                                                                                                                            | B                    |
| H18 | Físico              | `Pago` (validación concurrente)                                | Dos operadores podrían validar el mismo pago a la vez.                                                                                                                                                                                                                                         | Buenas prácticas §4 (concurrencia).                                               | Comprobar que el servicio usa `UPDATE … WHERE estado = 'REGISTRADO'` (actualización condicional); si no, agregar una columna `version`.                                                                                                                | B                    |

**Normalización (§5.2).** Las 11 tablas están en **3FN/BCNF**: todo determinante es clave candidata. Las únicas redundancias son derivaciones almacenadas a propósito (H13), el correo duplicado (H15) y `Pago.polizaId`, que se vuelve verificable con H02. No hay dependencias multivaluadas, por lo que también se cumple la 4FN.

---

## 3. Reglas de negocio que justifican las cardinalidades

Notación min-max 2: el par junto a la entidad X indica con cuántas X se relaciona **una** ocurrencia de la otra entidad.

| RN   | Regla                                                                                                                         | Relación en el MERE                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| RN-a | Cada póliza pertenece a un único cliente; un cliente puede tener varias pólizas o ninguna todavía **[VERIFICAR]**.            | CLIENTE (1,1) —_Contrata_ [1:N]— (0,n) PÓLIZA                                                                     |
| RN-b | Cada póliza la emite una única aseguradora; una aseguradora puede emitir muchas.                                              | ASEGURADORA (1,1) —_Emite_ [1:N]— (0,n) PÓLIZA                                                                    |
| RN-c | Cada póliza corresponde a un único ramo.                                                                                      | RAMO (1,1) —_Clasifica_ [1:N]— (0,n) PÓLIZA                                                                       |
| RN-d | Toda póliza se fracciona en al menos una cuota (pago de contado = 1 cuota) **[VERIFICAR]**; la cuota no existe sin su póliza. | PÓLIZA (1,1) —_Se fracciona en_ [1:N], rombo doble— (1,n) CUOTA (débil)                                           |
| RN-e | Un pago se registra contra una única póliza.                                                                                  | PÓLIZA (1,1) —_Recibe_ [1:N]— (0,n) PAGO                                                                          |
| RN-f | Cada pago usa un único método de pago.                                                                                        | MÉTODO_PAGO (1,1) —_Utiliza_ [1:N]— (0,n) PAGO                                                                    |
| RN-g | Un pago puede cubrir varias cuotas y una cuota puede cubrirse con varios pagos (abonos), siempre de la misma póliza.          | PAGO (0,n) —_Se aplica a_ [N:M] {monto}— (0,n) CUOTA                                                              |
| RN-h | Un pago lo registra un usuario; lo valida **o** lo rechaza un usuario (exclusiva).                                            | USUARIO (0,1) —_Registra_— (0,n) PAGO; USUARIO (0,1) —_Valida_— (0,n) PAGO ⊕ USUARIO (0,1) —_Rechaza_— (0,n) PAGO |
| RN-i | Un pago validado genera como máximo un recibo, anclado en blockchain.                                                         | PAGO (1,1) —_Genera_ [1:1]— (0,1) RECIBO                                                                          |
| RN-j | Un usuario con rol CLIENTE corresponde a un cliente **[VERIFICAR]**.                                                          | CLIENTE (0,1) —_Corresponde_ [1:1]— (0,1) USUARIO                                                                 |
| RN-k | Un usuario solicita tokens de recuperación y genera registros de bitácora.                                                    | USUARIO (1,1) —_Solicita_— (0,n) TOKEN_RECUPERACIÓN; USUARIO (1,1) —_Registra acción_— (0,n) BITÁCORA             |
| RN-l | Un cliente es persona natural o jurídica, nunca ambas (disjunta, total).                                                      | CLIENTE ○d (doble línea) → PERSONA_NATURAL, PERSONA_JURÍDICA; definida por el atributo `tipoPersona`              |

Atributos especiales para el MERE:

- **Derivados (óvalo punteado):** `valorPagado` y `estado` de CUOTA; `estado` de PÓLIZA.
- **Identificador parcial (subrayado discontinuo):** `numero` de CUOTA.
- **Atributo de la relación _Se aplica a_:** `monto`.

---

## 4. Modelo lógico resultante (notación textual, §5.1)

Convenciones: PK entre guiones bajos (\_subrayada\_); FK marcada con #.

```
USUARIO (_id_, email, password_hash, nombre, rol, activo, cliente_id#, politica_aceptada_en, politica_version)
TOKEN_RECUPERACION (_id_, usuario_id#, token_hash, expira_en, usado_en)
BITACORA_AUDITORIA (_id_, usuario_id#, accion, entidad, entidad_id, ip, detalle)
CLIENTE (_id_, tipo_persona, tipo_identificacion, identificacion, nombres, apellidos, razon_social, email, telefono, activo)
ASEGURADORA (_id_, nombre, ruc, activo)
RAMO (_id_, codigo, nombre, activo)
METODO_PAGO (_id_, codigo, nombre, activo)
POLIZA (_id_, numero, cliente_id#, aseguradora_id#, ramo_id#, prima_total, fecha_inicio, fecha_fin, estado, cobertura, condiciones)
CUOTA (_id_, poliza_id#, numero, valor, valor_pagado, fecha_vencimiento, estado)        UQ(poliza_id, numero)
PAGO (_id_, poliza_id#, metodo_pago_id#, monto, fecha_pago, referencia, comprobante_ruta, estado,
      registrado_por_id#, validado_por_id#, validado_en, rechazado_por_id#, rechazado_en, motivo_rechazo, nota)
APLICACION_PAGO (_pago_id#, cuota_id#_, poliza_id#, monto)
RECIBO (_id_, codigo, pago_id#, id_onchain, hash_recibo, sal, payload_canonico, estado, tx_hash, block_number,
        gas_used, effective_gas_price, chain_id, contract_address, intentos, ultimo_error, enviado_en, anclado_en)
```

Las columnas `created_at` y `updated_at` se omiten en la notación textual.

---

## 5. Cambios propuestos

Ninguno está aplicado. Primero se valida esta propuesta.

### 5.1 Diff de `schema.prisma` (hallazgos A y M, sin el renombrado snake_case)

```prisma
enum TipoPersona {
  NATURAL
  JURIDICA
}

model Cliente {
  // ...
  tipoPersona        TipoPersona                       // H05
}

model Aseguradora {
  // ...
  activo    Boolean  @default(true)                  // H16
}

model Usuario {
  // ...
  cliente   Cliente? @relation(fields: [clienteId], references: [id], onDelete: Restrict)   // H10
}

model TokenRecuperacion {
  tokenHash String @unique                           // H11 (reemplaza @@index([tokenHash]))
}

model Cuota {
  // ...
  @@unique([id, polizaId])                           // H02: destino de la FK compuesta
}

model Pago {
  // ...
  registradoPor Usuario? @relation("PagoRegistradoPor", fields: [registradoPorId], references: [id], onDelete: Restrict)
  validadoPor   Usuario? @relation("PagoValidadoPor",   fields: [validadoPorId],   references: [id], onDelete: Restrict)
  rechazadoPor  Usuario? @relation("PagoRechazadoPor",  fields: [rechazadoPorId],  references: [id], onDelete: Restrict)
  @@unique([id, polizaId])                           // H02
}

model AplicacionPago {                               // H01 + H02
  pagoId   String   @db.Uuid
  cuotaId  String   @db.Uuid
  polizaId String   @db.Uuid
  monto    Decimal  @db.Decimal(12, 2)
  creadoEn DateTime @default(now()) @db.Timestamptz(3)
  pago     Pago     @relation(fields: [pagoId, polizaId],  references: [id, polizaId])
  cuota    Cuota    @relation(fields: [cuotaId, polizaId], references: [id, polizaId])

  @@id([pagoId, cuotaId])
  @@index([cuotaId])
}

model Recibo {
  idOnchain  String @unique                          // H08
  hashRecibo String @unique                          // H08
}

// H07: agregar @db.Timestamptz(3) a todos los DateTime que llevan hora.
```

Antes de quitar el `id` de `AplicacionPago`, hay que revisar si el código o el script `backfill-aplicaciones.ts` lo usan. Si lo usan, conservar `id` y solo agregar `@@unique([pagoId, cuotaId])`.

### 5.2 SQL que se añade a mano en la migración (lo que Prisma no expresa)

```sql
-- H03: dominio de montos y fechas
ALTER TABLE "Poliza"  ADD CONSTRAINT ck_poliza_prima_pos    CHECK ("primaTotal" > 0),
                      ADD CONSTRAINT ck_poliza_vigencia     CHECK ("fechaFin" > "fechaInicio");
ALTER TABLE "Cuota"   ADD CONSTRAINT ck_cuota_numero        CHECK ("numero" >= 1),
                      ADD CONSTRAINT ck_cuota_valor_pos     CHECK ("valor" > 0),
                      ADD CONSTRAINT ck_cuota_valor_pagado  CHECK ("valorPagado" BETWEEN 0 AND "valor");
ALTER TABLE "Pago"    ADD CONSTRAINT ck_pago_monto_pos      CHECK ("monto" > 0);
ALTER TABLE "AplicacionPago" ADD CONSTRAINT ck_aplicacion_monto_pos CHECK ("monto" > 0);
ALTER TABLE "Recibo"  ADD CONSTRAINT ck_recibo_intentos     CHECK ("intentos" >= 0);

-- H04: relación exclusiva Valida ⊕ Rechaza y coherencia con el estado
ALTER TABLE "Pago" ADD CONSTRAINT ck_pago_estado_coherente CHECK (
  ("estado" = 'REGISTRADO' AND num_nonnulls("validadoPorId","validadoEn","rechazadoPorId","rechazadoEn","motivoRechazo") = 0)
  OR ("estado" = 'VALIDADO'  AND "validadoPorId" IS NOT NULL AND "validadoEn" IS NOT NULL
                             AND num_nonnulls("rechazadoPorId","rechazadoEn","motivoRechazo") = 0)
  OR ("estado" = 'RECHAZADO' AND "rechazadoPorId" IS NOT NULL AND "rechazadoEn" IS NOT NULL AND "motivoRechazo" IS NOT NULL
                             AND num_nonnulls("validadoPorId","validadoEn") = 0)
);

-- H05: especialización disjunta y total de CLIENTE (método M1)
ALTER TABLE "Cliente" ADD CONSTRAINT ck_cliente_especializacion CHECK (
  ("tipoPersona" = 'NATURAL'  AND "nombres" IS NOT NULL AND "apellidos" IS NOT NULL)
  OR ("tipoPersona" = 'JURIDICA' AND "razonSocial" IS NOT NULL)
);
ALTER TABLE "Cliente" ADD CONSTRAINT ck_cliente_identificacion CHECK (
  ("tipoIdentificacion" = 'CEDULA' AND "identificacion" ~ '^[0-9]{10}$')
  OR ("tipoIdentificacion" = 'RUC' AND "identificacion" ~ '^[0-9]{13}$')
  OR ("tipoIdentificacion" = 'PASAPORTE' AND length("identificacion") BETWEEN 5 AND 20)
);

-- H08: anclaje
CREATE UNIQUE INDEX uq_recibo_chain_tx ON "Recibo" ("chainId", "txHash") WHERE "txHash" IS NOT NULL;
ALTER TABLE "Recibo" ADD CONSTRAINT ck_recibo_tx_hash CHECK ("txHash" IS NULL OR "txHash" ~ '^0x[0-9a-f]{64}$');
ALTER TABLE "Recibo" ADD CONSTRAINT ck_recibo_contrato CHECK ("contractAddress" ~ '^0x[0-9a-fA-F]{40}$');

-- H09 [VERIFICAR]
ALTER TABLE "Usuario" ADD CONSTRAINT ck_usuario_rol_cliente CHECK (("rol" = 'CLIENTE') = ("clienteId" IS NOT NULL));
```

Antes de aplicar cada `CHECK`, hay que ejecutar sobre la base de desarrollo una consulta `SELECT` con la condición negada. Si devuelve filas, se corrigen los datos o se ajusta la regla. Si no, la migración falla.

---

## 6. Decisiones que deben justificarse en la tesis

| ID  | Decisión                                                                                                                  | Justificación sugerida                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Nomenclatura física: aplicar snake_case con `@@map` (cumple la Tabla 3-1), o mantener los nombres de Prisma y declararlo. | Recomendado: aplicarlo. El cliente de Prisma no cambia y solo se reescribe el SQL crudo. Si no hay tiempo, declarar en la tesis la convención usada y por qué. |
| D2  | `Cuota` es débil en el MERE, pero en el físico lleva clave sustituta `uuid` más `UNIQUE(poliza_id, numero)`.              | Uniformidad de claves en el ORM; la dependencia de identificador se conserva como clave alternativa (§5.1.1).                                                  |
| D3  | Atributos derivados almacenados (`valorPagado`, estados).                                                                 | Rendimiento de las consultas de cartera y morosidad; se mantienen dentro de una misma transacción con la aplicación de pagos.                                  |
| D4  | Claves `uuid` en lugar de `bigint` autoincremental.                                                                       | No exponen la secuencia de negocio en el API, permiten generarlas fuera de la base y son consistentes en todo el esquema.                                      |
| D5  | Especialización de CLIENTE resuelta con M1 (una sola tabla).                                                              | Pocos atributos exclusivos por subtipo (§5.1.11).                                                                                                              |
| D6  | `jsonb` en `BitacoraAuditoria.detalle`.                                                                                   | El contenido varía según la acción auditada; no reemplaza ningún dato del modelo.                                                                              |
| D7  | Datos personales (LOPDP): `Cliente` (identificación, nombres, correo, teléfono) y `Usuario` (correo).                     | Marcar como "Sensible: sí" en el diccionario de datos; a la blockchain solo va el hash del recibo, nunca estos datos.                                          |

---

## 7. Orden sugerido

1. El usuario confirma los **[VERIFICAR]**.
2. MERE en draw.io con las reglas de la sección 3.
3. Migración con los cambios A y M, más las pruebas existentes.
4. Modelos lógico y físico en PowerDesigner.
5. Diccionario de datos.

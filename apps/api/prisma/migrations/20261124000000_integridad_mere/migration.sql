-- ADR-032: integridad declarativa y nomenclatura física del modelo de datos.
-- Auditoría del esquema con RODRÍGUEZ FLORES y BASTIDAS GUACHO (2026), §4.1, §5.1, §5.2 y Tabla 3-1.
-- Cambios (cada uno indica el hallazgo H de docs/bd/auditoria-modelo-datos.md):
--   H06  tablas, columnas, tipos enumerados y restricciones en snake_case con prefijos pk_/fk_/uq_/idx_/ck_
--   H07  marcas de tiempo con zona horaria (timestamptz); Prisma ya escribía en UTC
--   H10  todas las FK con ON DELETE RESTRICT (antes las opcionales eran SET NULL), RN-09
--   H01  aplicacion_pago: PK compuesta (pago_id, cuota_id) de la relación N:M (§5.1.2)
--   H02  aplicacion_pago: el pago y la cuota pertenecen a la misma póliza (FK compuestas)
--   H05  cliente: discriminante tipo_persona de la especialización natural/jurídica (§5.1.11, M1)
--   H03, H04, H05, H08, H09  restricciones CHECK de dominio
--   H08, H11  unicidad de token_hash, id_onchain, hash_recibo y (chain_id, tx_hash)
--   H16  aseguradora.activo
-- Antes de cada CHECK, la migración verifica los datos y aborta con un mensaje claro si alguno lo incumple.

-- 1. Tipos enumerados

ALTER TYPE "Rol" RENAME TO "rol";
ALTER TYPE "TipoIdentificacion" RENAME TO "tipo_identificacion";
ALTER TYPE "EstadoPoliza" RENAME TO "estado_poliza";
ALTER TYPE "EstadoCuota" RENAME TO "estado_cuota";
ALTER TYPE "EstadoPago" RENAME TO "estado_pago";
ALTER TYPE "EstadoRecibo" RENAME TO "estado_recibo";

-- 2. Claves foráneas: se eliminan y se recrean al final con su nuevo nombre y ON DELETE RESTRICT
ALTER TABLE "Usuario" DROP CONSTRAINT "Usuario_clienteId_fkey";
ALTER TABLE "TokenRecuperacion" DROP CONSTRAINT "TokenRecuperacion_usuarioId_fkey";
ALTER TABLE "BitacoraAuditoria" DROP CONSTRAINT "BitacoraAuditoria_usuarioId_fkey";
ALTER TABLE "Poliza" DROP CONSTRAINT "Poliza_clienteId_fkey";
ALTER TABLE "Poliza" DROP CONSTRAINT "Poliza_aseguradoraId_fkey";
ALTER TABLE "Poliza" DROP CONSTRAINT "Poliza_ramoId_fkey";
ALTER TABLE "Cuota" DROP CONSTRAINT "Cuota_polizaId_fkey";
ALTER TABLE "Pago" DROP CONSTRAINT "Pago_polizaId_fkey";
ALTER TABLE "Pago" DROP CONSTRAINT "Pago_metodoPagoId_fkey";
ALTER TABLE "Pago" DROP CONSTRAINT "Pago_registradoPorId_fkey";
ALTER TABLE "Pago" DROP CONSTRAINT "Pago_validadoPorId_fkey";
ALTER TABLE "Pago" DROP CONSTRAINT "Pago_rechazadoPorId_fkey";
ALTER TABLE "AplicacionPago" DROP CONSTRAINT "AplicacionPago_pagoId_fkey";
ALTER TABLE "AplicacionPago" DROP CONSTRAINT "AplicacionPago_cuotaId_fkey";
ALTER TABLE "Recibo" DROP CONSTRAINT "Recibo_pagoId_fkey";

-- 3. Tablas y claves primarias
ALTER TABLE "Usuario" RENAME TO "usuario";
ALTER TABLE "TokenRecuperacion" RENAME TO "token_recuperacion";
ALTER TABLE "BitacoraAuditoria" RENAME TO "bitacora_auditoria";
ALTER TABLE "Cliente" RENAME TO "cliente";
ALTER TABLE "Aseguradora" RENAME TO "aseguradora";
ALTER TABLE "Ramo" RENAME TO "ramo";
ALTER TABLE "MetodoPago" RENAME TO "metodo_pago";
ALTER TABLE "Poliza" RENAME TO "poliza";
ALTER TABLE "Cuota" RENAME TO "cuota";
ALTER TABLE "Pago" RENAME TO "pago";
ALTER TABLE "AplicacionPago" RENAME TO "aplicacion_pago";
ALTER TABLE "Recibo" RENAME TO "recibo";
ALTER TABLE "usuario" RENAME CONSTRAINT "Usuario_pkey" TO "pk_usuario";
ALTER TABLE "token_recuperacion" RENAME CONSTRAINT "TokenRecuperacion_pkey" TO "pk_token_recuperacion";
ALTER TABLE "bitacora_auditoria" RENAME CONSTRAINT "BitacoraAuditoria_pkey" TO "pk_bitacora_auditoria";
ALTER TABLE "cliente" RENAME CONSTRAINT "Cliente_pkey" TO "pk_cliente";
ALTER TABLE "aseguradora" RENAME CONSTRAINT "Aseguradora_pkey" TO "pk_aseguradora";
ALTER TABLE "ramo" RENAME CONSTRAINT "Ramo_pkey" TO "pk_ramo";
ALTER TABLE "metodo_pago" RENAME CONSTRAINT "MetodoPago_pkey" TO "pk_metodo_pago";
ALTER TABLE "poliza" RENAME CONSTRAINT "Poliza_pkey" TO "pk_poliza";
ALTER TABLE "cuota" RENAME CONSTRAINT "Cuota_pkey" TO "pk_cuota";
ALTER TABLE "pago" RENAME CONSTRAINT "Pago_pkey" TO "pk_pago";
ALTER TABLE "recibo" RENAME CONSTRAINT "Recibo_pkey" TO "pk_recibo";

-- 4. Columnas
ALTER TABLE "usuario" RENAME COLUMN "passwordHash" TO "password_hash";
ALTER TABLE "usuario" RENAME COLUMN "clienteId" TO "cliente_id";
ALTER TABLE "usuario" RENAME COLUMN "politicaAceptadaEn" TO "politica_aceptada_en";
ALTER TABLE "usuario" RENAME COLUMN "politicaVersion" TO "politica_version";
ALTER TABLE "usuario" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "usuario" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "token_recuperacion" RENAME COLUMN "usuarioId" TO "usuario_id";
ALTER TABLE "token_recuperacion" RENAME COLUMN "tokenHash" TO "token_hash";
ALTER TABLE "token_recuperacion" RENAME COLUMN "expiraEn" TO "expira_en";
ALTER TABLE "token_recuperacion" RENAME COLUMN "usadoEn" TO "usado_en";
ALTER TABLE "token_recuperacion" RENAME COLUMN "creadoEn" TO "creado_en";
ALTER TABLE "bitacora_auditoria" RENAME COLUMN "usuarioId" TO "usuario_id";
ALTER TABLE "bitacora_auditoria" RENAME COLUMN "entidadId" TO "entidad_id";
ALTER TABLE "bitacora_auditoria" RENAME COLUMN "creadoEn" TO "creado_en";
ALTER TABLE "cliente" RENAME COLUMN "tipoIdentificacion" TO "tipo_identificacion";
ALTER TABLE "cliente" RENAME COLUMN "razonSocial" TO "razon_social";
ALTER TABLE "cliente" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "cliente" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "aseguradora" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "aseguradora" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "ramo" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "ramo" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "metodo_pago" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "metodo_pago" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "poliza" RENAME COLUMN "clienteId" TO "cliente_id";
ALTER TABLE "poliza" RENAME COLUMN "aseguradoraId" TO "aseguradora_id";
ALTER TABLE "poliza" RENAME COLUMN "ramoId" TO "ramo_id";
ALTER TABLE "poliza" RENAME COLUMN "primaTotal" TO "prima_total";
ALTER TABLE "poliza" RENAME COLUMN "fechaInicio" TO "fecha_inicio";
ALTER TABLE "poliza" RENAME COLUMN "fechaFin" TO "fecha_fin";
ALTER TABLE "poliza" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "poliza" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "cuota" RENAME COLUMN "polizaId" TO "poliza_id";
ALTER TABLE "cuota" RENAME COLUMN "valorPagado" TO "valor_pagado";
ALTER TABLE "cuota" RENAME COLUMN "fechaVencimiento" TO "fecha_vencimiento";
ALTER TABLE "cuota" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "cuota" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "pago" RENAME COLUMN "polizaId" TO "poliza_id";
ALTER TABLE "pago" RENAME COLUMN "fechaPago" TO "fecha_pago";
ALTER TABLE "pago" RENAME COLUMN "metodoPagoId" TO "metodo_pago_id";
ALTER TABLE "pago" RENAME COLUMN "comprobanteRuta" TO "comprobante_ruta";
ALTER TABLE "pago" RENAME COLUMN "registradoPorId" TO "registrado_por_id";
ALTER TABLE "pago" RENAME COLUMN "validadoPorId" TO "validado_por_id";
ALTER TABLE "pago" RENAME COLUMN "validadoEn" TO "validado_en";
ALTER TABLE "pago" RENAME COLUMN "rechazadoPorId" TO "rechazado_por_id";
ALTER TABLE "pago" RENAME COLUMN "rechazadoEn" TO "rechazado_en";
ALTER TABLE "pago" RENAME COLUMN "motivoRechazo" TO "motivo_rechazo";
ALTER TABLE "pago" RENAME COLUMN "createdAt" TO "created_at";
ALTER TABLE "pago" RENAME COLUMN "updatedAt" TO "updated_at";
ALTER TABLE "aplicacion_pago" RENAME COLUMN "pagoId" TO "pago_id";
ALTER TABLE "aplicacion_pago" RENAME COLUMN "cuotaId" TO "cuota_id";
ALTER TABLE "aplicacion_pago" RENAME COLUMN "creadoEn" TO "creado_en";
ALTER TABLE "recibo" RENAME COLUMN "pagoId" TO "pago_id";
ALTER TABLE "recibo" RENAME COLUMN "idOnchain" TO "id_onchain";
ALTER TABLE "recibo" RENAME COLUMN "hashRecibo" TO "hash_recibo";
ALTER TABLE "recibo" RENAME COLUMN "payloadCanonico" TO "payload_canonico";
ALTER TABLE "recibo" RENAME COLUMN "txHash" TO "tx_hash";
ALTER TABLE "recibo" RENAME COLUMN "blockNumber" TO "block_number";
ALTER TABLE "recibo" RENAME COLUMN "gasUsed" TO "gas_used";
ALTER TABLE "recibo" RENAME COLUMN "effectiveGasPrice" TO "effective_gas_price";
ALTER TABLE "recibo" RENAME COLUMN "chainId" TO "chain_id";
ALTER TABLE "recibo" RENAME COLUMN "contractAddress" TO "contract_address";
ALTER TABLE "recibo" RENAME COLUMN "ultimoError" TO "ultimo_error";
ALTER TABLE "recibo" RENAME COLUMN "creadoEn" TO "creado_en";
ALTER TABLE "recibo" RENAME COLUMN "enviadoEn" TO "enviado_en";
ALTER TABLE "recibo" RENAME COLUMN "ancladoEn" TO "anclado_en";
ALTER TABLE "recibo" RENAME COLUMN "updatedAt" TO "updated_at";

-- 5. Índices
ALTER INDEX "Usuario_email_key" RENAME TO "uq_usuario_email";
ALTER INDEX "Usuario_clienteId_key" RENAME TO "uq_usuario_cliente";
ALTER INDEX "Usuario_rol_idx" RENAME TO "idx_usuario_rol";
ALTER INDEX "TokenRecuperacion_usuarioId_idx" RENAME TO "idx_token_recuperacion_usuario_id";
ALTER INDEX "BitacoraAuditoria_usuarioId_idx" RENAME TO "idx_bitacora_auditoria_usuario_id";
ALTER INDEX "BitacoraAuditoria_accion_idx" RENAME TO "idx_bitacora_auditoria_accion";
ALTER INDEX "BitacoraAuditoria_creadoEn_idx" RENAME TO "idx_bitacora_auditoria_creado_en";
ALTER INDEX "Cliente_identificacion_key" RENAME TO "uq_cliente_identificacion";
ALTER INDEX "Cliente_email_idx" RENAME TO "idx_cliente_email";
ALTER INDEX "Cliente_tipoIdentificacion_idx" RENAME TO "idx_cliente_tipo_identificacion";
ALTER INDEX "Aseguradora_ruc_key" RENAME TO "uq_aseguradora_ruc";
ALTER INDEX "Ramo_codigo_key" RENAME TO "uq_ramo_codigo";
ALTER INDEX "Ramo_nombre_key" RENAME TO "uq_ramo_nombre";
ALTER INDEX "MetodoPago_codigo_key" RENAME TO "uq_metodo_pago_codigo";
ALTER INDEX "MetodoPago_nombre_key" RENAME TO "uq_metodo_pago_nombre";
ALTER INDEX "Poliza_numero_key" RENAME TO "uq_poliza_numero";
ALTER INDEX "Poliza_clienteId_idx" RENAME TO "idx_poliza_cliente_id";
ALTER INDEX "Poliza_aseguradoraId_idx" RENAME TO "idx_poliza_aseguradora_id";
ALTER INDEX "Poliza_ramoId_idx" RENAME TO "idx_poliza_ramo_id";
ALTER INDEX "Poliza_estado_idx" RENAME TO "idx_poliza_estado";
ALTER INDEX "Poliza_fechaFin_idx" RENAME TO "idx_poliza_fecha_fin";
ALTER INDEX "Cuota_polizaId_idx" RENAME TO "idx_cuota_poliza_id";
ALTER INDEX "Cuota_estado_fechaVencimiento_idx" RENAME TO "idx_cuota_estado_fecha_vencimiento";
ALTER INDEX "Cuota_polizaId_numero_key" RENAME TO "uq_cuota_poliza_numero";
ALTER INDEX "Pago_polizaId_idx" RENAME TO "idx_pago_poliza_id";
ALTER INDEX "Pago_metodoPagoId_idx" RENAME TO "idx_pago_metodo_pago_id";
ALTER INDEX "Pago_estado_idx" RENAME TO "idx_pago_estado";
ALTER INDEX "Pago_registradoPorId_idx" RENAME TO "idx_pago_registrado_por_id";
ALTER INDEX "Pago_validadoPorId_idx" RENAME TO "idx_pago_validado_por_id";
ALTER INDEX "Pago_rechazadoPorId_idx" RENAME TO "idx_pago_rechazado_por_id";
ALTER INDEX "Pago_fechaPago_idx" RENAME TO "idx_pago_fecha_pago";
ALTER INDEX "Pago_polizaId_referencia_key" RENAME TO "uq_pago_poliza_referencia";
ALTER INDEX "Recibo_codigo_key" RENAME TO "uq_recibo_codigo";
ALTER INDEX "Recibo_pagoId_key" RENAME TO "uq_recibo_pago";
ALTER INDEX "Recibo_estado_idx" RENAME TO "idx_recibo_estado";
ALTER INDEX "Recibo_creadoEn_idx" RENAME TO "idx_recibo_creado_en";

-- 6. Marcas de tiempo con zona horaria (H07)
ALTER TABLE "usuario" ALTER COLUMN "politica_aceptada_en" SET DATA TYPE TIMESTAMPTZ(3) USING "politica_aceptada_en" AT TIME ZONE 'UTC', ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "token_recuperacion" ALTER COLUMN "expira_en" SET DATA TYPE TIMESTAMPTZ(3) USING "expira_en" AT TIME ZONE 'UTC', ALTER COLUMN "usado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "usado_en" AT TIME ZONE 'UTC', ALTER COLUMN "creado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "creado_en" AT TIME ZONE 'UTC';
ALTER TABLE "bitacora_auditoria" ALTER COLUMN "creado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "creado_en" AT TIME ZONE 'UTC';
ALTER TABLE "cliente" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "aseguradora" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "ramo" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "metodo_pago" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "poliza" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "cuota" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "pago" ALTER COLUMN "validado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "validado_en" AT TIME ZONE 'UTC', ALTER COLUMN "rechazado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "rechazado_en" AT TIME ZONE 'UTC', ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
ALTER TABLE "aplicacion_pago" ALTER COLUMN "creado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "creado_en" AT TIME ZONE 'UTC';
ALTER TABLE "recibo" ALTER COLUMN "creado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "creado_en" AT TIME ZONE 'UTC', ALTER COLUMN "enviado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "enviado_en" AT TIME ZONE 'UTC', ALTER COLUMN "anclado_en" SET DATA TYPE TIMESTAMPTZ(3) USING "anclado_en" AT TIME ZONE 'UTC', ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

-- 7. Cliente: discriminante de la especialización (H05). Las filas existentes se clasifican con la
--    regla que ya aplica el formulario (@oasis/shared): con razón social es persona jurídica.
CREATE TYPE "tipo_persona" AS ENUM ('NATURAL', 'JURIDICA');
ALTER TABLE "cliente" ADD COLUMN "tipo_persona" "tipo_persona";
UPDATE "cliente" SET "tipo_persona" = CASE WHEN "razon_social" IS NOT NULL THEN 'JURIDICA'::"tipo_persona" ELSE 'NATURAL'::"tipo_persona" END;
ALTER TABLE "cliente" ALTER COLUMN "tipo_persona" SET NOT NULL;

-- 8. Aseguradora: desactivable como los demás catálogos (H16).
ALTER TABLE "aseguradora" ADD COLUMN "activo" BOOLEAN NOT NULL DEFAULT true;

-- 9. Token de recuperación: el hash identifica un único token (H11).
DROP INDEX "TokenRecuperacion_tokenHash_idx";
CREATE UNIQUE INDEX "uq_token_recuperacion_token_hash" ON "token_recuperacion"("token_hash");

-- 10. aplicacion_pago como transformación de la N:M «Se aplica a» (H01) y misma póliza (H02).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "aplicacion_pago" GROUP BY "pago_id", "cuota_id" HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'aplicacion_pago tiene pares (pago_id, cuota_id) repetidos: consolidarlos antes de migrar';
  END IF;
  IF EXISTS (SELECT 1 FROM "aplicacion_pago" a JOIN "pago" p ON p."id" = a."pago_id"
             JOIN "cuota" c ON c."id" = a."cuota_id" WHERE p."poliza_id" <> c."poliza_id") THEN
    RAISE EXCEPTION 'aplicacion_pago aplica un pago a una cuota de otra póliza: corregir antes de migrar';
  END IF;
END $$;
ALTER TABLE "aplicacion_pago" ADD COLUMN "poliza_id" UUID;
UPDATE "aplicacion_pago" a SET "poliza_id" = p."poliza_id" FROM "pago" p WHERE p."id" = a."pago_id";
ALTER TABLE "aplicacion_pago" ALTER COLUMN "poliza_id" SET NOT NULL;
ALTER TABLE "aplicacion_pago" DROP CONSTRAINT "AplicacionPago_pkey";
ALTER TABLE "aplicacion_pago" DROP COLUMN "id";
ALTER TABLE "aplicacion_pago" ADD CONSTRAINT "pk_aplicacion_pago" PRIMARY KEY ("pago_id", "cuota_id");
DROP INDEX "AplicacionPago_pagoId_idx";
DROP INDEX "AplicacionPago_cuotaId_idx";
CREATE INDEX "idx_aplicacion_pago_cuota_id" ON "aplicacion_pago"("cuota_id", "poliza_id");
CREATE UNIQUE INDEX "uq_pago_id_poliza" ON "pago"("id", "poliza_id");
CREATE UNIQUE INDEX "uq_cuota_id_poliza" ON "cuota"("id", "poliza_id");

-- 11. Recibo: identificadores de la cadena únicos (H08).
CREATE UNIQUE INDEX "uq_recibo_id_onchain" ON "recibo"("id_onchain");
CREATE UNIQUE INDEX "uq_recibo_hash_recibo" ON "recibo"("hash_recibo");
-- Sin WHERE: en PostgreSQL los NULL no chocan entre sí, así que los recibos aún sin tx_hash no se bloquean.
CREATE UNIQUE INDEX "uq_recibo_chain_tx" ON "recibo"("chain_id", "tx_hash");

-- 12. Claves foráneas con nombre y ON DELETE RESTRICT (H10)
ALTER TABLE "usuario" ADD CONSTRAINT "fk_usuario_cliente" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "token_recuperacion" ADD CONSTRAINT "fk_token_recuperacion_usuario" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bitacora_auditoria" ADD CONSTRAINT "fk_bitacora_auditoria_usuario" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "poliza" ADD CONSTRAINT "fk_poliza_cliente" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "poliza" ADD CONSTRAINT "fk_poliza_aseguradora" FOREIGN KEY ("aseguradora_id") REFERENCES "aseguradora"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "poliza" ADD CONSTRAINT "fk_poliza_ramo" FOREIGN KEY ("ramo_id") REFERENCES "ramo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cuota" ADD CONSTRAINT "fk_cuota_poliza" FOREIGN KEY ("poliza_id") REFERENCES "poliza"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "fk_pago_poliza" FOREIGN KEY ("poliza_id") REFERENCES "poliza"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "fk_pago_metodo_pago" FOREIGN KEY ("metodo_pago_id") REFERENCES "metodo_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "fk_pago_registrado_por" FOREIGN KEY ("registrado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "fk_pago_validado_por" FOREIGN KEY ("validado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pago" ADD CONSTRAINT "fk_pago_rechazado_por" FOREIGN KEY ("rechazado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "aplicacion_pago" ADD CONSTRAINT "fk_aplicacion_pago_pago" FOREIGN KEY ("pago_id", "poliza_id") REFERENCES "pago"("id", "poliza_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "aplicacion_pago" ADD CONSTRAINT "fk_aplicacion_pago_cuota" FOREIGN KEY ("cuota_id", "poliza_id") REFERENCES "cuota"("id", "poliza_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recibo" ADD CONSTRAINT "fk_recibo_pago" FOREIGN KEY ("pago_id") REFERENCES "pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 13. Restricciones CHECK de dominio (Prisma no las declara; viven solo en esta migración).
--     Se añaden NOT VALID y se validan después para que un dato previo inválido dé un error con
--     nombre de restricción en lugar de un fallo a mitad de la migración.
ALTER TABLE "poliza" ADD CONSTRAINT "ck_poliza_prima_positiva" CHECK ("prima_total" > 0) NOT VALID;
ALTER TABLE "poliza" ADD CONSTRAINT "ck_poliza_vigencia" CHECK ("fecha_fin" > "fecha_inicio") NOT VALID;
ALTER TABLE "cuota" ADD CONSTRAINT "ck_cuota_numero" CHECK ("numero" >= 1) NOT VALID;
ALTER TABLE "cuota" ADD CONSTRAINT "ck_cuota_valor_positivo" CHECK ("valor" > 0) NOT VALID;
ALTER TABLE "cuota" ADD CONSTRAINT "ck_cuota_valor_pagado" CHECK ("valor_pagado" >= 0 AND "valor_pagado" <= "valor") NOT VALID;
ALTER TABLE "pago" ADD CONSTRAINT "ck_pago_monto_positivo" CHECK ("monto" > 0) NOT VALID;
ALTER TABLE "aplicacion_pago" ADD CONSTRAINT "ck_aplicacion_pago_monto_positivo" CHECK ("monto" > 0) NOT VALID;

-- Relaciones exclusivas Valida / Rechaza (§4.1.10) y coherencia con el estado (H04).
ALTER TABLE "pago" ADD CONSTRAINT "ck_pago_estado_coherente" CHECK (
  ("estado" = 'REGISTRADO'
     AND num_nonnulls("validado_por_id", "validado_en", "rechazado_por_id", "rechazado_en", "motivo_rechazo") = 0)
  OR ("estado" = 'VALIDADO'
     AND "validado_por_id" IS NOT NULL AND "validado_en" IS NOT NULL
     AND num_nonnulls("rechazado_por_id", "rechazado_en", "motivo_rechazo") = 0)
  OR ("estado" = 'RECHAZADO'
     AND "rechazado_por_id" IS NOT NULL AND "rechazado_en" IS NOT NULL AND "motivo_rechazo" IS NOT NULL
     AND num_nonnulls("validado_por_id", "validado_en") = 0)
) NOT VALID;

-- Especialización disjunta y total de cliente (H05) y formato de la identificación (RN-11).
ALTER TABLE "cliente" ADD CONSTRAINT "ck_cliente_especializacion" CHECK (
  ("tipo_persona" = 'NATURAL' AND "nombres" IS NOT NULL AND "apellidos" IS NOT NULL)
  OR ("tipo_persona" = 'JURIDICA' AND "razon_social" IS NOT NULL)
) NOT VALID;
ALTER TABLE "cliente" ADD CONSTRAINT "ck_cliente_identificacion" CHECK (
  ("tipo_identificacion" = 'CEDULA' AND "identificacion" ~ '^[0-9]{10}$')
  OR ("tipo_identificacion" = 'RUC' AND "identificacion" ~ '^[0-9]{10}001$')
  OR ("tipo_identificacion" = 'PASAPORTE' AND "identificacion" ~ '^[A-Z0-9]{5,20}$')
) NOT VALID;

-- Usuario con rol CLIENTE siempre vinculado a su cliente, y solo él (H09).
ALTER TABLE "usuario" ADD CONSTRAINT "ck_usuario_rol_cliente" CHECK (("rol" = 'CLIENTE') = ("cliente_id" IS NOT NULL)) NOT VALID;

-- Anclaje en Polygon (H08): keccak256 y direcciones en hexadecimal.
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_id_onchain" CHECK ("id_onchain" ~* '^0x[0-9a-f]{64}$') NOT VALID;
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_hash" CHECK ("hash_recibo" ~* '^0x[0-9a-f]{64}$') NOT VALID;
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_sal" CHECK ("sal" ~* '^0x[0-9a-f]{64}$') NOT VALID;
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_tx_hash" CHECK ("tx_hash" IS NULL OR "tx_hash" ~* '^0x[0-9a-f]{64}$') NOT VALID;
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_contrato" CHECK ("contract_address" ~* '^0x[0-9a-f]{40}$') NOT VALID;
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_intentos" CHECK ("intentos" >= 0) NOT VALID;

ALTER TABLE "poliza" VALIDATE CONSTRAINT "ck_poliza_prima_positiva";
ALTER TABLE "poliza" VALIDATE CONSTRAINT "ck_poliza_vigencia";
ALTER TABLE "cuota" VALIDATE CONSTRAINT "ck_cuota_numero";
ALTER TABLE "cuota" VALIDATE CONSTRAINT "ck_cuota_valor_positivo";
ALTER TABLE "cuota" VALIDATE CONSTRAINT "ck_cuota_valor_pagado";
ALTER TABLE "pago" VALIDATE CONSTRAINT "ck_pago_monto_positivo";
ALTER TABLE "aplicacion_pago" VALIDATE CONSTRAINT "ck_aplicacion_pago_monto_positivo";
ALTER TABLE "pago" VALIDATE CONSTRAINT "ck_pago_estado_coherente";
ALTER TABLE "cliente" VALIDATE CONSTRAINT "ck_cliente_especializacion";
ALTER TABLE "cliente" VALIDATE CONSTRAINT "ck_cliente_identificacion";
ALTER TABLE "usuario" VALIDATE CONSTRAINT "ck_usuario_rol_cliente";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_id_onchain";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_hash";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_sal";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_tx_hash";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_contrato";
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_intentos";

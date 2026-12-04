-- D12 y D13 (HU-53): la anonimización del titular escribe valores sintéticos que los CHECK de la
-- integridad de H05 rechazaban. Nada se borra (RN-09): la fila sigue existiendo, sin datos
-- personales, y el hash on-chain deja de vincularse con el titular al vaciar la sal.

-- ck_cliente_identificacion: la identificación anonimizada es `ANON-<8 hex>` y no cumple el
-- formato de cédula, RUC ni pasaporte; se admite como rama propia del CHECK.
ALTER TABLE "cliente" DROP CONSTRAINT "ck_cliente_identificacion";
ALTER TABLE "cliente" ADD CONSTRAINT "ck_cliente_identificacion" CHECK (
  ("tipo_identificacion" = 'CEDULA' AND "identificacion" ~ '^[0-9]{10}$')
  OR ("tipo_identificacion" = 'RUC' AND "identificacion" ~ '^[0-9]{10}001$')
  OR ("tipo_identificacion" = 'PASAPORTE' AND "identificacion" ~ '^[A-Z0-9]{5,20}$')
  OR "identificacion" ~ '^ANON-[0-9a-f]{8}$'
) NOT VALID;
ALTER TABLE "cliente" VALIDATE CONSTRAINT "ck_cliente_identificacion";

-- ck_recibo_sal: la sal y el payload canónico se vacían al anonimizar (D13); sin la sal el hash
-- registrado en la cadena ya no se puede recalcular desde la base.
ALTER TABLE "recibo" DROP CONSTRAINT "ck_recibo_sal";
ALTER TABLE "recibo" ADD CONSTRAINT "ck_recibo_sal" CHECK (
  "sal" = '' OR "sal" ~* '^0x[0-9a-f]{64}$'
) NOT VALID;
ALTER TABLE "recibo" VALIDATE CONSTRAINT "ck_recibo_sal";

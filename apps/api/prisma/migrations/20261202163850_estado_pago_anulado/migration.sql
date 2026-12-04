-- Un valor nuevo de un enum no puede usarse en la transacción que lo crea: va en su propia migración.
ALTER TYPE "estado_pago" ADD VALUE IF NOT EXISTS 'ANULADO';

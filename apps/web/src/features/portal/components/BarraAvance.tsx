import { formatearMoneda } from '@/lib/format';

function centavos(monto: string): number {
  return Math.round(Number(monto) * 100);
}

/** D25: lo pagado sobre la prima, con el porcentaje expuesto a lectores de pantalla. */
export function BarraAvance({
  pagado,
  primaTotal,
  etiqueta,
}: {
  pagado: string;
  primaTotal: string;
  etiqueta: string;
}) {
  const total = centavos(primaTotal);
  const avance =
    total > 0 ? Math.min(100, Math.max(0, Math.floor((centavos(pagado) / total) * 100))) : 0;
  const texto = `Pagado ${formatearMoneda(pagado)} de ${formatearMoneda(primaTotal)}`;

  return (
    <div className="grid gap-2">
      <p className="flex items-baseline justify-between gap-3 text-label">
        <span>{texto}</span>
        <span className="cifra font-bold">{avance} %</span>
      </p>
      <div
        role="progressbar"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance}
        aria-valuetext={`${texto} (${avance} %)`}
        className="h-2 overflow-hidden rounded-full bg-secondary"
      >
        <span
          aria-hidden="true"
          style={{ transform: `scaleX(${avance / 100})` }}
          className="block h-full origin-left animate-crecer-x rounded-full bg-primary"
        />
      </div>
    </div>
  );
}

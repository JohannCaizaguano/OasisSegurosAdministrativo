import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type {
  CarteraVencidaRespuesta,
  ConciliacionAseguradoraRespuesta,
  ReciboImprimible,
} from '@oasis/shared';
import type PDFKit from 'pdfkit';

const COLOR_PRIMARIO = '#0F2A44';
const COLOR_ACENTO = '#1E5B88';
const COLOR_TEXTO = '#1F2937';
const COLOR_TENUE = '#6B7280';
const COLOR_BORDE = '#D1D5DB';

// pdfkit 0.21 usa fontkit@3 (ESM), que Jest sin --experimental-vm-modules no puede cargar vía
// require(); la compilación standalone del mismo paquete incluye fontkit en CJS.
const requireNativo = createRequire(__filename);
const rutaPdfKitStandalone = join(dirname(requireNativo.resolve('pdfkit')), 'pdfkit.standalone.js');
const PDFDocument = requireNativo(rutaPdfKitStandalone) as typeof PDFKit;

function renderizarPdf(dibujar: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      dibujar(doc);
      doc.end();
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function dibujarCabeceraOasis(doc: PDFKit.PDFDocument, titulo: string, subtitulo: string): void {
  doc.fillColor(COLOR_PRIMARIO).fontSize(18).font('Helvetica-Bold').text('OASIS SEGUROS');
  doc
    .fillColor(COLOR_TENUE)
    .fontSize(9)
    .font('Helvetica')
    .text('Sistema de Registro de Pagos de Primas · Quito, Ecuador');
  doc.moveDown(0.6);
  doc.fillColor(COLOR_ACENTO).fontSize(14).font('Helvetica-Bold').text(titulo);
  doc.fillColor(COLOR_TENUE).fontSize(9.5).font('Helvetica').text(subtitulo);
  doc.moveDown(0.5);
  doc
    .strokeColor(COLOR_BORDE)
    .lineWidth(1)
    .moveTo(doc.page.margins.left, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .stroke();
  doc.moveDown(0.8);
}

function dibujarCampo(doc: PDFKit.PDFDocument, etiqueta: string, valor: string): void {
  doc.fillColor(COLOR_TENUE).fontSize(9).font('Helvetica-Bold').text(`${etiqueta}: `, {
    continued: true,
  });
  doc.fillColor(COLOR_TEXTO).font('Helvetica').text(valor);
}

export function generarPdfRecibo(recibo: ReciboImprimible): Promise<Buffer> {
  return renderizarPdf((doc) => {
    dibujarCabeceraOasis(
      doc,
      'COMPROBANTE DIGITAL DE PAGO DE PRIMA',
      `Emitido: ${recibo.emitidoEn}`,
    );

    const inicioY = doc.y;
    doc
      .roundedRect(
        doc.page.margins.left,
        inicioY,
        doc.page.width - doc.page.margins.left * 2,
        58,
        4,
      )
      .fillAndStroke('#F3F7FA', COLOR_ACENTO);

    doc
      .fillColor(COLOR_TENUE)
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .text('CÓDIGO DE VERIFICACIÓN', doc.page.margins.left + 14, inicioY + 10);
    doc
      .fillColor(COLOR_PRIMARIO)
      .fontSize(18)
      .font('Helvetica-Bold')
      .text(recibo.codigo, doc.page.margins.left + 14, inicioY + 24);
    doc
      .fillColor(COLOR_ACENTO)
      .fontSize(9.5)
      .font('Helvetica-Bold')
      .text(
        `Estado de anclaje: ${recibo.estadoAnclaje}`,
        doc.page.margins.left + 260,
        inicioY + 26,
      );

    doc.y = inicioY + 72;

    doc.fillColor(COLOR_PRIMARIO).fontSize(11).font('Helvetica-Bold').text('Datos del pago');
    doc.moveDown(0.3);
    dibujarCampo(doc, 'Monto pagado', `$${recibo.pago.monto} USD`);
    dibujarCampo(doc, 'Fecha de pago', recibo.pago.fechaPago);
    dibujarCampo(doc, 'Método de pago', recibo.pago.metodo);
    dibujarCampo(doc, 'Referencia', recibo.pago.referencia ?? '—');

    doc.moveDown(0.8);
    doc.fillColor(COLOR_PRIMARIO).fontSize(11).font('Helvetica-Bold').text('Datos de la póliza');
    doc.moveDown(0.3);
    dibujarCampo(doc, 'Número de póliza', recibo.poliza.numero);
    dibujarCampo(doc, 'Aseguradora', recibo.poliza.aseguradora);
    dibujarCampo(doc, 'Ramo', recibo.poliza.ramo);

    doc.moveDown(0.8);
    doc.fillColor(COLOR_PRIMARIO).fontSize(11).font('Helvetica-Bold').text('Titular');
    doc.moveDown(0.3);
    dibujarCampo(doc, 'Cliente', recibo.cliente.nombre);
    dibujarCampo(doc, 'Identificación', recibo.cliente.identificacionEnmascarada);

    doc.moveDown(0.8);
    doc
      .fillColor(COLOR_PRIMARIO)
      .fontSize(11)
      .font('Helvetica-Bold')
      .text('Verificación de integridad');
    doc.moveDown(0.3);
    dibujarCampo(doc, 'Anclado en', recibo.ancladoEn ?? 'Pendiente de confirmación');
    if (recibo.explorerUrl) {
      dibujarCampo(doc, 'Comprobante en cadena', recibo.explorerUrl);
    }
    doc
      .moveDown(0.6)
      .fillColor(COLOR_TENUE)
      .fontSize(8.5)
      .font('Helvetica')
      .text(
        'Verifique la autenticidad de este recibo en el portal de Oasis Seguros ingresando el código indicado arriba.',
      );
  });
}

export function generarPdfConciliacion(reporte: ConciliacionAseguradoraRespuesta): Promise<Buffer> {
  return renderizarPdf((doc) => {
    dibujarCabeceraOasis(
      doc,
      'REPORTE DE CONCILIACIÓN POR ASEGURADORA',
      `${reporte.aseguradora.nombre} (RUC ${reporte.aseguradora.ruc}) · Periodo ${reporte.desde} a ${reporte.hasta}`,
    );

    dibujarCampo(doc, 'Total de pagos validados', String(reporte.totalPagos));
    dibujarCampo(doc, 'Monto total conciliado', `$${reporte.montoTotal} USD`);
    doc.moveDown(0.8);

    if (reporte.items.length === 0) {
      doc
        .fillColor(COLOR_TENUE)
        .fontSize(10)
        .font('Helvetica')
        .text('No existen pagos validados para la aseguradora en el periodo seleccionado.');
      return;
    }

    doc.fillColor(COLOR_PRIMARIO).fontSize(10).font('Helvetica-Bold').text('Detalle de pagos');
    doc.moveDown(0.4);
    for (const item of reporte.items) {
      doc
        .fillColor(COLOR_TEXTO)
        .fontSize(8.5)
        .font('Helvetica')
        .text(
          `${item.fechaPago} | ${item.numeroPoliza} | ${item.clienteNombre} | $${item.monto} | ${item.metodo} | Ref: ${item.referencia ?? '—'} | Recibo: ${item.codigoRecibo ?? '—'}`,
        );
      doc.moveDown(0.2);
    }
  });
}

export function generarPdfCarteraVencida(reporte: CarteraVencidaRespuesta): Promise<Buffer> {
  return renderizarPdf((doc) => {
    dibujarCabeceraOasis(doc, 'REPORTE DE CARTERA VENCIDA', `Generado: ${reporte.generadoEn}`);

    dibujarCampo(doc, 'Total de cuotas vencidas', String(reporte.totalCuotas));
    dibujarCampo(doc, 'Monto total vencido', `$${reporte.montoTotalVencido} USD`);
    doc.moveDown(0.8);

    doc
      .fillColor(COLOR_PRIMARIO)
      .fontSize(11)
      .font('Helvetica-Bold')
      .text('Resumen por aseguradora');
    doc.moveDown(0.3);
    if (reporte.porAseguradora.length === 0) {
      doc
        .fillColor(COLOR_TENUE)
        .fontSize(9.5)
        .font('Helvetica')
        .text('Sin cuotas vencidas registradas.');
    } else {
      for (const grupo of reporte.porAseguradora) {
        doc
          .fillColor(COLOR_TEXTO)
          .fontSize(9)
          .font('Helvetica')
          .text(
            `${grupo.aseguradoraNombre}: ${grupo.totalCuotas} cuota(s) · $${grupo.montoVencido} USD`,
          );
      }
    }

    doc.moveDown(0.8);
    doc.fillColor(COLOR_PRIMARIO).fontSize(11).font('Helvetica-Bold').text('Detalle por cliente');
    doc.moveDown(0.3);
    for (const cliente of reporte.porCliente) {
      doc
        .fillColor(COLOR_ACENTO)
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(
          `${cliente.clienteNombre} — ${cliente.totalCuotas} cuota(s) · $${cliente.montoVencido} USD · Máx. atraso: ${cliente.maxDiasAtraso} días`,
        );
      for (const cuota of cliente.cuotas) {
        doc
          .fillColor(COLOR_TEXTO)
          .fontSize(8.5)
          .font('Helvetica')
          .text(
            `   • Póliza ${cuota.numeroPoliza} (${cuota.aseguradoraNombre}) · Cuota #${cuota.numeroCuota} · Vence ${cuota.fechaVencimiento} · ${cuota.diasAtraso} días · Pendiente $${cuota.pendiente}`,
          );
      }
      doc.moveDown(0.3);
    }
  });
}

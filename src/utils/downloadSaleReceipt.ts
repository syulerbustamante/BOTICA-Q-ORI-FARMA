import type { BoticaConfig, Sale } from '../types';
import { formatPEN } from './pharmacyLogic';

export async function downloadSaleReceipt(sale: Sale, config: BoticaConfig) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a5' });
  const margin = 12;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const bottom = pdf.internal.pageSize.getHeight() - margin;
  let y = margin;

  const write = (value: string, size = 10, bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(value.replace(/\u00a0/g, ' '), width);
    const lineHeight = size * 0.45;
    for (const line of lines) {
      if (y + lineHeight > bottom) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y, { baseline: 'top' });
      y += lineHeight;
    }
  };

  write(config.boticaName, 14, true);
  write(`RUC: ${config.ruc}`);
  write(config.address);
  y += 4;
  write(`${sale.receiptType} N.º ${sale.correlative}`, 12, true);
  write(`Fecha: ${sale.date}`);
  write(`Cliente: ${sale.clientName}`);
  write(`Documento: ${sale.clientDoc}`);
  write(`Pago: ${sale.paymentMethod} | Cajero: ${sale.username}`);
  y += 4;
  write('Productos', 11, true);
  for (const item of sale.items) {
    write(`${item.quantity} × ${item.medicineName} (${item.unitMeasureLabel}) — ${formatPEN(item.subtotal)}`);
  }
  y += 4;
  write(`Total: ${formatPEN(sale.total)}`, 12, true);
  write(`Paga con: ${formatPEN(sale.amountPaid)}`);
  write(`Vuelto: ${formatPEN(sale.change)}`);

  pdf.save(`${sale.receiptType.toLowerCase().replaceAll(' ', '-')}-${sale.correlative.replace(/[^\w-]/g, '-')}.pdf`);
}

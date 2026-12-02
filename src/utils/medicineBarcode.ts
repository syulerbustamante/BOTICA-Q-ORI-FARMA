export function readMedicineBarcode(raw: string): { barcode: string; lotNumber?: string; expiryDate?: string } {
  const barcode = raw.trim();
  const gs1 = /^(?:\x1d|\]d2|\]C1)01(\d{14})/.exec(barcode);
  if (!gs1) return { barcode };

  const product = { barcode: gs1[1] } as { barcode: string; lotNumber?: string; expiryDate?: string };
  let fields = barcode.slice(gs1[0].length);
  while (fields) {
    if (fields.startsWith('\x1d')) {
      fields = fields.slice(1);
      continue;
    }

    const expiry = /^17(\d{2})(\d{2})(\d{2})/.exec(fields);
    if (expiry) {
      const date = `20${expiry[1]}-${expiry[2]}-${expiry[3]}`;
      const parsed = new Date(date);
      if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date) {
        product.expiryDate = date;
      }
      fields = fields.slice(expiry[0].length);
      continue;
    }

    const variable = /^(10|21)([^\x1d]{1,20})(?=\x1d|$)/.exec(fields);
    if (!variable) break;
    if (variable[1] === '10') product.lotNumber = variable[2];
    fields = fields.slice(variable[0].length);
  }

  return product;
}

export function medicineBarcodeKey(barcode: string): string {
  const value = barcode.trim();
  return /^(?:\d{8}|\d{12,14})$/.test(value) ? value.padStart(14, '0') : value.toLowerCase();
}

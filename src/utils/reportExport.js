import * as XLSX from 'xlsx';

export function exportReportToExcel(filename, rows = [], sheetName = 'Report') {
  const safeRows = Array.isArray(rows) && rows.length > 0 ? rows : [{ Message: 'No records available' }];
  const worksheet = XLSX.utils.json_to_sheet(safeRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportReportToPDF(title, sections = []) {
  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) {
    window.print();
    return;
  }

  const bodyHtml = sections
    .map(
      (s) => `
      <div style="margin-bottom: 16px; padding: 12px; border: 1px solid #E2E8F0; border-radius: 8px;">
        <h3 style="margin: 0 0 6px 0; font-size: 13px; color: #14283F;">${String(s.heading || '')}</h3>
        <p style="margin: 0; font-size: 12px; color: #334155; white-space: pre-wrap;">${String(s.content || '—')}</p>
      </div>
    `
    )
    .join('');

  printWindow.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${String(title || 'STARK STEEL DOORS Report')}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #101828; }
          h1 { font-size: 18px; margin: 0 0 4px 0; color: #14283F; }
          .meta { font-size: 11px; color: #64748B; margin-bottom: 18px; }
        </style>
      </head>
      <body>
        <h1>STARK STEEL DOORS — ${String(title || 'Report')}</h1>
        <div class="meta">Generated on ${new Date().toLocaleString()}</div>
        ${bodyHtml}
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

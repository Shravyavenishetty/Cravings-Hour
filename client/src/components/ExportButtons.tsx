import { Button } from './ui';
import { downloadCsv, downloadExcel, printPdf, type ExportRow } from '../lib/export';

export function ExportButtons({
  filename,
  title,
  subtitle,
  headers,
  rows,
}: {
  filename: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: ExportRow[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => downloadCsv(`${filename}.csv`, headers, rows)}>
        CSV
      </Button>
      <Button
        variant="secondary"
        onClick={() => downloadExcel(`${filename}.xls`, title, headers, rows)}
      >
        Excel
      </Button>
      <Button variant="secondary" onClick={() => printPdf(title, subtitle, headers, rows)}>
        PDF
      </Button>
    </div>
  );
}

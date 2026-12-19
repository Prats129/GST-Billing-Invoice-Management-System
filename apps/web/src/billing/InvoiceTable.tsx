import type { InvoiceSummary } from '@gst/contracts';
import { Badge, Icon } from '../ui.js';

const documentLabels = {
  invoice: 'Invoice',
  credit_note: 'Credit note',
  debit_note: 'Debit note',
};
export function InvoiceTable({
  rows,
  onOpen,
}: {
  rows: InvoiceSummary[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Document</th>
            <th>Customer</th>
            <th>Issue date</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <strong>
                  {row.number ?? documentLabels[row.documentType] + ' draft'}
                </strong>
              </td>
              <td>{row.customerName}</td>
              <td>
                <time dateTime={row.issueDate}>{row.issueDate}</time>
              </td>
              <td>
                <Badge
                  tone={
                    row.status === 'draft'
                      ? 'amber'
                      : row.status === 'finalized'
                        ? 'green'
                        : 'neutral'
                  }
                >
                  {row.status === 'draft'
                    ? 'Draft'
                    : row.status === 'finalized'
                      ? 'Finalized'
                      : 'Cancelled'}
                </Badge>
              </td>
              <td>
                <button
                  className="button button-quiet"
                  onClick={() => onOpen(row.id)}
                >
                  Open document
                  <Icon name="chevron" size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

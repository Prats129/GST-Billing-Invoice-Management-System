import { useEffect, useState } from 'react';
import { Notification } from '@gst/ui/notifications';
import { invoicePageSchema } from '@gst/contracts';
import type {
  InvoiceSummary,
  OrganizationAccess,
  SessionInfo,
} from '@gst/contracts';
import { EmptyState, Icon } from './ui.js';
import { InvoiceTable } from './billing/InvoiceTable.js';
import { securityRequest } from './security-api.js';
import { canOpenView, viewInfo } from './workspace-navigation.js';
import type { View } from './workspace-navigation.js';
import { WorkspaceSetup } from './WorkspaceSetup.js';

export function WorkspaceHome({
  context,
  info,
  readOnly,
  navigate,
}: {
  context: OrganizationAccess;
  info: SessionInfo;
  readOnly: boolean;
  navigate: (view: View, id?: string) => void;
}) {
  const [records, setRecords] = useState<InvoiceSummary[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  const canRead = context.access.permissions.includes('invoices.read');
  useEffect(() => {
    let active = true;
    setRecords([]);
    setError('');
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void securityRequest(
      '/organizations/' + context.organization.id + '/invoices?offset=0',
      undefined,
    )
      .then((data) => {
        const page = invoicePageSchema.parse(data);
        if (active) setRecords(page.items.slice(0, 5));
      })
      .catch(() => {
        if (active) setError('Recent documents could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [context.organization.id, canRead, attempt]);
  const shortcuts = [
    { view: 'invoices', label: 'New invoice', permission: 'invoices.manage' },
    {
      view: 'customers',
      label: 'Add customer',
      permission: 'customers.manage',
    },
    { view: 'catalog', label: 'Add item', permission: 'catalog.manage' },
  ] as const;
  const actions = shortcuts.filter(
    ({ view, permission }) =>
      !readOnly &&
      canOpenView(view, context.access.permissions) &&
      context.access.permissions.includes(permission),
  );
  return (
    <div className="overview-workspace">
      <div className="overview-intro">
        <h2>Welcome back, {info.user.name.trim().split(/\s+/)[0]}</h2>
        {actions.length > 0 && (
          <nav className="quick-work" aria-label="Billing shortcuts">
            {actions.map(({ view, label }) => (
              <a
                className={
                  view === 'invoices' ? 'button button-primary' : 'button'
                }
                key={view}
                href={'#/' + view + '/new'}
                onClick={(event) => {
                  if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  navigate(view, 'new');
                }}
              >
                <Icon
                  name={view === 'invoices' ? 'plus' : viewInfo[view].icon}
                  size={17}
                />
                {label}
              </a>
            ))}
          </nav>
        )}
      </div>
      {canRead ? (
        <section className="surface recent-documents">
          <div className="section-heading">
            <div>
              <h2>Recent documents</h2>
              <p>Up to five documents, ordered by issue date.</p>
            </div>
            <a
              href="#/invoices"
              className="button button-secondary"
              onClick={(event) => {
                event.preventDefault();
                navigate('invoices');
              }}
            >
              View all invoices
              <Icon name="arrow" size={16} />
            </a>
          </div>
          {loading ? (
            <p className="directory-loading" role="status">
              Loading recent documents...
            </p>
          ) : error ? (
            <div className="recent-error">
              <Notification message={error} />
              <button
                className="button button-secondary"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          ) : records.length ? (
            <InvoiceTable
              rows={records}
              onOpen={(id) => navigate('invoices', id)}
            />
          ) : (
            <EmptyState icon="invoice" title="Ready for your first document">
              <span>Saved drafts and issued documents appear here.</span>
            </EmptyState>
          )}
        </section>
      ) : (
        <section className="surface">
          <EmptyState icon="home" title="Your workspace is ready">
            Use the navigation to open the records and settings available to
            your account.
          </EmptyState>
        </section>
      )}
      <WorkspaceSetup context={context} info={info} navigate={navigate} />
    </div>
  );
}

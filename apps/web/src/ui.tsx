import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Permission } from '@gst/contracts';

import { Icon } from '@gst/ui/brand';
import type { IconName } from '@gst/ui/brand';
export { Icon, Brand } from '@gst/ui/brand';
export type { IconName } from '@gst/ui/brand';
export function Avatar({
  name,
  small = false,
}: {
  name: string;
  small?: boolean;
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?';
  return (
    <span
      className={`avatar${small ? ' avatar-small' : ''}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'blue';
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function EmptyState({
  icon = 'users',
  title,
  children,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export const permissionText: Record<
  Permission,
  { label: string; description: string }
> = {
  'invoices.read': {
    label: 'View invoices',
    description: 'View invoice drafts, calculations and historical copies.',
  },
  'invoices.manage': {
    label: 'Manage invoice drafts',
    description: 'Create and edit invoice drafts.',
  },
  'invoices.finalize': {
    label: 'Finalize invoices',
    description: 'Issue immutable documents when compliance gates allow.',
  },
  'invoices.correct': {
    label: 'Create correction notes',
    description: 'Create and edit linked credit/debit note drafts.',
  },
  'invoices.cancel': {
    label: 'Cancel documents',
    description:
      'Discard drafts or cancel unreported documents when release gates allow.',
  },
  'price.override': {
    label: 'Override prices',
    description: 'Override catalog prices with a recorded reason.',
  },
  'tax.override': {
    label: 'Override tax treatment',
    description:
      'Override reviewed tax classifications with a reason and source.',
  },
  'place_of_supply.override': {
    label: 'Override place of supply',
    description: 'Override guided supply location with a recorded reason.',
  },
  'organization.read': {
    label: 'View organization',
    description: 'Open the organization workspace and view its details.',
  },
  'organization.manage': {
    label: 'Manage organization',
    description: 'Manage organization-level settings when available.',
  },
  'members.read': {
    label: 'View members',
    description: 'View the team directory and assigned access.',
  },
  'members.manage': {
    label: 'Manage members',
    description: 'Add members and manage permitted access and password resets.',
  },
  'roles.read': {
    label: 'View roles',
    description: 'View the roles and permissions in this organization.',
  },
  'roles.manage': {
    label: 'Manage roles',
    description: 'Create and edit roles within your granted authority.',
  },
  'audit.read': {
    label: 'View activity log',
    description: 'Read security and access changes for the organization.',
  },
  'customers.read': {
    label: 'View customers',
    description: 'View customer details and addresses.',
  },
  'customers.manage': {
    label: 'Manage customers',
    description: 'Create, edit, archive and restore customers.',
  },
  'catalog.read': {
    label: 'View catalog',
    description: 'View products, services, prices and classification history.',
  },
  'catalog.manage': {
    label: 'Manage catalog',
    description: 'Create, edit, archive and restore products and services.',
  },
  'catalog.tax.verify': {
    label: 'Review tax classifications',
    description: 'Record a review of saved HSN/SAC and GST classifications.',
  },
};
export const permissionGroups: { name: string; keys: Permission[] }[] = [
  {
    name: 'Billing',
    keys: [
      'invoices.read',
      'invoices.manage',
      'invoices.finalize',
      'invoices.correct',
      'invoices.cancel',
      'price.override',
      'tax.override',
      'place_of_supply.override',
    ],
  },
  {
    name: 'Customers & catalog',
    keys: [
      'customers.read',
      'customers.manage',
      'catalog.read',
      'catalog.manage',
      'catalog.tax.verify',
    ],
  },
  { name: 'Organization', keys: ['organization.read', 'organization.manage'] },
  { name: 'Team', keys: ['members.read', 'members.manage'] },
  {
    name: 'Roles & activity',
    keys: ['roles.read', 'roles.manage', 'audit.read'],
  },
];
export function PermissionList({ permissions }: { permissions: Permission[] }) {
  return permissions.length ? (
    <ul className="permission-list">
      {permissions.map((permission) => (
        <li key={permission}>
          <Icon name="check" size={16} />
          {permissionText[permission].label}
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">No active permissions.</p>
  );
}
let openDialogCount = 0;
let previousDocumentOverflow = '';
export function Dialog({
  title,
  description,
  children,
  onClose,
  busy = false,
  wide = false,
  className = '',
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    if (!node) return;
    node.showModal();
    if (openDialogCount++ === 0) {
      previousDocumentOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    node
      .querySelector<HTMLElement>(
        'input:not([type="checkbox"]):not([type="hidden"])',
      )
      ?.focus();
    return () => {
      node.close();
      if (--openDialogCount === 0)
        document.documentElement.style.overflow = previousDocumentOverflow;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? ' dialog-wide' : ''} ${className}`}
      aria-labelledby={id}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || busy) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      <header className="dialog-header">
        <div>
          <h2 id={id}>{title}</h2>
          {description && <p id={`${id}-description`}>{description}</p>}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
          disabled={busy}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
export function Pagination({
  offset,
  count,
  name,
  onChange,
}: {
  offset: number;
  count: number;
  name: string;
  onChange: (offset: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {count ? `${offset + 1}–${offset + count}` : '0'} shown · up to 50 per
        page
      </span>
      <div>
        <button
          className="button button-quiet"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - 50))}
          aria-label={`Previous ${name}`}
        >
          <Icon name="chevron" size={16} />
          Previous
        </button>
        <button
          className="button button-quiet"
          disabled={count < 50}
          onClick={() => onChange(offset + 50)}
          aria-label={`Next ${name}`}
        >
          Next
          <Icon name="chevron" size={16} />
        </button>
      </div>
    </div>
  );
}
export function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Three-level navigation map for the SCM module.
 * Level 1 = top-bar module item (always "Supply Chain" active)
 * Level 2 = horizontal tab (page group)
 * Level 3 = vertical sub-menu item within a group
 *
 * Keep this single config as the source of truth.
 * Routes must already exist — this file only describes navigation.
 */

export interface SubItem {
  key: string;    // matches react-router path
  label: string;
  proposed?: boolean;
}

export interface NavGroup {
  key: string;    // used as the tab key
  label: string;
  /** If undefined: group has no sub-items; the key IS the route */
  items?: SubItem[];
  proposed?: boolean;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    key: '/scm',
    label: 'Dashboard',
  },
  {
    key: 'orders',
    label: 'Import Orders',
    items: [
      { key: '/scm/orders',     label: 'All Orders' },
      { key: '/scm/orders/new', label: 'New Order' },
    ],
  },
  {
    key: 'bank-ins',
    label: 'Bank and Insurance',
    items: [
      { key: '/scm/queues/fx',        label: 'FX and Margin' },
      { key: '/scm/queues/insurance', label: 'Insurance' },
      { key: '/scm/queues/permits',   label: 'Permits and LCs' },
    ],
  },
  {
    key: 'shipments',
    label: 'Shipments',
    items: [
      { key: '/scm/queues/shipments',    label: 'Shipments' },
      { key: '/scm/queues/verification', label: 'Document Verification' },
    ],
  },
  {
    key: 'freight-customs',
    label: 'Freight and Customs',
    items: [
      { key: '/scm/queues/freight',  label: 'Freight and Deposits' },
      { key: '/scm/queues/customs',  label: 'Customs and Clearance' },
    ],
  },
  {
    key: '/scm/queues/closeout',
    label: 'Close-out',
  },
  {
    key: 'stock',
    label: 'Receiving and Stock',
    proposed: true,
    items: [
      { key: '/scm/receiving',           label: 'Receiving (GRN)',         proposed: true },
      { key: '/scm/stock',               label: 'Warehouse Stock',          proposed: true },
      { key: '/scm/stock/movements',     label: 'Stock Movements',          proposed: true },
      { key: '/scm/stock/availability',  label: 'E-commerce Availability',  proposed: true },
    ],
  },
  {
    key: 'master',
    label: 'Master Data',
    items: [
      { key: '/scm/master/suppliers',      label: 'Suppliers' },
      { key: '/scm/master/products',       label: 'Products' },
      { key: '/scm/master/banks',          label: 'Banks' },
      { key: '/scm/master/transitors',     label: 'Transitors' },
      { key: '/scm/master/warehouses',     label: 'Warehouses' },
      { key: '/scm/master/shipping-lines', label: 'Shipping Lines' },
    ],
  },
  {
    key: '/scm/reports',
    label: 'Reports',
  },
];

/** Resolve which tab group and sub-item are active given a pathname. */
export function resolveActive(pathname: string): { groupKey: string; subKey: string } {
  // Exact match on group key (single-page groups)
  for (const g of NAV_GROUPS) {
    if (!g.items && g.key === pathname) return { groupKey: g.key, subKey: g.key };
  }
  // Match on sub-item keys (most specific first by length)
  const allSubs = NAV_GROUPS.flatMap(g => (g.items ?? []).map(s => ({ ...s, groupKey: g.key })));
  const sorted = [...allSubs].sort((a, b) => b.key.length - a.key.length);
  for (const s of sorted) {
    if (pathname === s.key || pathname.startsWith(s.key + '/')) {
      return { groupKey: s.groupKey, subKey: s.key };
    }
  }
  return { groupKey: '/scm', subKey: '/scm' };
}

# SCM Module Map

All SCM code lives under `src/modules/scm/` so it can be lifted into the E-commerce project later. No E-commerce files are touched except route registration and a navigation entry. No UI code yet; this document defines the target.

## Route tree (proposed)

```
/scm                                  Overview/Dashboard
/scm/orders                           Import Orders list
/scm/orders/:id                       Import File hub (tabs below)
/scm/queues/fx                        Bank & FX queue
/scm/queues/insurance                 Insurance queue
/scm/queues/permits                   Permits & LC queue
/scm/queues/shipments                 Shipments queue
/scm/queues/verification              Document sets awaiting verification
/scm/queues/customs                   Customs & clearance queue
/scm/queues/closeout                  Close-out queue
/scm/receiving                        Receiving (GRN)          [Proposed]
/scm/stock                            Warehouse stock         [Proposed]
/scm/stock/movements                  Stock movements ledger  [Proposed]
/scm/master/suppliers | products | banks | transitors | warehouses | shipping-lines
/scm/reports                          Operational reports
```

Import File hub tabs: Summary & Timeline, Proforma Lines, Bank and FX, Insurance, Permit / LC, Shipments, Documents, Freight and Deposits, Customs, Close-out, Activity Log. Tabs render per order stage; irrelevant tabs show an Empty state rather than hiding, so the structure stays stable.

## Pages and content

| Page | Key content | Tag |
|---|---|---|
| Dashboard | KPI Statistic cards (import files by stage, FX allocations expiring soon, permits/LCs nearing expiry, pending management approvals, shipments in transit, document sets awaiting verification, open discrepancies, unshipped balances awaiting cancellation decision, container deposits outstanding, tax CPOs pending, expected deliveries, deposit refunds pending, incoming vs available stock, e-commerce sync health), role-based "My pending actions" list | [B §6] [Documented KPIs] + [Proposed] stock/sync |
| Import Orders | Table: search + filters (status, stage, supplier, bank, payment term); row actions open the Import File | [Documented] |
| Import File hub | Steps stage tracker + tabs above; all create/edit actions in Drawers; irreversible actions via Modal.confirm | [Documented] |
| Document Verification | Three-way comparison matrix (Section 9), revision records, management approval | [Documented] |
| Queue pages | Cross-order work lists with contextual actions by status and role, each row linking back to the Import File | [Documented] |
| Receiving / Stock / Movements / Adjustments | GRN from delivered shipments, stock figures (on hand / reserved / held / in transit / available), per-SKU "Available online" toggle + sync status | [Proposed] |
| Master data | Suppliers, Products (HS code, category, COC-required flag), Banks, Transitors, Warehouses, Shipping Lines | [Documented entities, screens Proposed] |
| Reports | Operational reports (stage aging, discrepancy log, refund tracking) | [Proposed] |

## Shared components

| Component | Purpose | Tag |
|---|---|---|
| StatusTag | Central status → color map (single source, no duplicates) | [Proposed] |
| MoneyText | USD/ETB with 2 decimals, currency label; FX rates 4 decimals | [Proposed] |
| FxCountdownTag | 15-day FX allocation countdown: active / expiring soon / expired | [Documented rule, component Proposed] |
| DocumentChecklist | Required documents per context (supplier doc set, permit attachments, 10-item transitor package) with Upload chips | [Documented content] |
| StageSteps | Order stage tracker (Steps) | [Proposed] |
| ActivityTimeline | Per-entity activity log (Timeline) | [Proposed] |
| GuardsAlert | Explains why a disabled action is disabled | [Proposed] |
| AbbreviationTooltip | Tooltips for CPO, COC, LPCO, CAD, LC, TT | [B §11] [Proposed] |

## Roles and visibility

The header "Viewing as" switcher is a demo control, not authentication; it changes visible actions and queues only. Roles: Import Manager, Operations Manager, Higher Management, Finance, Liaison Officer, Warehouse, (Transitor read-only, proposed).

| Action area | Import Mgr | Ops Mgr | Higher Mgmt | Finance | Liaison | Warehouse |
|---|---|---|---|---|---|---|
| Approve proforma | | ✓ | ✓ | | | |
| Choose bank / margin / settlement / removal / warehouse | ✓ | | | | | |
| FX, insurance, permit requests | ✓ (decision) | ✓ (execution) | | | | |
| Approve document verification | | | ✓ | | | |
| CPOs (deposit, tax) | | | | ✓ | | |
| Physical submission/collection steps | | | | | ✓ | |
| Sign delivery note / GRN | | | | | | ✓ |
| Close-out sign-off | | | | ✓ | | |

Role-action matrix is data-driven (permissions config), not hard-coded in components.

## Conventions

- Dates DD/MM/YYYY (as in source documents); USD/ETB 2 decimals; FX rates 4 decimals.
- `DEMO_TODAY = 2026-10-20` single constant drives all countdowns.
- No new dependencies. Ant Design 5 has no charts; check for an installed chart library at Phase 2, else use Statistic / Progress / Table.
- Services are async with 300-600 ms simulated latency; no network calls anywhere.

## Design alignment (added after Phase 3-D2)

### Navigation map (single source: `src/modules/scm/theme/nav.ts`)

| Tab | Sub-items (left menu) |
|---|---|
| Dashboard | — (single page) |
| Import Orders | All Orders, New Order |
| Bank and Insurance | FX and Margin, Insurance, Permits and LCs |
| Shipments | Shipments, Document Verification |
| Freight and Customs | Freight and Deposits, Customs and Clearance |
| Close-out | — (single page) |
| Receiving and Stock [Proposed] | Receiving (GRN), Warehouse Stock, Stock Movements, E-commerce Availability |
| Master Data | Suppliers, Products, Banks, Transitors, Warehouses, Shipping Lines |
| Reports | — (single page) |

### Three-level structure
1. **Top bar** (76 px, white, sticky): logo left; ERP module items centred (all disabled except Supply Chain, which shows a navy-blue rounded pill); demo tools popover + user icon + bell badge + avatar initials right.
2. **Horizontal tabs** (white, sticky below top bar): one tab per nav group; active tab bold navy blue with ink-bar underline; `[P]` badge for Proposed sections.
3. **Vertical sub-menu** (200 px wide inside the white outer container): active item bold navy, right-edge indicator bar; inactive items plain grey; collapses to a Select on screens < 768 px.

### Theme tokens (`src/modules/scm/theme/tokens.ts`)
| Token | Value |
|---|---|
| `colorPrimary` | `#0B3C9E` |
| Page background | `#EEF2F8` |
| Card background | `#FFFFFF` |
| Nav pill background | `#E6EDFC` |
| Nav pill text | `#0B3C9E` |
| Primary text | `#1A2340` |
| Secondary text | `#6B7A99` |
| Border | `#E4E8F0` |
| Font family | Inter, Segoe UI, system-ui (safe fallback) |
| Border radius (button) | 8 px |
| Border radius (card) | 16 px |
| Border radius (container) | 20 px |

### Status-tag style
Soft-tinted spans (not antd `<Tag>`) — background tint + matching text. All 50+ status values in one map in `StatusTag.tsx`.

### Page header pattern (`PageHeader` component)
Soft icon tile (48×48, 12 px radius, `#E6EDFC` tint) | bold title + grey description | 2–3 label/value stats right | action buttons top-right.

### Demo tools
Moved out of the top bar into a Popover (ToolOutlined button left of avatar): role switcher, demo date (+1d / +7d / Reset date), "Simulate sync failure", "Reset all demo data".

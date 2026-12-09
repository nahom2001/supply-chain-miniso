import React, { useState } from 'react';
import {
  App as AntApp,
  Badge,
  Button,
  Divider,
  Popover,
  Select,
  Space,
  Tabs,
  Tooltip,
  Typography,
} from 'antd';
import {
  BellOutlined,
  CalendarOutlined,
  ForwardOutlined,
  ReloadOutlined,
  RollbackOutlined,
  ToolOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Role } from '../domain/enums';
import { ALL_ROLES, ROLE_LABELS } from '../domain/permissions';
import { useRole } from '../hooks/useRole';
import { useScmDb } from '../hooks/useScmDb';
import { resetDemoData } from '../services';
import { FxAllocationState, DiscrepancyStatus } from '../domain/enums';
import { fxAllocationState, uncoveredLines } from '../domain/derived';
import { scmStore } from '../mock/store';
import { DEMO_TODAY } from '../domain/config';
import { formatDate } from '../utils/dates';
import { NAV_GROUPS, resolveActive } from '../theme/nav';
import {
  COLOR_BG_PAGE,
  COLOR_BORDER,
  COLOR_NAV_PILL_BG,
  COLOR_NAV_PILL_TEXT,
  COLOR_PRIMARY,
  COLOR_TEXT_PRIMARY,
  COLOR_TEXT_SECONDARY,
} from '../theme/tokens';

// ─── ERP modules in the top bar (all disabled except Supply Chain) ────────────
const ERP_MODULES = ['Dashboard', 'Procurement', 'Inventory', 'Fixed Asset', 'Sales', 'Human Resource', 'CRM', 'Operation'];

// ─── Demo tools popover ───────────────────────────────────────────────────────
const DemoTools: React.FC = () => {
  const db = useScmDb();
  const { role, setRole } = useRole();
  const { message } = AntApp.useApp();

  const demoToday = db.demoToday;
  const isDefaultDate = demoToday === DEMO_TODAY;
  const simulateFailureActive = db.simulateSyncFailure;

  const advanceDate = (days: number) => {
    scmStore.advanceDays(days);
    message.info(`Demo date → ${formatDate(scmStore.getToday())}`);
  };
  const resetDate = () => { scmStore.resetDate(); message.info(`Demo date reset to ${formatDate(DEMO_TODAY)}`); };
  const toggleSimFailure = () => {
    scmStore.toggleSimulateSyncFailure();
    message.info(simulateFailureActive ? 'Sync failure simulation OFF' : 'Next sync will fail (then auto-resets)');
  };
  const onReset = async () => {
    const res = await resetDemoData();
    if (res.ok) { message.success(res.message); window.location.reload(); }
  };

  return (
    <div style={{ width: 280 }}>
      <Typography.Text strong style={{ fontSize: 12, color: COLOR_TEXT_SECONDARY, display: 'block', marginBottom: 10 }}>
        DEMO CONTROLS
      </Typography.Text>

      {/* Role switcher */}
      <div style={{ marginBottom: 12 }}>
        <Typography.Text style={{ fontSize: 12, color: COLOR_TEXT_SECONDARY, display: 'block', marginBottom: 4 }}>Viewing as</Typography.Text>
        <Select
          size="small"
          style={{ width: '100%' }}
          value={role}
          onChange={r => setRole(r as Role)}
          options={ALL_ROLES.map(r => ({ value: r, label: ROLE_LABELS[r] }))}
        />
      </div>

      {/* Demo date */}
      <div style={{ marginBottom: 12 }}>
        <Typography.Text style={{ fontSize: 12, color: COLOR_TEXT_SECONDARY, display: 'block', marginBottom: 4 }}>
          <CalendarOutlined /> Demo date: <strong>{formatDate(demoToday)}</strong>
        </Typography.Text>
        <Space>
          <Tooltip title="+1 day — advances countdowns and unlocks the 'one day later' LC guard">
            <Button size="small" icon={<ForwardOutlined />} onClick={() => advanceDate(1)}>+1d</Button>
          </Tooltip>
          <Tooltip title="+7 days">
            <Button size="small" icon={<ForwardOutlined />} onClick={() => advanceDate(7)}>+7d</Button>
          </Tooltip>
          {!isDefaultDate && (
            <Tooltip title={`Reset to ${formatDate(DEMO_TODAY)}`}>
              <Button size="small" icon={<RollbackOutlined />} onClick={resetDate}>Reset date</Button>
            </Tooltip>
          )}
        </Space>
      </div>

      {/* Sync failure */}
      <div style={{ marginBottom: 12 }}>
        <Tooltip title={simulateFailureActive ? 'Click to cancel: next sync will succeed' : 'Next E-commerce sync will fail (applies once, then resets)'}>
          <Button
            size="small"
            block
            danger={simulateFailureActive}
            type={simulateFailureActive ? 'primary' : 'default'}
            onClick={toggleSimFailure}
          >
            {simulateFailureActive ? '⚠ Sync failure active — click to cancel' : 'Simulate sync failure (once)'}
          </Button>
        </Tooltip>
      </div>

      <Divider style={{ margin: '8px 0' }} />

      {/* PM Manual §4 Access Control: User Matrix mini-reference */}
      <div style={{ marginBottom: 8 }}>
        <Typography.Text style={{ fontSize: 11, color: COLOR_TEXT_SECONDARY, fontWeight: 600, display: 'block', marginBottom: 4 }}>
          USER MATRIX (PM Manual §4)
        </Typography.Text>
        <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#F5F7FC' }}>
              <th style={{ padding: '3px 6px', textAlign: 'left', color: COLOR_TEXT_SECONDARY }}>Role</th>
              <th style={{ padding: '3px 6px', textAlign: 'left', color: COLOR_TEXT_SECONDARY }}>Type</th>
              <th style={{ padding: '3px 6px', textAlign: 'left', color: COLOR_TEXT_SECONDARY }}>Access</th>
            </tr>
          </thead>
          <tbody>
            {[
              { role: 'Import Manager', type: 'Normal', access: 'Write, Edit' },
              { role: 'Operations Mgr', type: 'Normal', access: 'Write, Edit, Check' },
              { role: 'Higher Management', type: 'Super User', access: 'Full access' },
              { role: 'Finance', type: 'Normal', access: 'Write, Edit, Approve' },
              { role: 'Liaison Officer', type: 'Normal', access: 'Write' },
              { role: 'Warehouse', type: 'Normal', access: 'Write, Edit' },
            ].map(r => (
              <tr key={r.role} style={{ borderBottom: '1px solid #F0F2F5' }}>
                <td style={{ padding: '3px 6px' }}>{r.role}</td>
                <td style={{ padding: '3px 6px', color: r.type === 'Super User' ? COLOR_PRIMARY : COLOR_TEXT_SECONDARY }}>{r.type}</td>
                <td style={{ padding: '3px 6px', color: COLOR_TEXT_SECONDARY }}>{r.access}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Typography.Text style={{ fontSize: 10, color: COLOR_TEXT_SECONDARY, display: 'block', marginTop: 4 }}>
          Super User (Higher Management) = full access regardless of feature role (PM Manual §4).
          User status: Active = can access; Terminated = cannot log in.
        </Typography.Text>
      </div>

      <Divider style={{ margin: '8px 0' }} />

      {/* Reset data */}
      <Button size="small" icon={<ReloadOutlined />} danger block onClick={onReset}>
        Reset all demo data
      </Button>
    </div>
  );
};

// ─── Main layout ─────────────────────────────────────────────────────────────
const ScmLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const db = useScmDb();
  const { role } = useRole();
  const [demoOpen, setDemoOpen] = useState(false);

  const { groupKey, subKey } = resolveActive(location.pathname);

  // Alert badge count
  const alertCount = React.useMemo(() => {
    let n = 0;
    Object.values(db.orders).forEach(o => {
      const fx = o.fxAllocationId ? db.fxAllocations[o.fxAllocationId] : undefined;
      const s = fxAllocationState(fx, db.demoToday);
      if (s === FxAllocationState.ExpiringSoon || s === FxAllocationState.Expired) n++;
      if (o.permitId && uncoveredLines(db, o).length > 0) n++;
    });
    Object.values(db.shipments).forEach(sh => {
      n += sh.discrepancies.filter(d => d.status === DiscrepancyStatus.Open).length;
    });
    return n;
  }, [db]);

  // Active group
  const activeGroup = NAV_GROUPS.find(g => g.key === groupKey);
  const hasSubItems = !!activeGroup?.items;

  // Navigate when tab changes
  const onTabChange = (key: string) => {
    const group = NAV_GROUPS.find(g => g.key === key);
    if (!group) return;
    if (!group.items) {
      navigate(group.key);
    } else {
      // navigate to first sub-item
      navigate(group.items[0]!.key);
    }
  };

  // Navigate when sub-menu item clicked
  const onSubClick = (key: string) => navigate(key);

  // Role abbreviation for avatar
  const abbrev = ROLE_LABELS[role]?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() ?? 'OP';

  return (
    <div style={{ minHeight: '100vh', background: COLOR_BG_PAGE, fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif" }}>

      {/* ── Level 1: Top bar ── */}
      <div style={{
        height: 76,
        background: '#fff',
        borderBottom: `1px solid ${COLOR_BORDER}`,
        display: 'flex',
        alignItems: 'center',
        padding: '0 24px',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: '0 1px 4px rgba(11,60,158,0.06)',
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 160, marginRight: 24 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: COLOR_PRIMARY,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontSize: 14, fontWeight: 700, letterSpacing: 0.5,
          }}>K</div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: COLOR_TEXT_PRIMARY, lineHeight: 1.2 }}>K.Mikedem</div>
            <div style={{ fontSize: 10, color: COLOR_TEXT_SECONDARY }}>ERP</div>
          </div>
        </div>

        {/* Module nav — centred */}
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 4 }}>
          {ERP_MODULES.map(mod => (
            <Tooltip key={mod} title="Existing ERP module, not part of this prototype">
              <button style={{
                padding: '6px 14px',
                borderRadius: 999,
                border: 'none',
                background: 'transparent',
                fontSize: 13,
                fontWeight: 500,
                color: COLOR_TEXT_SECONDARY,
                cursor: 'default',
                opacity: 0.6,
              }}>{mod}</button>
            </Tooltip>
          ))}
          {/* Active: Supply Chain */}
          <div style={{
            padding: '6px 14px',
            borderRadius: 999,
            background: COLOR_NAV_PILL_BG,
            fontSize: 13,
            fontWeight: 600,
            color: COLOR_NAV_PILL_TEXT,
            cursor: 'default',
          }}>
            Supply Chain
          </div>
        </div>

        {/* Right controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 160, justifyContent: 'flex-end' }}>
          {/* Demo tools */}
          <Popover
            open={demoOpen}
            onOpenChange={setDemoOpen}
            trigger="click"
            placement="bottomRight"
            content={<DemoTools />}
            title={null}
          >
            <Tooltip title="Demo tools">
              <Button
                type="text"
                size="small"
                icon={<ToolOutlined />}
                style={{ color: COLOR_TEXT_SECONDARY, fontSize: 15 }}
              />
            </Tooltip>
          </Popover>

          <UserOutlined style={{ fontSize: 18, color: COLOR_TEXT_SECONDARY, cursor: 'pointer' }} />

          <Badge count={alertCount} size="small" offset={[-2, 2]}>
            <BellOutlined style={{ fontSize: 18, color: COLOR_TEXT_SECONDARY, cursor: 'pointer' }} />
          </Badge>

          {/* Avatar with role initials */}
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: COLOR_PRIMARY,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontSize: 13, fontWeight: 700,
            cursor: 'pointer',
          }}>
            {abbrev}
          </div>
        </div>
      </div>

      {/* ── Level 2: Horizontal tabs ── */}
      <div style={{
        background: '#fff',
        borderBottom: `1px solid ${COLOR_BORDER}`,
        padding: '0 24px',
        position: 'sticky',
        top: 76,
        zIndex: 99,
      }}>
        <Tabs
          activeKey={groupKey}
          onChange={onTabChange}
          size="middle"
          style={{ marginBottom: 0 }}
          tabBarGutter={8}
          items={NAV_GROUPS.map(g => ({
            key: g.key,
            label: (
              <span style={{ fontWeight: groupKey === g.key ? 600 : 400 }}>
                {g.label}
                {g.proposed && <span style={{ fontSize: 10, marginLeft: 4, color: '#3B82F6', fontWeight: 400 }}>[P]</span>}
              </span>
            ),
          }))}
        />
      </div>

      {/* ── Outer container ── */}
      <div style={{ padding: '20px 24px' }}>
        <div style={{
          background: '#fff',
          borderRadius: 20,
          border: `1px solid ${COLOR_BORDER}`,
          boxShadow: '0 2px 12px rgba(11,60,158,0.08)',
          display: 'flex',
          minHeight: 'calc(100vh - 76px - 48px - 40px)',
          overflow: 'hidden',
        }}>
          {/* ── Level 3: Vertical sub-menu (only when group has sub-items) ── */}
          {hasSubItems && (
            <>
              <nav style={{
                width: 200,
                flexShrink: 0,
                padding: '20px 0',
                borderRight: `1px solid ${COLOR_BORDER}`,
              }}>
                {/* Mobile: compact select */}
                <div className="scm-subnav-select" style={{ display: 'none', padding: '0 16px 12px' }}>
                  <Select
                    size="small"
                    style={{ width: '100%' }}
                    value={subKey}
                    onChange={onSubClick}
                    options={(activeGroup?.items ?? []).map(i => ({ value: i.key, label: i.label }))}
                  />
                </div>
                {/* Desktop list */}
                <ul className="scm-subnav-list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {(activeGroup?.items ?? []).map(item => {
                    const active = subKey === item.key;
                    return (
                      <li key={item.key}
                        onClick={() => onSubClick(item.key)}
                        style={{
                          padding: '9px 20px 9px 16px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderRight: active ? `3px solid ${COLOR_PRIMARY}` : '3px solid transparent',
                          fontWeight: active ? 600 : 400,
                          fontSize: 13,
                          color: active ? COLOR_PRIMARY : COLOR_TEXT_PRIMARY,
                          background: active ? COLOR_NAV_PILL_BG : 'transparent',
                          transition: 'all 0.15s',
                          userSelect: 'none',
                        }}
                        onMouseEnter={e => {
                          if (!active) (e.currentTarget as HTMLLIElement).style.background = '#F5F7FC';
                        }}
                        onMouseLeave={e => {
                          if (!active) (e.currentTarget as HTMLLIElement).style.background = 'transparent';
                        }}
                      >
                        <span>{item.label}</span>
                        {item.proposed && <span style={{ fontSize: 9, color: '#3B82F6', border: '1px solid #93C5FD', borderRadius: 4, padding: '0 3px' }}>P</span>}
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </>
          )}

          {/* ── Page content ── */}
          <main style={{ flex: 1, padding: 24, minWidth: 0, overflowX: 'auto' }}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
};

export default ScmLayout;

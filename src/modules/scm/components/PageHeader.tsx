import React from 'react';
import { Space, Typography } from 'antd';
import { C, COLOR_BORDER, COLOR_NAV_PILL_BG, COLOR_PRIMARY } from '../theme/tokens';

export interface PageStat {
  label: string;
  value: React.ReactNode;
}

export interface PageHeaderProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  stats?: PageStat[];
  actions?: React.ReactNode;
  /** Tag/badge shown next to the title (e.g. a StatusTag or [Proposed] tag) */
  badge?: React.ReactNode;
}

const PageHeader: React.FC<PageHeaderProps> = ({ icon, title, description, stats, actions, badge }) => (
  <div style={{
    background: C.card,
    borderRadius: 16,
    border: `1px solid ${COLOR_BORDER}`,
    padding: '14px 20px',
    marginBottom: 16,
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    boxShadow: '0 1px 4px rgba(11,60,158,0.05)',
    flexWrap: 'wrap',
  }}>
    {/* Icon tile */}
    <div style={{
      width: 44, height: 44,
      borderRadius: 10,
      background: COLOR_NAV_PILL_BG,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
      fontSize: 20,
      color: COLOR_PRIMARY,
    }}>
      {icon}
    </div>

    {/* Title + description */}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Typography.Text strong style={{ fontSize: 15, color: C.textMain }}>
          {title}
        </Typography.Text>
        {badge}
      </div>
      {description && (
        <Typography.Text style={{ fontSize: 12, color: C.textSub }}>
          {description}
        </Typography.Text>
      )}
    </div>

    {/* Stats */}
    {stats && stats.length > 0 && (
      <div style={{ display: 'flex', gap: 24, flexShrink: 0 }}>
        {stats.map((s, i) => (
          <div key={i} style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: C.textSub, whiteSpace: 'nowrap' }}>{s.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: C.textMain, lineHeight: 1.2 }}>{s.value}</div>
          </div>
        ))}
      </div>
    )}

    {/* Actions */}
    {actions && (
      <div style={{ flexShrink: 0 }}>
        <Space>{actions}</Space>
      </div>
    )}
  </div>
);

export default PageHeader;

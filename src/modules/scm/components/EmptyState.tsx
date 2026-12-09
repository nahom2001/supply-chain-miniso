import React from 'react';
import { Button, Empty } from 'antd';
import { C } from '../theme/tokens';

interface EmptyStateProps {
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Shared empty state: antd Empty illustration, grey helper text, one primary action.
 * Use in every table and list when there is no data.
 */
const EmptyState: React.FC<EmptyStateProps> = ({ description = 'No records yet.', actionLabel, onAction }) => (
  <Empty
    image={Empty.PRESENTED_IMAGE_SIMPLE}
    description={
      <span style={{ color: C.muted, fontSize: 13 }}>{description}</span>
    }
    style={{ padding: '32px 0' }}
  >
    {actionLabel && onAction && (
      <Button type="primary" onClick={onAction}>{actionLabel}</Button>
    )}
  </Empty>
);

export default EmptyState;

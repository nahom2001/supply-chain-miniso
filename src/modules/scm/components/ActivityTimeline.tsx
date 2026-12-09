import React from 'react';
import { Timeline, Typography } from 'antd';
import { formatDateTime } from '../utils/dates';
import type { ActivityEntry } from '../domain/types';

interface ActivityTimelineProps {
  entries: ActivityEntry[];
}

const ActivityTimeline: React.FC<ActivityTimelineProps> = ({ entries }) => {
  if (entries.length === 0) return <Typography.Text type="secondary">No activity recorded yet.</Typography.Text>;

  return (
    <Timeline
      mode="left"
      items={entries.map((e) => ({
        key: e.id,
        label: formatDateTime(e.timestamp),
        color: 'blue',
        children: (
          <div>
            <Typography.Text strong>{e.action}</Typography.Text>
            <br />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {e.actorRole}
              {e.from && e.to ? ` · ${e.from} → ${e.to}` : ''}
            </Typography.Text>
            {e.detail && (
              <>
                <br />
                <Typography.Text style={{ fontSize: 12 }}>{e.detail}</Typography.Text>
              </>
            )}
          </div>
        ),
      }))}
    />
  );
};

export default ActivityTimeline;

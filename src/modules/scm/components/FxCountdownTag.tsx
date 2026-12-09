import React from 'react';
import { Tag, Tooltip } from 'antd';
import { SCM_CONFIG } from '../domain/config';
import { FxAllocationState } from '../domain/enums';
import { daysBetween } from '../domain/derived';
import { formatDate } from '../utils/dates';
import { useScmDb } from '../hooks/useScmDb';

interface FxCountdownTagProps {
  approvalDate?: string;
}

const FxCountdownTag: React.FC<FxCountdownTagProps> = ({ approvalDate }) => {
  const today = useScmDb().demoToday;

  if (!approvalDate) return <Tag>no allocation yet</Tag>;
  const validUntil = new Date(approvalDate);
  validUntil.setDate(validUntil.getDate() + SCM_CONFIG.FX_ALLOCATION_DAYS);
  const untilIso = validUntil.toISOString().slice(0, 10);
  const left = daysBetween(today, untilIso);

  const state =
    left < 0 ? FxAllocationState.Expired : left <= SCM_CONFIG.FX_WARNING_DAYS ? FxAllocationState.ExpiringSoon : FxAllocationState.Active;

  const tooltip = `Allocation confirmed ${formatDate(approvalDate)}; valid until ${formatDate(untilIso)} (15 days, WF 2.3). ESW registration must happen inside this window.`;

  if (state === FxAllocationState.Expired)
    return <Tooltip title={tooltip}><Tag color="error">FX Expired</Tag></Tooltip>;
  if (state === FxAllocationState.ExpiringSoon)
    return <Tooltip title={tooltip}><Tag color="warning">FX expires in {left} day{Math.abs(left) === 1 ? '' : 's'}</Tag></Tooltip>;
  return <Tooltip title={tooltip}><Tag color="success">FX {left} days left</Tag></Tooltip>;
};

export default FxCountdownTag;

import React from 'react';
import { Steps } from 'antd';
import { OrderStage } from '../domain/enums';

/** Simplified stage groups shown in the Steps header of the Import File hub. */
const STEP_GROUPS: { title: string; stages: OrderStage[] }[] = [
  {
    title: 'Order setup',
    stages: [OrderStage.Draft, OrderStage.PendingMgmtApproval, OrderStage.Approved],
  },
  {
    title: 'Bank & FX',
    stages: [
      OrderStage.FxRequested,
      OrderStage.MarginRequested,
      OrderStage.FxApproved,
      OrderStage.FxRegisteredEsw,
    ],
  },
  {
    title: 'Insurance',
    stages: [OrderStage.InsuranceRequested, OrderStage.InsuranceApproved],
  },
  {
    title: 'Permit / LC / TT',
    stages: [
      OrderStage.PermitRequested,
      OrderStage.PermitApproved,
      OrderStage.CadPermitSent,
      OrderStage.LcDraftWithBeneficiary,
      OrderStage.LcCorrections,
      OrderStage.FinalLcIssued,
      OrderStage.LcSent,
      OrderStage.TtApproved,
      OrderStage.BankTtRequested,
      OrderStage.TtPaymentConfirmed,
    ],
  },
  {
    title: 'Shipments',
    stages: [OrderStage.AwaitingShipment, OrderStage.PartiallyShipped, OrderStage.FullyShipped],
  },
  {
    title: 'Closed',
    stages: [OrderStage.BalanceCancellationRequested, OrderStage.Closed],
  },
];

function groupStatus(stage: OrderStage, groupIndex: number, currentGroupIndex: number): 'finish' | 'process' | 'wait' | 'error' {
  if (stage === OrderStage.Cancelled) return groupIndex === currentGroupIndex ? 'error' : 'wait';
  if (groupIndex < currentGroupIndex) return 'finish';
  if (groupIndex === currentGroupIndex) return 'process';
  return 'wait';
}

interface StageStepsProps {
  stage: OrderStage;
}

const StageSteps: React.FC<StageStepsProps> = ({ stage }) => {
  const currentGroupIndex = STEP_GROUPS.findIndex((g) => g.stages.includes(stage));
  const idx = currentGroupIndex >= 0 ? currentGroupIndex : 0;

  const items = STEP_GROUPS.map((g, i) => ({
    title: g.title,
    description: g.stages.includes(stage) ? stage : undefined,
    status: groupStatus(stage, i, idx),
  }));

  return <Steps current={idx} size="small" items={items} style={{ marginBottom: 24 }} />;
};

export default StageSteps;

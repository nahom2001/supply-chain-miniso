import React, { useEffect, useState } from 'react';
import { Alert, App as AntApp, Badge, Button, Descriptions, Popconfirm, Skeleton, Space, Tabs, Tooltip, Typography } from 'antd';
import { useParams } from 'react-router-dom';
import { getOrder, getOrderActions, listActivity, performOrderTransition, type AvailableAction } from '../services';
import type { ActivityEntry, ImportOrder } from '../domain/types';
import StageSteps from '../components/StageSteps';
import StatusTag from '../components/StatusTag';
import ActivityTimeline from '../components/ActivityTimeline';
import MoneyText from '../components/MoneyText';
import FxCountdownTag from '../components/FxCountdownTag';
import { useRole } from '../hooks/useRole';
import { useScmDb } from '../hooks/useScmDb';
import { formatDate } from '../utils/dates';
import { proformaTotalUSD, uncoveredLines, unshippedBalanceUSD } from '../domain/derived';
import { PaymentTerm } from '../domain/enums';
import { money } from '../utils/format';
import BankFxTab from './tabs/BankFxTab';
import InsuranceTab from './tabs/InsuranceTab';
import PermitLcTab from './tabs/PermitLcTab';
import ShipmentsTab from './tabs/ShipmentsTab';
import FreightDepositsTab from './tabs/FreightDepositsTab';
import CustomsTab from './tabs/CustomsTab';
import CloseOutTab from './tabs/CloseOutTab';

const ImportFilePage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const [order, setOrder] = useState<ImportOrder | null>(null);
  const [actions, setActions] = useState<AvailableAction[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const { role, roleLabel } = useRole();
  const db = useScmDb();
  const { message } = AntApp.useApp();

  const refresh = () => {
    if (!orderId) return;
    void getOrder(orderId).then((o) => { if (o) setOrder(o); });
    void getOrderActions(orderId, role).then(setActions);
    void listActivity('order', orderId).then(setActivity);
  };

  useEffect(refresh, [orderId, role, db]);

  if (!order) return <Skeleton active paragraph={{ rows: 12 }} />;

  const totalUSD = proformaTotalUSD(order);
  const unshipped = unshippedBalanceUSD(db, order);
  const fx = order.fxAllocationId ? db.fxAllocations[order.fxAllocationId] : undefined;
  const permit = order.permitId ? db.bankPermits[order.permitId] : undefined;
  const supplier = db.suppliers[order.supplierId];
  const bank = db.banks[order.bankId];
  const coveredUncovered = uncoveredLines(db, order);

  const doTransition = async (action: AvailableAction) => {
    const res = await performOrderTransition(orderId!, action.transition.to, role, roleLabel);
    if (res.ok) { message.success(res.message); refresh(); }
    else message.error(res.message);
  };

  const proformaTab = (
    <div>
      <Descriptions bordered size="small" column={3} style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Proforma no.">{order.proforma.proformaNo}</Descriptions.Item>
        <Descriptions.Item label="Date">{formatDate(order.proforma.proformaDate)}</Descriptions.Item>
        <Descriptions.Item label="Incoterm">{order.proforma.incoterm}</Descriptions.Item>
        <Descriptions.Item label="Transport">{order.proforma.transportMode}</Descriptions.Item>
        <Descriptions.Item label="Origin">{order.proforma.originCountry}</Descriptions.Item>
        <Descriptions.Item label="Loading">{order.proforma.loadingPlace}</Descriptions.Item>
        <Descriptions.Item label="Discharge">{order.proforma.dischargePlace}</Descriptions.Item>
        <Descriptions.Item label="Latest shipment date">{formatDate(order.proforma.latestShipmentDate)}</Descriptions.Item>
        <Descriptions.Item label="Total"><MoneyText value={totalUSD} strong /></Descriptions.Item>
      </Descriptions>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
            <th style={{ padding: '6px 8px', textAlign: 'left' }}>No.</th>
            <th style={{ padding: '6px 8px', textAlign: 'left' }}>HS code</th>
            <th style={{ padding: '6px 8px', textAlign: 'left' }}>Description</th>
            <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qty</th>
            <th style={{ padding: '6px 8px', textAlign: 'right' }}>Unit USD</th>
            <th style={{ padding: '6px 8px', textAlign: 'right' }}>Amount USD</th>
            <th style={{ padding: '6px 8px', textAlign: 'center' }}>COC req.</th>
            <th style={{ padding: '6px 8px', textAlign: 'center' }}>Permit coverage</th>
          </tr>
        </thead>
        <tbody>
          {order.proforma.lines.map((l) => {
            const p = db.products[l.productId];
            const coveredByPermit = permit?.coveredLineIds.includes(l.id) ?? false;
            return (
              <tr key={l.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                <td style={{ padding: '6px 8px' }}>{l.lineNo}</td>
                <td style={{ padding: '6px 8px', fontFamily: 'monospace' }}>{l.hsCode}</td>
                <td style={{ padding: '6px 8px' }}>{l.description}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.qty}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(l.unitPriceUSD)}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(l.qty * l.unitPriceUSD)}</td>
                <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                  {p?.cocRequired ? <Badge status="warning" text="COC" /> : '—'}
                </td>
                <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                  {coveredByPermit ? (
                    <Badge status="success" text="Covered" />
                  ) : (
                    <Badge status="default" text="Not covered" />
                  )}
                </td>
              </tr>
            );
          })}
          <tr style={{ fontWeight: 600, borderTop: '2px solid #f0f0f0' }}>
            <td colSpan={5} style={{ padding: '6px 8px', textAlign: 'right' }}>Total</td>
            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(totalUSD)}</td>
            <td colSpan={2} />
          </tr>
        </tbody>
      </table>
      {coveredUncovered.length > 0 && (
        <Alert
          style={{ marginTop: 12 }}
          type="info"
          showIcon
          message={`${coveredUncovered.length} line(s) not covered by any permit`}
          description="Permit coverage is line-scoped. These lines will need their own permits before shipment."
        />
      )}
    </div>
  );

  const summaryTab = (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Descriptions bordered size="small" column={3}>
        <Descriptions.Item label="Supplier">{supplier?.name}</Descriptions.Item>
        <Descriptions.Item label="Bank">{bank?.name} — {bank?.branch}</Descriptions.Item>
        <Descriptions.Item label="Payment">{order.paymentTerm}</Descriptions.Item>
        <Descriptions.Item label="Mgmt approval">
          {order.managementApproval ? `${order.managementApproval.approvedBy} on ${formatDate(order.managementApproval.date)}` : 'Pending'}
        </Descriptions.Item>
        <Descriptions.Item label="Total">{money(totalUSD)}</Descriptions.Item>
        <Descriptions.Item label="Unshipped balance"><MoneyText value={unshipped} strong={unshipped > 0} /></Descriptions.Item>
      </Descriptions>
      {fx?.approval && (
        <Descriptions bordered size="small" title="FX Allocation" column={3}>
          <Descriptions.Item label="Approval ref">{fx.approval.ref}</Descriptions.Item>
          <Descriptions.Item label="Approval date">{formatDate(fx.approval.date)}</Descriptions.Item>
          <Descriptions.Item label="15-day window"><FxCountdownTag approvalDate={fx.approval.date} /></Descriptions.Item>
          <Descriptions.Item label="ESW registration">
            {fx.eswRegistration ? `${fx.eswRegistration.ref} on ${formatDate(fx.eswRegistration.date)}` : 'Pending'}
          </Descriptions.Item>
        </Descriptions>
      )}
      {permit && (
        <Descriptions bordered size="small" title="Bank Permit" column={3}>
          <Descriptions.Item label="Permit no.">{permit.permitNo}</Descriptions.Item>
          <Descriptions.Item label="Authorized">{formatDate(permit.authorizedDate)}</Descriptions.Item>
          <Descriptions.Item label="Valid until">{formatDate(permit.validUntil)}</Descriptions.Item>
          <Descriptions.Item label="Amount (USD)">{money(permit.amounts.fcyUSD)}</Descriptions.Item>
          <Descriptions.Item label="Amount (ETB header)">{money(permit.amounts.etbEquivalentHeader, 'ETB' as 'USD')}</Descriptions.Item>
          <Descriptions.Item label="Amount (ETB line)">{money(permit.amounts.etbLineTotal, 'ETB' as 'USD')}</Descriptions.Item>
        </Descriptions>
      )}
    </Space>
  );

  return (
    <div>
      <Space align="baseline" style={{ marginBottom: 8 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Import File — {order.reference}
        </Typography.Title>
        <StatusTag status={order.stage} />
        {order.paymentTerm === PaymentTerm.TT && (
          <Tooltip title="Advance payment: company cap USD 50,000">
            <Badge color="purple" text={PaymentTerm.TT} />
          </Tooltip>
        )}
      </Space>
      <StageSteps stage={order.stage} />

      {/* Available actions */}
      <Space wrap style={{ marginBottom: 16 }}>
        {actions.map((a) => {
          const disabled = !a.guardOk || !a.roleAllowed;
          const reason = !a.roleAllowed
            ? `Your role (${roleLabel}) cannot perform this action.`
            : (a.guardReason ?? '');
          if (disabled) {
            return (
              <Tooltip key={a.transition.to} title={reason}>
                <Button disabled>{a.transition.label}</Button>
              </Tooltip>
            );
          }
          if (a.transition.destructive) {
            return (
              <Popconfirm key={a.transition.to} title={`${a.transition.label} — this cannot be undone.`} onConfirm={() => doTransition(a)}>
                <Button danger>{a.transition.label}</Button>
              </Popconfirm>
            );
          }
          return (
            <Button key={a.transition.to} type="primary" onClick={() => doTransition(a)}>
              {a.transition.label}
            </Button>
          );
        })}
      </Space>

      <Tabs
        items={[
          { key: 'summary', label: 'Summary', children: summaryTab },
          { key: 'proforma', label: 'Proforma lines', children: proformaTab },
          { key: 'activity', label: 'Activity log', children: <ActivityTimeline entries={activity} /> },
          { key: 'shipments', label: `Shipments (${order.shipmentIds.length})`, children: <ShipmentsTab order={order} onRefresh={refresh} /> },
          { key: 'documents', label: 'Documents', children: <div><Typography.Text type="secondary">Document verification — open from the Shipments tab.</Typography.Text></div> },
          { key: 'fxbank', label: 'Bank & FX', children: <BankFxTab order={order} onRefresh={refresh} /> },
          { key: 'insurance', label: 'Insurance', children: <InsuranceTab order={order} onRefresh={refresh} /> },
          { key: 'permit', label: 'Permit / LC', children: <PermitLcTab order={order} onRefresh={refresh} /> },
          { key: 'freight', label: 'Freight & Deposits', children: <FreightDepositsTab order={order} onRefresh={refresh} /> },
          { key: 'customs', label: 'Customs', children: <CustomsTab order={order} onRefresh={refresh} /> },
          { key: 'closeout', label: 'Close-out', children: <CloseOutTab order={order} onRefresh={refresh} /> },
        ]}
      />
    </div>
  );
};

export default ImportFilePage;

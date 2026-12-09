import React from 'react';
import { List, Tag, Tooltip } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, PaperClipOutlined } from '@ant-design/icons';
import { DocumentState, DocumentType } from '../domain/enums';
import type { DocumentRecord } from '../domain/types';
import { C } from '../theme/tokens';

export const DOC_LABELS: Record<DocumentType, string> = {
  [DocumentType.CommercialInvoice]: 'Commercial Invoice',
  [DocumentType.PackingList]: 'Packing List',
  [DocumentType.CertificateOfOrigin]: 'Certificate of Origin',
  [DocumentType.BillOfLading]: 'Bill of Lading (sea)',
  [DocumentType.AirWaybill]: 'Air Waybill (air)',
  [DocumentType.TruckWaybill]: 'Truck Waybill (road)',
  [DocumentType.COC]: 'Certificate of Conformity',
  [DocumentType.Permit]: 'Bank Import Permit',
  [DocumentType.Insurance]: 'Insurance policy / papers',
  [DocumentType.FreightInvoice]: 'Freight invoice',
  [DocumentType.SettlementAdvice]: 'Freight settlement advice',
  [DocumentType.DepositCpo]: 'Container deposit CPO',
  [DocumentType.TaxCpo]: 'Tax CPO',
  [DocumentType.ReleaseAgreement]: 'Release agreement',
  [DocumentType.DeliveryNote]: 'Delivery note',
  [DocumentType.PartialShipmentLetter]: 'Partial shipment letter',
  [DocumentType.MarginLetter]: 'Margin request letter',
  [DocumentType.FxRequestForm]: 'FX request form',
};

const stateTag = (state: DocumentState): { color: string; text: string } => {
  switch (state) {
    case DocumentState.Final:    return { color: 'success', text: 'Final' };
    case DocumentState.Verified: return { color: 'green',   text: 'Verified' };
    case DocumentState.Draft:    return { color: 'warning', text: 'Draft' };
    default:                     return { color: 'default', text: 'Not attached' };
  }
};

interface DocumentChecklistProps {
  docs: DocumentRecord[];
  required: DocumentType[];
  showMissing?: boolean;
}

const DocumentChecklist: React.FC<DocumentChecklistProps> = ({ docs, required, showMissing = true }) => {
  const present = new Map(docs.map((d) => [d.type, d]));
  return (
    <List size="small" bordered dataSource={required} renderItem={(t) => {
      const doc = present.get(t);
      if (doc) {
        const tag = stateTag(doc.state);
        return (
          <List.Item key={t} actions={[<Tag key="s" color={tag.color}>{tag.text}</Tag>]}>
            <List.Item.Meta
              avatar={<CheckCircleOutlined style={{ color: C.success }} />}
              title={DOC_LABELS[t]}
              description={
                <Tooltip title={`Simulated file: ${doc.fileChip.name} (${doc.fileChip.sizeKb} KB)`}>
                  <a><PaperClipOutlined /> {doc.refNo}</a>
                </Tooltip>
              }
            />
          </List.Item>
        );
      }
      return (
        <List.Item key={t} actions={[<Tag key="s" color="default">Not attached</Tag>]}>
          <List.Item.Meta
            avatar={<CloseCircleOutlined style={{ color: C.muted }} />}
            title={DOC_LABELS[t]}
            description={showMissing ? 'Required for this step' : undefined}
          />
        </List.Item>
      );
    }} />
  );
};

export default DocumentChecklist;

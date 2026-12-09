import React, { useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Table,
  Tooltip,
} from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { SCM_CONFIG } from '../domain/config';
import { PaymentTerm, TransportMode } from '../domain/enums';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { createOrder } from '../services';
import MoneyText from '../components/MoneyText';
import { Abbr } from '../components/AbbreviationTooltip';
import type { ProformaLine } from '../domain/types';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

interface LineRow {
  key: string;
  productId: string;
  hsCode: string;
  description: string;
  qty: number;
  unitPriceUSD: number;
}

const CreateOrderPage: React.FC = () => {
  const [form] = Form.useForm();
  const [lines, setLines] = useState<LineRow[]>([]);
  const [saving, setSaving] = useState(false);
  const db = useScmDb();
  const { roleLabel } = useRole();
  const navigate = useNavigate();
  const { message } = AntApp.useApp();

  const paymentTerm: PaymentTerm = Form.useWatch('paymentTerm', form);
  const totalUSD = lines.reduce((s, l) => s + l.qty * l.unitPriceUSD, 0);
  const ttWarning = paymentTerm === PaymentTerm.TT && totalUSD > SCM_CONFIG.TT_CAP_USD;

  const addLine = () => {
    setLines((prev) => [...prev, { key: Date.now().toString(), productId: '', hsCode: '', description: '', qty: 1, unitPriceUSD: 0 }]);
  };

  const updateLine = (key: string, field: keyof LineRow, value: string | number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const pickProduct = (key: string, productId: string) => {
    const p = db.products[productId];
    if (p) updateLine(key, 'productId', productId);
    if (p) updateLine(key, 'hsCode', p.hsCode);
    if (p) updateLine(key, 'description', p.description);
  };

  const handleSubmit = async () => {
    if (lines.length === 0) { message.warning('Add at least one proforma line.'); return; }
    if (ttWarning) { message.error(`TT total USD ${totalUSD.toLocaleString()} exceeds the USD ${SCM_CONFIG.TT_CAP_USD.toLocaleString()} cap.`); return; }
    const vals = await form.validateFields();
    setSaving(true);
    const lineInput: Omit<ProformaLine, 'id'>[] = lines.map((l, i) => ({
      lineNo: i + 1,
      productId: l.productId,
      hsCode: l.hsCode,
      description: l.description,
      qty: l.qty,
      unitPriceUSD: l.unitPriceUSD,
    }));
    const res = await createOrder({
      supplierId: vals.supplierId as string,
      bankId: vals.bankId as string,
      paymentTerm: vals.paymentTerm as PaymentTerm,
      proforma: {
        proformaNo: vals.proformaNo as string,
        proformaDate: vals.proformaDate as string,
        validUntil: vals.validUntil as string | undefined,
        incoterm: vals.incoterm as string,
        transportMode: vals.transportMode as TransportMode,
        originCountry: vals.originCountry as string,
        loadingPlace: vals.loadingPlace as string,
        dischargePlace: vals.dischargePlace as string,
        latestShipmentDate: vals.latestShipmentDate as string | undefined,
        lines: lineInput,
      },
    }, roleLabel);
    setSaving(false);
    if (res.ok && res.id) { message.success(res.message); navigate(`/scm/orders/${res.id}`); }
    else message.error(res.message);
  };

  return (
    <div>
      <PageHeader
        icon={<PlusOutlined />}
        title="New Import Order"
        description="Create a proforma and submit for management approval."
        actions={
          <>
            <Button onClick={() => navigate('/scm/orders')}>Cancel</Button>
            <Button type="primary" onClick={handleSubmit} loading={saving} disabled={ttWarning}>
              Create order (Draft)
            </Button>
          </>
        }
      />
      <Form form={form} layout="vertical" initialValues={{ paymentTerm: PaymentTerm.CAD, transportMode: TransportMode.Road }}>
        <Row gutter={16}>
          <Col span={12}>
            <Card size="small" title="Proforma header" style={{ marginBottom: 16 }}>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="proformaNo" label="Proforma No." rules={[{ required: true }]}>
                    <Input placeholder="e.g. NLKM 280826" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  {/* PM Manual: Date Selector — Today Default */}
                  <Form.Item name="proformaDate" label="Proforma date" rules={[{ required: true }]}
                    initialValue={db.demoToday}>
                    <Input type="date" defaultValue={db.demoToday} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="validUntil" label="Valid until">
                    <Input type="date" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="latestShipmentDate" label="Latest shipment date">
                    <Input type="date" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="incoterm" label="Incoterm" rules={[{ required: true }]}>
                    <Select options={['FCA','FOB','CIF','CIP','CFR'].map((v)=>({value:v,label:v}))} placeholder="Select…" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="transportMode" label="Transport mode" rules={[{ required: true }]}>
                    <Select options={Object.values(TransportMode).map((v)=>({value:v,label:v}))} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="originCountry" label="Country of origin" rules={[{ required: true }]}>
                    <Input placeholder="e.g. China" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="loadingPlace" label="Place of loading" rules={[{ required: true }]}>
                    <Input placeholder="e.g. Djibouti" />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item name="dischargePlace" label="Place of discharge" rules={[{ required: true }]}>
                    <Input placeholder="e.g. Modjo / Comet Dry Port" />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          </Col>
          <Col span={12}>
            <Card size="small" title="Order parameters" style={{ marginBottom: 16 }}>
              {/* PM Manual: Prepared By = currently logged-in user */}
              <Form.Item label="Prepared by">
                <Input value={roleLabel} disabled style={{ background: '#F5F7FC' }}
                  prefix={<span style={{ fontSize: 11, color: C.textSub }}>Role:</span>} />
              </Form.Item>
              <Form.Item name="supplierId" label="Supplier" rules={[{ required: true }]}>
                <Select
                  options={Object.values(db.suppliers).map((s) => ({ value: s.id, label: s.name }))}
                  placeholder="Select supplier"
                />
              </Form.Item>
              <Form.Item name="bankId" label="Bank (Import Manager's choice)" rules={[{ required: true }]}>
                <Select
                  options={Object.values(db.banks).map((b) => ({ value: b.id, label: `${b.name} — ${b.branch}` }))}
                  placeholder="Select bank"
                />
              </Form.Item>
              <Form.Item
                name="paymentTerm"
                label={<><Abbr k="CAD">CAD</Abbr> / <Abbr k="LC">LC</Abbr> / <Abbr k="TT">TT</Abbr> — payment term</>}
                rules={[{ required: true }]}
              >
                <Select options={Object.values(PaymentTerm).map((t) => ({ value: t, label: t }))} />
              </Form.Item>
              {ttWarning && (
                <Alert
                  type="error"
                  showIcon
                  message={<>TT total USD {totalUSD.toLocaleString()} exceeds the <Abbr k="TT" /> cap of USD {SCM_CONFIG.TT_CAP_USD.toLocaleString()}.</>}
                />
              )}
            </Card>
          </Col>
        </Row>

        <Card
          size="small"
          title="Proforma lines"
          extra={<Button size="small" icon={<PlusOutlined />} onClick={addLine}>Add line</Button>}
          style={{ marginBottom: 16 }}
        >
          <Table
            size="small"
            pagination={false}
            dataSource={lines}
            rowKey="key"
            scroll={{ x: 900 }}
            columns={[
              {
                title: 'Product', dataIndex: 'productId', width: 220,
                render: (v: string, r) => (
                  <Select
                    size="small"
                    value={v || undefined}
                    style={{ width: 200 }}
                    placeholder="Select product…"
                    options={Object.values(db.products).map((p) => ({ value: p.id, label: p.description }))}
                    onChange={(pid) => pickProduct(r.key, pid)}
                    showSearch
                    filterOption={(q, o) => !!o?.label?.toLowerCase().includes(q.toLowerCase())}
                  />
                ),
              },
              { title: 'HS code', dataIndex: 'hsCode', width: 110, render: (v: string, r) => <Input size="small" value={v} onChange={(e) => updateLine(r.key, 'hsCode', e.target.value)} /> },
              { title: 'Description', dataIndex: 'description', render: (v: string, r) => <Input size="small" value={v} onChange={(e) => updateLine(r.key, 'description', e.target.value)} /> },
              { title: 'Qty', dataIndex: 'qty', width: 90, render: (v: number, r) => <InputNumber size="small" value={v} min={1} onChange={(n) => updateLine(r.key, 'qty', n ?? 1)} style={{ width: 80 }} /> },
              { title: 'Unit USD', dataIndex: 'unitPriceUSD', width: 110, render: (v: number, r) => <InputNumber size="small" value={v} min={0} precision={4} onChange={(n) => updateLine(r.key, 'unitPriceUSD', n ?? 0)} style={{ width: 100 }} /> },
              { title: 'Amount USD', dataIndex: 'key', width: 120, render: (_: unknown, r) => <MoneyText value={r.qty * r.unitPriceUSD} /> },
              { title: '', width: 40, render: (_: unknown, r) => <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeLine(r.key)} /> },
            ]}
            footer={() => (
              <div style={{ textAlign: 'right', fontWeight: 600 }}>
                Total: <MoneyText value={totalUSD} strong />
                {paymentTerm === PaymentTerm.TT && (
                  <Tooltip title={`TT cap: USD ${SCM_CONFIG.TT_CAP_USD.toLocaleString()}`}>
                    <span style={{ marginLeft: 8, color: ttWarning ? C.error : C.success }}>
                      ({((totalUSD / SCM_CONFIG.TT_CAP_USD) * 100).toFixed(1)}% of TT cap)
                    </span>
                  </Tooltip>
                )}
              </div>
            )}
          />
        </Card>

        <Divider />
      </Form>
    </div>
  );
};

export default CreateOrderPage;

/**
 * Master Data page — Suppliers, Products, Banks, Transitors, Warehouses, Shipping Lines.
 * Design: compact tab-per-entity, dense table with inline search, Drawer for create/edit.
 * Deactivate instead of delete when a record is referenced.
 */
import React, { useMemo, useState } from 'react';
import {
  App as AntApp,
  Button,
  Checkbox,
  Drawer,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { EditOutlined, PlusOutlined, SettingOutlined, StopOutlined } from '@ant-design/icons';
import { useScmDb } from '../hooks/useScmDb';
import { scmStore } from '../mock/store';
import { useRole } from '../hooks/useRole';
import { Role } from '../domain/enums';
import type { Supplier, Product, Bank, Party } from '../domain/types';
import PageHeader from '../components/PageHeader';

type EntityType = 'suppliers' | 'products' | 'banks' | 'transitors' | 'warehouses' | 'shippingLines';


const isReferenced = (id: string, db: ReturnType<typeof useScmDb>, type: EntityType): boolean => {
  const orders = Object.values(db.orders);
  if (type === 'suppliers') return orders.some(o => o.supplierId === id);
  if (type === 'banks') return orders.some(o => o.bankId === id);
  if (type === 'transitors') return orders.some(o => o.transitorId === id);
  if (type === 'warehouses') return Object.values(db.grns).some(g => g.warehouseId === id);
  if (type === 'products') return Object.values(db.stockItems).some(s => s.productId === id) || orders.some(o => o.proforma.lines.some(l => l.productId === id));
  return false;
};

// ─── Supplier tab ─────────────────────────────────────────────────────────────
const SupplierTab: React.FC = () => {
  const db = useScmDb();
  const { role } = useRole();
  const { message } = AntApp.useApp();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form] = Form.useForm();
  const canEdit = role === Role.OperationsManager || role === Role.HigherManagement;

  const rows = useMemo(() =>
    Object.values(db.suppliers).filter(s => !search || s.name.toLowerCase().includes(search.toLowerCase())),
    [db, search]
  );

  const save = () => {
    form.validateFields().then(vals => {
      scmStore.mutate(draft => {
        const id = editing?.id ?? `S-${Date.now().toString(36)}`;
        draft.suppliers[id] = { id, name: vals.name as string, address: vals.address as string, city: vals.city as string, country: vals.country as string, contact: vals.contact as string };
      });
      message.success(editing ? 'Supplier updated.' : 'Supplier added.');
      setDrawerOpen(false);
    });
  };

  const deactivate = (id: string) => {
    if (isReferenced(id, db, 'suppliers')) { message.warning('Supplier is referenced by an order. Cannot delete.'); return; }
    scmStore.mutate(draft => { delete draft.suppliers[id]; });
    message.success('Supplier removed.');
  };

  return (
    <>
      <Space style={{ marginBottom: 8 }}>
        <Input.Search placeholder="Search suppliers" style={{ width: 240 }} onSearch={setSearch} allowClear />
        {canEdit && <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setDrawerOpen(true); }}>Add supplier</Button>}
      </Space>
      <Table size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Name', dataIndex: 'name' },
          { title: 'City', dataIndex: 'city' },
          { title: 'Country', dataIndex: 'country' },
          { title: 'Contact', dataIndex: 'contact', ellipsis: true },
          { title: '', render: (_: unknown, r) => (
            <Space>
              <Button size="small" icon={<EditOutlined />} disabled={!canEdit}
                onClick={() => { setEditing(r); form.setFieldsValue(r); setDrawerOpen(true); }} />
              <Tooltip title={isReferenced(r.id, db, 'suppliers') ? 'Referenced by an order — cannot remove' : 'Remove'}>
                <Button size="small" danger icon={<StopOutlined />} disabled={!canEdit || isReferenced(r.id, db, 'suppliers')} onClick={() => deactivate(r.id)} />
              </Tooltip>
            </Space>
          )},
        ]}
      />
      <Drawer title={editing ? 'Edit supplier' : 'Add supplier'} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        footer={<Space><Button onClick={() => setDrawerOpen(false)}>Cancel</Button><Button type="primary" onClick={save}>Save</Button></Space>}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="address" label="Address"><Input /></Form.Item>
          <Form.Item name="city" label="City"><Input /></Form.Item>
          <Form.Item name="country" label="Country"><Input /></Form.Item>
          <Form.Item name="contact" label="Contact"><Input /></Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

// ─── Product tab ──────────────────────────────────────────────────────────────
const ProductTab: React.FC = () => {
  const db = useScmDb();
  const { role } = useRole();
  const { message } = AntApp.useApp();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form] = Form.useForm();
  const canEdit = role === Role.OperationsManager || role === Role.HigherManagement;

  const rows = useMemo(() =>
    Object.values(db.products).filter(p => !search ||
      p.description.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())),
    [db, search]
  );

  const CATEGORIES = ['Refrigerator', 'Chest Freezer', 'Washing Machine', 'Air Conditioner', 'Other'];

  const save = () => {
    form.validateFields().then(vals => {
      scmStore.mutate(draft => {
        const id = editing?.id ?? `P-${Date.now().toString(36)}`;
        draft.products[id] = {
          id, sku: vals.sku as string, description: vals.description as string,
          brand: vals.brand as string, hsCode: vals.hsCode as string,
          category: vals.category as string, cocRequired: vals.cocRequired as boolean ?? false,
        };
      });
      message.success(editing ? 'Product updated.' : 'Product added.');
      setDrawerOpen(false);
    });
  };

  return (
    <>
      <Space style={{ marginBottom: 8 }}>
        <Input.Search placeholder="Search products / SKU" style={{ width: 260 }} onSearch={setSearch} allowClear />
        {canEdit && <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setDrawerOpen(true); }}>Add product</Button>}
      </Space>
      <Table size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 10 }} scroll={{ x: 800 }}
        columns={[
          { title: 'SKU', dataIndex: 'sku', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
          { title: 'Description', dataIndex: 'description', ellipsis: true },
          { title: 'Brand', dataIndex: 'brand' },
          { title: 'HS code', dataIndex: 'hsCode', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
          { title: 'Category', dataIndex: 'category' },
          { title: 'COC req.', dataIndex: 'cocRequired', render: (v: boolean) => v ? <Tag color="orange">COC</Tag> : '—' },
          { title: '', render: (_: unknown, r) => (
            <Button size="small" icon={<EditOutlined />} disabled={!canEdit}
              onClick={() => { setEditing(r); form.setFieldsValue(r); setDrawerOpen(true); }} />
          )},
        ]}
      />
      <Drawer title={editing ? 'Edit product' : 'Add product'} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        footer={<Space><Button onClick={() => setDrawerOpen(false)}>Cancel</Button><Button type="primary" onClick={save}>Save</Button></Space>}>
        <Form form={form} layout="vertical">
          <Form.Item name="sku" label="SKU" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="description" label="Description" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="brand" label="Brand"><Input /></Form.Item>
          <Form.Item name="hsCode" label="HS code" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="category" label="Category" rules={[{ required: true }]}>
            <Select options={CATEGORIES.map(c => ({ value: c, label: c }))} />
          </Form.Item>
          <Form.Item name="cocRequired" valuePropName="checked">
            <Checkbox>COC required (e.g. refrigerators, chest freezers)</Checkbox>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

// ─── Bank tab ─────────────────────────────────────────────────────────────────
const BankTab: React.FC = () => {
  const db = useScmDb();
  const { role } = useRole();
  const { message } = AntApp.useApp();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Bank | null>(null);
  const [form] = Form.useForm();
  const canEdit = role === Role.OperationsManager || role === Role.HigherManagement;

  const rows = useMemo(() =>
    Object.values(db.banks).filter(b => !search || b.name.toLowerCase().includes(search.toLowerCase())),
    [db, search]
  );

  const save = () => {
    form.validateFields().then(vals => {
      scmStore.mutate(draft => {
        const id = editing?.id ?? `B-${Date.now().toString(36)}`;
        draft.banks[id] = { id, name: vals.name as string, branch: vals.branch as string, settlementFormType: vals.settlementFormType as 'letter' | 'form' };
      });
      message.success(editing ? 'Bank updated.' : 'Bank added.');
      setDrawerOpen(false);
    });
  };

  return (
    <>
      <Space style={{ marginBottom: 8 }}>
        <Input.Search placeholder="Search banks" style={{ width: 240 }} onSearch={setSearch} allowClear />
        {canEdit && <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setDrawerOpen(true); }}>Add bank</Button>}
      </Space>
      <Table size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Bank', dataIndex: 'name' },
          { title: 'Branch', dataIndex: 'branch' },
          { title: 'Freight settlement form', dataIndex: 'settlementFormType',
            render: (v: string) => <Tag>{v}</Tag> },
          { title: '', render: (_: unknown, r) => (
            <Button size="small" icon={<EditOutlined />} disabled={!canEdit}
              onClick={() => { setEditing(r); form.setFieldsValue(r); setDrawerOpen(true); }} />
          )},
        ]}
      />
      <Drawer title={editing ? 'Edit bank' : 'Add bank'} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        footer={<Space><Button onClick={() => setDrawerOpen(false)}>Cancel</Button><Button type="primary" onClick={save}>Save</Button></Space>}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Bank name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="branch" label="Branch" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="settlementFormType" label="Freight settlement form type (SOP §3.2)" rules={[{ required: true }]}>
            <Select options={[{ value: 'letter', label: 'Letter' }, { value: 'form', label: 'Form' }]} />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

// ─── Generic Party tab (Transitors, Warehouses, Shipping Lines) ───────────────
const PartyTab: React.FC<{ entityType: 'transitors' | 'warehouses' | 'shippingLines'; label: string }> = ({ entityType, label }) => {
  const db = useScmDb();
  const { role } = useRole();
  const { message } = AntApp.useApp();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Party | null>(null);
  const [form] = Form.useForm();
  const canEdit = role === Role.OperationsManager || role === Role.HigherManagement;

  const rows = useMemo(() => {
    const src = db[entityType] as Record<string, Party>;
    return Object.values(src).filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()));
  }, [db, entityType, search]);

  const save = () => {
    form.validateFields().then(vals => {
      scmStore.mutate(draft => {
        const src = draft[entityType] as Record<string, Party>;
        const id = editing?.id ?? `${entityType[0]!.toUpperCase()}-${Date.now().toString(36)}`;
        src[id] = { id, name: vals.name as string, branch: vals.branch as string | undefined, contact: vals.contact as string | undefined };
      });
      message.success(editing ? `${label} updated.` : `${label} added.`);
      setDrawerOpen(false);
    });
  };

  const deactivate = (id: string) => {
    if (isReferenced(id, db, entityType)) { message.warning(`${label} is referenced — cannot remove.`); return; }
    scmStore.mutate(draft => { delete (draft[entityType] as Record<string, Party>)[id]; });
    message.success(`${label} removed.`);
  };

  return (
    <>
      <Space style={{ marginBottom: 8 }}>
        <Input.Search placeholder={`Search ${label.toLowerCase()}`} style={{ width: 240 }} onSearch={setSearch} allowClear />
        {canEdit && <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setDrawerOpen(true); }}>Add {label.toLowerCase()}</Button>}
      </Space>
      <Table size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Name', dataIndex: 'name' },
          { title: 'Branch / location', dataIndex: 'branch', render: (v?: string) => v ?? '—' },
          { title: 'Contact', dataIndex: 'contact', render: (v?: string) => v ?? '—' },
          { title: '', render: (_: unknown, r) => (
            <Space>
              <Button size="small" icon={<EditOutlined />} disabled={!canEdit}
                onClick={() => { setEditing(r); form.setFieldsValue(r); setDrawerOpen(true); }} />
              <Tooltip title={isReferenced(r.id, db, entityType) ? `Referenced — cannot remove` : 'Remove'}>
                <Button size="small" danger icon={<StopOutlined />}
                  disabled={!canEdit || isReferenced(r.id, db, entityType)}
                  onClick={() => deactivate(r.id)} />
              </Tooltip>
            </Space>
          )},
        ]}
      />
      <Drawer title={editing ? `Edit ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        footer={<Space><Button onClick={() => setDrawerOpen(false)}>Cancel</Button><Button type="primary" onClick={save}>Save</Button></Space>}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="branch" label="Branch / location"><Input /></Form.Item>
          <Form.Item name="contact" label="Contact"><Input /></Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

// ─── Page shell ───────────────────────────────────────────────────────────────
const MasterDataPage: React.FC<{ entity?: string }> = ({ entity }) => {
  const tabFromEntity = (): string => {
    if (!entity) return 'suppliers';
    const map: Record<string, string> = { suppliers: 'suppliers', products: 'products', banks: 'banks', transitors: 'transitors', warehouses: 'warehouses', 'shipping-lines': 'shippingLines' };
    return map[entity] ?? 'suppliers';
  };

  return (
    <div>
      <PageHeader
        icon={<SettingOutlined />}
        title="Master Data"
        description="Reference data for the prototype. Will link to the ERP's own records when integrated."
      />
      <Tabs defaultActiveKey={tabFromEntity()} type="card"
        items={[
          { key: 'suppliers', label: 'Suppliers', children: <SupplierTab /> },
          { key: 'products', label: 'Products', children: <ProductTab /> },
          { key: 'banks', label: 'Banks', children: <BankTab /> },
          { key: 'transitors', label: 'Transitors', children: <PartyTab entityType="transitors" label="Transitor" /> },
          { key: 'warehouses', label: 'Warehouses', children: <PartyTab entityType="warehouses" label="Warehouse" /> },
          { key: 'shippingLines', label: 'Shipping Lines', children: <PartyTab entityType="shippingLines" label="Shipping line" /> },
        ]}
      />
    </div>
  );
};

export default MasterDataPage;

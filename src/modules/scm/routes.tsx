import React, { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Spin } from 'antd';
import ScmLayout from './layout/ScmLayout';

// Import Operations
const DashboardPage     = React.lazy(() => import('./pages/DashboardPage'));
const ImportOrdersPage  = React.lazy(() => import('./pages/ImportOrdersPage'));
const ImportFilePage    = React.lazy(() => import('./pages/ImportFilePage'));
const CreateOrderPage   = React.lazy(() => import('./pages/CreateOrderPage'));

// Queue pages
const FxQueuePage           = React.lazy(() => import('./pages/FxQueuePage'));
const InsuranceQueuePage    = React.lazy(() => import('./pages/InsuranceQueuePage'));
const PermitsQueuePage      = React.lazy(() => import('./pages/PermitsQueuePage'));
const ShipmentsQueuePage    = React.lazy(() => import('./pages/ShipmentsQueuePage'));
const FreightQueuePage      = React.lazy(() => import('./pages/FreightQueuePage'));
const CustomsQueuePage      = React.lazy(() => import('./pages/CustomsQueuePage'));
const CloseOutQueuePage     = React.lazy(() => import('./pages/CloseOutQueuePage'));
const QueuePage             = React.lazy(() => import('./pages/QueuePage'));

// Document verification
const DocumentVerificationPage = React.lazy(() => import('./pages/DocumentVerificationPage'));

// Inventory [Proposed]
const ReceivingPage         = React.lazy(() => import('./pages/ReceivingPage'));
const WarehouseStockPage    = React.lazy(() => import('./pages/WarehouseStockPage'));
const StockMovementsPage    = React.lazy(() => import('./pages/StockMovementsPage'));
const EcomAvailabilityPage  = React.lazy(() => import('./pages/EcomAvailabilityPage'));

const VerificationQueuePage = React.lazy(() => import('./pages/VerificationQueuePage'));
const MasterDataPage        = React.lazy(() => import('./pages/MasterDataPage'));
const ReportsPage           = React.lazy(() => import('./pages/ReportsPage'));

// Placeholder
const PlaceholderPage       = React.lazy(() => import('./pages/PlaceholderPage'));

const Loading: React.FC = () => (
  <div style={{ padding: 48, textAlign: 'center' }}>
    <Spin size="large" />
  </div>
);

const ScmRoutes: React.FC = () => (
  <Suspense fallback={<Loading />}>
    <Routes>
      <Route element={<ScmLayout />}>
        <Route index element={<Navigate to="/scm" replace />} />

        {/* Overview */}
        <Route path="/scm"                     element={<DashboardPage />} />
        <Route path="/scm/queues/verification" element={<VerificationQueuePage />} />

        {/* Import Orders */}
        <Route path="/scm/orders"              element={<ImportOrdersPage />} />
        <Route path="/scm/orders/new"          element={<CreateOrderPage />} />
        <Route path="/scm/orders/:orderId"     element={<ImportFilePage />} />

        {/* Document verification */}
        <Route path="/scm/orders/:orderId/verification/:shipmentId" element={<DocumentVerificationPage />} />

        {/* Named queue pages */}
        <Route path="/scm/queues/fx"           element={<FxQueuePage />} />
        <Route path="/scm/queues/insurance"    element={<InsuranceQueuePage />} />
        <Route path="/scm/queues/permits"      element={<PermitsQueuePage />} />
        <Route path="/scm/queues/shipments"    element={<ShipmentsQueuePage />} />
        <Route path="/scm/queues/freight"      element={<FreightQueuePage />} />
        <Route path="/scm/queues/customs"      element={<CustomsQueuePage />} />
        <Route path="/scm/queues/closeout"     element={<CloseOutQueuePage />} />

        {/* Generic fallthrough for any remaining queue id */}
        <Route path="/scm/queues/:queueId"     element={<QueuePage titleByQueue={{}} />} />

        {/* Inventory [Proposed] */}
        <Route path="/scm/receiving"           element={<ReceivingPage />} />
        <Route path="/scm/stock"               element={<WarehouseStockPage />} />
        <Route path="/scm/stock/movements"     element={<StockMovementsPage />} />
        <Route path="/scm/stock/availability"  element={<EcomAvailabilityPage />} />

        {/* Master data & reports */}
        <Route path="/scm/master/suppliers"    element={<MasterDataPage entity="suppliers" />} />
        <Route path="/scm/master/products"     element={<MasterDataPage entity="products" />} />
        <Route path="/scm/master/banks"        element={<MasterDataPage entity="banks" />} />
        <Route path="/scm/master/transitors"   element={<MasterDataPage entity="transitors" />} />
        <Route path="/scm/master/warehouses"   element={<MasterDataPage entity="warehouses" />} />
        <Route path="/scm/master/shipping-lines" element={<MasterDataPage entity="shipping-lines" />} />
        <Route path="/scm/reports"             element={<ReportsPage />} />
        <Route path="*"                        element={<PlaceholderPage title="Not found" phase={4} />} />
      </Route>
    </Routes>
  </Suspense>
);

export default ScmRoutes;

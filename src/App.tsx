import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { App as AntApp, ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import ScmRoutes from './modules/scm/routes';
import { RoleProvider } from './modules/scm/hooks/useRole';
import { scmTheme } from './modules/scm/theme/tokens';

const App: React.FC = () => (
  <ConfigProvider locale={enUS} theme={scmTheme}>
    <AntApp>
      <RoleProvider>
        <BrowserRouter>
          <ScmRoutes />
        </BrowserRouter>
      </RoleProvider>
    </AntApp>
  </ConfigProvider>
);

export default App;

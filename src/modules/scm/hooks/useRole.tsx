import React, { createContext, useContext, useState } from 'react';
import { Role } from '../domain/enums';

interface RoleContextValue {
  role: Role;
  roleLabel: string;
  setRole: (r: Role) => void;
}

const LABELS: Record<Role, string> = {
  [Role.ImportManager]: 'Import Manager',
  [Role.OperationsManager]: 'Operations Manager',
  [Role.HigherManagement]: 'Higher Management',
  [Role.Finance]: 'Finance',
  [Role.Liaison]: 'Liaison Officer',
  [Role.Warehouse]: 'Warehouse',
};

const RoleContext = createContext<RoleContextValue>({
  role: Role.OperationsManager,
  roleLabel: LABELS[Role.OperationsManager],
  setRole: () => undefined,
});

export const RoleProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [role, setRoleState] = useState<Role>(Role.OperationsManager);
  const setRole = (r: Role) => setRoleState(r);
  return (
    <RoleContext.Provider value={{ role, roleLabel: LABELS[role], setRole }}>
      {children}
    </RoleContext.Provider>
  );
};

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}

export { LABELS as ROLE_LABELS };

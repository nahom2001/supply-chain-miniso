import { Role } from './enums';
import { TRANSITION_ROLES } from './guards';

/** Actions beyond state machine transitions that are role-gated. */
export const ACTION_ROLES: Record<string, Role[]> = {
  CREATE_ORDER: [Role.OperationsManager],
  APPROVE_DOCUMENT_VERIFICATION: [Role.HigherManagement],
  REQUEST_REVISION: [Role.OperationsManager, Role.ImportManager],
  PREPARE_CPO: [Role.Finance],
  SIGN_CLOSE_OUT: [Role.Finance],
  PHYSICAL_SUBMISSION: [Role.Liaison],
  SIGN_DELIVERY_NOTE: [Role.Warehouse],
  RECEIVE_GRN: [Role.Warehouse],
  ADJUST_STOCK: [Role.Warehouse, Role.Finance],
  DECIDE_SETTLEMENT: [Role.ImportManager],
  DECIDE_REMOVAL: [Role.ImportManager],
  RESET_DEMO: [Role.ImportManager, Role.OperationsManager, Role.HigherManagement],
};

export function canAct(action: string, role: Role): boolean {
  const allowed = ACTION_ROLES[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function canTransition(guardName: string, role: Role): boolean {
  const allowed = TRANSITION_ROLES[guardName];
  if (!allowed) return true; // unknown guard: optimistic
  return allowed.includes(role);
}


export const ROLE_LABELS: Record<Role, string> = {
  [Role.ImportManager]: 'Import Manager',
  [Role.OperationsManager]: 'Operations Manager',
  [Role.HigherManagement]: 'Higher Management',
  [Role.Finance]: 'Finance',
  [Role.Liaison]: 'Liaison Officer',
  [Role.Warehouse]: 'Warehouse',
};

export const ALL_ROLES = Object.values(Role);

import { useScmDb } from './useScmDb';

/** Returns the current demo "today" (YYYY-MM-DD), read from the store so it updates when advanced. */
export function useToday(): string {
  return useScmDb().demoToday;
}

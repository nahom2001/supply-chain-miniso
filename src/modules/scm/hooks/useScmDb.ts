import { useEffect, useState } from 'react';
import { scmStore } from '../mock/store';
import type { ScmDb } from '../domain/types';

/** Subscribes the component to the store; returns a fresh snapshot on every mutation. */
export function useScmDb(): ScmDb {
  const [db, setDb] = useState<ScmDb>(() => scmStore.getSnapshot());
  useEffect(() => scmStore.subscribe(() => setDb(scmStore.getSnapshot())), []);
  return db;
}

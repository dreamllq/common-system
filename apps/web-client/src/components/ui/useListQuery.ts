import { reactive } from 'vue';
import { useRoute, useRouter } from 'vue-router';

type Query = Record<string, string>;

/** Filter state that lives in the URL, so a refresh or a shared link keeps the same list on screen. */
export const useListQuery = <T extends Query>(defaults: T) => {
  const route = useRoute();
  const router = useRouter();
  const state = reactive({ ...defaults }) as T;
  const keys = Object.keys(defaults);

  const fromRoute = (): T => {
    const next = { ...defaults };
    for (const key of keys) {
      const raw = route.query[key];
      if (typeof raw === 'string' && raw.length > 0) {
        (next as Query)[key] = raw;
      }
    }
    return next;
  };

  /** Copies the URL into the state. Returns whether anything changed, so the caller can reload. */
  const applyFromRoute = (): boolean => {
    const next = fromRoute();
    const changed = keys.some(key => (state[key] ?? '') !== next[key]);
    if (changed) {
      Object.assign(state, next);
    }
    return changed;
  };

  const sync = (): Promise<unknown> => {
    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(route.query)) {
      if (typeof value === 'string' && !keys.includes(key)) {
        query[key] = value;
      }
    }
    for (const key of keys) {
      if (state[key]) {
        query[key] = state[key];
      }
    }
    return router.replace({ query });
  };

  applyFromRoute();

  return { state, applyFromRoute, sync };
};

import type { InjectionKey, Ref } from 'vue';

export interface QueryFilterContext {
  collapsed: Ref<boolean>;
  collapsedCount: () => number;
  fields: Ref<symbol[]>;
}

export const queryFilterKey: InjectionKey<QueryFilterContext> = Symbol('query-filter');

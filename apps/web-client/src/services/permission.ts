import { SessionService } from './api';
import { getUser } from './user';

let resources: string[] | null = null;

export function checkPermission(key: string): boolean {
  const isSuper = getUser()?.isSuper;
  if (isSuper === true || isSuper === 1) {
    return true;
  }
  return resources?.includes(key) === true;
}

export const init = async () => {
  if (Array.isArray(resources)) return;

  const res = await SessionService.getResources();
  resources = (res.data as { data?: string[] })?.data ?? [];
};

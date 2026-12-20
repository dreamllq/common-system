import { SessionService, User } from './api';
import { requirePasswordChange } from './password-change';

let user: User | null = null;


export const init = async () => {
  if (user !== null) return;
  const res = await SessionService.getUser();
  console.log(res);
  
  user = res.data?.data ?? null;
  if (user?.mustChangePassword === true) {
    requirePasswordChange();
  }
};

export const getUser = () => user;
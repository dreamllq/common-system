import { ElMessage } from 'element-plus';
// import { ApiError } from '@/services/api';
import { AuthorizationError, HttpError, InterfaceError } from '@/services/error-definition';
import { PASSWORD_CHANGE_REQUIRED_CODE, requirePasswordChange } from '@/services/password-change';
import { PERMISSION_CONDITIONS_CODE } from '@/services/authz-model';

export default (error: unknown) => {
  console.error(error);
  console.log(JSON.stringify(error));

  if (error instanceof AuthorizationError) {
    if (window.location.pathname.startsWith('/web/login')) {
      return;
    }
    window.location.href = '/web/login';
  } else if (error instanceof HttpError) {
    ElMessage.error(error.message);
  } else if (error instanceof InterfaceError) {
    if (error.code === PASSWORD_CHANGE_REQUIRED_CODE) {
      requirePasswordChange();
      return;
    }
    const reason = error.code === PERMISSION_CONDITIONS_CODE ? (error.details?.reason as string | undefined) : undefined;
    ElMessage.error(reason ? `${error.message}：${reason}` : error.message);
  }
};

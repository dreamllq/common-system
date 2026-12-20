import { ElMessage } from 'element-plus';
import { describe, expect, it, vi } from 'vitest';
import { AuthorizationError, HttpError, InterfaceError } from '@/services/error-definition';
import errorHandler from './handler';
import { isPasswordChangeRequired, isPasswordChangeVisible, passwordChangeDone } from '@/services/password-change';

describe('error handler', () => {
  it('sends the user to the login page on an authorization error', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);
    (window as any).happyDOM.setURL('http://localhost/web/welcome');

    errorHandler(new AuthorizationError('登录过期'));

    expect(window.location.pathname).toBe('/web/login');
    expect(message).not.toHaveBeenCalled();
  });

  it('stays on the login page instead of redirecting again', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);
    (window as any).happyDOM.setURL('http://localhost/web/login');

    errorHandler(new AuthorizationError('登录过期'));

    expect(message).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/web/login');
  });

  it('shows the message of an http error', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);

    errorHandler(new HttpError('登录失败', 400));

    expect(message).toHaveBeenCalledWith('登录失败');
  });

  it('shows the message of an interface error', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);

    errorHandler(new InterfaceError('请求失败', 500));

    expect(message).toHaveBeenCalledWith('请求失败');
  });

  it('shows why the access conditions of a role were not met', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);

    errorHandler(new InterfaceError('不满足角色的访问条件', 11023, { reason: '运营（访问时段：仅允许 周一至周五 09:00-18:00）' }));

    expect(message).toHaveBeenCalledWith('不满足角色的访问条件：运营（访问时段：仅允许 周一至周五 09:00-18:00）');
  });

  it('asks for a new password instead of showing a message while a password change is pending', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);
    passwordChangeDone();

    errorHandler(new InterfaceError('请先修改密码后再继续操作', 11019));

    expect(message).not.toHaveBeenCalled();
    expect(isPasswordChangeRequired.value).toBe(true);
    expect(isPasswordChangeVisible.value).toBe(true);
    passwordChangeDone();
  });

  it('ignores errors of other types', () => {
    const message = vi.spyOn(ElMessage, 'error').mockImplementation(() => ({}) as any);
    (window as any).happyDOM.setURL('http://localhost/web/welcome');

    errorHandler(new TypeError('boom'));

    expect(message).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/web/welcome');
  });
});

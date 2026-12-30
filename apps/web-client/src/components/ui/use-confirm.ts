import { ElMessageBox } from 'element-plus';

export interface ConfirmOptions {
  title: string;
  message: string;
  /** Destructive actions spell out what cannot be undone and confirm with a red button. */
  danger?: boolean;
  confirmText?: string;
}

/**
 * The only way the console asks for a confirmation. Resolves when the user confirms and rejects with
 * the string "cancel" when they do not, exactly like Element Plus, so callers keep their `await`.
 */
export const confirmAction = (options: ConfirmOptions): Promise<void> =>
  ElMessageBox.confirm(options.message, options.title, {
    type: options.danger ? 'warning' : 'info',
    confirmButtonText: options.confirmText ?? (options.danger ? '确认执行' : '确定'),
    cancelButtonText: '取消',
    confirmButtonClass: options.danger ? 'el-button--danger' : 'el-button--primary',
    distinguishCancelAndClose: false
  }).then(() => undefined);

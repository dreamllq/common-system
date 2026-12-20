const CLASSES = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/];

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MIN_CLASSES = 3;

export const passwordProblems = (password: string): string[] => {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) {
    problems.push(`至少 ${PASSWORD_MIN_LENGTH} 位`);
  }
  if (CLASSES.filter(pattern => pattern.test(password)).length < PASSWORD_MIN_CLASSES) {
    problems.push(`包含大写字母、小写字母、数字、符号中的 ${PASSWORD_MIN_CLASSES} 类`);
  }
  return problems;
};

export const meetsPasswordPolicy = (password: string): boolean => passwordProblems(password).length === 0;

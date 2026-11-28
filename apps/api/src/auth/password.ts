import bcrypt from 'bcryptjs';

const WORK_FACTOR = 12;

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, WORK_FACTOR);
export const verifyPassword = (password: string, passwordHash: string): Promise<boolean> =>
  bcrypt.compare(password, passwordHash);

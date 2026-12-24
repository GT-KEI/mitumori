import { z } from 'zod';

/** パスワードの最低文字数（利用者管理・初期データ投入で共通） */
export const PASSWORD_MIN = 8;

/** ログインID：メールアドレス、または英数字と - _ . の3〜50文字（大文字・小文字は区別しない） */
const ID_RE = /^[a-z0-9][a-z0-9._-]{2,49}$/;
export const isLoginId = (v: string) => ID_RE.test(v) || z.string().email().safeParse(v).success;

export const loginIdSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(isLoginId, 'ログインIDはメールアドレス、または英数字と - _ . の3〜50文字で入力してください');

export const passwordSchema = z.string().min(PASSWORD_MIN, `パスワードは${PASSWORD_MIN}文字以上`);

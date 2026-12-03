/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as ed from '@noble/ed25519';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { createEntityId } from './storage';
import type {
  AdminPermission,
  AdminSecurityConfig,
  AdminSession,
  AdminUserAccount,
  AppSettings,
  Grade,
} from './types';

ed.hashes.sha512 = sha512;

export const DEVICE_ACTIVATION_PREFIX = 'RQACT.';

export interface DeviceActivationPayload {
  v: 1;
  uid: string;
  name: string;
  did: string;
  perms: AdminPermission[];
  sm: 'all' | 'restricted';
  sids: string[];
  gids: string[];
  iat: number;
  exp?: number;
  cp?: string; // masked code prefix
  cs?: string; // salted PBKDF2 codeSalt (non-plaintext)
  ch?: string; // salted PBKDF2 codeHash (non-plaintext)
}

export type AdminLoginAttemptResult =
  | {
      ok: true;
      session: AdminSession;
      updatedSecurity: AdminSecurityConfig;
      newlyActivatedToken?: string;
    }
  | {
      ok: false;
      reason:
        | 'invalid_code'
        | 'suspended'
        | 'expired'
        | 'device_activation_required'
        | 'device_mismatch'
        | 'invalid_token';
      message: string;
    };

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'curriculum_manage',
  'curriculum_transfer',
  'game_settings',
];

export const ADMIN_PERMISSION_SPECS: Array<{
  id: AdminPermission;
  labelAr: string;
  descriptionAr: string;
}> = [
  {
    id: 'curriculum_manage',
    labelAr: 'إدارة الوحدات والدروس والأسئلة',
    descriptionAr:
      'إضافة وتعديل وحذف الوحدات والدروس وبنك الأسئلة ضمن المواد والصفوف المخصصة (المواد والصفوف مقفلة للمشرف العام فقط).',
  },
  {
    id: 'curriculum_transfer',
    labelAr: 'تصدير واستيراد المناهج (JSON)',
    descriptionAr: 'مشاركة ملفات المناهج بصيغة JSON أو استيراد مناهج جديدة.',
  },
  {
    id: 'game_settings',
    labelAr: 'إعدادات اللعب والأصوات',
    descriptionAr: 'تعديل نمط المؤثرات الصوتية وزمن الأسئلة ومستوى الصعوبة الافتراضي.',
  },
];

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MIN_PASSCODE_LENGTH = 6;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getRandomBytes(length: number): Uint8Array {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  throw new Error('واجهة التشفير الآمن غير متوفرة في هذا المتصفح.');
}

export function generateSaltHex(byteLength = 16): string {
  return bytesToHex(getRandomBytes(byteLength));
}

export function normalizeAccessCode(raw: string): string {
  return raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export async function derivePasscodeHash(passcode: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const normalized = normalizeAccessCode(passcode);
  const fullSalt = `ruqi-auth:${saltHex}`;

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    try {
      const keyMaterial = await globalThis.crypto.subtle.importKey(
        'raw',
        encoder.encode(normalized),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const derived = await globalThis.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: encoder.encode(fullSalt),
          iterations: 50_000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return `pbkdf2:${bytesToHex(new Uint8Array(derived))}`;
    } catch {
      // Fallback below if subtle rejects in a restricted context
    }
  }

  // Identical PBKDF2-SHA256 fallback when WebCrypto subtle is unavailable (e.g. non-localhost HTTP LAN)
  const derived = await pbkdf2Async(sha256, encoder.encode(normalized), encoder.encode(fullSalt), {
    c: 50_000,
    dkLen: 32,
  });
  return `pbkdf2:${bytesToHex(derived)}`;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPasscodeHash(
  rawCode: string,
  saltHex: string,
  expectedHash: string
): Promise<boolean> {
  if (!rawCode || !saltHex || !expectedHash) return false;
  const derived = await derivePasscodeHash(rawCode, saltHex);
  return timingSafeEqualStrings(derived, expectedHash);
}

export function generatePersonalAccessCode(): string {
  const bytes = getRandomBytes(8);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `RQ-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function maskCodePrefix(code: string): string {
  const trimmed = normalizeAccessCode(code);
  if (trimmed.length <= 4) return '••••';
  return `${trimmed.slice(0, 5)}••••`;
}

export function isOwnerConfigured(settings: AppSettings): boolean {
  return Boolean(
    settings.adminSecurity?.ownerPasscodeHash && settings.adminSecurity?.ownerPasscodeSalt
  );
}

export function validateNewPasscode(passcode: string, confirmPasscode?: string): string | null {
  const clean = normalizeAccessCode(passcode);
  if (clean.length < MIN_PASSCODE_LENGTH) {
    return `يجب أن يتكون رمز الدخول من ${MIN_PASSCODE_LENGTH} أحرف أو أرقام على الأقل.`;
  }
  if (confirmPasscode !== undefined && clean !== normalizeAccessCode(confirmPasscode)) {
    return 'تأكيد رمز الدخول غير متطابق.';
  }
  return null;
}

export function normalizeDeviceId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveOwnerSigningKeypair(
  passcode: string,
  saltHex: string
): Promise<{ signingPublicKeyHex: string; signingPrivateKeyHex: string }> {
  const encoder = new TextEncoder();
  const normalized = normalizeAccessCode(passcode);
  const fullSalt = `ruqi-ed25519-owner-v1:${saltHex}`;
  const seed = await pbkdf2Async(sha256, encoder.encode(normalized), encoder.encode(fullSalt), {
    c: 50_000,
    dkLen: 32,
  });
  const { secretKey, publicKey } = ed.keygen(seed);
  return {
    signingPublicKeyHex: ed.etc.bytesToHex(publicKey),
    signingPrivateKeyHex: ed.etc.bytesToHex(secretKey),
  };
}

export function ensureOwnerSigningKeys(security: AdminSecurityConfig): AdminSecurityConfig {
  if (security.signingPublicKeyHex && security.signingPrivateKeyHex) {
    return security;
  }
  const { secretKey, publicKey } = ed.keygen(getRandomBytes(32));
  return {
    ...security,
    signingPublicKeyHex: ed.etc.bytesToHex(publicKey),
    signingPrivateKeyHex: ed.etc.bytesToHex(secretKey),
  };
}

export async function claimOwnerPasscode(
  settings: AppSettings,
  params: { ownerName?: string; passcode: string; confirmPasscode: string }
): Promise<AdminSecurityConfig> {
  if (isOwnerConfigured(settings)) {
    throw new Error('تم تعيين رمز المشرف العام مسبقاً ولا يمكن إعادة المطالبة به.');
  }
  const err = validateNewPasscode(params.passcode, params.confirmPasscode);
  if (err) {
    throw new Error(err);
  }

  const salt = generateSaltHex();
  const hash = await derivePasscodeHash(params.passcode, salt);
  const signingKeys = await deriveOwnerSigningKeypair(params.passcode, salt);
  return {
    ownerName: params.ownerName?.trim() || 'المشرف العام',
    ownerPasscodeSalt: salt,
    ownerPasscodeHash: hash,
    ownerClaimedAt: Date.now(),
    presetLockVersion: 2,
    signingPublicKeyHex: signingKeys.signingPublicKeyHex,
    signingPrivateKeyHex: signingKeys.signingPrivateKeyHex,
    adminUsers: settings.adminSecurity?.adminUsers ?? [],
  };
}

export async function changeOwnerPasscode(
  security: AdminSecurityConfig,
  params: {
    currentPasscode: string;
    newPasscode: string;
    confirmPasscode: string;
    ownerName?: string;
  }
): Promise<AdminSecurityConfig> {
  const currentOk = await verifyPasscodeHash(
    params.currentPasscode,
    security.ownerPasscodeSalt,
    security.ownerPasscodeHash
  );
  if (!currentOk) {
    throw new Error('رمز المشرف العام الحالي غير صحيح.');
  }

  const err = validateNewPasscode(params.newPasscode, params.confirmPasscode);
  if (err) {
    throw new Error(err);
  }

  // Ensure new owner passcode does not collide with an existing admin user's code
  for (const user of security.adminUsers) {
    const collides = await verifyPasscodeHash(params.newPasscode, user.codeSalt, user.codeHash);
    if (collides) {
      throw new Error('هذا الرمز مستخدم بالفعل لأحد المشرفين الفرعيين. اختر رمزاً مختلفاً.');
    }
  }

  // Preserve existing Ed25519 signing keys (or derive from currentPasscode if missing) so
  // previously distributed device-verification public keys continue verifying new tokens
  let signingPublicKeyHex = security.signingPublicKeyHex;
  let signingPrivateKeyHex = security.signingPrivateKeyHex;
  if (!signingPrivateKeyHex) {
    const derived = await deriveOwnerSigningKeypair(params.currentPasscode, security.ownerPasscodeSalt);
    if (!signingPublicKeyHex || timingSafeEqualStrings(derived.signingPublicKeyHex, signingPublicKeyHex)) {
      signingPublicKeyHex = derived.signingPublicKeyHex;
      signingPrivateKeyHex = derived.signingPrivateKeyHex;
    }
  }

  const salt = generateSaltHex();
  const hash = await derivePasscodeHash(params.newPasscode, salt);
  return {
    ...security,
    ownerName: params.ownerName?.trim() || security.ownerName || 'المشرف العام',
    ownerPasscodeSalt: salt,
    ownerPasscodeHash: hash,
    presetLockVersion: security.presetLockVersion ?? 2,
    signingPublicKeyHex,
    signingPrivateKeyHex,
  };
}

export function issueDeviceActivationToken(
  rawSecurity: AdminSecurityConfig,
  params: {
    userId: string;
    deviceId: string;
    expiresInDays?: number | null;
    now?: number;
  }
): { token: string; updatedSecurity: AdminSecurityConfig } {
  const security = ensureOwnerSigningKeys(rawSecurity);
  if (!security.signingPrivateKeyHex || !security.signingPublicKeyHex) {
    throw new Error('مفاتيح التوقيع الخاصة بالمشرف العام غير متوفرة.');
  }
  const userIdx = security.adminUsers.findIndex((u) => u.id === params.userId);
  if (userIdx < 0) {
    throw new Error('المستخدم الإداري المحدد غير موجود.');
  }
  const user = security.adminUsers[userIdx];
  const cleanDeviceId = normalizeDeviceId(params.deviceId);
  if (cleanDeviceId.length < 8) {
    throw new Error('أدخل رقم الجهاز الصحيح الخاص بالمعلم (مثال: RQ-DEV-XXXX-XXXX).');
  }

  const now = params.now ?? Date.now();
  const explicitExp =
    params.expiresInDays && params.expiresInDays > 0
      ? now + params.expiresInDays * 24 * 60 * 60 * 1000
      : user.expiresAt;

  const payload: DeviceActivationPayload = {
    v: 1,
    uid: user.id,
    name: user.name,
    did: cleanDeviceId,
    perms: [...user.permissions],
    sm: user.scopeMode === 'restricted' ? 'restricted' : 'all',
    sids: user.scopeMode === 'restricted' ? [...(user.allowedSubjectIds ?? [])] : [],
    gids: user.scopeMode === 'restricted' ? [...(user.allowedGradeIds ?? [])] : [],
    iat: now,
    ...(explicitExp ? { exp: explicitExp } : {}),
    cp: user.codePrefix,
    cs: user.codeSalt,
    ch: user.codeHash,
  };

  const encoder = new TextEncoder();
  const payloadB64 = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const sigBytes = ed.sign(
    encoder.encode(payloadB64),
    ed.etc.hexToBytes(security.signingPrivateKeyHex)
  );
  const sigB64 = bytesToBase64Url(sigBytes);
  const token = `${DEVICE_ACTIVATION_PREFIX}${payloadB64}.${sigB64}`;

  const nextUsers = [...security.adminUsers];
  nextUsers[userIdx] = {
    ...user,
    deviceBound: true,
    lastActivatedDeviceId: cleanDeviceId,
    updatedAt: now,
  };

  return {
    token,
    updatedSecurity: {
      ...security,
      adminUsers: nextUsers,
    },
  };
}

export function verifyDeviceActivationToken(
  security: AdminSecurityConfig | undefined,
  rawToken: string,
  currentDeviceId: string | undefined,
  now = Date.now()
):
  | { ok: true; payload: DeviceActivationPayload }
  | {
      ok: false;
      reason: 'invalid_token' | 'device_mismatch' | 'expired' | 'suspended';
      message: string;
    } {
  const trimmed = rawToken.trim();
  if (!trimmed.startsWith(DEVICE_ACTIVATION_PREFIX)) {
    return {
      ok: false,
      reason: 'invalid_token',
      message: 'صيغة مفتاح التفعيل غير صحيحة.',
    };
  }
  if (!security?.signingPublicKeyHex) {
    return {
      ok: false,
      reason: 'invalid_token',
      message: 'هذا التطبيق لا يحتوي على مفتاح التحقق الخاص بالمشرف العام.',
    };
  }
  if (!currentDeviceId) {
    return {
      ok: false,
      reason: 'device_mismatch',
      message: 'تعذر التحقق من معرّف هذا الجهاز.',
    };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[1] || !parts[2]) {
    return {
      ok: false,
      reason: 'invalid_token',
      message: 'مفتاح التفعيل غير مكتمل أو تالف.',
    };
  }

  try {
    const [, payloadB64, sigB64] = parts;
    const msgBytes = new TextEncoder().encode(payloadB64);
    const sigBytes = base64UrlToBytes(sigB64);
    const pubBytes = ed.etc.hexToBytes(security.signingPublicKeyHex);
    const sigValid = ed.verify(sigBytes, msgBytes, pubBytes);
    if (!sigValid) {
      return {
        ok: false,
        reason: 'invalid_token',
        message: 'مفتاح التفعيل غير صالح أو تم تعديله.',
      };
    }

    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as DeviceActivationPayload;
    if (!parsed || parsed.v !== 1 || !parsed.uid || !parsed.did || !Array.isArray(parsed.perms)) {
      return {
        ok: false,
        reason: 'invalid_token',
        message: 'بيانات مفتاح التفعيل غير صالحة.',
      };
    }

    if (normalizeDeviceId(parsed.did) !== normalizeDeviceId(currentDeviceId)) {
      return {
        ok: false,
        reason: 'device_mismatch',
        message: 'مفتاح التفعيل هذا مخصص لجهاز آخر ولا يطابق رقم هذا الجهاز.',
      };
    }

    if (parsed.exp && parsed.exp <= now) {
      return {
        ok: false,
        reason: 'expired',
        message: 'انتهت صلاحية مفتاح التفعيل هذا. راجع المشرف العام.',
      };
    }

    const account = security.adminUsers.find((u) => u.id === parsed.uid);
    if (account) {
      if (account.status !== 'active') {
        return {
          ok: false,
          reason: 'suspended',
          message: 'تم إيقاف صلاحية هذا الحساب من قِبل المشرف العام.',
        };
      }
      if (account.expiresAt && account.expiresAt <= now) {
        return {
          ok: false,
          reason: 'expired',
          message: 'انتهت مدة صلاحية هذا الحساب. راجع المشرف العام.',
        };
      }
    }

    return { ok: true, payload: parsed };
  } catch {
    return {
      ok: false,
      reason: 'invalid_token',
      message: 'تعذر قراءة مفتاح التفعيل. تأكد من نسخه كاملاً.',
    };
  }
}

export async function verifyAdminLoginAttempt(
  security: AdminSecurityConfig | undefined,
  rawCodeOrToken: string,
  deviceContext?: {
    deviceId?: string;
    activatedTokens?: string[];
  },
  now = Date.now()
): Promise<AdminLoginAttemptResult> {
  if (!security || !security.ownerPasscodeHash || !security.ownerPasscodeSalt) {
    return {
      ok: false,
      reason: 'invalid_code',
      message: 'لم يتم إعداد رمز المشرف العام بعد.',
    };
  }
  const cleanCode = normalizeAccessCode(rawCodeOrToken);
  if (!cleanCode) {
    return {
      ok: false,
      reason: 'invalid_code',
      message: 'أدخل رمز الدخول للمتابعة.',
    };
  }

  // 1. Check if user pasted a signed Device Activation Token (RQACT...)
  if (cleanCode.startsWith(DEVICE_ACTIVATION_PREFIX)) {
    const tokenRes = verifyDeviceActivationToken(security, cleanCode, deviceContext?.deviceId, now);
    if (!tokenRes.ok) {
      return {
        ok: false,
        reason: tokenRes.reason,
        message: tokenRes.message,
      };
    }

    const { payload } = tokenRes;
    const idx = security.adminUsers.findIndex((u) => u.id === payload.uid);
    const account = idx >= 0 ? security.adminUsers[idx] : undefined;
    let nextSecurity = security;
    if (idx >= 0 && account) {
      const updatedUsers = [...security.adminUsers];
      updatedUsers[idx] = {
        ...account,
        lastActivatedDeviceId: payload.did,
        usageCount: (account.usageCount ?? 0) + 1,
        lastUsedAt: now,
        updatedAt: now,
      };
      nextSecurity = { ...security, adminUsers: updatedUsers };
    } else if (payload.cs && payload.ch) {
      // Automatically provision the activated delegated account on this teacher's device
      const syncedAccount: AdminUserAccount = {
        id: payload.uid,
        name: payload.name,
        codePrefix: payload.cp || 'RQ-••••',
        codeSalt: payload.cs,
        codeHash: payload.ch,
        permissions: [...payload.perms],
        scopeMode: payload.sm,
        allowedSubjectIds: [...payload.sids],
        allowedGradeIds: [...payload.gids],
        deviceBound: true,
        lastActivatedDeviceId: payload.did,
        status: 'active',
        expiresAt: payload.exp,
        usageCount: 1,
        lastUsedAt: now,
        createdAt: payload.iat,
        updatedAt: now,
      };
      nextSecurity = {
        ...security,
        adminUsers: [syncedAccount, ...security.adminUsers.filter((u) => u.id !== payload.uid)],
      };
    }

    return {
      ok: true,
      session: {
        role: 'admin_user',
        userId: payload.uid,
        displayName: account?.name ?? payload.name,
        permissions: account ? [...account.permissions] : [...payload.perms],
        scopeMode: account ? account.scopeMode ?? 'all' : payload.sm,
        allowedSubjectIds: account ? [...(account.allowedSubjectIds ?? [])] : [...payload.sids],
        allowedGradeIds: account ? [...(account.allowedGradeIds ?? [])] : [...payload.gids],
        authenticatedAt: now,
      },
      updatedSecurity: nextSecurity,
      newlyActivatedToken: cleanCode,
    };
  }

  // 2. Check Owner Master Passcode (always unrestricted by device)
  const isOwner = await verifyPasscodeHash(
    cleanCode,
    security.ownerPasscodeSalt,
    security.ownerPasscodeHash
  );
  if (isOwner) {
    let nextSecurity = security;
    if (!security.signingPrivateKeyHex) {
      const derived = await deriveOwnerSigningKeypair(cleanCode, security.ownerPasscodeSalt);
      if (
        !security.signingPublicKeyHex ||
        timingSafeEqualStrings(derived.signingPublicKeyHex, security.signingPublicKeyHex)
      ) {
        nextSecurity = {
          ...security,
          signingPublicKeyHex: derived.signingPublicKeyHex,
          signingPrivateKeyHex: derived.signingPrivateKeyHex,
        };
      }
    }

    return {
      ok: true,
      session: {
        role: 'owner',
        displayName: security.ownerName || 'المشرف العام',
        permissions: [...ALL_ADMIN_PERMISSIONS],
        authenticatedAt: now,
      },
      updatedSecurity: nextSecurity,
    };
  }

  // 3. Check Delegated Admin User Personal Code
  for (let i = 0; i < security.adminUsers.length; i++) {
    const account = security.adminUsers[i];
    const matches = await verifyPasscodeHash(cleanCode, account.codeSalt, account.codeHash);
    if (!matches) continue;

    if (account.status !== 'active') {
      return {
        ok: false,
        reason: 'suspended',
        message: 'تم إيقاف هذا الحساب مؤقتاً. راجع المشرف العام.',
      };
    }
    if (account.expiresAt && account.expiresAt <= now) {
      return {
        ok: false,
        reason: 'expired',
        message: 'انتهت مدة صلاحية هذا الرمز. راجع المشرف العام.',
      };
    }

    if (account.deviceBound) {
      const storedTokens = deviceContext?.activatedTokens ?? [];
      const hasMatchingDeviceToken = storedTokens.some((tok) => {
        const check = verifyDeviceActivationToken(security, tok, deviceContext?.deviceId, now);
        return check.ok && check.payload.uid === account.id;
      });
      if (!hasMatchingDeviceToken) {
        return {
          ok: false,
          reason: 'device_activation_required',
          message:
            'هذا الحساب مقيد بجهاز واحد ولم يُفعَّل على هذا الجهاز بعد. أرسل «رقم هذا الجهاز» للمشرف العام للحصول على مفتاح التفعيل الخاص بجهازك.',
        };
      }
    }

    const updatedUsers = [...security.adminUsers];
    updatedUsers[i] = {
      ...account,
      usageCount: (account.usageCount ?? 0) + 1,
      lastUsedAt: now,
      updatedAt: now,
    };

    return {
      ok: true,
      session: {
        role: 'admin_user',
        userId: account.id,
        displayName: account.name,
        permissions: [...account.permissions],
        scopeMode: account.scopeMode ?? 'all',
        allowedSubjectIds: [...(account.allowedSubjectIds ?? [])],
        allowedGradeIds: [...(account.allowedGradeIds ?? [])],
        authenticatedAt: now,
      },
      updatedSecurity: {
        ...security,
        adminUsers: updatedUsers,
      },
    };
  }

  return {
    ok: false,
    reason: 'invalid_code',
    message: 'رمز الدخول غير صحيح، أو أن الصلاحية موقوفة أو منتهية. راجع المشرف العام.',
  };
}

export async function verifyAdminAccessCode(
  security: AdminSecurityConfig | undefined,
  rawCode: string,
  now = Date.now(),
  deviceContext?: {
    deviceId?: string;
    activatedTokens?: string[];
  }
): Promise<{ session: AdminSession; updatedSecurity: AdminSecurityConfig } | null> {
  const res = await verifyAdminLoginAttempt(security, rawCode, deviceContext, now);
  if (!res.ok) return null;
  return {
    session: res.session,
    updatedSecurity: res.updatedSecurity,
  };
}

async function ensureUniqueCode(
  security: AdminSecurityConfig,
  candidateCode: string,
  ignoreUserId?: string
): Promise<void> {
  const matchesOwner = await verifyPasscodeHash(
    candidateCode,
    security.ownerPasscodeSalt,
    security.ownerPasscodeHash
  );
  if (matchesOwner) {
    throw new Error('لا يمكن استخدام رمز المشرف العام نفسه لمستخدم إداري آخر.');
  }

  for (const user of security.adminUsers) {
    if (ignoreUserId && user.id === ignoreUserId) continue;
    const matchesUser = await verifyPasscodeHash(candidateCode, user.codeSalt, user.codeHash);
    if (matchesUser) {
      throw new Error('هذا الرمز مخصص بالفعل لمستخدم إداري آخر. اختر رمزاً مختلفاً.');
    }
  }
}

export async function createAdminUserAccount(
  security: AdminSecurityConfig,
  input: {
    name: string;
    note?: string;
    permissions: AdminPermission[];
    scopeMode?: 'all' | 'restricted';
    allowedSubjectIds?: string[];
    allowedGradeIds?: string[];
    deviceBound?: boolean;
    customCode?: string;
    expiresInDays?: number | null;
    now?: number;
  }
): Promise<{
  updatedSecurity: AdminSecurityConfig;
  account: AdminUserAccount;
  plainCode: string;
}> {
  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    throw new Error('اكتب اسم المستخدم الإداري (حرفان على الأقل).');
  }
  const uniquePerms = Array.from(new Set(input.permissions));
  if (uniquePerms.length === 0) {
    throw new Error('اختر صلاحية واحدة على الأقل لهذا المستخدم.');
  }

  const scopeMode: 'all' | 'restricted' = input.scopeMode === 'restricted' ? 'restricted' : 'all';
  const allowedSubjectIds =
    scopeMode === 'restricted' ? Array.from(new Set(input.allowedSubjectIds ?? [])) : [];
  const allowedGradeIds =
    scopeMode === 'restricted' ? Array.from(new Set(input.allowedGradeIds ?? [])) : [];

  if (scopeMode === 'restricted' && allowedSubjectIds.length === 0 && allowedGradeIds.length === 0) {
    throw new Error('اختر مادة أو صفاً دراسياً واحداً على الأقل عند تفعيل التقييد.');
  }

  const plainCode = input.customCode?.trim()
    ? normalizeAccessCode(input.customCode)
    : generatePersonalAccessCode();

  if (input.customCode?.trim()) {
    const codeErr = validateNewPasscode(plainCode);
    if (codeErr) {
      throw new Error(codeErr);
    }
  }

  await ensureUniqueCode(security, plainCode);

  const now = input.now ?? Date.now();
  const salt = generateSaltHex();
  const hash = await derivePasscodeHash(plainCode, salt);
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? now + input.expiresInDays * 24 * 60 * 60 * 1000
      : undefined;

  const account: AdminUserAccount = {
    id: createEntityId('adm'),
    name: cleanName,
    note: input.note?.trim() || undefined,
    codePrefix: maskCodePrefix(plainCode),
    codeSalt: salt,
    codeHash: hash,
    permissions: uniquePerms,
    scopeMode,
    allowedSubjectIds,
    allowedGradeIds,
    deviceBound: input.deviceBound ?? false,
    status: 'active',
    expiresAt,
    usageCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const secured = ensureOwnerSigningKeys(security);

  return {
    updatedSecurity: {
      ...secured,
      adminUsers: [account, ...secured.adminUsers],
    },
    account,
    plainCode,
  };
}

export async function regenerateAdminUserCode(
  security: AdminSecurityConfig,
  userId: string,
  customCode?: string,
  now = Date.now()
): Promise<{
  updatedSecurity: AdminSecurityConfig;
  account: AdminUserAccount;
  plainCode: string;
}> {
  const idx = security.adminUsers.findIndex((u) => u.id === userId);
  if (idx < 0) {
    throw new Error('المستخدم الإداري غير موجود.');
  }

  const plainCode = customCode?.trim()
    ? normalizeAccessCode(customCode)
    : generatePersonalAccessCode();

  if (customCode?.trim()) {
    const codeErr = validateNewPasscode(plainCode);
    if (codeErr) {
      throw new Error(codeErr);
    }
  }

  await ensureUniqueCode(security, plainCode, userId);

  const salt = generateSaltHex();
  const hash = await derivePasscodeHash(plainCode, salt);
  const updatedAccount: AdminUserAccount = {
    ...security.adminUsers[idx],
    codePrefix: maskCodePrefix(plainCode),
    codeSalt: salt,
    codeHash: hash,
    updatedAt: now,
  };

  const nextUsers = [...security.adminUsers];
  nextUsers[idx] = updatedAccount;

  return {
    updatedSecurity: {
      ...security,
      adminUsers: nextUsers,
    },
    account: updatedAccount,
    plainCode,
  };
}

export async function changeOwnAdminUserCode(
  security: AdminSecurityConfig,
  params: {
    userId: string;
    newCode: string;
    confirmCode: string;
    fallbackSession?: Extract<AdminSession, { role: 'admin_user' }>;
    fallbackDeviceId?: string;
  },
  now = Date.now()
): Promise<{
  updatedSecurity: AdminSecurityConfig;
  account: AdminUserAccount;
}> {
  const cleanCode = normalizeAccessCode(params.newCode);
  const codeErr = validateNewPasscode(cleanCode, params.confirmCode);
  if (codeErr) {
    throw new Error(codeErr);
  }

  await ensureUniqueCode(security, cleanCode, params.userId);

  const idx = security.adminUsers.findIndex((u) => u.id === params.userId);
  if (idx < 0 && !params.fallbackSession) {
    throw new Error('حساب المستخدم الإداري غير موجود.');
  }

  const salt = generateSaltHex();
  const hash = await derivePasscodeHash(cleanCode, salt);
  const prefix = maskCodePrefix(cleanCode);

  if (idx >= 0) {
    const existing = security.adminUsers[idx];
    if (existing.status !== 'active') {
      throw new Error('تم إيقاف هذا الحساب مؤقتاً ولا يمكن تغيير رمزه.');
    }
    const updatedAccount: AdminUserAccount = {
      ...existing,
      codePrefix: prefix,
      codeSalt: salt,
      codeHash: hash,
      updatedAt: now,
    };
    const nextUsers = [...security.adminUsers];
    nextUsers[idx] = updatedAccount;
    return {
      updatedSecurity: {
        ...security,
        adminUsers: nextUsers,
      },
      account: updatedAccount,
    };
  }

  const sess = params.fallbackSession!;
  const syncedAccount: AdminUserAccount = {
    id: sess.userId,
    name: sess.displayName,
    codePrefix: prefix,
    codeSalt: salt,
    codeHash: hash,
    permissions: [...sess.permissions],
    scopeMode: sess.scopeMode,
    allowedSubjectIds: [...sess.allowedSubjectIds],
    allowedGradeIds: [...sess.allowedGradeIds],
    deviceBound: Boolean(params.fallbackDeviceId),
    lastActivatedDeviceId: params.fallbackDeviceId,
    status: 'active',
    usageCount: 1,
    lastUsedAt: now,
    createdAt: sess.authenticatedAt,
    updatedAt: now,
  };

  return {
    updatedSecurity: {
      ...security,
      adminUsers: [syncedAccount, ...security.adminUsers],
    },
    account: syncedAccount,
  };
}

export function updateAdminUserAccount(
  security: AdminSecurityConfig,
  userId: string,
  patch: {
    name?: string;
    note?: string;
    permissions?: AdminPermission[];
    scopeMode?: 'all' | 'restricted';
    allowedSubjectIds?: string[];
    allowedGradeIds?: string[];
    deviceBound?: boolean;
    status?: 'active' | 'suspended';
    expiresAt?: number | null;
  },
  now = Date.now()
): AdminSecurityConfig {
  const nextUsers = security.adminUsers.map((user) => {
    if (user.id !== userId) return user;
    const nextPerms =
      patch.permissions && patch.permissions.length > 0
        ? Array.from(new Set(patch.permissions))
        : user.permissions;
    const nextScopeMode = patch.scopeMode ?? user.scopeMode ?? 'all';
    const nextSubjectIds =
      nextScopeMode === 'restricted'
        ? Array.from(new Set(patch.allowedSubjectIds ?? user.allowedSubjectIds ?? []))
        : [];
    const nextGradeIds =
      nextScopeMode === 'restricted'
        ? Array.from(new Set(patch.allowedGradeIds ?? user.allowedGradeIds ?? []))
        : [];

    return {
      ...user,
      name: patch.name !== undefined ? patch.name.trim() || user.name : user.name,
      note: patch.note !== undefined ? patch.note.trim() || undefined : user.note,
      permissions: nextPerms,
      scopeMode: nextScopeMode,
      allowedSubjectIds: nextSubjectIds,
      allowedGradeIds: nextGradeIds,
      deviceBound: patch.deviceBound !== undefined ? patch.deviceBound : user.deviceBound,
      status: patch.status ?? user.status,
      expiresAt: patch.expiresAt === null ? undefined : patch.expiresAt ?? user.expiresAt,
      updatedAt: now,
    };
  });

  return {
    ...security,
    adminUsers: nextUsers,
  };
}

export function deleteAdminUserAccount(
  security: AdminSecurityConfig,
  userId: string
): AdminSecurityConfig {
  return {
    ...security,
    adminUsers: security.adminUsers.filter((u) => u.id !== userId),
  };
}

export function hasAdminPermission(
  session: AdminSession | null,
  required: AdminPermission | 'owner_only'
): boolean {
  if (!session) return false;
  if (session.role === 'owner') return true;
  if (required === 'owner_only') return false;
  return session.permissions.includes(required);
}

export function isSubjectAllowedForSession(
  session: AdminSession | null,
  subjectId: string,
  allGrades: Grade[]
): boolean {
  if (!session) return false;
  if (session.role === 'owner') return true;
  if (session.scopeMode !== 'restricted') return true;
  if (session.allowedSubjectIds.includes(subjectId)) return true;
  return allGrades.some(
    (g) => g.subjectId === subjectId && session.allowedGradeIds.includes(g.id)
  );
}

export function isGradeAllowedForSession(
  session: AdminSession | null,
  gradeId: string,
  allGrades: Grade[]
): boolean {
  if (!session) return false;
  if (session.role === 'owner') return true;
  if (session.scopeMode !== 'restricted') return true;
  if (session.allowedGradeIds.length > 0) {
    return session.allowedGradeIds.includes(gradeId);
  }
  const grade = allGrades.find((g) => g.id === gradeId);
  if (!grade) return false;
  return session.allowedSubjectIds.includes(grade.subjectId);
}

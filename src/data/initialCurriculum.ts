/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CurriculumSnapshot } from '../core/types';
import defaultCurriculumJson from './defaultCurriculum.json';

/**
 * المنهج الافتراضي المعتمد للمنصة (الجغرافيا - الصف الخامس: الجغرافية الإقتصادية في اليمن / الزراعة والرعي).
 * يتم تحميله تلقائياً عند تشغيل التطبيق لأول مرة أو عند استعادة المنهج الافتراضي من لوحة الإدارة.
 */
export const INITIAL_CURRICULUM: CurriculumSnapshot =
  defaultCurriculumJson as CurriculumSnapshot;

// Alias maintained for internal compatibility across storage & test helpers
export const INITIAL_DEMO_CURRICULUM: CurriculumSnapshot = INITIAL_CURRICULUM;

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SCHEMA_VERSION } from '../core/storage';
import type { CurriculumSnapshot } from '../core/types';

const BASE_TIME = 1764500000000;

/**
 * بيانات أولية تجريبية واضحة لمادة التاريخ للصف الخامس.
 * هذه البيانات مستقلة تماماً عن النواة البرمجية ويمكن حذفها أو استبدالها
 * من لوحة إدارة المحتوى دون أي تعديل على الشيفرة البرمجية.
 */
export const INITIAL_DEMO_CURRICULUM: CurriculumSnapshot = {
  schemaVersion: SCHEMA_VERSION,
  exportedAt: BASE_TIME,
  subjects: [
    {
      id: 'subj_history_demo',
      name: 'التاريخ',
      description: 'مادة التاريخ — محتوى تجريبي أولي لاستكشاف المنصة، ويمكنك تعديله أو إضافة مواد جديدة من لوحة الإدارة.',
      accentColor: '#3287B8',
      iconName: 'Compass',
      order: 0,
      isDemo: true,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ],
  grades: [
    {
      id: 'grade_5_history',
      subjectId: 'subj_history_demo',
      name: 'الصف الخامس',
      description: 'المستوى الخامس الابتدائي — هيكل جاهز لإضافة وحدات ودروس المنهج.',
      order: 0,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ],
  units: [
    {
      id: 'unit_demo_intro',
      gradeId: 'grade_5_history',
      title: 'وحدة تجريبية: كيف نستكشف التاريخ؟',
      description: 'وحدة تجريبية توضح طريقة عرض الدروس وتجربة أنواع الأسئلة الستة قبل إدخال محتوى المنهج الرسمي.',
      order: 0,
      isDemo: true,
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ],
  lessons: [
    {
      id: 'lesson_demo_sources',
      unitId: 'unit_demo_intro',
      title: 'درس تجريبي 1: مصادر دراسة التاريخ والزمن',
      summary: 'نتعرف في هذا الدرس التجريبي على معنى المصادر التاريخية وكيف تساعدنا الآثار والمخطوطات في فهم الماضي.',
      order: 0,
      estimatedMinutes: 5,
      isDemo: true,
      learningCards: [
        {
          id: 'card_demo_1',
          title: 'ما هي المصادر التاريخية؟',
          body: 'هي الأدلة والآثار التي تركها الإنسان في الماضي وتساعدنا على معرفة كيف عاش الناس، مثل النقوش والمخطوطات والأواني الفخارية.',
          keyTakeaway: 'المصادر الأولية كُتبت أو صُنعت في نفس زمن الحدث التاريخي.',
          mediaUrl: '/src/assets/images/demo_scroll_manuscript_1796069849656.jpg',
        },
        {
          id: 'card_demo_2',
          title: 'قياس الزمن وترتيب الأحداث',
          body: 'يعتمد المؤرخون على خط الزمن لترتيب الأحداث من الأقدم إلى الأحدث، واستخدم القدماء أدوات مثل الساعة الشمسية لمتابعة الوقت.',
          keyTakeaway: 'الترتيب الزمني يساعدنا على فهم سبب حدوث الوقائع وتتابعها.',
          mediaUrl: '/src/assets/images/demo_sun_sundial_1796069851275.jpg',
        },
      ],
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: 'lesson_demo_tools',
      unitId: 'unit_demo_intro',
      title: 'درس تجريبي 2: أدوات الباحث والرحالة',
      summary: 'درس تجريبي قصير يستعرض أدوات الاستكشاف والبحث في المواقع الأثرية والرحلات.',
      order: 1,
      estimatedMinutes: 4,
      isDemo: true,
      learningCards: [
        {
          id: 'card_demo_3',
          title: 'أدوات الاستكشاف والتنقيب',
          body: 'تساعد البوصلة والخرائط الرحالة على تحديد الاتجاهات، بينما يدرس علماء الآثار الفخار والأدوات القديمة لفهم الحضارات.',
          keyTakeaway: 'كل أثر مادي يخبرنا قصة حقيقية عن حياة الأجداد.',
          mediaUrl: '/src/assets/images/demo_compass_navigation_1796069849893.jpg',
        },
      ],
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ],
  questions: [
    // 1. Multiple Choice
    {
      id: 'q_demo_mc',
      lessonId: 'lesson_demo_sources',
      type: 'multiple_choice',
      prompt: '[سؤال تجريبي] أيٌّ مما يلي يُعد من المصادر المادية الأثرية التي يدرسها الباحث؟',
      explanation: 'الأواني الفخارية القديمة مصنوعات أثرية باقية من الماضي وتُعد مصدراً مادياً موثوقاً.',
      difficulty: 'easy',
      points: 10,
      order: 0,
      payload: {
        options: [
          { id: 'opt_1', text: 'الأواني الفخارية والنقوش القديمة' },
          { id: 'opt_2', text: 'الأخبار اليومية غير الموثقة' },
          { id: 'opt_3', text: 'القصص الخيالية الحديثة' },
        ],
        correctOptionId: 'opt_1',
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // 2. True / False
    {
      id: 'q_demo_tf',
      lessonId: 'lesson_demo_sources',
      type: 'true_false',
      prompt: '[سؤال تجريبي] يساعد خط الزمن على ترتيب الأحداث التاريخية من الأقدم إلى الأحدث.',
      explanation: 'نعم، خط الزمن أداة أساسية تُظهر تسلسل الأحداث التاريخية بوضوح.',
      difficulty: 'easy',
      points: 10,
      order: 1,
      payload: {
        correctAnswer: true,
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // 3. Order Events
    {
      id: 'q_demo_order',
      lessonId: 'lesson_demo_sources',
      type: 'order_events',
      prompt: '[سؤال تجريبي] رتّب خطوات عمل المؤرخ عند دراسة حدث قديم من البداية إلى النهاية:',
      explanation: 'يبدأ المؤرخ بجمع المصادر ثم يتحقق من صحتها وأخيراً يدوّن القصة التاريخية.',
      difficulty: 'medium',
      points: 15,
      order: 2,
      payload: {
        items: [
          { id: 'ev_1', text: 'جمع المصادر والآثار المتعلقة بالحدث' },
          { id: 'ev_2', text: 'فحص المصادر والتأكد من صحتها' },
          { id: 'ev_3', text: 'ترتيب الأحداث وكتابة الخلاصة التاريخية' },
        ],
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // 4. Matching
    {
      id: 'q_demo_match',
      lessonId: 'lesson_demo_sources',
      type: 'matching',
      prompt: '[سؤال تجريبي] صِل كل أداة أو مصدر تاريخي بوظيفته المناسبة:',
      explanation: 'المخطوطة تحفظ الكتابات القديمة، والساعة الشمسية تقيس الوقت، والفخار يكشف حياة الناس اليومية.',
      difficulty: 'medium',
      points: 15,
      order: 3,
      payload: {
        pairs: [
          { id: 'p_1', left: 'المخطوطات', right: 'حفظ النصوص والكتابات القديمة' },
          { id: 'p_2', left: 'الساعة الشمسية', right: 'معرفة الوقت بالاعتماد على الظل' },
          { id: 'p_3', left: 'الأواني الفخارية', right: 'دراسة أدوات المعيشة القديمة' },
        ],
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // 5. Fill in the blank
    {
      id: 'q_demo_fill',
      lessonId: 'lesson_demo_sources',
      type: 'fill_blank',
      prompt: '[سؤال تجريبي] تُسمى المصادر التي كُتبت أو صُنعت في نفس زمن الحدث بالمصادر ______.',
      explanation: 'المصادر الأولية هي التي عاصرت الحدث التاريخي نفسه مثل النقوش والوثائق المعاصرة.',
      difficulty: 'medium',
      points: 10,
      order: 4,
      payload: {
        acceptedAnswers: ['الاولية', 'الأولية'],
        wordBank: ['الأولية', 'الخيالية', 'المستقبلية'],
        caseSensitive: false,
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // 6. Image Choice
    {
      id: 'q_demo_img',
      lessonId: 'lesson_demo_sources',
      type: 'image_choice',
      prompt: '[سؤال تجريبي] اختر الصورة التي تمثل أداة استُخدمت في الماضي لقياس الوقت:',
      explanation: 'الساعة الشمسية تستخدم ظل الشمس على قرص مرقّم لمعرفة ساعات النهار.',
      difficulty: 'easy',
      points: 10,
      order: 5,
      payload: {
        options: [
          {
            id: 'img_1',
            label: 'مخطوطة ورقية',
            imageUrl: '/src/assets/images/demo_scroll_manuscript_1796069849656.jpg',
          },
          {
            id: 'img_2',
            label: 'الساعة الشمسية',
            imageUrl: '/src/assets/images/demo_sun_sundial_1796069851275.jpg',
          },
          {
            id: 'img_3',
            label: 'إناء فخاري',
            imageUrl: '/src/assets/images/demo_clay_vessel_1796069850295.jpg',
          },
          {
            id: 'img_4',
            label: 'البوصلة',
            imageUrl: '/src/assets/images/demo_compass_navigation_1796069849893.jpg',
          },
        ],
        correctOptionId: 'img_2',
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    // Second lesson sample questions so Unit Challenge has multi-lesson coverage
    {
      id: 'q_demo_tools_1',
      lessonId: 'lesson_demo_tools',
      type: 'multiple_choice',
      prompt: '[سؤال تجريبي] ما الأداة التي تساعد الرحالة على تحديد الاتجاهات؟',
      explanation: 'تساعد البوصلة على معرفة الاتجاهات الأربعة بدقة أثناء السفر والاستكشاف.',
      difficulty: 'easy',
      points: 10,
      order: 0,
      payload: {
        options: [
          { id: 't_opt_1', text: 'البوصلة' },
          { id: 't_opt_2', text: 'الوعاء الفخاري' },
          { id: 't_opt_3', text: 'المخطوطة' },
        ],
        correctOptionId: 't_opt_1',
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
    {
      id: 'q_demo_tools_2',
      lessonId: 'lesson_demo_tools',
      type: 'image_choice',
      prompt: '[سؤال تجريبي] أي صورة تظهر قطعة فخارية أثرية؟',
      explanation: 'الإناء الفخاري المزخرف مثال واضح على القطع الأثرية التي يكشفها المنقّبون.',
      difficulty: 'easy',
      points: 10,
      order: 1,
      payload: {
        options: [
          {
            id: 't_img_1',
            label: 'إناء فخاري',
            imageUrl: '/src/assets/images/demo_clay_vessel_1796069850295.jpg',
          },
          {
            id: 't_img_2',
            label: 'بوصلة',
            imageUrl: '/src/assets/images/demo_compass_navigation_1796069849893.jpg',
          },
        ],
        correctOptionId: 't_img_1',
      },
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
    },
  ],
};

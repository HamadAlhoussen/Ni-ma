import type {
  AcceptanceSource,
  Activity,
  Batch,
  BatchStatus,
  ClaimStatus,
  FoodType,
  OrgType,
  Role,
  TransportType,
  UserStatus,
  Vehicle,
} from '@workspace/api-client-react';

export type Tone = 'green' | 'done' | 'gold' | 'red' | 'gray';
export interface Status {
  label: string;
  tone: Tone;
}

export const ROLE_HOME: Record<Role, string> = {
  donor: '/donor',
  charity: '/charity',
  admin: '/admin',
};

export const DONOR_TYPES: Record<string, string> = {
  wedding_hall: 'صالة أفراح',
  restaurant: 'مطعم',
  caterer: 'شركة ضيافة',
};

export const ORG_TYPES: Record<OrgType, string> = {
  donor: 'متبرع',
  charity: 'جمعية خيرية',
};

export const FOOD_TYPES: Record<FoodType, string> = {
  packaged: 'أغذية مغلفة',
  dry: 'أغذية جافة',
  bakery: 'مخبوزات',
  cooked: 'وجبات مطبوخة',
};

export const TRANSPORT_TYPES: Record<TransportType, string> = {
  bicycle: 'دراجة',
  car: 'سيارة',
  van: 'فان',
  refrigerated: 'مركبة مبردة',
};

export const BATCH_STATUS: Record<BatchStatus, Status> = {
  available: { label: 'متاح', tone: 'green' },
  reserved: { label: 'محجوز', tone: 'gold' },
  collected: { label: 'تم الاستلام', tone: 'done' },
  expired: { label: 'منتهي', tone: 'gray' },
  fallback: { label: 'مسار بديل', tone: 'gold' },
  cancelled: { label: 'ملغى', tone: 'red' },
};

export const CLAIM_STATUS: Record<ClaimStatus, Status> = {
  reserved: { label: 'حجز نشط', tone: 'gold' },
  collected: { label: 'تم الاستلام', tone: 'done' },
  cancelled: { label: 'ملغى', tone: 'red' },
  expired: { label: 'انتهت المهلة', tone: 'gray' },
};

export const USER_STATUS: Record<UserStatus, Status> = {
  pending: { label: 'بانتظار التفعيل', tone: 'gold' },
  active: { label: 'مفعّل', tone: 'green' },
  rejected: { label: 'مرفوض', tone: 'red' },
  blocked: { label: 'محظور', tone: 'red' },
};

export const batchStatus = (batch: Batch): Status =>
  batch.isSafetyHold
    ? { label: 'معلّق للسلامة', tone: 'red' }
    : BATCH_STATUS[batch.status];

export const isOpenBatch = (batch: Batch) =>
  batch.status === 'available' ||
  batch.status === 'reserved' ||
  batch.status === 'fallback';

export function vehicleStatus(vehicle: Vehicle): Status {
  if (!vehicle.isActive) return { label: 'معطّلة', tone: 'gray' };
  if (vehicle.isBusy) return { label: 'مشغولة بحجز', tone: 'gold' };
  if (!vehicle.isAvailable) return { label: 'غير متاحة', tone: 'gray' };
  return { label: 'متاحة', tone: 'green' };
}

export const SOURCES: Record<AcceptanceSource, string> = {
  charity_app: 'حجز من المنصة',
  admin_phone: 'موافقة هاتفية سجّلتها الإدارة',
  admin_whatsapp: 'موافقة عبر واتساب سجّلتها الإدارة',
};

const ENTITIES: Record<string, string> = {
  batch: 'دفعة',
  food_batch: 'دفعة',
  claim: 'حجز',
  organization: 'منشأة',
  donor: 'متبرع',
  charity: 'جمعية',
  user: 'حساب',
  vehicle: 'وسيلة نقل',
  sponsor: 'راعٍ',
  sponsorship: 'رعاية',
  notification: 'إشعار',
};

const VERBS: [RegExp, string][] = [
  [/clear/, 'رفع تعليق السلامة'],
  [/safety/, 'تعليق لأسباب السلامة'],
  [/backup/, 'تواصل مع جمعية احتياطية'],
  [/outreach|wave/, 'تواصل مع الجمعيات'],
  [/accept/, 'تسجيل موافقة'],
  [/releas/, 'تحرير حجز'],
  [/publish/, 'نشر'],
  [/creat|add/, 'إضافة'],
  [/verif/, 'توثيق'],
  [/unblock|activat|approv/, 'تفعيل'],
  [/block/, 'حظر'],
  [/reject/, 'رفض'],
  [/reserv|claim/, 'حجز'],
  [/collect|pickup/, 'استلام'],
  [/cancel/, 'إلغاء'],
  [/expir/, 'انتهاء مهلة'],
  [/hold/, 'تعليق'],
  [/fallback/, 'تحويل للمسار البديل'],
  [/login/, 'تسجيل دخول'],
  [/logout/, 'تسجيل خروج'],
  [/updat|edit|feature|status/, 'تحديث'],
];

const ACTIONS: Record<string, string> = {
  pickup_confirmed: 'توثيق الاستلام',
  funding_accrued: 'تسجيل رسوم الخدمة المستحقة',
  sponsor_saved: 'حفظ بيانات الراعي',
  agreement_saved: 'حفظ اتفاقية رعاية',
  partner_updated: 'تحديث الملف التعريفي',
  consent_granted: 'منح موافقة الظهور',
  consent_withdrawn: 'سحب موافقة الظهور',
  partner_display_enabled: 'اعتماد ظهور الشريك',
  partner_display_disabled: 'إيقاف ظهور الشريك',
  batch_published: 'نشر الدفعة',
  batch_cancelled: 'إلغاء الدفعة',
  batch_expired: 'انتهت مهلة الدفعة',
  batch_collected: 'تم الاستلام',
  claim_reserved_charity_app: 'حجز عبر المنصة',
  claim_reserved_admin_phone: 'تسجيل قبول هاتفي',
  claim_reserved_admin_whatsapp: 'تسجيل قبول عبر واتساب',
  claim_released: 'تحرير الحجز',
  claim_expired: 'انتهت مهلة الحجز',
  safety_hold_set: 'تعليق للسلامة',
  safety_hold_cleared: 'رفع تعليق السلامة',
  backup_outreach_started: 'بدء المسار البديل',
  vehicle_created: 'إضافة وسيلة نقل',
  vehicle_updated: 'تحديث وسيلة نقل',
};

/** Audit actions may arrive as Arabic text or as machine codes. */
export function activityLabel(activity: Activity): string {
  if (/[\u0600-\u06FF]/.test(activity.action)) return activity.action;
  const known = ACTIONS[activity.action];
  if (known) return known;
  const action = activity.action.toLowerCase();
  const verb = VERBS.find(([pattern]) => pattern.test(action))?.[1] ?? 'تحديث';
  const entity =
    ENTITIES[activity.entityType.toLowerCase().replace(/s$/, '')] ?? 'سجل';
  return `${verb}: ${entity}`;
}

import { getConnectPlans } from './data/connectDomain';
import type { UnitWeeklySchedule } from './data/weeklySchedule';

export const CONNECT_PLANS = [
  { id: 'connect-start', name: 'Start', pricePerMonth: 39.9, tierIndex: 0 },
  { id: 'connect-plus', name: 'Plus', pricePerMonth: 69.9, tierIndex: 1 },
  { id: 'connect-multi', name: 'Multi', pricePerMonth: 129.9, tierIndex: 2 },
  { id: 'connect-pro', name: 'Pro', pricePerMonth: 189.9, tierIndex: 3 },
  { id: 'connect-max', name: 'Max', pricePerMonth: 299.9, tierIndex: 4 },
  { id: 'connect-prime', name: 'Prime', pricePerMonth: 399.9, tierIndex: 5 },
  { id: 'connect-elite', name: 'Elite', pricePerMonth: 549.9, tierIndex: 6 },
  { id: 'connect-signature', name: 'Signature', pricePerMonth: 699.9, tierIndex: 7 },
  { id: 'connect-infinite', name: 'Infinite', pricePerMonth: 799.9, tierIndex: 8 },
] as const;

export type ConnectPlanId = string;

export const MODALITY_CATALOG = [
  'Musculação',
  'Natação',
  'Bike Indoor',
  'Hidroginástica',
  'Boxe',
  'Pilates',
  'Hatha Yoga',
  'Full Body',
  'Funcional',
  'FitDance',
] as const;

export type ModalitySlotTemplate = {
  id: string;
  modality: string;
  instructorName?: string;
  dayOfWeek: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  startTime: string;
  endTime: string;
  capacity: number;
  active: boolean;
};

export type ModalitySlotOverride = {
  id: string;
  date: string;
  kind: 'cancel' | 'extra' | 'patch';
  slotTemplateId?: string;
  modality: string;
  instructorName?: string;
  startTime: string;
  endTime: string;
  capacity?: number;
};

export type ModalityReservation = {
  id: string;
  unitId: string;
  occurrenceDate: string;
  slotTemplateId?: string;
  overrideId?: string;
  modality: string;
  instructorName?: string;
  startTime: string;
  endTime: string;
  holderName: string;
  holderUserId?: string;
  status: 'confirmed' | 'cancelled' | 'checked_in';
  reservedAt: string;
};

export const WEEKDAY_LABELS: Record<ModalitySlotTemplate['dayOfWeek'], string> = {
  mon: 'Segunda',
  tue: 'Terça',
  wed: 'Quarta',
  thu: 'Quinta',
  fri: 'Sexta',
  sat: 'Sábado',
  sun: 'Domingo',
};

export const WEEKDAY_ORDER: ModalitySlotTemplate['dayOfWeek'][] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

export type DailyPassPricingRule = {
  id: string;
  label?: string;
  daysOfWeek: ModalitySlotTemplate['dayOfWeek'][];
  startTime: string;
  endTime: string;
  modalities: string[];
  price: number;
  active: boolean;
};

export type UnitPlanSpec = {
  connectPlanId: ConnectPlanId;
  enabled: boolean;
  includedModalities: string[];
  exactOnly: boolean;
};

export type GymUnit = {
  id: string;
  /** Rede no backend; usado para política de taxas. */
  networkId?: string;
  unitName: string;
  zip?: string;
  address?: string;
  number?: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state?: string;
  openHours: string;
  weeklySchedule?: UnitWeeklySchedule;
  description: string;
  modalities: string[];
  dailyPassPrice: number;
  dailyPassActive: boolean;
  dailyPassNotes: string;
  /** Subconjunto de [modalities] liberado na diária; vazio = todas as modalidades da unidade. */
  dailyPassModalities: string[];
  dailyPassPricingRules?: DailyPassPricingRule[];
  planSpecs: UnitPlanSpec[];
  heroPhotoDataUrl: string | null;
  galleryPhotoDataUrls: string[];
  autoApproveCheckIn?: boolean;
  modalitySlotTemplates?: ModalitySlotTemplate[];
  modalitySlotOverrides?: ModalitySlotOverride[];
  instructors?: string[];
  /** Override admin (%): taxa sobre planos de assinatura nesta unidade. */
  connectFeePercentOverride?: number | null;
  /** Override admin (%): taxa sobre diárias nesta unidade. */
  dailyFeePercentOverride?: number | null;
};

/** @deprecated use GymUnit — kept for compatibility */
export type GymEstablishment = GymUnit & { networkName?: string };

export type StudentChannel = 'daily_pass' | 'connect_primary';

export type GymStudent = {
  id: string;
  unitId: string;
  name: string;
  email: string;
  channel: StudentChannel;
  connectPlanId?: ConnectPlanId;
  /** Valor mensal pago pela empresa empregadora (somado ao plano do aluno no repasse). */
  corporateBenefitPerMonth?: number;
  /** Nome fantasia da empresa empregadora (benefício corporativo). */
  companyName?: string;
  companySlug?: string;
  checkInsThisMonth: number;
  lastVisit: string;
  dailyPassesThisMonth: number;
  /** Preço pago em cada diária (R$ 19–59); se omitido, usa preço da unidade. */
  dailyPassPricePaid?: number;
};

export type CheckInLogEntry = {
  id: string;
  unitId: string;
  code: string;
  type: 'daily_pass' | 'connect_member';
  holderName: string;
  validatedAt: string;
};

export type DailyPassSale = {
  id: string;
  date: string;
  studentName: string;
  gross: number;
  feePercent: number;
  net: number;
  /** Preenchido na consolidação multi-unidade. */
  unitId?: string;
  /** Consulta saúde (app): horário do atendimento (ISO). */
  appointmentStartAt?: string;
  appointmentEndAt?: string;
  professionalName?: string;
  specialty?: string;
  /** Compensação Asaas (API): libera saque só quando `available`. */
  settlementStatus?: 'pending_payment' | 'pending_credit' | 'available' | 'reversed' | 'unlinked';
  estimatedCreditDate?: string;
  availableAt?: string;
};

export type MonthlyPayoutLine = {
  connectPlanId: ConnectPlanId;
  activeMembers: number;
  checkIns: number;
  repasseAmount: number;
};

export type MonthlyPayout = {
  monthLabel: string;
  dailyPassGross: number;
  dailyPassNet: number;
  connectRepasseTotal: number;
  totalNet: number;
  status: 'open' | 'processing' | 'paid';
  paidAt?: string;
  connectLines: MonthlyPayoutLine[];
  recentDailySales: DailyPassSale[];
};

export { CONNECT_FEE_PERCENT, DAILY_FEE_PERCENT, gymNetFromGross, platformFeeFromGross } from './data/connectFees';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function connectPlanName(id: ConnectPlanId): string {
  return getConnectPlans().find((p) => p.id === id)?.name ?? CONNECT_PLANS.find((p) => p.id === id)?.name ?? id;
}

export type UnitScope = 'single' | 'all';

/** Contatos da rede (site, redes sociais, celular para mensagem). */
export type NetworkSocialContacts = {
  website: string;
  instagram: string;
  facebook: string;
  whatsapp: string;
  tiktok: string;
  youtube: string;
  linkedin: string;
};

export type PortalViewState = {
  loggedIn: boolean;
  apiOnline: boolean;
  networkId: string;
  networkName: string;
  /** Preenchido ao carregar/salvar cadastro da rede. */
  networkLogoUrl: string | null;
  networkSocial: NetworkSocialContacts | null;
  /** Padrão global (Configurações). */
  defaultConnectFeePercent: number;
  defaultDailyFeePercent: number;
  /** Padrão global Saúde (`healthFeePercent`); no portal Saúde coincide com o repasse de consultas. */
  defaultHealthFeePercent?: number;
  /** Overrides da rede (admin): % sobre planos / diárias; null = usar padrão global. */
  networkConnectFeePercentOverride: number | null;
  networkDailyFeePercentOverride: number | null;
  activeUnitId: string;
  unitScope: UnitScope;
  units: GymUnit[];
  students: GymStudent[];
  payout: MonthlyPayout;
  payoutsByUnit: Record<string, MonthlyPayout>;
  payoutHistoryByUnit: Record<string, MonthlyPayout[]>;
  checkInLog: CheckInLogEntry[];
};

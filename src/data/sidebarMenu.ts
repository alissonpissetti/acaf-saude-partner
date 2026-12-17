export type NavIconName =
  | 'dashboard'
  | 'calendar'
  | 'sun'
  | 'layers'
  | 'scan'
  | 'users'
  | 'building'
  | 'network'
  | 'receipt'
  | 'wallet'
  | 'key'
  | 'chart'
  | 'log-out';

import type { HealthPartnerSession } from '../api/health';
import { healthAtendimentoCopy } from './portalCopy';
import { IS_HEALTH_PORTAL } from '../config';
import {
  isHealthClinicManager,
  isHealthClinicStaffOnly,
  isHealthProfessional,
} from './healthPortalAudience';

export type NavLinkItem = {
  to: string;
  label: string;
  icon: NavIconName;
  end?: boolean;
  /** Oculto quando a visão é "Todas as unidades". */
  unitOnly?: boolean;
};

export type NavBlock =
  | { kind: 'link'; item: NavLinkItem }
  | { kind: 'group'; title: string; unitOnly?: boolean; items: NavLinkItem[] };

const SIDEBAR_MENU_OPERATION: NavBlock[] = [
  { kind: 'link', item: { to: '/', label: 'Dashboard', icon: 'dashboard', end: true } },
  {
    kind: 'group',
    title: 'Operação',
    unitOnly: true,
    items: [
      { to: '/comercial/agenda', label: 'Agenda', icon: 'calendar', unitOnly: true },
      { to: '/check-in', label: 'Atendimento', icon: 'scan', unitOnly: true },
    ],
  },
  {
    kind: 'group',
    title: 'Pacientes',
    unitOnly: true,
    items: [{ to: '/comercial/alunos', label: 'Pacientes', icon: 'users', unitOnly: true }],
  },
];

/** Secretária: só operação (agenda, atendimento) e pacientes — sem dashboard, cadastro ou financeiro. */
const SIDEBAR_MENU_STAFF: NavBlock[] = SIDEBAR_MENU_OPERATION.filter(
  (block) => !(block.kind === 'link' && block.item.to === '/'),
);

const SIDEBAR_MENU_FINANCE: NavBlock[] = [
  {
    kind: 'group',
    title: 'Financeiro',
    items: [
      { to: '/financeiro/extrato', label: 'Extrato financeiro', icon: 'receipt' },
      { to: '/financeiro/previsao', label: 'Previsão financeira', icon: 'chart' },
      { to: '/financeiro/saques', label: 'Saques', icon: 'wallet' },
      { to: '/financeiro/chaves-pix', label: 'Chaves Pix', icon: 'key' },
    ],
  },
];

/** Menu legado (academia ou fallback). */
export const SIDEBAR_MENU: NavBlock[] = [
  ...SIDEBAR_MENU_OPERATION,
  {
    kind: 'group',
    title: 'Cadastro',
    items: [
      { to: '/cadastro/rede', label: 'Clínica', icon: 'network' },
      { to: '/cadastro/profissionais', label: 'Profissionais', icon: 'users' },
      { to: '/cadastro/perfil', label: 'Meu perfil', icon: 'layers' },
      { to: '/unidades', label: 'Pontos de atendimento', icon: 'building' },
    ],
  },
  ...SIDEBAR_MENU_FINANCE,
];

function buildHealthCadastroBlock(session: HealthPartnerSession | null): NavBlock | null {
  const manager = isHealthClinicManager(session);
  const professional = isHealthProfessional(session);
  const items: NavLinkItem[] = [];

  if (manager) {
    items.push(
      { to: '/cadastro/rede', label: 'Clínica', icon: 'network' },
      { to: '/cadastro/profissionais', label: 'Profissionais', icon: 'users' },
    );
  }
  if (professional) {
    items.push({ to: '/cadastro/perfil', label: 'Meu perfil', icon: 'layers' });
    if (!manager) {
      items.push({
        to: '/cadastro/vitrine',
        label: healthAtendimentoCopy.menuVitrine,
        icon: 'building',
        unitOnly: true,
      });
    }
  }

  if (items.length === 0) return null;
  return { kind: 'group', title: 'Cadastro', items };
}

/** Menu movly.saúde conforme gestor da clínica e/ou profissional. */
export function menuForHealthAudience(
  session: HealthPartnerSession | null,
  isAllUnits: boolean,
): NavBlock[] {
  if (isHealthClinicStaffOnly(session)) {
    return filterMenuForUnitScope(SIDEBAR_MENU_STAFF, isAllUnits);
  }
  const cadastro = buildHealthCadastroBlock(session);
  const blocks: NavBlock[] = [
    ...SIDEBAR_MENU_OPERATION,
    ...(cadastro ? [cadastro] : []),
    ...SIDEBAR_MENU_FINANCE,
  ];
  return filterMenuForUnitScope(blocks, isAllUnits);
}

/** Rotas que exigem visão de uma unidade (redireciona ao ativar "Todas"). */
export const UNIT_ONLY_PATHS = ['/check-in', '/comercial/agenda', '/comercial/alunos'];

export function isUnitOnlyPath(pathname: string): boolean {
  return UNIT_ONLY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function filterMenuForUnitScope(blocks: NavBlock[], isAllUnits: boolean): NavBlock[] {
  if (!isAllUnits) return blocks;

  return blocks
    .map((block) => {
      if (block.kind === 'link') {
        return block.item.unitOnly ? null : block;
      }
      const items = block.items.filter((i) => !i.unitOnly);
      if (items.length === 0) return null;
      return { ...block, items };
    })
    .filter((b): b is NavBlock => b !== null);
}

export function menuForScope(
  isAllUnits: boolean,
  healthSession?: HealthPartnerSession | null,
): NavBlock[] {
  if (IS_HEALTH_PORTAL) {
    return menuForHealthAudience(healthSession ?? null, isAllUnits);
  }
  return filterMenuForUnitScope(SIDEBAR_MENU, isAllUnits);
}

import { getPartnerToken } from './auth';
import { apiUrl, parseApiError } from './http';

export type HealthPartnerSession = {
  professional: {
    id: string;
    userId: string | null;
    displayName: string;
    publicListing?: boolean;
  } | null;
  clinicManagerNetworkIds: string[];
  /** Clínicas em que o usuário é secretária (agenda e pacientes). */
  clinicStaffNetworkIds?: string[];
  activeLinks: Array<{ id: string; networkId: string; unitId: string; status: string }>;
  roles: {
    isProfessional: boolean;
    isClinicManager: boolean;
    isClinicStaff?: boolean;
    /** Só secretária: sem financeiro, cadastro nem dashboard. */
    isClinicStaffOnly?: boolean;
  };
  unitIds: string[];
  managedClinics: Array<{ networkId: string; networkName: string }>;
};

export type HealthProfessionalProfile = {
  id: string;
  displayName: string;
  bio: string | null;
  specialties: string[];
  publicListing: boolean;
  soloNetworkId: string | null;
  soloUnitId: string | null;
  clinics: Array<{
    linkId: string;
    networkId: string;
    networkName: string;
    unitId: string;
    status: string;
    visibleInApp: boolean;
  }>;
};

export type ClinicProfessionalRow = {
  linkId: string;
  professionalId: string;
  displayName: string;
  status: string;
  visibleInApp: boolean;
  dailyPassPrice: number;
  unitId: string;
  hasLogin: boolean;
  specialties: string[];
};

function authHeaders(): HeadersInit {
  const token = getPartnerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchHealthSession(): Promise<HealthPartnerSession> {
  const res = await fetch(apiUrl('/api/partner/health/session'), { headers: authHeaders() });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível carregar sessão saúde.'));
  return res.json() as Promise<HealthPartnerSession>;
}

export async function fetchMyHealthProfile(): Promise<HealthProfessionalProfile> {
  const res = await fetch(apiUrl('/api/partner/health/me/profile'), { headers: authHeaders() });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível carregar seu perfil.'));
  return res.json() as Promise<HealthProfessionalProfile>;
}

export async function patchMyHealthProfile(patch: {
  displayName?: string;
  bio?: string | null;
  specialties?: string[];
  publicListing?: boolean;
}): Promise<HealthProfessionalProfile> {
  const res = await fetch(apiUrl('/api/partner/health/me/profile'), {
    method: 'PATCH',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível salvar o perfil.'));
  return res.json() as Promise<HealthProfessionalProfile>;
}

export async function fetchClinicProfessionals(networkId: string): Promise<ClinicProfessionalRow[]> {
  const res = await fetch(apiUrl(`/api/partner/health/clinic/${encodeURIComponent(networkId)}/professionals`), {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível listar profissionais.'));
  return res.json() as Promise<ClinicProfessionalRow[]>;
}

export async function registerClinicManagerAsProfessional(
  networkId: string,
  body: {
    displayName?: string;
    specialties?: string[];
    dailyPassPrice?: number;
    visibleInApp?: boolean;
  },
): Promise<{ alreadyLinked?: boolean; linkId?: string; unitId?: string }> {
  const res = await fetch(
    apiUrl(`/api/partner/health/clinic/${encodeURIComponent(networkId)}/onboarding/register-self`),
    {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Não foi possível cadastrar você como profissional.'));
  }
  return res.json();
}

export async function createClinicProfessional(
  networkId: string,
  body: {
    displayName: string;
    specialties?: string[];
    visibleInApp?: boolean;
    dailyPassPrice?: number;
    email?: string;
  },
): Promise<{
  inviteUrl: string | null;
  alreadyLinked?: boolean;
  expiresAt?: string;
  invitedProfessional?: {
    displayName: string;
    email?: string | null;
    specialties?: string[];
    dailyPassPrice?: number | null;
  };
}> {
  const res = await fetch(apiUrl(`/api/partner/health/clinic/${encodeURIComponent(networkId)}/professionals`), {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível cadastrar o profissional.'));
  return res.json();
}

export async function issueClinicProfessionalInvite(
  networkId: string,
  linkId: string,
): Promise<{
  inviteUrl: string;
  expiresAt?: string;
  invitedProfessional?: {
    displayName: string;
    email?: string | null;
    specialties?: string[];
    dailyPassPrice?: number | null;
  };
}> {
  const res = await fetch(
    apiUrl(
      `/api/partner/health/clinic/${encodeURIComponent(networkId)}/professionals/${encodeURIComponent(linkId)}`,
    ),
    {
      method: 'PATCH',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueInvite: true }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Não foi possível obter o link de convite.'));
  }
  const data = (await res.json()) as {
    inviteUrl?: string;
    ok?: boolean;
    expiresAt?: string;
    invitedProfessional?: {
      displayName: string;
      email?: string | null;
      specialties?: string[];
      dailyPassPrice?: number | null;
    };
  };
  if (!data.inviteUrl) {
    throw new Error(
      'A API não retornou o link. Reinicie o acaf-api (versão com issueInvite) e tente de novo.',
    );
  }
  return data as {
    inviteUrl: string;
    expiresAt?: string;
    invitedProfessional?: {
      displayName: string;
      email?: string | null;
      specialties?: string[];
      dailyPassPrice?: number | null;
    };
  };
}

export async function removeClinicProfessional(networkId: string, linkId: string): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/partner/health/clinic/${encodeURIComponent(networkId)}/professionals/${encodeURIComponent(linkId)}`),
    { method: 'DELETE', headers: authHeaders() },
  );
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível remover o vínculo.'));
}
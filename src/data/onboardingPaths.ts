export const ONBOARDING_PATH = '/onboarding';

export function onboardingPathWithToken(token?: string | null): string {
  const t = token?.trim();
  return t ? `${ONBOARDING_PATH}/${encodeURIComponent(t)}` : ONBOARDING_PATH;
}

export function loginUrlWithOnboardingNext(token: string): string {
  return `/login?next=${encodeURIComponent(onboardingPathWithToken(token))}`;
}
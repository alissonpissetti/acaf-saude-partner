export type OnboardingStepPersistOptions = {
  /** Ex.: gestor da clínica — exige «também atendo?» antes de avançar. */
  requireAlsoAttends?: boolean;
  /** Bloqueia avanço se validação mínima falhar (ex.: nome do perfil). */
  requireStrict?: boolean;
};

export type OnboardingStepPersistHandle = {
  persistChanges: (options?: OnboardingStepPersistOptions) => Promise<boolean>;
};
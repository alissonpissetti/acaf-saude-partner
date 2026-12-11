import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { PasswordInput } from '../components/PasswordInput';
import {
  getPartnerToken,
  partnerRequestLoginOtp,
  partnerRequestPasswordReset,
  partnerResetPasswordWithOtp,
  type PartnerPasswordResetChannel,
} from '../api/auth';
import { apiHealth } from '../api/client';
import { usePortal } from '../portalContext';
import { digitsOnly, formatMobileMask, isValidMobileDigits } from '../data/brazilPersonInput';
import './LoginPage.css';

type LoginMode = 'password' | 'phoneCode' | 'forgot';

function safeLoginNextPath(raw: string | null): string {
  if (!raw) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

export function LoginPage() {
  const { state, loginWithPassword, loginWithOtp, loading } = usePortal();
  const [searchParams] = useSearchParams();
  const afterLoginPath = safeLoginNextPath(searchParams.get('next'));
  const [mode, setMode] = useState<LoginMode>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotChannel, setForgotChannel] = useState<PartnerPasswordResetChannel>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLogin, setForgotLogin] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formInfo, setFormInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    void apiHealth().then(setApiOnline);
  }, []);

  if (loading && getPartnerToken()) {
    return (
      <div className="login-shell login-shell-loading">
        <p className="login-loading-text">Restaurando sessão…</p>
      </div>
    );
  }

  if (state.loggedIn) {
    return <Navigate to={afterLoginPath} replace />;
  }

  const resetForgotFlow = () => {
    setForgotStep(1);
    setForgotLogin('');
    setResetCode('');
    setNewPassword('');
    setConfirmPassword('');
    setFormInfo(null);
  };

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setFormError(null);
    setOtpHint(null);
    setFormInfo(null);
    backFromOtpStep();
    resetForgotFlow();
  };

  const onSubmitPassword = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    setOtpHint(null);
    setFormInfo(null);

    if (apiOnline === false) {
      setFormError(
        'API indisponível. Inicie a acaf-api na porta 8787 e reinicie o portal sem VITE_API_URL (use o proxy /api do Vite).',
      );
      return;
    }

    setBusy(true);
    try {
      await loginWithPassword(username, password);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  const phoneDigits = () => digitsOnly(phoneDisplay, 11);

  const onRequestOtp = async () => {
    setFormError(null);
    setOtpHint(null);
    const d = phoneDigits();
    if (!isValidMobileDigits(d)) {
      setFormError('Informe o celular completo com DDD (11 dígitos).');
      return;
    }
    setBusy(true);
    try {
      const res = await partnerRequestLoginOtp(d);
      setOtpSent(true);
      setOtpHint(res.message ?? 'Se o número estiver cadastrado, você receberá um código no celular.');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Não foi possível enviar o código.');
    } finally {
      setBusy(false);
    }
  };

  const backFromOtpStep = () => {
    setOtpSent(false);
    setOtpCode('');
    setOtpHint(null);
    setFormError(null);
  };

  const onSubmitSms = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const d = digitsOnly(phoneDisplay, 11);
    const code = otpCode.trim();
    if (!isValidMobileDigits(d)) {
      setFormError('Celular inválido.');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setFormError('Informe o código de 6 dígitos enviado ao seu celular.');
      return;
    }
    setBusy(true);
    try {
      await loginWithOtp(d, code);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Código inválido.');
    } finally {
      setBusy(false);
    }
  };

  const forgotLoginValue = (): string => {
    if (forgotChannel === 'email') {
      return forgotEmail.trim().toLowerCase();
    }
    return phoneDigits();
  };

  const sendPasswordResetOtp = async () => {
    setFormError(null);
    setFormInfo(null);
    const login = forgotLoginValue();
    if (forgotChannel === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) {
        setFormError('Informe um e-mail válido cadastrado no portal.');
        return;
      }
    } else if (!isValidMobileDigits(login)) {
      setFormError('Informe o celular completo com DDD (11 dígitos).');
      return;
    }
    setBusy(true);
    try {
      const res = await partnerRequestPasswordReset(login, forgotChannel);
      setForgotLogin(login);
      if (res.hint) {
        setFormError(res.hint);
      }
      setFormInfo(
        res.message ??
          (forgotChannel === 'email'
            ? 'Se o e-mail estiver cadastrado, você receberá um código em instantes.'
            : 'Se o número estiver cadastrado, você receberá um código no celular.'),
      );
      if (!res.hint) {
        setForgotStep(2);
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Não foi possível enviar o código.');
    } finally {
      setBusy(false);
    }
  };

  const onRequestPasswordResetOtp = async (ev: React.FormEvent) => {
    ev.preventDefault();
    await sendPasswordResetOtp();
  };

  const onSubmitResetPassword = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    setFormInfo(null);
    const login = forgotLogin || forgotLoginValue();
    const code = resetCode.trim();
    if (!login) {
      setFormError('Volte e informe e-mail ou celular novamente.');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setFormError(
        forgotChannel === 'email'
          ? 'Informe o código de 6 dígitos enviado ao seu e-mail.'
          : 'Informe o código de 6 dígitos enviado ao seu celular.',
      );
      return;
    }
    if (newPassword.length < 6) {
      setFormError('Informe uma senha com ao menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('As senhas não conferem.');
      return;
    }
    setBusy(true);
    try {
      const res = await partnerResetPasswordWithOtp(login, forgotChannel, code, newPassword);
      setFormInfo(res.message ?? 'Senha alterada com sucesso.');
      switchMode('password');
      setPassword('');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Não foi possível redefinir a senha.');
    } finally {
      setBusy(false);
    }
  };

  const panelLead =
    mode === 'password'
      ? 'Use e-mail, CPF ou celular cadastrado e sua senha.'
      : mode === 'forgot'
        ? forgotStep === 1
          ? 'Escolha e-mail ou celular cadastrado para receber um código e definir uma nova senha.'
          : forgotChannel === 'email'
            ? 'Digite o código recebido no e-mail e escolha uma nova senha.'
            : 'Digite o código recebido por SMS e escolha uma nova senha.'
        : otpSent
          ? 'Digite o código de 6 dígitos enviado para o seu celular.'
          : 'Receba um código no celular cadastrado (primeiro acesso ou painel admin).';

  return (
    <div className="login-shell login-shell-partner login-shell-saude">
      <div className="login-mobile-brand-bar movly-grain" aria-hidden="true">
        <BrandLogo
          variant="white"
          className="login-mobile-brand-lockup"
          noFixedDimensions
          height={44}
        />
      </div>

      <div className="login-hero login-hero-saude movly-grain" aria-hidden="true">
        <div className="login-hero-scrim" />
        <div className="login-hero-copy">
          <p className="login-hero-tagline">Cuidado com método, no ritmo do seu consultório.</p>
          <p className="login-hero-text">
            Agenda, consultas agendadas, atendimento e repasses da sua clínica, no mesmo lugar.
          </p>
        </div>
        <ul className="login-hero-checks">
          <li>Agenda</li>
          <li>Consultas</li>
          <li>Recepção</li>
        </ul>
        <div className="login-hero-signature">
          <BrandLogo
            variant="white"
            className="login-hero-wordmark"
            noFixedDimensions
            height={160}
          />
          <p className="login-hero-subline">Portal do parceiro clínico</p>
        </div>
      </div>

      <div className="login-panel">
        <div className="login-panel-inner">
          <BrandLogo height={36} variant="purple" className="brand-logo--login" />
          <h1 className="login-panel-title">
            {mode === 'forgot' ? 'Recuperar senha' : 'Entrar no movly.saúde'}
          </h1>
          <p className="login-panel-lead">{panelLead}</p>

          {mode !== 'forgot' ? (
            <div className="login-mode-tabs" role="tablist" aria-label="Forma de login">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'password'}
                className={`login-mode-tab${mode === 'password' ? ' active' : ''}`}
                onClick={() => switchMode('password')}
              >
                E-mail / senha
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'phoneCode'}
                className={`login-mode-tab${mode === 'phoneCode' ? ' active' : ''}`}
                onClick={() => switchMode('phoneCode')}
              >
                Código no celular
              </button>
            </div>
          ) : null}

          {apiOnline === false ? (
            <p className="login-form-error" role="alert">
              Não foi possível contactar a API. Em desenvolvimento, rode{' '}
              <code>npm run start:dev</code> na pasta da API.
            </p>
          ) : null}

          {mode === 'password' ? (
            <form
              className="login-form"
              autoComplete="off"
              onSubmit={(ev) => void onSubmitPassword(ev)}
            >
              <div className="field">
                <label htmlFor="login-user">E-mail, CPF ou celular</label>
                <input
                  id="login-user"
                  name="partner-login-user"
                  type="text"
                  autoComplete="off"
                  value={username}
                  onChange={(ev) => setUsername(ev.target.value)}
                  disabled={busy || loading}
                />
              </div>
              <div className="field">
                <label htmlFor="login-pass">Senha</label>
                <PasswordInput
                  id="login-pass"
                  autoComplete="new-password"
                  value={password}
                  onChange={setPassword}
                  disabled={busy || loading}
                />
              </div>
              <div className="login-field-helper">
                <button
                  type="button"
                  className="login-demo-link"
                  onClick={() => switchMode('forgot')}
                  disabled={busy || loading}
                >
                  Esqueci minha senha
                </button>
              </div>
              {formInfo ? <p className="login-form-info">{formInfo}</p> : null}
              {formError && <p className="login-form-error">{formError}</p>}
              <button
                type="submit"
                className="btn btn-primary login-submit"
                disabled={busy || loading || apiOnline === false}
              >
                {busy || loading ? 'Entrando…' : 'Entrar'}
              </button>
            </form>
          ) : mode === 'forgot' ? (
            forgotStep === 1 ? (
              <form className="login-form" onSubmit={(ev) => void onRequestPasswordResetOtp(ev)}>
                <div className="login-mode-tabs login-mode-tabs--forgot" role="tablist" aria-label="Canal de recuperação">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={forgotChannel === 'email'}
                    className={`login-mode-tab${forgotChannel === 'email' ? ' active' : ''}`}
                    onClick={() => {
                      setForgotChannel('email');
                      setFormError(null);
                      setFormInfo(null);
                    }}
                  >
                    E-mail
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={forgotChannel === 'sms'}
                    className={`login-mode-tab${forgotChannel === 'sms' ? ' active' : ''}`}
                    onClick={() => {
                      setForgotChannel('sms');
                      setFormError(null);
                      setFormInfo(null);
                    }}
                  >
                    Celular
                  </button>
                </div>
                {forgotChannel === 'email' ? (
                  <div className="field">
                    <label htmlFor="forgot-email">E-mail cadastrado</label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      placeholder="responsavel@clinica.com.br"
                      value={forgotEmail}
                      onChange={(ev) => setForgotEmail(ev.target.value)}
                      disabled={busy || loading}
                      required
                    />
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="forgot-phone">Celular cadastrado</label>
                    <input
                      id="forgot-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="(11) 98765-4321"
                      maxLength={15}
                      value={phoneDisplay}
                      onChange={(ev) => setPhoneDisplay(formatMobileMask(ev.target.value))}
                      disabled={busy || loading}
                      required
                    />
                  </div>
                )}
                {formError ? <p className="login-form-error">{formError}</p> : null}
                {formInfo ? <p className="login-form-info">{formInfo}</p> : null}
                <button
                  type="submit"
                  className="btn btn-primary login-submit"
                  disabled={busy || loading || apiOnline === false}
                >
                  {busy
                    ? 'Enviando…'
                    : forgotChannel === 'email'
                      ? 'Enviar código por e-mail'
                      : 'Enviar código por SMS'}
                </button>
                <button
                  type="button"
                  className="login-back-link"
                  disabled={busy || loading}
                  onClick={() => switchMode('password')}
                >
                  Voltar ao login
                </button>
              </form>
            ) : (
              <form className="login-form" onSubmit={(ev) => void onSubmitResetPassword(ev)}>
                {formInfo ? <p className="login-form-info">{formInfo}</p> : null}
                <div className="field">
                  <label htmlFor="forgot-otp">
                    {forgotChannel === 'email' ? 'Código no e-mail' : 'Código no celular'}
                  </label>
                  <input
                    id="forgot-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={resetCode}
                    onChange={(ev) => setResetCode(digitsOnly(ev.target.value, 6))}
                    disabled={busy || loading}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="forgot-new-pass">Nova senha</label>
                  <PasswordInput
                    id="forgot-new-pass"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={setNewPassword}
                    disabled={busy || loading}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="forgot-confirm-pass">Confirmar nova senha</label>
                  <PasswordInput
                    id="forgot-confirm-pass"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    disabled={busy || loading}
                    required
                  />
                </div>
                {formError ? <p className="login-form-error">{formError}</p> : null}
                <button
                  type="submit"
                  className="btn btn-primary login-submit"
                  disabled={busy || loading || apiOnline === false}
                >
                  {busy ? 'Salvando…' : 'Redefinir senha'}
                </button>
                <div className="login-links" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="login-demo-link"
                    disabled={busy || loading || apiOnline === false}
                    onClick={() => void sendPasswordResetOtp()}
                  >
                    Reenviar código
                  </button>
                  <button
                    type="button"
                    className="login-demo-link"
                    disabled={busy || loading}
                    onClick={() => {
                      setForgotStep(1);
                      setResetCode('');
                      setFormError(null);
                    }}
                  >
                    Voltar
                  </button>
                </div>
                <button
                  type="button"
                  className="login-back-link"
                  disabled={busy || loading}
                  onClick={() => switchMode('password')}
                >
                  Voltar ao login
                </button>
              </form>
            )
          ) : (
            <form className="login-form" onSubmit={(ev) => void onSubmitSms(ev)}>
              {!otpSent ? (
                <>
                  <div className="field">
                    <label htmlFor="login-phone">Celular cadastrado</label>
                    <input
                      id="login-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="(11) 98765-4321"
                      maxLength={15}
                      value={phoneDisplay}
                      onChange={(ev) => setPhoneDisplay(formatMobileMask(ev.target.value))}
                      disabled={busy || loading}
                    />
                  </div>
                  {formError && <p className="login-form-error">{formError}</p>}
                  <button
                    type="button"
                    className="btn btn-primary login-submit"
                    disabled={busy || loading || apiOnline === false}
                    onClick={() => void onRequestOtp()}
                  >
                    {busy ? 'Enviando…' : 'Enviar código'}
                  </button>
                  <button
                    type="button"
                    className="login-back-link"
                    disabled={busy || loading}
                    onClick={() => switchMode('password')}
                  >
                    Voltar ao login
                  </button>
                </>
              ) : (
                <>
                  {otpHint ? <p className="login-form-info">{otpHint}</p> : null}
                  <div className="field">
                    <label htmlFor="login-otp">Código (6 dígitos)</label>
                    <input
                      id="login-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      value={otpCode}
                      onChange={(ev) => setOtpCode(digitsOnly(ev.target.value, 6))}
                      disabled={busy || loading}
                    />
                  </div>
                  {formError && <p className="login-form-error">{formError}</p>}
                  <button
                    type="submit"
                    className="btn btn-primary login-submit"
                    disabled={busy || loading || apiOnline === false}
                  >
                    {busy ? 'Entrando…' : 'Entrar com código'}
                  </button>
                  <div className="login-links" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="login-demo-link"
                      disabled={busy || loading || apiOnline === false}
                      onClick={() => void onRequestOtp()}
                    >
                      Reenviar código
                    </button>
                    <button
                      type="button"
                      className="login-demo-link"
                      disabled={busy || loading}
                      onClick={backFromOtpStep}
                    >
                      Voltar
                    </button>
                  </div>
                  <button
                    type="button"
                    className="login-back-link"
                    disabled={busy || loading}
                    onClick={() => switchMode('password')}
                  >
                    Voltar ao login
                  </button>
                </>
              )}
            </form>
          )}

          <p className="login-panel-foot">
            Acesso liberado pelo <strong>admin Movly</strong> para redes da vertical saúde. Use o convite
            de onboarding ou peça vínculo na unidade, aba <strong>Acesso parceiro</strong>.
          </p>
          <p className="login-acaf-onboarding-link">
            <Link to="/onboarding">Recebi o convite de onboarding da minha clínica</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

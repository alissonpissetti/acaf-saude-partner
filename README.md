# movly.saúde — Portal do parceiro

Frontend Vite/React para clínicas e consultórios da vertical **saúde** (`movlyVertical: health` na rede). Usa a mesma **acaf-api** e login de parceiro que o portal academia (`acaf-partner`), com filtro `?vertical=health` em todas as requisições autenticadas.

## Desenvolvimento

```bash
cd acaf-saude-partner
npm install
# API local (ex.: acaf-api na porta 8787)
npm run dev
```

- URL padrão: `http://127.0.0.1:5217`
- Variáveis: `VITE_API_PROXY_TARGET` (proxy `/api`), `VITE_MOVLY_VERTICAL=health` (default implícito no build deste app)

## Onboarding (clínica / profissional)

- **Sem token:** [http://127.0.0.1:5217/onboarding](http://127.0.0.1:5217/onboarding) — recuperação por CNPJ (mesmo fluxo da academia).
- **Com convite:** `http://127.0.0.1:5217/onboarding/{token}` (o admin gera o link para redes `movlyVertical: health`).
- Na API, defina `PARTNER_HEALTH_PORTAL_PUBLIC_URL=http://127.0.0.1:5217` no `.env` para os e-mails e o painel admin montarem o link correto.

## Operação (MVP)

1. No **acaf-adm**, crie ou edite uma rede com vertical **Saúde (movly.saúde)** e cadastre unidades (sem UI de planos de assinatura).
2. No portal: **Agenda** (grade semanal + exceções) → **Profissionais** (preço da consulta no app) → **Atendimento** (check-in da consulta agendada).
3. Horários com vaga na agenda alimentam, na fase 2 do app, `GET /units/:unitId/modality-availability` e reservas.

## Deploy

- Subdomínio próprio (ex. `parceiro-saude…`) apontando para o build estático deste app.
- Garantir `api-config.js` / `VITE_API_URL` para a mesma API de produção do parceiro academia.
- Redes saúde devem ter `movlyVertical: health`; usuários só veem unidades dessa vertical.

## Smoke manual

| Passo | Esperado |
|-------|----------|
| Login com usuário de rede `health` | Bootstrap/portal só com unidades saúde |
| Agenda: criar slot semanal + exceção | Persiste via API `modality-slots` / overrides |
| Preço por profissional (consulta) | Admin/portal saúde · sem tela «Diárias» do Wellness |
| Atendimento: validar código da consulta | Mesmo fluxo `check-ins/validate` da academia (motor de diária avulsa) |
| Rede fitness no portal academia (`vertical=fitness`) | Regressão: planos e unidades gym intactos |

## Spec automatizada (API)

```bash
cd ../acaf-api && npm test -- movly-vertical
```
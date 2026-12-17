import { IS_HEALTH_PORTAL } from '../config';

/** Rótulos de escopo no portal saúde (cada «unit» = vitrine/agenda de um profissional). */
export function healthAtendimentoCountLabel(count: number): string {
  return count === 1 ? '1 atendimento' : `${count} atendimentos`;
}

export function healthClinicScopeAllLabel(count: number): string {
  return `Toda a clínica · ${healthAtendimentoCountLabel(count)}`;
}

export const healthAtendimentoCopy = {
  singular: 'atendimento',
  plural: 'atendimentos',
  capital: 'Atendimento',
  pluralCapital: 'Atendimentos',
  clinicScopeAll: healthClinicScopeAllLabel,
  fallbackName: 'Atendimento',
  scopeAllSummary: (count: number) =>
    count === 1 ? 'Todo o atendimento (1)' : `Todos os atendimentos (${count})`,
  noneLinked:
    'Nenhum atendimento movly.saúde vinculado a este login. Use uma conta de rede com vertical Saúde ou peça acesso no admin.',
  sidebarScopeHintManager:
    'Visão da clínica — gerencie a equipe em Profissionais ou escolha um atendimento no seletor.',
  sidebarScopeHintProfessional:
    'Escolha um atendimento no seletor para editar vitrine, endereço e agenda.',
  menuVitrine: 'Atendimento no app',
} as const;

/** Termos de «unidade» no portal (saúde = atendimento / vitrine do profissional). */
export const unitPortalCopy = IS_HEALTH_PORTAL
  ? {
      wizardStepLabel: 'Profissionais na rede',
      onboardingTitle: 'Profissionais na rede',
      onboardingKicker: 'Passo 4 de 4 · opcional',
      onboardingLeadBefore: 'Revise como cada profissional da',
      onboardingLeadAfter:
        'aparece no app (nome, descrição e endereço do atendimento). Fotos, horários e especialidades você ajusta depois em',
      onboardingPortalSection: 'Profissionais',
      loadingMany: 'Carregando atendimentos…',
      emptyMany: 'Nenhum atendimento listado ainda. Continue para o portal ou cadastre em Profissionais.',
      progressPrefix: 'Atendimento',
      nameField: 'Nome no app',
      descriptionField: 'Descrição para os pacientes',
      saveNext: 'Salvar e próximo atendimento',
      loadError: 'Não foi possível carregar os atendimentos da clínica.',
      saveError: 'Não foi possível salvar este atendimento.',
      listTitle: 'Atendimentos',
      listSubtitle:
        'Cada profissional da clínica tem um atendimento no app — endereço, agenda e especialidades.',
      listCountWord: 'atendimento',
      listSearchPlaceholder: 'Buscar por nome, bairro ou cidade',
      newButton: 'Novo atendimento',
      newModalTitle: 'Novo atendimento',
      newNameLabel: 'Nome no app',
      newNamePlaceholder: 'Ex.: Dra. Ana · Psicologia',
      createSuccessSuffix: 'criado. Complete fotos e especialidades em Editar.',
      createError: 'Não foi possível criar o atendimento.',
      tableHeader: 'Profissional',
      editBreadcrumb: 'Atendimentos',
      editTitle: 'Editar atendimento',
      editSubtitle:
        'Dados exibidos no app para este atendimento — edite à esquerda; à direita, a prévia atualiza em tempo real.',
      backToList: 'Voltar para atendimentos',
      notFound: 'Atendimento não encontrado.',
      loadingOne: 'Carregando…',
      saveSuccess: 'Atendimento atualizado.',
      tabsAria: 'Seções do atendimento',
      dadosTab: 'Dados do atendimento',
      descriptionLabel: 'Descrição para os pacientes',
      listEmptyNone:
        'Nenhum atendimento cadastrado ainda. Cadastre profissionais em Profissionais ou use o botão acima.',
      listEmptySearch: 'Nenhum atendimento encontrado para a busca.',
      footerHint:
        'Clique em um atendimento para editar dados, endereço, horários, fotos e especialidades — ou use a agenda em Operação.',
      createModalLead:
        'Cria o atendimento deste profissional na clínica (agenda e especialidades na edição). Para convidar alguém novo, use Cadastro → Profissionais.',
      createSubmit: 'Criar atendimento',
      tableModalities: 'Especialidades',
      tableDaily: 'Consulta avulsa',
    }
  : {
      wizardStepLabel: 'Unidades',
      onboardingTitle: 'Dados das unidades',
      onboardingKicker: 'Passo 4 de 4 · opcional',
      onboardingLeadBefore: 'Revise como cada unidade da',
      onboardingLeadAfter:
        'aparece no app (nome, descrição e endereço). Fotos, horários e modalidades você ajusta depois em',
      onboardingPortalSection: 'Unidades',
      loadingMany: 'Carregando unidades…',
      emptyMany: 'Nenhuma unidade encontrada. Continue para o portal.',
      progressPrefix: 'Unidade',
      nameField: 'Nome da unidade',
      descriptionField: 'Descrição para os alunos',
      saveNext: 'Salvar e próxima unidade',
      loadError: 'Não foi possível carregar as unidades.',
      saveError: 'Não foi possível salvar a unidade.',
      listTitle: 'Unidades',
      listSubtitle:
        'Cadastre filiais, fotos e modalidades para vender planos e diárias no app.',
      listCountWord: 'unidade',
      listSearchPlaceholder: 'Buscar por nome, bairro ou cidade',
      newButton: 'Nova unidade',
      newModalTitle: 'Nova unidade',
      newNameLabel: 'Nome da unidade',
      newNamePlaceholder: 'Ex.: Unidade Centro',
      createSuccessSuffix: 'criada. Complete fotos e modalidades em Editar.',
      createError: 'Não foi possível criar a unidade.',
      tableHeader: 'Unidade',
      editBreadcrumb: 'Unidades',
      editTitle: 'Editar unidade',
      editSubtitle:
        'Endereço e dados — edite à esquerda; à direita, a prévia do app atualiza em tempo real.',
      backToList: 'Voltar para unidades',
      notFound: 'Unidade não encontrada.',
      loadingOne: 'Carregando unidade…',
      saveSuccess: 'Unidade atualizada.',
      tabsAria: 'Seções da unidade',
      dadosTab: 'Dados da unidade',
      descriptionLabel: 'Descrição para os alunos',
      listEmptyNone: 'Nenhuma unidade cadastrada ainda. Use o botão acima para criar a primeira.',
      listEmptySearch: 'Nenhuma unidade encontrada para a busca.',
      footerHint:
        'Clique em uma unidade para editar dados, endereço, horários, fotos e modalidades. Depois configure planos e diárias em Operação.',
      createModalLead:
        'Cria a filial na rede com planos padrão e extrato zerado. Depois ajuste preços, fotos e modalidades na edição.',
      createSubmit: 'Criar unidade',
      tableModalities: 'Modalidades',
      tableDaily: 'Diária',
    };

const healthPointsLink = 'Atendimento → Especialidades';
const fitnessUnitsLink = 'Unidades → Modalidades';

export const schedulePortalCopy = IS_HEALTH_PORTAL
  ? {
      pageTitle: 'Agenda de atendimentos',
      emptySubtitleBefore: 'Cadastre especialidades em ',
      emptySubtitleAfter: ' antes de configurar horários.',
      emptyLinkLabel: healthPointsLink,
      subtitle:
        'Grade semanal e visão do dia — bloqueios pontuais na agenda; os horários ativos alimentam o agendamento no app Movly.',
      appHint:
        'Estes horários configurados serão os disponíveis para agendamento pelo app movly.saúde.',
      dayViewTitle: 'Atendimentos do dia',
      dayViewLead:
        'Consultas e horários do dia selecionado — ideal para recepção e operação.',
      dayAgendaEmpty:
        'Nada programado neste dia: sem horários na grade, consultas Movly ou bloqueios do Google.',
      monthViewTitle: 'Calendário de reservas',
      monthViewLead:
        'Visão mensal: horários de atendimento (verde) e consultas com paciente (azul). Clique no dia para detalhes.',
      modalityWord: 'especialidade',
      modalityWordCap: 'Especialidade',
      instructorWord: 'profissional',
      instructorWordCap: 'Profissional',
      instructorOptional: 'Profissional (opcional)',
      instructorRequired: 'Profissional',
      healthScheduleCapacityHint: '1 consulta por horário neste atendimento.',
      scheduleNoProfessionalForSpecialty:
        'Nenhum profissional deste atendimento atende esta especialidade. Cadastre em Equipe ou ajuste especialidades.',
      scheduleProfessionalRequired: 'Selecione o profissional para esta especialidade.',
      weeklyScheduleTitle: 'Horários padrão de atendimento',
      weeklyScheduleLead:
        'Defina a grade semanal — estes horários geram os slots disponíveis para agendamento. No dia, você pode bloquear horários pontuais.',
      daySlotBlock: 'Marcar como livre',
      daySlotUnblock: 'Voltar à grade',
      daySlotBlockedBadge: 'Livre',
      daySlotBlockConfirm:
        'Este horário deixa de aparecer na grade para agendamentos neste dia. Marcar como livre?',
      dayExtraSlotRemoveConfirm:
        'Remover este horário extra e deixar a faixa livre neste dia?',
      daySlotBlockWhenBooked:
        'Há consulta neste horário — cancele ou reagende antes de marcar como livre.',
      daySlotBlockedHint:
        'Sem slot na grade neste horário — faixa livre no dia (sem novos agendamentos pela grade).',
      dayMarkedFreeToast: 'Horário marcado como livre.',
      dayAlreadyFreeToast: 'Esta faixa já está livre (sem slot na grade).',
      daySlotExternalAutoBlock: 'Bloqueado automaticamente pela agenda Google.',
      daySlotExternalFromCalendar: 'Evento importado do calendário externo.',
      daySlotExternalLocation: 'Local',
      dayOpenWindowTitle: 'Fora da grade',
      daySlotBookHint: '',
      daySlotBookSubline: 'Na grade — clique na linha para agendar consulta',
      daySlotBookRowHint: 'Agendar consulta neste horário',
      dayOpenWindowHint: 'Sem slot na grade neste horário — faixa livre no dia.',
      dayOpenWindowBadge: 'Livre',
      dayOpenWindowBookHint: 'Marcar como livre',
      dayOpenWindowBookSubline:
        'Sem slot na grade neste horário — faixa livre no dia (sem novos agendamentos pela grade).',
      dayOpenWindowCreateSlot: 'Criar horário na grade',
      dayOpenWindowSlotCreated: 'Horário incluído na grade deste dia.',
      dayOpenWindowSlotDuplicate: 'Já existe um horário na grade com este intervalo.',
      dayOpenWindowAddModalTitle: 'Adicionar horário à grade',
      newAppointmentOpenWindowLegend: 'Horário selecionado (fora da grade)',
      newAppointmentOpenWindowLead:
        'Encaixe ou consulta fora dos horários fixos da grade. O horário abaixo já está definido.',
      instructorEmpty: 'Sem profissional',
      repeatHint: 'Marque os dias em que este horário se repete na semana.',
      weekdayMultiLabel: 'Dias da semana',
      modalitiesTabSegment: 'modalidades',
      calendarSettingsBarLabel: 'Google Agenda',
      calendarSettingsOpenButton: 'Configurar',
      calendarSettingsSummaryNone: 'Nenhum calendário conectado',
      calendarSettingsSummaryOne: (label: string) => `${label} conectado`,
      calendarSettingsSummaryMany: (n: number) => `${n} calendários conectados`,
      calendarConnectionsTitle: 'Google Agenda',
      calendarConnectionsLead:
        'Conecte sua conta Google para sincronizar consultas Movly e importar bloqueios do calendário.',
      calendarConnectGoogle: 'Conectar conta Google',
      calendarConnectAnotherGoogle: 'Conectar outra conta Google',
      calendarGoogleSectionTitle: 'Google Agenda',
      calendarGoogleSectionHint:
        'Você pode conectar várias contas. Todas importam eventos; a primeira conta envia consultas Movly para o Google.',
      calendarGooglePrimaryBadge: 'Envia consultas',
      clinicCalendarsTitle: 'Agendas dos profissionais',
      clinicCalendarsLead:
        'Veja quem já conectou o Google Agenda e abra a agenda de cada profissional para atender em nome dele.',
      clinicCalendarsEmpty: 'Nenhum profissional vinculado à clínica ainda.',
      clinicCalendarsOpenAgenda: 'Abrir agenda',
      clinicCalendarsCurrent: 'Agenda aberta',
      clinicCalendarsLoading: 'Carregando agendas…',
      clinicCalendarsGoogleConnected: 'Google conectado',
      clinicCalendarsGoogleDisconnected: 'Google não conectado',
      clinicCalendarsGoogleError: 'Google com erro',
      clinicCalendarsGoogleNoLogin: 'Sem login',
      clinicCalendarsLastSync: (when: string) => `Última sincronização: ${when}`,
      clinicCalendarsNeverSynced: 'Ainda não sincronizado',
      calendarGoogleAccountFallback: 'Conta Google',
      calendarIcalSectionTitle: 'iCal (Outlook, Apple…)',
      calendarIcalHint:
        'Outlook, Apple e outros: cole a URL de assinatura iCal — não enviamos alterações de volta.',
      calendarIcalPlaceholder: 'https://…/calendar.ics',
      calendarSaveIcal: 'Salvar link iCal',
      calendarLoading: 'Carregando conexões…',
      calendarNone: 'Nenhuma conta Google conectada.',
      calendarSyncNow: 'Sincronizar agora',
      calendarSyncBidirectionalHint:
        'Com a URL de webhook configurada na API, o Google avisa em segundos quando o calendário muda. Sem webhook, há sincronização de reserva (~15 min). «Sincronizar agora» força na hora.',
      calendarGoogleConnectedToast: 'Google Agenda conectada.',
      calendarIcalSavedToast: 'Link iCal salvo e sincronizado.',
      calendarSyncOkToast: 'Sincronização concluída.',
      calendarDisconnectConfirm: 'Desconectar este calendário?',
      calendarDisconnectedToast: 'Calendário desconectado.',
      externalBusyTitle: 'Ocupação no Google Agenda',
      externalBusyLegend:
        'Estes blocos reduzem horários livres para novos agendamentos pela clínica.',
      healthAppointmentsTitle: 'Consultas agendadas (Movly)',
      newAppointmentTitle: 'Novo agendamento',
      newAppointmentLead: 'Escolha um horário livre da grade e informe o paciente.',
      newAppointmentNoSlots: 'Não há horários livres neste dia.',
      newAppointmentSlotsLoading: 'Carregando horários livres…',
      newAppointmentSlotLegend: 'Horário livre',
      newAppointmentGoogleHint:
        'Ao confirmar, a consulta é criada aqui e enviada na hora para o Google Agenda (conta principal).',
      newAppointmentGoogleOffHint:
        'A consulta fica só na Movly até você conectar o Google em Calendários.',
      newAppointmentSubmit: 'Confirmar agendamento',
      newAppointmentSubmitGoogle: 'Confirmar e enviar ao Google',
      newAppointmentSaving: 'Agendando…',
      newAppointmentPatientHint:
        'Digite nome, e-mail, CPF ou telefone para buscar usuários Movly ou contatos de consultas anteriores.',
      newAppointmentPatientEmpty: 'Nenhum resultado — você pode usar um novo contato abaixo.',
      newAppointmentPatientPlatformBadge: 'Usuário Movly',
      newAppointmentPatientPriorBadge: 'Consulta anterior',
      newAppointmentPatientNewContact: (name: string) => `Novo contato: «${name}» (sem criar conta no app)`,
      newAppointmentPatientContactHint:
        'Telefone, e-mail e CPF são opcionais e ajudam em um convite futuro ao app Movly.',
      newAppointmentPatientPhoneOptional: 'Telefone (opcional)',
      newAppointmentPatientEmailOptional: 'E-mail (opcional)',
      newAppointmentPatientCpfOptional: 'CPF (opcional)',
      newAppointmentPatientPhoneInvalid: 'Telefone inválido — use DDD + celular com 9 dígitos.',
      newAppointmentPatientCpfInvalid: 'CPF inválido.',
      newAppointmentPatientEmailInvalid: 'E-mail inválido.',
      newAppointmentSpecialtyRequired: 'Selecione a especialidade do atendimento.',
      appointmentCreatedToast: 'Consulta agendada.',
      appointmentCreatedGoogleToast: 'Consulta agendada e enviada ao Google Agenda.',
      appointmentCreatedGoogleMissedToast:
        'Consulta salva aqui, mas não entrou no Google. Conecte o calendário ou veja o erro em Calendários conectados.',
      appointmentCancelConfirm: 'Cancelar esta consulta?',
      appointmentCancelledToast: 'Consulta cancelada.',
      appointmentRescheduleTitle: 'Reagendar consulta',
      appointmentRescheduleButton: 'Reagendar',
      appointmentRescheduleLead:
        'Escolha um dos horários livres nos próximos dias. O paciente e a especialidade permanecem os mesmos.',
      appointmentRescheduleCurrent: (patient: string, dayLabel: string, time: string) =>
        `${patient} · atual: ${dayLabel}, ${time}`,
      appointmentRescheduleCurrentSlotLabel: 'horário atual',
      appointmentRescheduleDateLabel: 'Ver horários do dia',
      appointmentRescheduleUpcomingLabel: 'Próximas datas com vaga',
      appointmentRescheduleNextAvailable: 'Próximo disponível',
      appointmentReschedulePreviewSlots: (count: number) =>
        count === 1 ? '1 horário livre' : `${count} horários livres`,
      appointmentReschedulePreviewFrom: (start: string, end: string) =>
        `a partir de ${start}–${end}`,
      appointmentRescheduleNoSlotsOnDay: 'Nenhum horário livre neste dia. Escolha outra data.',
      appointmentRescheduleSubmit: 'Confirmar reagendamento',
      appointmentRescheduleNoSlots: 'Nenhum horário livre nos próximos dias. Libere a grade ou tente mais tarde.',
      appointmentRescheduleSlotsLoading: 'Carregando horários disponíveis…',
      appointmentRescheduleSaving: 'Reagendando e sincronizando com o Google…',
      healthAgendaRefreshing: 'Atualizando agenda e calendários…',
      healthAgendaActionPending: 'Processando…',
      appointmentUpdatedToast: 'Consulta atualizada.',
      appointmentUpdatedGoogleToast: 'Consulta atualizada no Google Agenda.',
      calendarGoogleUnverifiedHint:
        'Se o Google avisar que o app não foi verificado, clique em Continuar — é o portal Movly em homologação.',
      calendarGoogleErrorToast: 'Não foi possível concluir a conexão com o Google.',
      calendarGoogleDeniedToast: 'Conexão com o Google cancelada.',
    }
  : {
      pageTitle: 'Programação',
      emptySubtitleBefore: 'Cadastre modalidades em ',
      emptySubtitleAfter: ' antes de configurar horários.',
      emptyLinkLabel: fitnessUnitsLink,
      subtitle:
        'Visão diária da programação, calendário mensal de reservas, grade semanal e exceções.',
      appHint: '',
      dayViewTitle: 'Programação do dia',
      dayViewLead:
        'Todos os horários e modalidades do dia selecionado — ideal para operação e recepção.',
      dayAgendaEmpty: '',
      monthViewTitle: 'Calendário de reservas',
      monthViewLead:
        'Visão mensal das reservas no app — clique no dia para ver quem vem e em quais horários.',
      modalityWord: 'modalidade',
      modalityWordCap: 'Modalidade',
      instructorWord: 'professor',
      instructorWordCap: 'Professor',
      instructorOptional: 'Professor (opcional)',
      instructorRequired: 'Professor',
      healthScheduleCapacityHint: '',
      scheduleNoProfessionalForSpecialty: '',
      scheduleProfessionalRequired: '',
      weeklyScheduleTitle: 'Grade semanal',
      weeklyScheduleLead: '',
      daySlotBlock: '',
      daySlotUnblock: '',
      daySlotBlockedBadge: '',
      daySlotBlockConfirm: '',
      dayExtraSlotRemoveConfirm: '',
      daySlotBlockWhenBooked: '',
      daySlotBlockedHint: '',
      daySlotExternalAutoBlock: '',
      daySlotExternalFromCalendar: '',
      daySlotExternalLocation: '',
      dayOpenWindowTitle: '',
      dayOpenWindowHint: '',
      dayOpenWindowBadge: '',
      dayOpenWindowBookHint: '',
      dayOpenWindowBookSubline: '',
      dayOpenWindowCreateSlot: '',
      dayOpenWindowSlotCreated: '',
      dayOpenWindowSlotDuplicate: '',
      dayOpenWindowAddModalTitle: '',
      instructorEmpty: 'Sem professor',
      repeatHint:
        'Selecione um ou mais dias — a mesma faixa (horário, modalidade e vagas) será criada em cada dia marcado.',
      weekdayMultiLabel: 'Dias da semana',
      modalitiesTabSegment: 'modalidades',
      calendarSettingsBarLabel: '',
      calendarSettingsOpenButton: '',
      calendarSettingsSummaryNone: '',
      calendarSettingsSummaryOne: () => '',
      calendarSettingsSummaryMany: () => '',
      calendarConnectionsTitle: '',
      calendarConnectionsLead: '',
      calendarConnectGoogle: '',
      calendarConnectAnotherGoogle: '',
      calendarGoogleSectionTitle: '',
      calendarGoogleSectionHint: '',
      calendarGooglePrimaryBadge: '',
      clinicCalendarsTitle: '',
      clinicCalendarsLead: '',
      clinicCalendarsEmpty: '',
      clinicCalendarsOpenAgenda: '',
      clinicCalendarsCurrent: '',
      clinicCalendarsLoading: '',
      clinicCalendarsGoogleConnected: '',
      clinicCalendarsGoogleDisconnected: '',
      clinicCalendarsGoogleError: '',
      clinicCalendarsGoogleNoLogin: '',
      clinicCalendarsLastSync: (_when: string) => '',
      clinicCalendarsNeverSynced: '',
      calendarGoogleAccountFallback: '',
      calendarIcalSectionTitle: '',
      calendarIcalHint: '',
      calendarIcalPlaceholder: '',
      calendarSaveIcal: '',
      calendarLoading: '',
      calendarNone: '',
      calendarSyncNow: '',
      calendarSyncBidirectionalHint: '',
      calendarGoogleConnectedToast: '',
      calendarIcalSavedToast: '',
      calendarSyncOkToast: '',
      calendarDisconnectConfirm: '',
      calendarDisconnectedToast: '',
      externalBusyTitle: '',
      externalBusyLegend: '',
      healthAppointmentsTitle: '',
      newAppointmentTitle: '',
      newAppointmentLead: '',
      newAppointmentNoSlots: '',
      newAppointmentSubmit: '',
      appointmentCreatedToast: '',
      appointmentCreatedGoogleToast: '',
      appointmentCreatedGoogleMissedToast: '',
      appointmentCancelConfirm: '',
      appointmentCancelledToast: '',
      appointmentRescheduleTitle: '',
      appointmentRescheduleButton: '',
      appointmentRescheduleLead: '',
      appointmentRescheduleCurrent: (_patient: string, _dayLabel: string, _time: string) => '',
      appointmentRescheduleCurrentSlotLabel: '',
      appointmentRescheduleDateLabel: '',
      appointmentRescheduleUpcomingLabel: '',
      appointmentRescheduleNextAvailable: '',
      appointmentReschedulePreviewSlots: (_count: number) => '',
      appointmentReschedulePreviewFrom: (_start: string, _end: string) => '',
      appointmentRescheduleNoSlotsOnDay: '',
      appointmentRescheduleSubmit: '',
      appointmentRescheduleNoSlots: '',
      appointmentRescheduleSlotsLoading: '',
      appointmentRescheduleSaving: '',
      dayMarkedFreeToast: '',
      dayAlreadyFreeToast: '',
      healthAgendaRefreshing: '',
      healthAgendaActionPending: '',
      appointmentEditTitle: '',
      appointmentEditButton: '',
      appointmentEditSubmit: '',
      appointmentUpdatedToast: '',
      appointmentUpdatedGoogleToast: '',
      calendarGoogleUnverifiedHint: '',
      calendarGoogleErrorToast: '',
      calendarGoogleDeniedToast: '',
    };

export const dashboardPortalCopy = IS_HEALTH_PORTAL
  ? {
      heroSalesLine: (count: number, _members = 0) =>
        count === 1
          ? '1 atendimento pago no app neste mês.'
          : `${count} atendimentos pagos no app neste mês.`,
      heroSalesEmpty: 'Nenhum atendimento pago no app neste mês ainda.',
      revenueTrendSub: 'Últimos meses · consultas avulsas no app',
      chartLegendConsultas: 'Consultas avulsas',
      compositionConsultas: 'Consultas avulsas',
      periodTodayDetail: 'Consultas pagas hoje no app',
      statConsultaBuyers: 'Pacientes com consulta avulsa',
      hidePlanStats: true,
    }
  : {
      heroSalesLine: (count: number, members = 0) =>
        `${count} ${count === 1 ? 'diária vendida' : 'diárias vendidas'} e ${members} ${
          members === 1 ? 'assíduo com plano ativo' : 'assíduos com plano ativo'
        }.`,
      heroSalesEmpty: null as string | null,
      revenueTrendSub: 'Últimos meses · diárias e planos empilhados',
      chartLegendConsultas: 'Diárias',
      chartLegendPlanos: 'Planos',
      compositionConsultas: 'Diárias',
      compositionPlanos: 'Planos',
      periodTodayDetail: 'Diárias de hoje + planos (média diária)',
      statConsultaBuyers: 'Compradores diária',
      statPlanMembers: 'Assíduos com plano',
      hidePlanStats: false,
    };

export const financialStatementPortalCopy = IS_HEALTH_PORTAL
  ? {
      pageSubtitle:
        'Totais de atendimentos marcados e pagos no app Movly Saúde, sem dedução da taxa da plataforma no extrato. ' +
        'No saque, aplicamos a taxa vigente por atendimento, conforme Configurações (healthFeePercent) e overrides da rede/unidade.',
      summaryDailyLabel: 'Atendimentos marcados · valor pago pelos pacientes',
      hidePlanSummary: true,
      closingHint:
        'Detalhamento do período: atendimentos marcados, taxa da plataforma e repasse líquido.',
      dailyClosingLabel: 'Atendimentos marcados',
      dailyClosingDetail: (count: number) =>
        count > 0
          ? `${count} atendimento${count === 1 ? '' : 's'} marcado${count === 1 ? '' : 's'} no período`
          : 'Sem atendimentos marcados no período',
      hidePlanClosingRows: true,
      hidePlansByTypeSection: true,
      dailySectionTitle: (count: number) =>
        `Atendimentos marcados · ${count} lançamento${count === 1 ? '' : 's'}`,
      dailyTableBuyer: 'Paciente',
      dailyTableValue: 'Valor do atendimento',
      dailyEmpty: 'Nenhum atendimento marcado neste mês.',
      unitBreakdownConsultas: 'Atendimentos marcados',
      hideUnitPlanColumn: true,
      timelineConsultas: 'Atendimentos marcados',
      hideTimelinePlanColumn: true,
    }
  : {
      pageSubtitle:
        'Totais de diárias (valor da visita) e de planos (aluno + benefício corporativo), sem dedução da ' +
        'taxa da plataforma no extrato. No saque, aplicamos a taxa vigente por tipo (diárias e planos podem ' +
        'ter percentuais distintos), conforme Configurações e overrides da rede/unidade — inclusive sobre diárias.',
      summaryDailyLabel: 'Diárias · valor pago pelos alunos',
      hidePlanSummary: false,
      closingHint:
        'Detalhamento de tudo que compõe este período: diárias, planos, benefício corporativo, taxa da plataforma e repasse líquido.',
      dailyClosingLabel: 'Diárias',
      dailyClosingDetail: (count: number) =>
        count > 0
          ? `${count} visita${count === 1 ? '' : 's'} no período`
          : 'Sem vendas de diária',
      hidePlanClosingRows: false,
      hidePlansByTypeSection: false,
      dailySectionTitle: (count: number) =>
        `Diárias · ${count} lançamento${count === 1 ? '' : 's'}`,
      dailyTableBuyer: 'Comprador',
      dailyTableValue: 'Valor da diária',
      dailyEmpty: 'Nenhuma diária neste mês.',
      unitBreakdownConsultas: 'Diárias',
      hideUnitPlanColumn: false,
      timelineConsultas: 'Diárias',
      hideTimelinePlanColumn: false,
    };

export const dailyPassPortalCopy = IS_HEALTH_PORTAL
  ? {
      pageSubtitle:
        'Preço da consulta avulsa por horário (janela), alinhado à grade da agenda.',
      statusActive: 'Consultas avulsas ativas para venda',
      statusPaused: 'Consultas pausadas',
      statusActiveDetail: 'Pacientes poderão reservar horários disponíveis no app (fase 2).',
      statusPausedDetail: 'Ninguém consegue comprar consulta avulsa até você reativar.',
      toggleAria: 'Ativar venda de consulta avulsa',
      hideIntegral: true,
      rulesLead:
        'Defina valores por dia da semana, faixa de horário e especialidade — coerentes com a agenda.',
      integralTitle: '',
      integralLead: '',
      modalitiesTitle: 'Especialidades nas regras',
      modalitiesLead: 'Selecione especialidades cobertas pelas faixas de preço.',
      emptyModalities: 'Cadastre especialidades em',
      emptyModalitiesLink: healthPointsLink,
      patientWord: 'paciente',
    }
  : {
      pageSubtitle:
        'Preço da diária vendida no app (sem benefício corporativo).',
      statusActive: 'Diária ativa para venda',
      statusPaused: 'Diária pausada',
      statusActiveDetail: 'Alunos podem comprar diária para esta unidade no app.',
      statusPausedDetail: 'Ninguém consegue comprar diária até você reativar.',
      toggleAria: 'Ativar venda de diária',
      hideIntegral: false,
      rulesLead: undefined as string | undefined,
      integralTitle: 'Diária integral',
      integralLead:
        'Preço padrão fora das faixas promocionais. Vale o dia inteiro na unidade.',
      modalitiesTitle: 'Modalidades da diária integral',
      modalitiesLead: 'O que o aluno pode usar com a diária integral (fora das faixas).',
      emptyModalities: 'Cadastre modalidades em',
      emptyModalitiesLink: fitnessUnitsLink,
      patientWord: 'aluno',
    };
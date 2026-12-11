import type { NetworkSocialContacts } from '../types';

export const NETWORK_SOCIAL_FIELD_DEFS: {
  key: keyof NetworkSocialContacts;
  label: string;
  placeholder: string;
}[] = [
  { key: 'website', label: 'Site', placeholder: 'https://clinica.com.br' },
  { key: 'instagram', label: 'Instagram', placeholder: '@clinica ou URL' },
  { key: 'facebook', label: 'Facebook', placeholder: 'facebook.com/clinica' },
  { key: 'whatsapp', label: 'Celular (mensagens)', placeholder: '(41) 99999-9999' },
  { key: 'tiktok', label: 'TikTok', placeholder: '@clinica' },
  { key: 'youtube', label: 'YouTube', placeholder: 'youtube.com/@clinica' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/company/clinica' },
];

export function emptyNetworkSocialContacts(): NetworkSocialContacts {
  return {
    website: '',
    instagram: '',
    facebook: '',
    whatsapp: '',
    tiktok: '',
    youtube: '',
    linkedin: '',
  };
}

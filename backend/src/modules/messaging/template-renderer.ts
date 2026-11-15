export type TemplateVars = Record<string, string | number | null | undefined>;

export function renderTemplate(
  template: string,
  vars: TemplateVars,
): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = vars[key];
    if (value === null || value === undefined) return '';
    return String(value);
  });
}

export const DEFAULT_MESSAGE_TEMPLATES = [
  {
    code: 'CONFIRMACAO_48H',
    name: 'Confirmação 48h',
    channel: 'WHATSAPP',
    subject: null as string | null,
    body: 'Olá {{pacienteNome}}, sua consulta com {{profissionalNome}} está marcada para {{dataHora}} na {{clinicaNome}}. Responda SIM para confirmar.',
  },
  {
    code: 'LEMBRETE_24H',
    name: 'Lembrete 24h',
    channel: 'WHATSAPP',
    subject: null,
    body: 'Lembrete: {{pacienteNome}}, consulta amanhã às {{dataHora}} com {{profissionalNome}} ({{clinicaNome}}).',
  },
  {
    code: 'LEMBRETE_DIA',
    name: 'Lembrete no dia',
    channel: 'SMS',
    subject: null,
    body: '{{clinicaNome}}: consulta hoje {{dataHora}} com {{profissionalNome}}. Chegue com 10 min de antecedência.',
  },
  {
    code: 'CONFIRMACAO_EMAIL',
    name: 'Confirmação por e-mail',
    channel: 'EMAIL',
    subject: 'Confirme sua consulta — {{clinicaNome}}',
    body: 'Olá {{pacienteNome}},\n\nSua consulta com {{profissionalNome}} está agendada para {{dataHora}}.\n\nAtenciosamente,\n{{clinicaNome}}',
  },
] as const;

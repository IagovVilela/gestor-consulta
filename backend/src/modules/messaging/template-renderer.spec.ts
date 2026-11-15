import { renderTemplate } from './template-renderer';

describe('renderTemplate', () => {
  it('replaces known placeholders', () => {
    const out = renderTemplate('Olá {{pacienteNome}} em {{dataHora}}', {
      pacienteNome: 'Ana',
      dataHora: '10/11 14:00',
    });
    expect(out).toBe('Olá Ana em 10/11 14:00');
  });

  it('replaces missing vars with empty string', () => {
    expect(renderTemplate('X {{missing}} Y', {})).toBe('X  Y');
  });
});

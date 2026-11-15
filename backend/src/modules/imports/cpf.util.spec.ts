import { unformatCPF, validateCPF } from './cpf.util';

describe('cpf.util', () => {
  it('unformats CPF', () => {
    expect(unformatCPF('529.982.247-25')).toBe('52998224725');
  });

  it('rejects invalid CPF', () => {
    expect(validateCPF('11111111111')).toBe(false);
    expect(validateCPF('123')).toBe(false);
  });

  it('accepts a valid CPF', () => {
    // Known valid CPF used in tests
    expect(validateCPF('52998224725')).toBe(true);
  });
});

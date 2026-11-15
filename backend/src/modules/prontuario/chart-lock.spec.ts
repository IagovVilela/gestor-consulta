describe('chart lock rule', () => {
  it('locked prontuario should reject content edits conceptually', () => {
    const canEdit = (locked: boolean) => !locked;
    expect(canEdit(false)).toBe(true);
    expect(canEdit(true)).toBe(false);
  });
});

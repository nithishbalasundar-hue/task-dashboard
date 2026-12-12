import { getVaultFileFormat } from './fileVault';

describe('local document types', () => {
  it('accepts PDF books and previous-year question files', () => {
    expect(getVaultFileFormat({ name: 'Physics PYQs.PDF' })).toBe('pdf');
    expect(getVaultFileFormat({ name: 'large textbook.pdf', size: 1024 ** 3 })).toBe('pdf');
  });

  it('accepts plain-text and Markdown notes', () => {
    expect(getVaultFileFormat({ name: 'chapter notes.txt' })).toBe('text');
    expect(getVaultFileFormat({ name: 'formulas.markdown' })).toBe('text');
    expect(getVaultFileFormat({ name: 'revision.md' })).toBe('text');
    expect(getVaultFileFormat({ name: 'saved note', type: 'text/plain' })).toBe('text');
  });

  it('does not accept document types the reader cannot display', () => {
    expect(getVaultFileFormat({ name: 'notes.docx' })).toBe('');
    expect(getVaultFileFormat({ name: 'book.epub' })).toBe('');
  });
});

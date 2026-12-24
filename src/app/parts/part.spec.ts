import { fromBackup, nameFromFile, Part, splitLabel, toBackup, withPart } from './part';

describe('nameFromFile', () => {
  it('makes a name out of a file name', () => {
    expect(nameFromFile('metal_taper (2).png')).toBe('Metal Taper');
    expect(nameFromFile('low-rush.webp')).toBe('Low Rush');
    expect(nameFromFile('VariAres.jpg')).toBe('VariAres');
  });
  it('leaves the numbers of ratchets alone', () => {
    expect(nameFromFile('3-60.png')).toBe('3-60');
    expect(nameFromFile('M-85.png')).toBe('M-85');
  });
  it('does not take over what cameras and downloads are called', () => {
    for (const name of ['IMG_2041.jpg', '20260717_193712.jpg', 'PXL_20260101.jpg', 'Screenshot 2026-01-01.png', 'image.png'])
      expect(nameFromFile(name)).toBe('');
  });
});

describe('the lower label', () => {
  it('has a half for the ratchet and one for the bit', () => {
    expect(splitLabel('1-60 | METAL TAPER')).toEqual({ ratchet: '1-60', bit: 'METAL TAPER' });
    expect(splitLabel('Hexa')).toEqual({ ratchet: 'Hexa', bit: '' });
  });
  it('changes one half at a time', () => {
    expect(withPart('1-60 | METAL TAPER', 'ratchet', '3-80')).toBe('3-80 | METAL TAPER');
    expect(withPart('1-60', 'bit', 'Rush')).toBe('1-60 | Rush');
    expect(withPart('1-60 | Rush', 'bit', '')).toBe('1-60');
    const alone = withPart('', 'bit', 'Rush');
    expect(splitLabel(alone)).toEqual({ ratchet: '', bit: 'Rush' });
    expect(withPart(alone, 'ratchet', '1-60')).toBe('1-60 | Rush');
  });
});

describe('a backup', () => {
  const part: Part = {
    id: 'a', kind: 'blade', name: 'VariAres', imageDataUrl: 'data:image/webp;base64,AA', imageZoom: 1.2, imageOffsetX: 3, imageOffsetY: 0,
    combo: { ratchetId: 'r', bitId: null, bottomLabel: '3-60', weightLabel: '60 G' },
  };
  it('brings everything back', () => expect(fromBackup(toBackup([part]))).toEqual([part]));
  it('is told from other files', () => {
    expect(() => fromBackup('hello')).toThrow('not a parts backup');
    expect(() => fromBackup('{"parts":[]}')).toThrow('not a parts backup');
  });
  it('takes no pictures from elsewhere', () => {
    const [p] = fromBackup(toBackup([{ ...part, imageDataUrl: 'https://example.com/a.png' }]));
    expect(p.imageDataUrl).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { archiveArgs, extraFiles, missingFiles, requiredInRepository } from './pack-noit.mjs';

describe('extraFiles', () => {
  it('puts each file where Приложение 1 wants it, under its required name', () => {
    expect(
      extraFiles({
        reg: '1234',
        doc: 'InkSpace.pdf',
        guide: 'guide.pdf',
        pptx: 'slides.pptx',
        slides: 'slides.pdf',
        demo: 'film.mp4',
      }),
    ).toEqual([
      { from: 'InkSpace.pdf', folder: 'project/docs/noit/', name: '1234.pdf' },
      { from: 'guide.pdf', folder: 'project/docs/', name: 'user-guide.pdf' },
      { from: 'slides.pptx', folder: 'project/presentation/', name: 'presentation.pptx' },
      { from: 'slides.pdf', folder: 'project/presentation/', name: 'presentation.pdf' },
      { from: 'film.mp4', folder: 'project/demo/', name: 'demo-video.mp4' },
    ]);
  });

  it('leaves out what was not given', () => {
    expect(extraFiles({ reg: 'A-12' })).toEqual([]);
  });

  it('refuses a registration number that could leave the folder', () => {
    expect(() => extraFiles({ reg: '../x' })).toThrow(/registration number/);
    expect(() => extraFiles({})).toThrow(/registration number/);
  });
});

describe('archiveArgs', () => {
  it('adds each file under its folder, then the tree under project/', () => {
    expect(
      archiveArgs({
        out: 'out/1234.zip',
        tree: 'HEAD',
        staged: [{ path: 'tmp/0/1234.pdf', folder: 'project/docs/noit/' }],
      }),
    ).toEqual([
      'archive',
      '--format=zip',
      '--output=out/1234.zip',
      '--prefix=project/docs/noit/',
      '--add-file=tmp/0/1234.pdf',
      '--prefix=project/',
      'HEAD',
    ]);
  });
});

describe('missingFiles', () => {
  it('names the required files the commit does not have', () => {
    expect(missingFiles(['README.md', 'LICENSE'])).toEqual(
      requiredInRepository.filter((file) => file !== 'README.md' && file !== 'LICENSE'),
    );
    expect(missingFiles(requiredInRepository)).toEqual([]);
  });
});

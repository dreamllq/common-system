import { EventEmitter } from 'events';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { Readable } from 'stream';
import { PathType } from './constants/path-type';
import { FsService } from './fs.service';

import * as yauzl from 'yauzl';

vi.mock('yauzl', () => ({ fromBuffer: vi.fn() }));

const yauzlMock = yauzl as unknown as { fromBuffer: Mock };


describe('FsService', () => {
  let fRepository: { findOne: Mock; find: Mock; insert: Mock };
  let fileDetailRepository: { insert: Mock };
  let fileService: { create: Mock };
  let service: FsService;

  beforeEach(() => {
    fRepository = { findOne: vi.fn(), find: vi.fn(), insert: vi.fn() };
    fileDetailRepository = { insert: vi.fn() };
    fileService = { create: vi.fn() };
    service = new FsService(fRepository as any, fileDetailRepository as any, fileService as any);
  });

  describe('getFileName', () => {
    it('keeps the requested name when nothing conflicts', async () => {
      fRepository.findOne.mockResolvedValue(null);

      await expect(service.getFileName({ name: 'notes', parentId: 'p1' })).resolves.toBe('notes');
      expect(fRepository.findOne).toHaveBeenCalledWith({
        where: { name: 'notes', parent: { id: 'p1' } }
      });
    });

    it('appends 2 when the name is taken and no numbered sibling exists', async () => {
      fRepository.findOne.mockResolvedValue({ id: 'f1' });
      fRepository.find.mockResolvedValue([{ name: 'notes' }, { name: 'notes backup' }]);

      await expect(service.getFileName({ name: 'notes', parentId: 'p1' })).resolves.toBe('notes 2');
      expect(fRepository.find).toHaveBeenCalledWith({
        where: { name: expect.objectContaining({ _type: 'like', _value: '%notes%' }), parent: { id: 'p1' } }
      });
    });

    it('continues after the highest numbered sibling', async () => {
      fRepository.findOne.mockResolvedValue({ id: 'f1' });
      fRepository.find.mockResolvedValue([
        { name: 'notes' },
        { name: 'notes 2' },
        { name: 'notes 10' },
        { name: 'notes backup' }
      ]);

      await expect(service.getFileName({ name: 'notes', parentId: 'p1' })).resolves.toBe('notes 11');
    });

    it('ignores siblings that only share a name prefix', async () => {
      fRepository.findOne.mockResolvedValue({ id: 'f1' });
      fRepository.find.mockResolvedValue([{ name: 'ab' }, { name: 'abc 3' }, { name: 'ab cd 4' }]);

      await expect(service.getFileName({ name: 'ab', parentId: 'p1' })).resolves.toBe('ab 2');
    });
  });

  describe('unzipFile', () => {
    const archive = {
      id: 'f1',
      name: 'archive.zip',
      fileDetail: { file: { content: { buffer: Buffer.from('zip') } } },
      parent: { id: 'parent-1' }
    };
    let nodes: Map<string, string>;
    let nodeSequence: number;
    let detailSequence: number;

    const installTree = () => {
      nodes = new Map();
      nodeSequence = 0;
      detailSequence = 0;
      fRepository.findOne.mockImplementation(async ({ where }) => {
        if (where.id === archive.id) return archive;
        const id = nodes.get(`${where.name}|${where.parent.id}`);
        return id ? { id } : null;
      });
      fRepository.insert.mockImplementation(async data => {
        nodeSequence += 1;
        const id = `n${nodeSequence}`;
        nodes.set(`${data.name}|${data.parent.id}`, id);
        return { identifiers: [{ id }] };
      });
      fileDetailRepository.insert.mockImplementation(async () => {
        detailSequence += 1;
        return { identifiers: [{ id: `fd${detailSequence}` }] };
      });
    };

    const installZip = (entries: string[]) => {
      yauzlMock.fromBuffer.mockImplementation((buffer, options, callback) => {
        const zipfile: any = new EventEmitter();
        let index = 0;
        zipfile.readEntry = () => {
          if (index >= entries.length) {
            setImmediate(() => zipfile.emit('end'));
            return;
          }
          const fileName = entries[index++];
          setImmediate(() => zipfile.emit('entry', { fileName, uncompressedSize: 7 }));
        };
        zipfile.openReadStream = (entry, done) => done(null, Readable.from([Buffer.from('content')]));
        callback(null, zipfile);
      });
    };

    const creator = { creator: 'user-1' };

    beforeEach(() => {
      installTree();
      installZip(['archive/a.txt', 'archive/dir/b.txt', 'archive/dir/']);
    });

    it('extracts the entries below a new folder next to the archive', async () => {
      await service.unzipFile('f1', creator);

      expect(yauzlMock.fromBuffer).toHaveBeenCalledWith(Buffer.from('zip'), { lazyEntries: true }, expect.any(Function));
      expect(fRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'f1' },
        relations: { fileDetail: { file: { content: true } }, parent: true }
      });
      expect(fRepository.insert.mock.calls.map(([data]) => [data.name, data.parent.id, data.pathType, data.fileDetail])).toEqual([
        ['archive.zip', 'parent-1', PathType.DIR, undefined],
        ['a', 'n1', PathType.FILE, { id: 'fd1' }],
        ['dir', 'n1', PathType.DIR, undefined],
        ['b', 'n3', PathType.FILE, { id: 'fd2' }]
      ]);
      expect(fRepository.insert.mock.calls.every(([data]) => data.creator.id === 'user-1')).toBe(true);
    });

    it('uploads every file entry once under its mapped path', async () => {
      fileService.create.mockImplementation(async file => `file-${file.originalname}`);

      await service.unzipFile('f1', creator);

      expect(fileService.create.mock.calls.map(([file]) => file.originalname)).toEqual([
        'archive.zip/a.txt',
        'archive.zip/dir/b.txt'
      ]);
      expect(fileService.create.mock.calls[0][0].buffer).toEqual(Buffer.from('content'));
      expect(fileService.create.mock.calls[0][0].size).toBe(7);
      expect(fileDetailRepository.insert.mock.calls.map(([data]) => data.file.id)).toEqual([
        'file-archive.zip/a.txt',
        'file-archive.zip/dir/b.txt'
      ]);
    });

    it('names the file node after the entry without its extension', async () => {
      installZip(['archive/my.notes.v2.md']);

      await service.unzipFile('f1', creator);

      expect(fRepository.insert.mock.calls.map(([data]) => [data.name, data.pathType])).toEqual([
        ['archive.zip', PathType.DIR],
        ['my.notes.v2', PathType.FILE]
      ]);
    });

    it('creates a folder shared by several entries only once', async () => {
      installZip(['archive/dir/a.txt', 'archive/dir/b.txt', 'archive/dir/c.txt']);

      await service.unzipFile('f1', creator);

      expect(fRepository.insert.mock.calls.filter(([data]) => data.name === 'dir')).toHaveLength(1);
      expect(fRepository.insert).toHaveBeenCalledTimes(5);
      expect(fRepository.findOne.mock.calls.filter(([query]) => query.where.name === 'dir')).toHaveLength(3);
    });

    it('keeps the file name of an entry located in the archive root', async () => {
      installZip(['c.txt']);
      fileService.create.mockImplementation(async file => `file-${file.originalname}`);

      await service.unzipFile('f1', creator);

      expect(fileService.create.mock.calls.map(([file]) => file.originalname)).toEqual(['archive.zip/c.txt']);
      expect(fRepository.insert.mock.calls.map(([data]) => [data.name, data.pathType])).toEqual([
        ['archive.zip', PathType.DIR],
        ['c', PathType.FILE]
      ]);
    });
  });
});

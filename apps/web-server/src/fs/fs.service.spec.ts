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

  describe('tree nodes', () => {
    type Node = { id: string; name: string; pathType: PathType; parentId: string | null; fileDetail?: { id: string } };

    const isOperator = (value: unknown): value is { _type: string; _value?: unknown } =>
      !!value && typeof value === 'object' && '_type' in value;

    function createTreeRepository(nodes: Node[]) {
      const matches = (node: Node, where: Record<string, unknown>) =>
        Object.entries(where).every(([key, value]) => {
          if (key === 'parent') {
            if (isOperator(value)) {
              return value._type === 'isNull' ? node.parentId === null : false;
            }
            return (value as { id: string }).id === node.parentId;
          }
          if (isOperator(value)) {
            return value._type === 'like' && String(value._value).replace(/%/g, '') === String((node as Record<string, unknown>)[key]);
          }
          return (node as unknown as Record<string, unknown>)[key] === value;
        });
      const project = (node: Node, relations?: Record<string, unknown>) => {
        const copy: Record<string, unknown> = { ...node };
        if (relations?.parent && node.parentId) {
          const parent = nodes.find(item => item.id === node.parentId);
          if (parent) copy.parent = { id: parent.id, name: parent.name, pathType: parent.pathType };
        }
        return copy;
      };
      return {
        nodes,
        find: vi.fn(async (options: { where: unknown; relations?: Record<string, unknown> }) => {
          const wheres = (Array.isArray(options.where) ? options.where : [options.where]) as Record<string, unknown>[];
          return nodes.filter(node => wheres.some(where => matches(node, where))).map(node => project(node, options.relations));
        }),
        findOne: vi.fn(async (options: { where: unknown; relations?: Record<string, unknown> }) => {
          const wheres = (Array.isArray(options.where) ? options.where : [options.where]) as Record<string, unknown>[];
          const node = nodes.find(item => wheres.some(where => matches(item, where)));
          return node ? project(node, options.relations) : null;
        }),
        insert: vi.fn(async (data: Record<string, unknown>) => {
          const id = `n${nodes.length + 1}-${data.name}`;
          nodes.push({ id, name: data.name as string, pathType: data.pathType as PathType, parentId: (data.parent as { id?: string } | undefined)?.id ?? null });
          return { identifiers: [{ id }] };
        }),
        delete: vi.fn(async (criteria: unknown) => {
          const ids = (Array.isArray(criteria) ? criteria : [criteria]).map(item => (typeof item === 'string' ? item : (item as { id: string }).id));
          for (const id of ids) {
            if (nodes.some(node => node.parentId === id)) {
              throw new Error(`Cannot delete or update a parent row: ${id}`);
            }
            const index = nodes.findIndex(node => node.id === id);
            if (index >= 0) nodes.splice(index, 1);
          }
        })
      };
    }

    const createService = (nodes: Node[]) => {
      const repository = createTreeRepository(nodes);
      const fileDetailRepository = { insert: vi.fn(async () => ({ identifiers: [{ id: 'detail-1' }] })), remove: vi.fn(async () => undefined) };
      const service = new FsService(repository as any, fileDetailRepository as any, { create: vi.fn() } as any);
      return { repository, fileDetailRepository, service };
    };

    describe('create', () => {
      it('creates a node in the root when the parent is the root placeholder', async () => {
        const { repository, service } = createService([]);

        await service.create({ name: 'docs', parentId: 'null', pathType: PathType.DIR } as any, { creator: 'u1' });

        expect(repository.insert).toHaveBeenCalledWith({
          name: 'docs',
          parent: undefined,
          pathType: PathType.DIR,
          fileDetail: undefined,
          creator: { id: 'u1' }
        });
        expect(repository.findOne).toHaveBeenCalledWith({ where: { name: 'docs', parent: expect.objectContaining({ _type: 'isNull' }) } });
      });

      it('creates a node below the given folder and numbers a duplicate name', async () => {
        const { repository, service } = createService([
          { id: 'folder', name: 'folder', pathType: PathType.DIR, parentId: null },
          { id: 'a', name: 'notes', pathType: PathType.DIR, parentId: 'folder' }
        ]);

        await service.create({ name: 'notes', parentId: 'folder', pathType: PathType.DIR } as any, { creator: 'u1' });

        expect(repository.insert.mock.calls[0][0]).toMatchObject({ name: 'notes 2', parent: { id: 'folder' } });
      });
    });

    describe('remove', () => {
      it('deletes a file node on its own', async () => {
        const { repository, service } = createService([{ id: 'file', name: 'a', pathType: PathType.FILE, parentId: null, fileDetail: { id: 'd1' } }]);

        await service.remove('file');

        expect(repository.delete.mock.calls).toEqual([['file']]);
      });

      it('ignores an unknown id', async () => {
        const { repository, service } = createService([]);

        await service.remove('missing');

        expect(repository.delete).not.toHaveBeenCalled();
      });

      it('deletes a folder with its whole subtree level by level, deepest first', async () => {
        const { repository, fileDetailRepository, service } = createService([
          { id: 'root', name: 'root', pathType: PathType.DIR, parentId: null },
          { id: 'sub', name: 'sub', pathType: PathType.DIR, parentId: 'root' },
          { id: 'deep', name: 'deep', pathType: PathType.DIR, parentId: 'sub' },
          { id: 'file-1', name: 'file-1', pathType: PathType.FILE, parentId: 'root', fileDetail: { id: 'd1' } },
          { id: 'file-2', name: 'file-2', pathType: PathType.FILE, parentId: 'deep', fileDetail: { id: 'd2' } },
          { id: 'other', name: 'other', pathType: PathType.DIR, parentId: null }
        ]);

        await service.remove('root');

        expect(repository.delete.mock.calls).toEqual([[['file-2']], [['deep']], [['sub', 'file-1']], ['root']]);
        const removedDetails = fileDetailRepository.remove.mock.calls[0] as unknown as [{ id: string }[]];
        expect(removedDetails[0].map(detail => detail.id).sort()).toEqual(['d1', 'd2']);
        expect(repository.nodes.map(node => node.id)).toEqual(['other']);
      });

      it('deletes an empty folder without touching file details', async () => {
        const { repository, fileDetailRepository, service } = createService([{ id: 'empty', name: 'empty', pathType: PathType.DIR, parentId: null }]);

        await service.remove('empty');

        expect(repository.delete.mock.calls).toEqual([['empty']]);
        expect(fileDetailRepository.remove).not.toHaveBeenCalled();
      });
    });

    describe('getParentPath', () => {
      it('lists the ancestors from the root down to the parent', async () => {
        const { repository, service } = createService([
          { id: 'root', name: 'root', pathType: PathType.DIR, parentId: null },
          { id: 'sub', name: 'sub', pathType: PathType.DIR, parentId: 'root' },
          { id: 'file', name: 'file', pathType: PathType.FILE, parentId: 'sub' }
        ]);

        await expect(service.getParentPath('file')).resolves.toEqual([
          { id: 'root', name: 'root', pathType: PathType.DIR },
          { id: 'sub', name: 'sub', pathType: PathType.DIR }
        ]);
        expect(repository.findOne).toHaveBeenCalledTimes(3);
      });

      it('is empty for a node in the root', async () => {
        const { service } = createService([{ id: 'root', name: 'root', pathType: PathType.DIR, parentId: null }]);

        await expect(service.getParentPath('root')).resolves.toEqual([]);
      });
    });
  });
});

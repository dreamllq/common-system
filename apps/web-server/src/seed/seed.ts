import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { Area } from 'src/area/area.entity';
import { Resource, type PermissionSource } from 'src/resources/resource.entity';
import { PERMISSIONS, moduleOf, type PermissionDefinition } from 'src/iam/authz/permission-catalogue';
import { AiServiceType } from 'src/ai/ai-common/ai-service-type/entities/ai-service-type.entity';
import { dataSourceOptions } from '../data-source';

export const RESOURCES: PermissionDefinition[] = PERMISSIONS;

const AI_SERVICE_TYPES: { name: string; value: string }[] = [
  { name: '文本对话', value: 'CHAT' },
  { name: '文本生图', value: 'TEXT_TO_IMAGE' },
  { name: '图像理解', value: 'IMAGE_INFER' }
];

type AreaRecord = {
  id: string;
  pid: number;
  deep: number;
  name: string;
  pinyin_prefix: string;
  pinyin: string;
  ext_id: string;
  ext_name: string;
};

const AREA_BATCH_SIZE = 500;

export async function seedResources(dataSource: DataSource): Promise<{ inserted: number; skipped: string[] }> {
  const repository = dataSource.getRepository(Resource);
  const existing = await repository.find();
  const keys = new Set(existing.map(resource => resource.key));
  const names = new Set(existing.map(resource => resource.name));
  const missing = RESOURCES.filter(resource => !keys.has(resource.key));
  const toInsert = missing.filter(resource => !names.has(resource.name));
  const skipped = missing.filter(resource => names.has(resource.name)).map(resource => resource.key);
  if (toInsert.length > 0) {
    await repository.insert(
      toInsert.map(resource => ({ ...resource, module: moduleOf(resource.key), source: 'code' as PermissionSource }))
    );
  }
  return { inserted: toInsert.length, skipped };
}

export async function seedAiServiceTypes(dataSource: DataSource): Promise<number> {
  const repository = dataSource.getRepository(AiServiceType);
  const existing = new Set((await repository.find()).map(type => type.value));
  const missing = AI_SERVICE_TYPES.filter(type => !existing.has(type.value));
  if (missing.length > 0) {
    await insertInBatches(dataSource, missing, batch => repository.insert(batch));
  }
  return missing.length;
}

export async function seedAreas(dataSource: DataSource): Promise<number> {
  const repository = dataSource.getRepository(Area);
  if (await repository.count() > 0) {
    return 0;
  }
  const file = path.join(__dirname, 'data/area.json');
  const areas = JSON.parse(fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, '')) as AreaRecord[];
  const rows = areas.map(area => ({
    id: Number(area.id),
    parentId: area.pid,
    deep: area.deep,
    name: area.name,
    pinyinPrefix: area.pinyin_prefix,
    pinyin: area.pinyin,
    extId: area.ext_id,
    extName: area.ext_name
  }));
  await insertInBatches(dataSource, rows, batch => repository.insert(batch));
  return rows.length;
}

async function insertInBatches<T>(dataSource: DataSource, rows: T[], insert: (batch: T[]) => Promise<unknown>) {
  await dataSource.transaction(async (manager) => {
    for (let index = 0; index < rows.length; index += AREA_BATCH_SIZE) {
      await insert(rows.slice(index, index + AREA_BATCH_SIZE));
    }
    return manager;
  });
}

async function main() {
  const dataSource = new DataSource({ ...dataSourceOptions, migrations: [], synchronize: false, logging: ['error'] });
  await dataSource.initialize();
  try {
    const resources = await seedResources(dataSource);
    const serviceTypes = await seedAiServiceTypes(dataSource);
    const areas = await seedAreas(dataSource);
    if (resources.skipped.length > 0) {
      console.warn(`seed: resources not inserted because their name is taken by another key: ${resources.skipped.join(', ')}`);
    }
    console.log(`seed done: ${resources.inserted} resources, ${serviceTypes} ai service types, ${areas} areas inserted`);
  } finally {
    await dataSource.destroy();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('seed failed', error);
    process.exit(1);
  });
}

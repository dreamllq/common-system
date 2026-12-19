import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { Area } from 'src/area/area.entity';
import { Resource } from 'src/resources/resource.entity';
import { AiServiceType } from 'src/ai/ai-common/ai-service-type/entities/ai-service-type.entity';
import { dataSourceOptions } from '../data-source';

type ResourceDefinition = { key: string; name: string };

export const RESOURCES: ResourceDefinition[] = [
  { key: 'users_read', name: '用户管理-查询' },
  { key: 'users_create', name: '用户管理-创建' },
  { key: 'users_update', name: '用户管理-更新' },
  { key: 'users_delete', name: '用户管理-删除' },
  { key: 'roles_read', name: '角色管理-查询' },
  { key: 'roles_create', name: '角色管理-创建' },
  { key: 'roles_update', name: '角色管理-更新' },
  { key: 'roles_delete', name: '角色管理-删除' },
  { key: 'resources_read', name: '资源管理-查询' },
  { key: 'resources_create', name: '资源管理-创建' },
  { key: 'resources_update', name: '资源管理-更新' },
  { key: 'resources_delete', name: '资源管理-删除' },
  { key: 'setting_read', name: '系统设置-查询' },
  { key: 'setting_write', name: '系统设置-修改' },
  { key: 'weixin_read', name: '微信应用-查询' },
  { key: 'weixin_write', name: '微信应用-修改' },
  { key: 'weixin_delete', name: '微信应用-删除' },
  { key: 'mall_read', name: '商城订单-查询' },
  { key: 'file_read', name: '文件-查询' },
  { key: 'file_write', name: '文件-上传' }
];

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
    await repository.insert(toInsert);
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

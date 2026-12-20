import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { WeixinPay } from './weixin-pay.entity';
import { Repository } from 'typeorm';
import { IPaginationOptions } from 'src/types';

export type WeixinPayData = Pick<
  WeixinPay,
  'name' | 'mchid' | 'notifyUrl' | 'partnerKey' | 'pfx' | 'spbillCreateIp' | 'apiV3Key' | 'serialNo' | 'privateKey' | 'platformSerial' | 'platformPublicKey'
>;

const V2_FIELDS = ['partnerKey', 'pfx', 'spbillCreateIp'] as const;
const V3_FIELDS = ['apiV3Key', 'serialNo', 'privateKey', 'platformSerial', 'platformPublicKey'] as const;
const WRITABLE_FIELDS = ['name', 'mchid', 'notifyUrl', ...V2_FIELDS, ...V3_FIELDS] as const;

@Injectable()
export class WeixinPayService {
  
  constructor(
    @InjectRepository(WeixinPay)
    private weixinPayRepository: Repository<WeixinPay>,
  ) {}

  create(data: WeixinPayData) {
    return this.weixinPayRepository.insert(this.pickFields(data));
  }

  remove(id:string) {
    return this.weixinPayRepository.delete(id);
  }

  update(id:string, data: Partial<WeixinPayData>) {
    return this.weixinPayRepository.update(id, this.pickFields(data));
  }

  findOne(id:string) {
    return this.weixinPayRepository.findOneBy({ id });
  }

  findOneByMchid(mchid:string) {
    return this.weixinPayRepository.findOneBy({ mchid });
  }

  findAll() {
    return this.weixinPayRepository.find({ order: { createDate: 'DESC' } });
  }

  async paginate(options: IPaginationOptions) {
    const [list, count] = await this.weixinPayRepository.findAndCount({
      order: { createDate: 'DESC' },
      skip: (options.pageNo - 1) * options.pageSize,
      take: options.pageSize
    });
    return {
      list,
      count 
    };
  }

  private pickFields(data: Partial<WeixinPayData>): Partial<WeixinPayData> {
    const picked: Partial<WeixinPayData> = {};
    for (const field of WRITABLE_FIELDS) {
      if (data[field] !== undefined) {
        picked[field] = data[field];
      }
    }
    return picked;
  }
}

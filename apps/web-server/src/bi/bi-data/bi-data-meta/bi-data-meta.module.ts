import { Module } from '@nestjs/common';
import { BiDataMetaService } from './bi-data-meta.service';
import { BiDataMetaController } from './bi-data-meta.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BiDataMeta } from './entities/bi-data-meta.entity';
import { IamModule } from 'src/iam/iam.module';

@Module({
  imports: [TypeOrmModule.forFeature([BiDataMeta]), IamModule],
  controllers: [BiDataMetaController],
  providers: [BiDataMetaService],
  exports: [BiDataMetaService]
})
export class BiDataMetaModule {}

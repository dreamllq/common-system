import { Module } from '@nestjs/common';
import { ResourcesService } from './resources.service';
import { ResourcesController } from './resources.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Resource } from './resource.entity';
import { IamModule } from 'src/iam/iam.module';

@Module({
  imports: [TypeOrmModule.forFeature([Resource]), IamModule],
  providers: [ResourcesService],
  controllers: [ResourcesController],
  exports: [ResourcesService]
})
export class ResourcesModule {}

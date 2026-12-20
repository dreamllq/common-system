import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from './role.entity';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { ResourcesModule } from 'src/resources/resources.module';
import { IamModule } from 'src/iam/iam.module';
import { DepartmentModule } from 'src/department/department.module';

@Module({
  imports: [TypeOrmModule.forFeature([Role]), ResourcesModule, IamModule, DepartmentModule],
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService]
})
export class RolesModule {}

import { ApiProperty } from '@nestjs/swagger';
import { SuccessResult } from 'src/common-model';
import { Department } from '../department.entity';

export class DepartmentGetTreeResponse extends SuccessResult<Department[]> {
  @ApiProperty({ type: [Department] })
  data: Department[];
}

export class DepartmentGetAllResponse extends SuccessResult<Department[]> {
  @ApiProperty({ type: [Department] })
  data: Department[];
}

export class DepartmentGetResponse extends SuccessResult<Department> {
  @ApiProperty({ type: Department })
  data: Department;
}

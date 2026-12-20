import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from 'src/roles/role.entity';
import { Entity, Column, PrimaryGeneratedColumn, PrimaryColumn, CreateDateColumn, UpdateDateColumn, ManyToMany, JoinTable, OneToOne, JoinColumn, OneToMany, ManyToOne } from 'typeorm';
import { Password } from './password.entity';
import { Address } from 'src/address/address.entity';
import { WeixinPlatformUser } from 'src/weixin-platform/weixin-platform-user/weixin-platform-user.entity';
import { Department } from 'src/department/department.entity';
import type { AccountKind } from 'src/iam/auth-policy';
import { IamSystem } from 'src/iam/authz/system/iam-system.entity';
import { IamIdentity } from 'src/iam/identity/iam-identity.entity';

@Entity()
export class User {
  @ApiProperty({ description: '用户id' })
  @PrimaryGeneratedColumn('uuid')
    id: string;

  @ApiProperty({ enum: ['staff', 'customer'], description: '账号类型：staff 员工（后台账号），customer 客户（自助注册）' })
  @Column({ type: 'varchar', length: 16, default: 'customer' })
    kind: AccountKind;

  @ApiProperty({ description: '首次登录或密码被管理员重置后必须先修改密码' })
  @Column({ default: false })
    mustChangePassword: boolean;

  @ApiPropertyOptional({ description: '所属部门id' })
  @Column({ type: 'varchar', length: 36, nullable: true })
    deptId: string | null;

  @ApiProperty({ type: () => [IamSystem], description: '可以登录的系统' })
  @ManyToMany(() => IamSystem)
  @JoinTable({
    name: 'iam_account_system',
    joinColumn: { name: 'userId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'systemId', referencedColumnName: 'id' }
  })
    systems: IamSystem[];

  @ApiPropertyOptional({ type: () => Department, description: '所属部门' })
  @ManyToOne(() => Department, (department) => department.members, { nullable: true })
  @JoinColumn()
    dept: Department | null;

  @ApiProperty({ description: '用户名' })
  @Column({
    unique: true,
    nullable: true 
  })
    username: string;

  @ApiProperty({ type: Password })
  @OneToOne(() => Password)
  @JoinColumn()
    password: Password;

  @ApiProperty({ description: '昵称' })
  @Column({ nullable: true })
    nickName: string;


  @ApiProperty()
  @Column({ nullable: true })
    headimg:string;

  @ApiProperty({ description: '手机号' })
  @Column({
    unique: true,
    nullable: true 
  })
    mobile: string;

  @ApiProperty({ description: '是否活跃' })
  @Column({ default: true })
    isActive: boolean; 

  @ApiProperty({
    enum: [true, false],
    description: '是否为超级管理员'
  })
  @Column({ default: false })
    isSuper: boolean; 

  @ApiProperty({
    description: '角色',
    type: [Role]
  })
  @ManyToMany(() => Role)
  @JoinTable()
    roles: Role[];

  @ApiProperty({ type: () => [WeixinPlatformUser] })
  @OneToMany(() => WeixinPlatformUser, (weixinUser) => weixinUser.user)
    weixinPlatformUsers: WeixinPlatformUser[];

  @ApiProperty({ type: () => [Address] })
  @OneToMany(() => Address, (address) => address.user)
    addresses: Address[];

  @ApiPropertyOptional({ type: () => [IamIdentity], description: '绑定的第三方账号' })
  @OneToMany(() => IamIdentity, (identity) => identity.user)
    identities: IamIdentity[];

  @ApiProperty({ description: '创建时间' })
  @CreateDateColumn()
    createDate: Date;
      
  @ApiProperty({ description: '更新时间' })
  @UpdateDateColumn()
    updateDate: Date;
}
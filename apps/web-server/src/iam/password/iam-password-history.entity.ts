import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('iam_password_history')
@Index(['userId', 'id'])
export class IamPasswordHistory {
  @PrimaryGeneratedColumn({ type: 'int' })
    id: number;

  @Column({ type: 'char', length: 36 })
    userId: string;

  @Column({ type: 'varchar', length: 255 })
    hash: string;

  @CreateDateColumn({ type: 'datetime' })
    createDate: Date;
}

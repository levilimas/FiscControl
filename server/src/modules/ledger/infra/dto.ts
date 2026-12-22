import { ApiProperty, PartialType } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { VISIBLE_TEXT } from '../../../shared/http/visible-text';
import {
  CATEGORIES,
  MAX_CENTS,
  NATURES,
  type Category,
  type Nature,
} from '../domain/ledger';

export class AccountDto {
  @ApiProperty({ example: 'Conta corrente' })
  @IsString()
  @Matches(VISIBLE_TEXT, { message: 'name não pode ser vazio' })
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: 150000, description: 'Em centavos' })
  @IsInt()
  @Min(-MAX_CENTS)
  @Max(MAX_CENTS)
  initialBalanceCents: number;
}
// Campo ausente não muda; null é erro, não ausência.
const PATCH = { skipNullProperties: false };
export class UpdateAccountDto extends PartialType(AccountDto, PATCH) {}

export class TransactionDto {
  @ApiProperty()
  @IsUUID()
  accountId: string;

  @ApiProperty({ enum: NATURES })
  @IsIn(NATURES)
  nature: Nature;

  @ApiProperty({ example: 4590, description: 'Em centavos, sempre positivo' })
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  amountCents: number;

  @ApiProperty({ example: 'Mercado' })
  @IsString()
  @Matches(VISIBLE_TEXT, { message: 'description não pode ser vazia' })
  @MaxLength(120)
  description: string;

  @ApiProperty({ enum: CATEGORIES })
  @IsIn(CATEGORIES)
  category: Category;

  @ApiProperty({ example: '2026-12-21' })
  @Matches(/^20\d{2}-\d{2}-\d{2}$/, { message: 'date precisa ser AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  date: string;
}
export class UpdateTransactionDto extends PartialType(TransactionDto, PATCH) {}

export class QuickEntryDto {
  @ApiProperty({ example: '45,90 mercado' })
  @IsString()
  @MaxLength(200)
  text: string;
}

export class MonthQueryDto {
  @ApiProperty({ required: false, example: '2026-12' })
  @IsOptional()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, {
    message: 'month precisa ser AAAA-MM',
  })
  month?: string;
}

export class SettingsDto {
  @ApiProperty({ example: 5, description: 'Dia do salário' })
  @IsInt()
  @Min(1)
  @Max(31)
  payday: number;
}

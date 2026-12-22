import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import {
  CurrentUserId,
  JwtAuthGuard,
} from '../../identity/infra/http/jwt-auth.guard';
import { LedgerService } from '../application/ledger.service';
import {
  AccountDto,
  MonthQueryDto,
  QuickEntryDto,
  SettingsDto,
  TransactionDto,
  UpdateAccountDto,
  UpdateTransactionDto,
} from './dto';

@ApiTags('ledger')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('accounts')
  accounts(@CurrentUserId() userId: string) {
    return this.ledger.accounts(userId);
  }

  @Post('accounts')
  createAccount(@CurrentUserId() userId: string, @Body() body: AccountDto) {
    return this.ledger.createAccount(userId, body);
  }

  @Patch('accounts/:id')
  updateAccount(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAccountDto,
  ) {
    return this.ledger.updateAccount(userId, id, body);
  }

  @Delete('accounts/:id')
  @HttpCode(204)
  deleteAccount(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ledger.deleteAccount(userId, id);
  }

  @Get('transactions')
  transactions(@CurrentUserId() userId: string, @Query() query: MonthQueryDto) {
    return this.ledger.transactions(userId, query.month);
  }

  @Post('transactions')
  @ApiHeader({
    name: 'idempotency-key',
    required: false,
    description: 'UUID. Repetir a mesma chave não lança em dobro',
  })
  createTransaction(
    @CurrentUserId() userId: string,
    @Body() body: TransactionDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !isUUID(idempotencyKey)) {
      throw new BadRequestException(['Idempotency-Key precisa ser um UUID']);
    }
    return this.ledger.createTransaction(userId, body, idempotencyKey || null);
  }

  @Post('transactions/quick')
  @HttpCode(200)
  quick(@Body() body: QuickEntryDto) {
    return this.ledger.quickDraft(body.text);
  }

  @Patch('transactions/:id')
  updateTransaction(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionDto,
  ) {
    return this.ledger.updateTransaction(userId, id, body);
  }

  @Delete('transactions/:id')
  @HttpCode(204)
  deleteTransaction(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ledger.deleteTransaction(userId, id);
  }

  @Get('summary/monthly')
  monthly(@CurrentUserId() userId: string, @Query() query: MonthQueryDto) {
    return this.ledger.monthly(userId, query.month);
  }

  @Get('summary/available')
  available(@CurrentUserId() userId: string) {
    return this.ledger.available(userId);
  }

  @Patch('me/settings')
  @HttpCode(204)
  settings(@CurrentUserId() userId: string, @Body() body: SettingsDto) {
    return this.ledger.setPayday(userId, body.payday);
  }
}

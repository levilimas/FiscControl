import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';
import { VISIBLE_TEXT } from '../../../../shared/http/visible-text';

export class LoginDto {
  @ApiProperty({ example: 'ana@exemplo.test' })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'uma-senha-boa' })
  @IsString()
  @MaxLength(1024)
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'uma-senha-boa' })
  @IsString()
  @MaxLength(1024)
  currentPassword: string;

  // Sem MaxLength: o limite é do domínio, que responde invalid-password.
  @ApiProperty({ example: 'outra-frase-boa' })
  @IsString()
  newPassword: string;
}

export class RegisterDto extends LoginDto {
  @ApiProperty({ example: 'Ana' })
  @IsString()
  @Matches(VISIBLE_TEXT, { message: 'name não pode ser vazio' })
  @MaxLength(120)
  name: string;
}

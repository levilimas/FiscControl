import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';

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

export class RegisterDto extends LoginDto {
  @ApiProperty({ example: 'Ana' })
  @IsString()
  @Matches(/\S/, { message: 'name não pode ser vazio' })
  @MaxLength(120)
  name: string;
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SessionService } from './session.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { IsOptional, IsString, MinLength } from 'class-validator';

class RefreshDto {
  @IsString()
  refresh_token: string;
}

class MfaTokenDto {
  @IsString()
  @MinLength(6)
  token: string;
}

@Controller('auth')
export class SecurityController {
  constructor(private readonly sessionService: SessionService) {}

  @Post('refresh')
  async refresh(@Body() dto: RefreshDto, @Req() req: any) {
    return this.sessionService.refresh(dto.refresh_token, {
      ip: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  listSessions(@CurrentUser() user: any) {
    return this.sessionService.listSessions(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:id')
  revokeSession(@CurrentUser() user: any, @Param('id') id: string) {
    return this.sessionService.revokeSession(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('sessions/revoke-all')
  revokeAll(@CurrentUser() user: any) {
    return this.sessionService.revokeAll(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup')
  setupMfa(@CurrentUser() user: any) {
    return this.sessionService.setupMfa(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable')
  enableMfa(@CurrentUser() user: any, @Body() dto: MfaTokenDto) {
    return this.sessionService.enableMfa(user.id, dto.token);
  }
}

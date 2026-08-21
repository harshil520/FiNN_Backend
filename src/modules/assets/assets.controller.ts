import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AssetsService } from './assets.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('assets')
@UseGuards(SupabaseAuthGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get('net-worth')
  async getNetWorth(@CurrentUser() user: AuthenticatedUser) {
    return this.assetsService.calculateNetWorth(user.id, user.token);
  }

  @Get()
  async listAssets(@CurrentUser() user: AuthenticatedUser) {
    return this.assetsService.listAssets(user.id, user.token);
  }

  @Get(':id')
  async getAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.assetsService.getAsset(user.id, id, user.token);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAssetDto,
  ) {
    return this.assetsService.createAsset(user.id, dto, user.token);
  }

  @Patch(':id')
  async updateAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.assetsService.updateAsset(user.id, id, dto, user.token);
  }

  @Delete(':id')
  async deleteAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.assetsService.deleteAsset(user.id, id, user.token);
  }
}

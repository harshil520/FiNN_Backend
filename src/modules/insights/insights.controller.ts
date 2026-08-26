import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { InsightsService } from './insights.service';
import { InsightsQueryDto } from './dto/insights-query.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('insights')
@UseGuards(SupabaseAuthGuard)
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  @Get()
  async getInsights(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InsightsQueryDto,
  ) {
    return this.insightsService.getInsights(user.id, user.token, query.month);
  }

  @Get('savings-rate')
  async getSavingsRate(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InsightsQueryDto,
  ) {
    return this.insightsService.getSavingsRate(user.id, user.token, query.month);
  }
}

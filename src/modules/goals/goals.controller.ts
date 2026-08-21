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
import { GoalsService } from './goals.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalTransactionDto } from './dto/goal-transaction.dto';
import { SupabaseAuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('goals')
@UseGuards(SupabaseAuthGuard)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  async listGoals(@CurrentUser() user: AuthenticatedUser) {
    return this.goalsService.listGoals(user.id, user.token);
  }

  @Get(':id')
  async getGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.goalsService.getGoal(user.id, id, user.token);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGoalDto,
  ) {
    return this.goalsService.createGoal(user.id, dto, user.token);
  }

  @Patch(':id')
  async updateGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateGoalDto,
  ) {
    return this.goalsService.updateGoal(user.id, id, dto, user.token);
  }

  @Delete(':id')
  async deleteGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.goalsService.deleteGoal(user.id, id, user.token);
  }

  @Post(':id/contribute')
  @HttpCode(HttpStatus.OK)
  async contribute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: GoalTransactionDto,
  ) {
    return this.goalsService.contribute(user.id, id, dto, user.token);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: GoalTransactionDto,
  ) {
    return this.goalsService.withdraw(user.id, id, dto, user.token);
  }
}

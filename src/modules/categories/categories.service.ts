import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseService } from '../../infrastructure/supabase/supabase.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { ErrorCode } from '../../common/constants/error-codes';

@Injectable()
export class CategoriesService {
  private readonly logger = new Logger(CategoriesService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  async listCategories(userId: string, token?: string) {
    const client = this.supabaseService.getClient(token);

    let { data, error } = await client
      .from('categories')
      .select('*')
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order('name', { ascending: true });

    if (error) {
      this.logger.error(`Error listing categories: ${error.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not fetch categories',
      });
    }

    if (!data || data.length === 0) {
      this.logger.log(`No categories found for user ${userId}. Seeding default categories...`);
      const defaultCategories = [
        // Income Categories
        { user_id: userId, name: 'Salary', icon: 'briefcase', color: 'bg-green-500', type: 'income' },
        { user_id: userId, name: 'Freelance', icon: 'laptop', color: 'bg-teal-500', type: 'income' },
        { user_id: userId, name: 'Investments', icon: 'trending-up', color: 'bg-emerald-500', type: 'income' },
        { user_id: userId, name: 'Gifts/Others', icon: 'gift', color: 'bg-purple-500', type: 'income' },
        
        // Expense Categories
        { user_id: userId, name: 'Food & Dining', icon: 'utensils', color: 'bg-red-500', type: 'expense', sub_categories: 'Groceries,Restaurants' },
        { user_id: userId, name: 'Shopping', icon: 'shopping-bag', color: 'bg-pink-500', type: 'expense' },
        { user_id: userId, name: 'Transportation', icon: 'car', color: 'bg-blue-500', type: 'expense' },
        { user_id: userId, name: 'Bills & Utilities', icon: 'receipt', color: 'bg-orange-500', type: 'expense' },
        { user_id: userId, name: 'Entertainment', icon: 'film', color: 'bg-indigo-500', type: 'expense' },
        { user_id: userId, name: 'Health & Fitness', icon: 'heart', color: 'bg-rose-500', type: 'expense' },
        { user_id: userId, name: 'Education', icon: 'graduation-cap', color: 'bg-cyan-500', type: 'expense' },
        { user_id: userId, name: 'Travel', icon: 'plane', color: 'bg-sky-500', type: 'expense' },
      ];

      const { data: seededData, error: seedError } = await client
        .from('categories')
        .insert(defaultCategories)
        .select();

      if (seedError) {
        this.logger.error(`Failed to seed categories for user ${userId}: ${seedError.message}`);
      } else if (seededData) {
        data = seededData;
        data.sort((a, b) => a.name.localeCompare(b.name));
      }
    }

    return (data || []).map((cat) => this.mapCategory(cat));
  }

  async createCategory(userId: string, dto: CreateCategoryDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data, error } = await client
      .from('categories')
      .insert([
        {
          user_id: userId,
          name: dto.name,
          icon: dto.icon,
          color: dto.color,
          type: dto.type,
          sub_categories: dto.subCategories || null,
        },
      ])
      .select()
      .single();

    if (error || !data) {
      this.logger.error(`Error creating category: ${error?.message}`);
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: error?.message || 'Could not create category',
      });
    }

    return this.mapCategory(data);
  }

  async updateCategory(userId: string, id: string, dto: UpdateCategoryDto, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: category, error: fetchError } = await client
      .from('categories')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !category) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Category not found',
      });
    }

    if (!category.user_id) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Global categories cannot be modified',
      });
    }

    if (category.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You can only modify your own custom categories',
      });
    }

    const updates: Record<string, any> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.icon !== undefined) updates.icon = dto.icon;
    if (dto.color !== undefined) updates.color = dto.color;
    if (dto.type !== undefined) updates.type = dto.type;
    if (dto.subCategories !== undefined) updates.sub_categories = dto.subCategories;

    const { data: updated, error: updateError } = await client
      .from('categories')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updated) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Could not update category',
      });
    }

    return this.mapCategory(updated);
  }

  async deleteCategory(userId: string, id: string, token?: string) {
    const client = this.supabaseService.getClient(token);
    const { data: category, error: fetchError } = await client
      .from('categories')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !category) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Category not found',
      });
    }

    if (!category.user_id) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Global categories cannot be deleted',
      });
    }

    if (category.user_id !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'You can only delete your own custom categories',
      });
    }

    const { error: deleteError } = await client
      .from('categories')
      .delete()
      .eq('id', id);

    if (deleteError) {
      throw new InternalServerErrorException({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to delete category',
      });
    }

    return { message: 'Category deleted successfully' };
  }

  private mapCategory(raw: any) {
    return {
      id: raw.id,
      name: raw.name,
      icon: raw.icon,
      color: raw.color,
      type: raw.type,
      subCategories: raw.sub_categories,
      userId: raw.user_id,
      isGlobal: raw.user_id === null,
    };
  }
}

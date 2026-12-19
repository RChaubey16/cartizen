import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { SearchModule } from '../search/search.module.js';
import { CatalogService } from './catalog.service.js';
import { CategoriesController } from './categories.controller.js';
import { CategoryService } from './category.service.js';
import { ProductService } from './product.service.js';
import { ProductsController } from './products.controller.js';
import { VariantsController } from './variants.controller.js';

@Module({
  imports: [InventoryModule, ReviewsModule, SearchModule],
  controllers: [ProductsController, CategoriesController, VariantsController],
  providers: [CatalogService, CategoryService, ProductService],
  exports: [CatalogService, CategoryService, ProductService],
})
export class CatalogModule {}

import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { SearchModule } from '../search/search.module.js';
import { CatalogService } from './catalog.service.js';
import { CategoryAdminService } from './category-admin.service.js';
import { CategoriesController } from './categories.controller.js';
import { CategoryService } from './category.service.js';
import { ProductAdminService } from './product-admin.service.js';
import { ProductService } from './product.service.js';
import { ProductsController } from './products.controller.js';
import { VariantsController } from './variants.controller.js';

@Module({
  imports: [AuditModule, InventoryModule, ReviewsModule, SearchModule],
  controllers: [ProductsController, CategoriesController, VariantsController],
  providers: [
    CatalogService,
    CategoryService,
    ProductService,
    CategoryAdminService,
    ProductAdminService,
  ],
  exports: [
    CatalogService,
    CategoryService,
    ProductService,
    CategoryAdminService,
    ProductAdminService,
  ],
})
export class CatalogModule {}

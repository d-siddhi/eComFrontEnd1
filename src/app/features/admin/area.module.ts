import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { AreaLayoutComponent } from './admin-layout.component';
import { ProductEditorComponent } from './product-editor.component';
import { ResourcePageComponent } from './resource-page.component';
import { ResourcesService } from './resources.service';

/** The parts that the admin, seller and delivery areas share. */
@NgModule({
  declarations: [AreaLayoutComponent, ProductEditorComponent, ResourcePageComponent],
  imports: [SharedModule],
  exports: [AreaLayoutComponent, ProductEditorComponent, ResourcePageComponent],
  providers: [ResourcesService],
})
export class AreaModule {}

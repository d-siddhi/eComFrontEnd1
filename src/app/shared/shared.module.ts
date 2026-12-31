import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AddressFormComponent } from './address-form.component';
import { EmptyComponent, LoaderComponent, PagerComponent, ProductCardComponent, ProgressComponent, ShelfComponent, TimelineComponent, TotalsComponent } from './blocks';
import { ConfirmComponent, DialogComponent, FormPanelComponent } from './dialogs';
import { ImageViewerComponent } from './image-viewer.component';
import { MovingPhotoComponent, ZoomPhotoComponent } from './photos.component';
import { ChecklistComponent, FieldComponent, FieldsComponent, ImageInputComponent, PickerComponent, SecretComponent } from './inputs';
import { FilePipe, LabelPipe, MoneyPipe, OptionsPipe } from './pipes';
import { IconComponent, LogoComponent, PhotoComponent, StarsComponent, StatusComponent } from './visuals';

const PARTS = [
  AddressFormComponent, EmptyComponent, LoaderComponent, PagerComponent, ProductCardComponent, ProgressComponent, ShelfComponent, TimelineComponent, TotalsComponent,
  ImageViewerComponent, MovingPhotoComponent, ZoomPhotoComponent, ConfirmComponent, DialogComponent, FormPanelComponent, ChecklistComponent, FieldComponent, FieldsComponent, ImageInputComponent, PickerComponent, SecretComponent,
  FilePipe, LabelPipe, MoneyPipe, OptionsPipe, IconComponent, LogoComponent, PhotoComponent, StarsComponent, StatusComponent,
];

@NgModule({
  declarations: PARTS,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  exports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, ...PARTS],
})
export class SharedModule {}

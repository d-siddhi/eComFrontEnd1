import { Pipe, PipeTransform } from '@angular/core';
import { environment } from '../../environments/environment';
import { humanize } from '../core/constants';
import { Attribute } from '../core/models';

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined, currency = environment.currency): string {
    if (value === null || value === undefined) return '';
    return new Intl.NumberFormat(environment.locale, {
      style: 'currency', currency, minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2,
    }).format(value);
  }
}

@Pipe({ name: 'label' })
export class LabelPipe implements PipeTransform {
  transform(value: unknown): string { return humanize(value); }
}

@Pipe({ name: 'options' })
export class OptionsPipe implements PipeTransform {
  transform(attributes: Attribute[] | null | undefined): string {
    return (attributes ?? []).map((a) => `${a.name}: ${a.value}`).join(', ');
  }
}

/** Files uploaded to the API are returned as /uploads paths. */
@Pipe({ name: 'file' })
export class FilePipe implements PipeTransform {
  transform(url: string): string { return url.startsWith('/uploads/') ? environment.filesUrl + url : url; }
}

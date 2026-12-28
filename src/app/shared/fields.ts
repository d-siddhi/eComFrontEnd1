import { AbstractControl, UntypedFormControl, UntypedFormGroup, ValidatorFn, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { Option } from '../core/models';

export type FieldType = 'text' | 'email' | 'password' | 'textarea' | 'number' | 'select' | 'checkbox' | 'checklist' | 'picker' | 'datetime' | 'date' | 'tags' | 'attributes' | 'image' | 'images';

/** Describes one input. The admin area is built from lists of these. */
export interface Field {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  hint?: string;
  options?: Option[] | Observable<Option[]>;
  /** For pickers: remote search, and lookup of the label for an id that is already saved. */
  search?: (q: string) => Observable<Option[]>;
  resolve?: (id: string) => Observable<Option>;
  single?: boolean;
  default?: any;
  min?: number;
  max?: number;
  /** An emptied input is saved as null instead of being left out. */
  nullable?: boolean;
  only?: 'create' | 'edit';
  half?: boolean;
  section?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const idOf = (v: any) => v?._id ?? v?.id ?? v;

function toInput(f: Field, value: any): any {
  switch (f.type) {
    case 'checkbox': return !!value;
    case 'checklist': return (value ?? []).map(idOf);
    case 'picker': return f.single ? idOf(value) ?? null : (value ?? []).map(idOf);
    case 'images': return value ?? [];
    case 'datetime': return value ? toLocal(value) : '';
    case 'tags': return (value ?? []).join(', ');
    case 'attributes': return (value ?? []).map((a: any) => `${a.name}: ${a.value}`).join('\n');
    default: return idOf(value) ?? (f.type === 'number' ? null : '');
  }
}
function fromInput(f: Field, value: any): any {
  if (value === '' || value === null || value === undefined) return null;
  switch (f.type) {
    case 'number': return Number(value);
    case 'datetime': return new Date(value).toISOString();
    case 'tags': return String(value).split(',').map((s) => s.trim()).filter(Boolean);
    case 'attributes': return String(value).split('\n').filter((l) => l.trim()).map((l) => {
      const [name, ...rest] = l.split(':');
      return { name: name.trim(), value: rest.join(':').trim() };
    });
    default: return typeof value === 'string' && f.type !== 'password' ? value.trim() : value;
  }
}
const attributeLines: ValidatorFn = (c: AbstractControl) =>
  String(c.value ?? '').split('\n').filter((l) => l.trim()).every((l) => /^[^:]+:\s*\S/.test(l)) ? null : { server: 'Write each line as Name: value' };
const notEmpty: ValidatorFn = (c: AbstractControl) => (c.value === null || c.value === '' || (Array.isArray(c.value) && !c.value.length) || (typeof c.value === 'string' && !c.value.trim()) ? { required: true } : null);

export const visibleFields = (fields: Field[], editing: boolean): Field[] => fields.filter((f) => !f.only || (f.only === 'edit') === editing);

export function buildForm(fields: Field[], value: any): UntypedFormGroup {
  const controls: Record<string, UntypedFormControl> = {};
  for (const f of fields) {
    const rules: ValidatorFn[] = [];
    if (f.required) rules.push(notEmpty);
    if (f.min !== undefined) rules.push(Validators.min(f.min));
    if (f.max !== undefined) rules.push(Validators.max(f.max));
    if (f.type === 'email') rules.push(Validators.email);
    if (f.type === 'attributes') rules.push(attributeLines);
    controls[f.key] = new UntypedFormControl(toInput(f, value ? value[f.key] : f.default), rules);
  }
  return new UntypedFormGroup(controls);
}

/** Collects the body to send. When editing, only what changed is included. */
export function readForm(fields: Field[], form: UntypedFormGroup, original: any): Record<string, any> {
  const body: Record<string, any> = {};
  for (const f of fields) {
    const raw = form.controls[f.key].value;
    if (original && JSON.stringify(raw) === JSON.stringify(toInput(f, original[f.key]))) continue;
    const value = fromInput(f, raw);
    if (value !== null) body[f.key] = value;
    else if (original && f.nullable) body[f.key] = null;
    else if (original && (f.type === 'tags' || f.type === 'attributes')) body[f.key] = [];
    else if (original && (!f.type || f.type === 'text' || f.type === 'textarea')) body[f.key] = '';
  }
  return body;
}

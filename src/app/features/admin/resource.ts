import { Observable } from 'rxjs';
import { Option } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { Field } from '../../shared/fields';

export interface Column {
  label: string;
  /** What to show. Strings are printed as they are. */
  value: (row: any) => any;
  type?: 'status' | 'money' | 'date' | 'number' | 'photo';
  sub?: (row: any) => string | undefined;
  currency?: (row: any) => string | undefined;
}
export interface Filter { key: string; label: string; type?: 'select' | 'search' | 'date' | 'check' | 'picker'; options?: Option[]; search?: (q: string) => Observable<Option[]>; resolve?: (id: string) => Observable<Option>; }
export interface RowAction { label: string; show?: (row: any) => boolean; panel: (row: any) => FormPanel; }

/** Describes one admin list: where the data is, what to show and what can be changed. */
export interface Resource {
  title: string;
  intro?: string;
  path: string;
  /** Endpoints that return a plain list instead of pages. */
  load?: () => Observable<any[]>;
  /** Adds to the rows of a page before they are shown. */
  prepare?: (rows: any[]) => void;
  columns: Column[];
  filters?: Filter[];
  fields?: Field[];
  singular?: string;
  /** Path for create and update, when it differs from the list. */
  savePath?: string;
  create?: boolean;
  edit?: boolean;
  /** Hides Edit on rows this person may not change. */
  canEdit?: (row: any) => boolean;
  createLink?: string;
  link?: (row: any) => any[];
  toForm?: (row: any) => any;
  toBody?: (body: any) => any;
  actions?: RowAction[];
}

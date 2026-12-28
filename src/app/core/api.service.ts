import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { Page } from './models';

type Query = Record<string, any>;

/** Thin wrapper over HttpClient that unwraps the { success, data } envelope. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  get<T>(path: string, query?: Query): Observable<T> {
    return this.http.get<{ data: T }>(this.url(path), { params: this.params(query) }).pipe(map((r) => r.data));
  }
  list<T>(path: string, query?: Query): Observable<Page<T>> {
    return this.http.get<Page<T>>(this.url(path), { params: this.params(query) });
  }
  post<T>(path: string, body: unknown = {}, headers?: Record<string, string>): Observable<T> {
    return this.http.post<{ data: T }>(this.url(path), body, { headers: new HttpHeaders(headers) }).pipe(map((r) => r.data));
  }
  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<{ data: T }>(this.url(path), body).pipe(map((r) => r.data));
  }
  delete<T>(path: string): Observable<T> {
    return this.http.delete<{ data: T }>(this.url(path)).pipe(map((r) => r.data));
  }
  download(path: string, query?: Query): Observable<Blob> {
    return this.http.get(this.url(path), { params: this.params(query), responseType: 'blob' });
  }
  upload(files: File[]): Observable<string[]> {
    const form = new FormData();
    files.forEach((f) => form.append('images', f));
    return this.post<{ urls: string[] }>('/uploads', form).pipe(map((r) => r.urls));
  }

  private url(path: string): string { return environment.apiUrl + path; }
  private params(query: Query = {}): HttpParams {
    const used = Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '');
    return new HttpParams({ fromObject: Object.fromEntries(used.map(([k, v]) => [k, String(v)])) });
  }
}

export const errorCode = (err: any): string => err?.error?.error?.code ?? '';

/** A sentence that can be shown to the user for any failed request. */
export function errorMessage(err: any): string {
  if (err?.status === 0 || err?.status === 504) return 'We could not reach the store. Check your connection and try again.';
  const e = err?.error?.error;
  if (!e) return 'Something went wrong. Please try again.';
  const details = Array.isArray(e.details) ? e.details.filter((d: any) => d.message) : [];
  if (e.code === 'VALIDATION_ERROR' && details.length) return details.map((d: any) => (d.field ? `${d.field}: ${d.message}` : d.message)).join('. ');
  return e.message;
}

/** Shows server-side field errors under their inputs. Returns whatever could not be placed there. */
export function applyErrors(form: AbstractControl, err: any): string {
  const details: any[] = Array.isArray(err?.error?.error?.details) ? err.error.error.details : [];
  let placed = 0;
  for (const d of details) {
    const control = d.field && form.get(String(d.field).split('.')[0]);
    if (!control) continue;
    control.setErrors({ server: d.message });
    control.markAsTouched();
    placed += 1;
  }
  return placed && placed === details.length ? 'Please check the highlighted fields.' : errorMessage(err);
}

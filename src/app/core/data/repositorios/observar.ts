import { liveQuery } from 'dexie';
import { Observable, from } from 'rxjs';

/** Consulta reativa: reemite sempre que as tabelas lidas mudarem no IndexedDB. */
export function observar<T>(consulta: () => Promise<T>): Observable<T> {
  return from(liveQuery(consulta));
}

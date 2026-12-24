import { computed, Injectable, signal } from '@angular/core';
import { fromBackup, Part, PartKind, toBackup } from './part';

const STORE = 'parts';
/** Photos are made smaller than this before they are saved; cards are at most 1080 wide. */
const LONGEST = 1000;

/** The saved blades, ratchets and bits. They are kept in this browser, in IndexedDB. */
@Injectable({ providedIn: 'root' })
export class PartLibraryService {
  private readonly all = signal<Part[]>([]);
  private readonly db: Promise<IDBDatabase | null>;

  readonly parts = this.all.asReadonly();
  readonly problem = signal('');
  readonly byId = computed(() => new Map(this.all().map((p) => [p.id, p])));

  /** Settles when the saved parts are there. */
  readonly ready: Promise<void>;

  constructor() {
    this.db = this.open();
    this.ready = this.db.then((db) => this.load(db));
  }

  get(id: string | null): Part | undefined {
    return id ? this.byId().get(id) : undefined;
  }

  ofKind(kind: PartKind): Part[] {
    return this.all()
      .filter((p) => p.kind === kind)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }

  async add(kind: PartKind, name: string, photo: Blob | null): Promise<Part> {
    const part: Part = {
      id: crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
      kind,
      name,
      imageDataUrl: photo ? await shrink(photo) : null,
      imageZoom: 1,
      imageOffsetX: 0,
      imageOffsetY: 0,
    };
    this.all.update((all) => [...all, part]);
    // Asks the browser not to clear the photos when the disk gets full.
    void navigator.storage?.persist?.().catch(() => false);
    await this.write((store) => store.put(part));
    return part;
  }

  async update(id: string, change: Partial<Omit<Part, 'id' | 'kind'>>): Promise<void> {
    const old = this.get(id);
    if (!old) return;
    const part = { ...old, ...change };
    this.all.update((all) => all.map((p) => (p.id === id ? part : p)));
    await this.write((store) => store.put(part));
  }

  async setPhoto(id: string, photo: Blob): Promise<void> {
    await this.update(id, { imageDataUrl: await shrink(photo), imageZoom: 1, imageOffsetX: 0, imageOffsetY: 0 });
  }

  async remove(id: string): Promise<void> {
    this.all.update((all) => all.filter((p) => p.id !== id));
    await this.write((store) => store.delete(id));
  }

  backup(): Blob {
    return new Blob([toBackup(this.all())], { type: 'application/json' });
  }

  /** Adds what is in a backup and not here yet; what is here stays as it is. Returns how many were added. */
  async restore(text: string): Promise<number> {
    const added = fromBackup(text).filter((p, i, all) => !this.get(p.id) && all.findIndex((o) => o.id === p.id) === i);
    this.all.update((all) => [...all, ...added]);
    await this.write((store) => added.forEach((p) => store.put(p)));
    return added.length;
  }

  private open(): Promise<IDBDatabase | null> {
    return new Promise((done) => {
      const fail = () => {
        this.problem.set('This browser does not keep the parts: they are gone when you close the page. Save a backup.');
        done(null);
      };
      if (typeof indexedDB === 'undefined') return fail();
      try {
        const request = indexedDB.open('beyblade-parts', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
        request.onsuccess = () => done(request.result);
        request.onerror = fail;
      } catch {
        fail();
      }
    });
  }

  private load(db: IDBDatabase | null): Promise<void> {
    if (!db) return Promise.resolve();
    return new Promise((done) => {
      const request = db.transaction(STORE).objectStore(STORE).getAll();
      request.onsuccess = () => {
        const known = this.byId(); // added while this was loading
        this.all.update((all) => [...(request.result as Part[]).filter((p) => !known.has(p.id)), ...all]);
        done();
      };
      request.onerror = () => {
        this.problem.set('The saved parts could not be read.');
        done();
      };
    });
  }

  private async write(change: (store: IDBObjectStore) => void): Promise<void> {
    const db = await this.db;
    if (!db) return;
    await new Promise<void>((done) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.oncomplete = () => {
        this.problem.set('');
        done();
      };
      transaction.onerror = transaction.onabort = () => {
        this.problem.set('The last change could not be saved in this browser. Is the disk full?');
        done();
      };
      change(transaction.objectStore(STORE));
    });
  }
}

/** The photo as a data URL, not larger than needed. See-through pictures stay see-through. */
async function shrink(photo: Blob): Promise<string> {
  const image = await createImageBitmap(photo);
  const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/webp', 0.92);
}

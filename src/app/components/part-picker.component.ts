import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { nameFromFile, Part, PART_KINDS, PartKind } from '../parts/part';
import { PartLibraryService } from '../parts/part-library.service';

/** The parts library: choose a part for a card, add photos, name them, frame them. */
@Component({
  selector: 'app-part-picker',
  imports: [FormsModule],
  templateUrl: './part-picker.component.html',
  styleUrl: './part-picker.component.less',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartPickerComponent {
  readonly library = inject(PartLibraryService);
  readonly kinds = PART_KINDS;
  readonly picked = output<Part>();

  readonly kind = signal<PartKind>('blade');
  readonly search = signal('');
  readonly selected = signal<string | null>(null); // the one on the card
  readonly editing = signal<ReadonlySet<string>>(new Set());
  readonly removing = signal<string | null>(null); // waits for a second click
  readonly message = signal('');
  readonly bad = signal(false);
  readonly over = signal(false); // a file is dragged over it

  readonly about = computed(() => PART_KINDS.find((k) => k.kind === this.kind())!);
  /** Fixed while names are typed, so that nothing jumps about. */
  private readonly order = signal<string[]>([]);
  readonly shown = computed(() => {
    const words = this.search().toLowerCase().split(/\s+/).filter(Boolean);
    const at = new Map(this.order().map((id, i) => [id, i]));
    return this.library
      .ofKind(this.kind())
      .filter((p) => this.editing().has(p.id) || words.every((w) => p.name.toLowerCase().includes(w)))
      .sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1));
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(kind: PartKind, selected: string | null): void {
    this.selected.set(selected);
    this.show(kind);
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  show(kind: PartKind): void {
    this.kind.set(kind);
    this.search.set('');
    this.editing.set(new Set());
    this.removing.set(null);
    this.say('');
    this.order.set(this.library.ofKind(kind).map((p) => p.id));
  }

  count(kind: PartKind): number {
    return this.library.ofKind(kind).length;
  }

  use(part: Part): void {
    this.picked.emit(part);
    this.close();
  }

  toggleEdit(id: string): void {
    this.removing.set(null);
    this.editing.update((old) => {
      const now = new Set(old);
      if (!now.delete(id)) now.add(id);
      return now;
    });
  }

  async addPhotos(files: Iterable<File>): Promise<void> {
    const kind = this.kind();
    const failed: string[] = [];
    let added = 0;
    for (const file of files) {
      try {
        this.editNew(await this.library.add(kind, nameFromFile(file.name), file));
        added++;
      } catch {
        failed.push(file.name);
      }
    }
    if (failed.length) this.say(`Not a picture this browser can open: ${failed.join(', ')}.`, true);
    else if (added) this.say(added > 1 ? `${added} photos saved. Check their names.` : 'Photo saved. Check its name.');
  }

  async addName(): Promise<void> {
    this.editNew(await this.library.add(this.kind(), '', null));
  }

  private editNew(part: Part): void {
    this.order.update((old) => [part.id, ...old]);
    this.editing.update((old) => new Set([...old, part.id]));
  }

  chosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    void this.addPhotos(files);
  }

  dropped(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    void this.addPhotos([...(event.dataTransfer?.files ?? [])]);
  }

  pasted(event: ClipboardEvent): void {
    const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return; // text for a field
    event.preventDefault();
    void this.addPhotos(files);
  }

  async replacePhoto(part: Part, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      await this.library.setPhoto(part.id, file);
      this.say('Photo replaced.');
    } catch {
      this.say(`Not a picture this browser can open: ${file.name}.`, true);
    }
  }

  remove(part: Part): void {
    if (this.removing() !== part.id) {
      this.removing.set(part.id);
      return;
    }
    this.removing.set(null);
    void this.library.remove(part.id);
  }

  saveBackup(): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(this.library.backup());
    link.download = `beyblade_parts_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  async loadBackup(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const added = await this.library.restore(await file.text());
      this.say(added ? `${added} ${added > 1 ? 'parts' : 'part'} added from the backup.` : 'Everything in this backup is already here.');
    } catch (e) {
      this.say((e as Error).message, true);
    }
  }

  private say(message: string, bad = false): void {
    this.message.set(message);
    this.bad.set(bad);
  }
}

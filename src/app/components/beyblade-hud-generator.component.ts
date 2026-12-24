import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  signal,
  untracked,
  computed,
  effect,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Part, PART_KINDS, PartKind, splitLabel, withPart } from '../parts/part';
import { PartLibraryService } from '../parts/part-library.service';
import { PartPickerComponent } from './part-picker.component';

export type ExportMode = 'single' | 'vertical' | 'horizontal';
export type HorizontalCornerPreset =
  | 'top-left-bottom-right'
  | 'top-corners'
  | 'bottom-corners'
  | 'left-right-edges';
export type WeightPosition = 'bottom-left' | 'bottom-right';
export type HudTheme = 'cyan' | 'magenta' | 'amber' | 'emerald';
export type ImageSide = 'left' | 'right';
export type TextVerticalAlignment = 'top' | 'center' | 'bottom';

export interface BeybladeCardConfig {
  id: 1 | 2;
  topLabel: string;
  bottomLabel: string;
  weightLabel: string;
  weightPosition: WeightPosition;
  tabBadgeLabel: string;
  theme: HudTheme;
  imageSide: ImageSide;
  textAlignment: TextVerticalAlignment;
  showDecorations: boolean;
  imageDataUrl: string | null;
  imageZoom: number;
  imageOffsetX: number;
  imageOffsetY: number;
  bladeId: string | null; // in the parts library
  ratchetId: string | null;
  bitId: string | null;
  showParts: boolean; // photos of the ratchet and the bit
}

interface PartTile {
  name: string;
  part: Part | undefined;
}

interface ThemePalette {
  name: string;
  primary: string;
  primaryDark: string;
  glow: string;
  bezelOuter: string;
  bezelInner: string;
  gridLine: string;
  pillBg: string;
  pillBorder: string;
}

const THEME_PALETTES: Record<HudTheme, ThemePalette> = {
  cyan: {
    name: 'Cyber Cyan',
    primary: '#00f0ff',
    primaryDark: '#0088aa',
    glow: 'rgba(0, 240, 255, 0.45)',
    bezelOuter: '#1c2836',
    bezelInner: '#07111a',
    gridLine: 'rgba(0, 240, 255, 0.14)',
    pillBg: '#009cb8',
    pillBorder: '#5ef7ff',
  },
  magenta: {
    name: 'Plasma Magenta',
    primary: '#ff2a85',
    primaryDark: '#9c0f4d',
    glow: 'rgba(255, 42, 133, 0.45)',
    bezelOuter: '#2d1a28',
    bezelInner: '#140710',
    gridLine: 'rgba(255, 42, 133, 0.14)',
    pillBg: '#009cb8',
    pillBorder: '#4cf2ff',
  },
  amber: {
    name: 'Solar Amber',
    primary: '#ffb700',
    primaryDark: '#9e6b00',
    glow: 'rgba(255, 183, 0, 0.45)',
    bezelOuter: '#2e2518',
    bezelInner: '#140f06',
    gridLine: 'rgba(255, 183, 0, 0.14)',
    pillBg: '#b87a00',
    pillBorder: '#ffe066',
  },
  emerald: {
    name: 'Bio Emerald',
    primary: '#00ff88',
    primaryDark: '#008f4c',
    glow: 'rgba(0, 255, 136, 0.45)',
    bezelOuter: '#172e24',
    bezelInner: '#06140e',
    gridLine: 'rgba(0, 255, 136, 0.14)',
    pillBg: '#009957',
    pillBorder: '#7affc2',
  },
};

/** What the cards say before anything is filled in. */
const EXAMPLES = {
  1: { topLabel: 'SPIRAL CAPRICORN', bottomLabel: '1-60 | METAL TAPER', weightLabel: '60 G' },
  2: { topLabel: 'TALON PTERA', bottomLabel: '1-70 | TAPER', weightLabel: '' },
};

@Component({
  selector: 'app-beyblade-hud-generator',
  standalone: true,
  imports: [CommonModule, FormsModule, PartPickerComponent],
  templateUrl: './beyblade-hud-generator.component.html',
  styleUrl: './beyblade-hud-generator.component.less',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BeybladeHudGeneratorComponent implements AfterViewInit {
  @ViewChild('previewCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  exportMode = signal<ExportMode>('vertical');
  singleCardTarget = signal<1 | 2>(1);
  horizontalPreset = signal<HorizontalCornerPreset>('top-left-bottom-right');
  activeEditorTab = signal<1 | 2>(1);
  selectedFont = signal<string>('Audiowide');
  arenaBackdropPreview = signal<'checker' | 'dark' | 'hex'>('hex');

  availableFonts = [
    { label: 'Audiowide (Classic HUD)', value: 'Audiowide' },
    { label: 'Orbitron (Heavy Mech)', value: 'Orbitron' },
    { label: 'Chakra Petch (Tactical)', value: 'Chakra Petch' },
    { label: 'Rajdhani (Condensed)', value: 'Rajdhani' },
    { label: 'Exo 2 (Sleek Tech)', value: 'Exo 2' },
  ];

  themeKeys: HudTheme[] = ['cyan', 'magenta', 'amber', 'emerald'];
  palettes = THEME_PALETTES;

  bey1 = signal<BeybladeCardConfig>({
    id: 1,
    ...EXAMPLES[1],
    weightPosition: 'bottom-right',
    tabBadgeLabel: '',
    theme: 'cyan',
    imageSide: 'left',
    textAlignment: 'top',
    showDecorations: true,
    imageDataUrl: null,
    imageZoom: 1,
    imageOffsetX: 0,
    imageOffsetY: 0,
    bladeId: null,
    ratchetId: null,
    bitId: null,
    showParts: true,
  });

  bey2 = signal<BeybladeCardConfig>({
    id: 2,
    ...EXAMPLES[2],
    weightPosition: 'bottom-left',
    tabBadgeLabel: '',
    theme: 'magenta',
    imageSide: 'right',
    textAlignment: 'bottom',
    showDecorations: true,
    imageDataUrl: null,
    imageZoom: 1,
    imageOffsetX: 0,
    imageOffsetY: 0,
    bladeId: null,
    ratchetId: null,
    bitId: null,
    showParts: true,
  });

  readonly library = inject(PartLibraryService);
  readonly partKinds = PART_KINDS;
  @ViewChild(PartPickerComponent) picker!: PartPickerComponent;

  private loadedImages = new Map<string, HTMLImageElement>();
  private backgrounds = new Map<string, string | null>();

  canvasDimensions = computed(() => {
    const mode = this.exportMode();
    if (mode === 'vertical') return { width: 1080, height: 1920 };
    if (mode === 'horizontal') return { width: 1920, height: 1080 };
    return { width: 1080, height: 540 };
  });

  activeBey = computed(() =>
    this.activeEditorTab() === 1 ? this.bey1() : this.bey2()
  );

  constructor() {
    effect(() => {
      this.exportMode();
      this.singleCardTarget();
      this.horizontalPreset();
      this.selectedFont();
      this.bey1();
      this.bey2();
      this.library.parts();
      this.renderCanvas();
    });
    // What is changed in the library changes on the cards too.
    effect(() => {
      const parts = this.library.byId();
      untracked(() => [this.bey1, this.bey2].forEach((bey) => bey.update((card) => this.synced(card, parts))));
      this.names = new Map([...parts.values()].map((part) => [part.id, part.name]));
    });
  }

  /** The names the parts had before the last change. */
  private names = new Map<string, string>();

  private synced(card: BeybladeCardConfig, parts: Map<string, Part>): BeybladeCardConfig {
    const now = { ...card };
    for (const { kind } of PART_KINDS) {
      const id = card[`${kind}Id`];
      if (!id) continue;
      const part = parts.get(id);
      if (!part) {
        now[`${kind}Id`] = null; // deleted
        if (kind === 'blade') now.imageDataUrl = null;
        continue;
      }
      const before = this.names.get(id);
      const renamed = before !== undefined && before !== part.name;
      if (kind === 'blade') {
        if (renamed && card.topLabel === before) now.topLabel = part.name;
        now.imageDataUrl = part.imageDataUrl;
        now.imageZoom = part.imageZoom;
        now.imageOffsetX = part.imageOffsetX;
        now.imageOffsetY = part.imageOffsetY;
      } else if (renamed && splitLabel(card.bottomLabel)[kind] === before.trim()) {
        now.bottomLabel = withPart(now.bottomLabel, kind, part.name);
      }
    }
    const keys = Object.keys(now) as (keyof BeybladeCardConfig)[];
    return keys.every((key) => now[key] === card[key]) ? card : now;
  }

  ngAfterViewInit(): void {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this.renderCanvas());
    }
    this.renderCanvas();
  }

  setMode(mode: ExportMode): void {
    this.exportMode.set(mode);
    if (mode === 'single') {
      this.activeEditorTab.set(this.singleCardTarget());
    }
  }

  selectSingleCard(target: 1 | 2): void {
    this.singleCardTarget.set(target);
    this.activeEditorTab.set(target);
  }

  updateActiveBey<K extends keyof BeybladeCardConfig>(
    key: K,
    value: BeybladeCardConfig[K]
  ): void {
    this.changeActiveBey({ [key]: value });
  }

  private changeActiveBey(change: Partial<BeybladeCardConfig>): void {
    const bey = this.activeEditorTab() === 1 ? this.bey1 : this.bey2;
    bey.update((prev) => ({ ...prev, ...change }));

    if (['ratchetId', 'bitId', 'bottomLabel', 'weightLabel'].some((key) => key in change)) this.remember(bey());
  }

  /** The blade remembers what it is combined with, for the next time. */
  private remember({ bladeId, ratchetId, bitId, bottomLabel, weightLabel }: BeybladeCardConfig): void {
    if (bladeId) void this.library.update(bladeId, { combo: { ratchetId, bitId, bottomLabel, weightLabel } });
  }

  partId(kind: PartKind): string | null {
    return this.activeBey()[`${kind}Id`];
  }

  partName(kind: PartKind): string {
    const card = this.activeBey();
    return kind === 'blade' ? card.topLabel : splitLabel(card.bottomLabel)[kind];
  }

  openLibrary(kind: PartKind): void {
    this.picker.open(kind, this.partId(kind));
  }

  usePart(part: Part): void {
    let card = this.activeBey();
    // The text of the example does not belong to the user's own parts.
    if (!card.bladeId && !card.ratchetId && !card.bitId) {
      const example = EXAMPLES[card.id];
      card = {
        ...card,
        bottomLabel: card.bottomLabel === example.bottomLabel ? '' : card.bottomLabel,
        weightLabel: card.weightLabel === example.weightLabel ? '' : card.weightLabel,
      };
    }
    if (part.kind !== 'blade') {
      const { weightLabel } = card;
      const bottomLabel = withPart(card.bottomLabel, part.kind, part.name);
      this.changeActiveBey({ [`${part.kind}Id`]: part.id, bottomLabel, weightLabel });
      return;
    }
    const { imageDataUrl, imageZoom, imageOffsetX, imageOffsetY, combo } = part;
    let { ratchetId, bitId, bottomLabel } = combo ?? card;
    // By their names of today; what was deleted since is only a text.
    const ratchet = this.library.get(ratchetId);
    const bit = this.library.get(bitId);
    if (ratchet) bottomLabel = withPart(bottomLabel, 'ratchet', ratchet.name);
    if (bit) bottomLabel = withPart(bottomLabel, 'bit', bit.name);
    this.changeActiveBey({
      bladeId: part.id,
      topLabel: part.name,
      imageDataUrl,
      imageZoom,
      imageOffsetX,
      imageOffsetY,
      ratchetId: ratchet?.id ?? null,
      bitId: bit?.id ?? null,
      bottomLabel,
      // The weight is that of another beyblade.
      weightLabel: combo?.weightLabel ?? (card.bladeId ? '' : card.weightLabel),
    });
  }

  /** The parts on the card that have a photo to frame. */
  framable = computed(() =>
    PART_KINDS.filter(({ kind }) => this.library.get(this.activeBey()[`${kind}Id`])?.imageDataUrl)
  );
  framingChoice = signal<PartKind>('blade');
  framed = computed(() => {
    const kinds = this.framable().map((k) => k.kind);
    const kind = kinds.includes(this.framingChoice()) ? this.framingChoice() : kinds[0];
    return kind && this.library.get(this.activeBey()[`${kind}Id`]);
  });

  frame(change: Partial<Pick<Part, 'imageZoom' | 'imageOffsetX' | 'imageOffsetY'>>): void {
    const part = this.framed();
    if (part) void this.library.update(part.id, change);
  }

  /** Takes a part off the card. It stays in the library. */
  clearPart(kind: PartKind): void {
    if (kind === 'blade') this.changeActiveBey({ bladeId: null, imageDataUrl: null, topLabel: '' });
    else
      this.changeActiveBey({
        [`${kind}Id`]: null,
        bottomLabel: withPart(this.activeBey().bottomLabel, kind, ''),
      });
  }

  /** The picture, or null while it is loading; then the card is drawn again. */
  private imageOf(dataUrl: string | null | undefined): HTMLImageElement | null {
    if (!dataUrl) return null;
    let img = this.loadedImages.get(dataUrl);
    if (!img) {
      img = new Image();
      img.onload = () => this.renderCanvas();
      img.src = dataUrl;
      this.loadedImages.set(dataUrl, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  swapBeyblades(): void {
    const b1 = this.bey1();
    const b2 = this.bey2();
    this.bey1.set({ ...b2, id: 1 });
    this.bey2.set({ ...b1, id: 2 });
  }

  exportPng(): void {
    const canvas = this.canvasRef.nativeElement;
    this.renderCanvas();
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const mode = this.exportMode();

    const sanitize = (str: string) =>
      str.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Beyblade';

    if (mode === 'single') {
      const card = this.singleCardTarget() === 1 ? this.bey1() : this.bey2();
      link.download = `${sanitize(card.topLabel)}_Card.png`;
    } else {
      const prefix = mode === 'vertical' ? '1080x1920' : '1920x1080';
      link.download = `${sanitize(this.bey1().topLabel)}_vs_${sanitize(
        this.bey2().topLabel
      )}_${prefix}.png`;
    }

    link.href = dataUrl;
    link.click();
  }

  renderCanvas(): void {
    if (!this.canvasRef) return;
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = this.canvasDimensions();
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    ctx.clearRect(0, 0, width, height);

    const mode = this.exportMode();

    if (mode === 'single') {
      const card = this.singleCardTarget() === 1 ? this.bey1() : this.bey2();
      this.drawHudCard(ctx, card, 0, 0, 1080, 540);
    } else if (mode === 'vertical') {
      this.drawHudCard(ctx, this.bey1(), 0, 0, 1080, 560);
      this.drawHudCard(ctx, this.bey2(), 0, 1360, 1080, 560);
    } else if (mode === 'horizontal') {
      const cardW = 860;
      const cardH = 430;
      const pad = 28;
      const preset = this.horizontalPreset();

      if (preset === 'top-left-bottom-right') {
        this.drawHudCard(ctx, this.bey1(), pad, pad, cardW, cardH);
        this.drawHudCard(
          ctx,
          this.bey2(),
          width - cardW - pad,
          height - cardH - pad,
          cardW,
          cardH
        );
      } else if (preset === 'top-corners') {
        this.drawHudCard(ctx, this.bey1(), pad, pad, cardW, cardH);
        this.drawHudCard(
          ctx,
          this.bey2(),
          width - cardW - pad,
          pad,
          cardW,
          cardH
        );
      } else if (preset === 'bottom-corners') {
        this.drawHudCard(
          ctx,
          this.bey1(),
          pad,
          height - cardH - pad,
          cardW,
          cardH
        );
        this.drawHudCard(
          ctx,
          this.bey2(),
          width - cardW - pad,
          height - cardH - pad,
          cardW,
          cardH
        );
      } else if (preset === 'left-right-edges') {
        const edgeW = 620;
        const edgeH = 380;
        const centerY = (height - edgeH) / 2;
        this.drawHudCard(ctx, this.bey1(), pad, centerY, edgeW, edgeH);
        this.drawHudCard(
          ctx,
          this.bey2(),
          width - edgeW - pad,
          centerY,
          edgeW,
          edgeH
        );
      }
    }
  }

  private drawHudCard(
    ctx: CanvasRenderingContext2D,
    config: BeybladeCardConfig,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const palette = THEME_PALETTES[config.theme];
    const scale = w / 1080;
    const imageSide = config.imageSide;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const baseW = 1080;
    const baseH = (h / w) * 1080;
    const cut = 34;

    const parts = this.partTiles(config);

    if (config.showDecorations) {
      // 1. Main Outer Metallic Bezel & Inner Dark Screen
      ctx.save();
      this.traceChamferedRect(ctx, 8, 8, baseW - 16, baseH - 16, cut);
      ctx.fillStyle = palette.bezelOuter;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#6c7a89';
      ctx.stroke();

      this.traceChamferedRect(ctx, 22, 22, baseW - 44, baseH - 44, cut - 8);
      ctx.fillStyle = palette.bezelInner;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.primary;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.restore();

      // 2. Tactical Grid inside Inner Screen
      ctx.save();
      this.traceChamferedRect(ctx, 25, 25, baseW - 50, baseH - 50, cut - 10);
      ctx.clip();

      ctx.strokeStyle = palette.gridLine;
      ctx.lineWidth = 1.5;
      const gridStep = 28;
      for (let gx = 25; gx < baseW - 25; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 25);
        ctx.lineTo(gx, baseH - 25);
        ctx.stroke();
      }
      for (let gy = 25; gy < baseH - 25; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(25, gy);
        ctx.lineTo(baseW - 25, gy);
        ctx.stroke();
      }

      const grad = ctx.createLinearGradient(0, 25, 0, baseH - 25);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.15)');
      grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
      ctx.fillStyle = grad;
      ctx.fillRect(25, 25, baseW - 50, baseH - 50);
      ctx.restore();

      // 3. Corner Neon Accent Brackets & Telemetry Widgets
      this.drawCornerAccents(ctx, baseW, baseH, palette);
      this.drawTelemetryWidgets(ctx, baseW, baseH, palette, imageSide, parts.length > 0);
    }

    // 4. Label Banners (Top & Bottom Pills) positioned by textAlignment
    const bannerX = imageSide === 'left' ? 465 : 48;
    const bannerW = 565;
    const bannerGap = 128;
    const topBannerHeight = 86;
    const bottomBannerHeight = 82;
    const totalStackHeight = bannerGap + bottomBannerHeight;

    let topBannerY: number;
    if (config.textAlignment === 'top') {
      topBannerY = 68;
    } else if (config.textAlignment === 'center') {
      topBannerY = Math.max(48, (baseH - totalStackHeight) / 2 - 10);
    } else {
      topBannerY = Math.max(48, baseH - totalStackHeight - 55);
    }

    // 5. Beyblade Image Frame Module aligned with textAlignment
    const frameW = 395;
    const frameH = 385;
    const frameX = imageSide === 'left' ? 48 : baseW - frameW - 48;

    let frameY: number;
    if (config.textAlignment === 'top') {
      frameY = 62;
    } else if (config.textAlignment === 'center') {
      frameY = Math.max(46, (baseH - frameH) / 2);
    } else {
      frameY = Math.max(46, baseH - frameH - 46);
    }

    // With photos of the ratchet and the bit, the name goes to the top of the frame and they fill the rest.
    if (parts.length) topBannerY = frameY + 6;

    this.drawLabelBanner(
      ctx,
      bannerX,
      topBannerY,
      bannerW,
      topBannerHeight,
      config.topLabel,
      palette,
      imageSide,
      true,
      config.showDecorations
    );

    if (parts.length) {
      const top = topBannerY + topBannerHeight + 20;
      const gap = 20;
      const tileW = (bannerW - gap * (parts.length - 1)) / parts.length;
      parts.forEach((tile, i) =>
        this.drawPartTile(ctx, bannerX + i * (tileW + gap), top, tileW, frameY + frameH - top, tile, palette)
      );
    } else {
      this.drawLabelBanner(
        ctx,
        bannerX,
        topBannerY + bannerGap,
        bannerW,
        bottomBannerHeight,
        config.bottomLabel,
        palette,
        imageSide,
        false,
        config.showDecorations
      );
    }

    this.drawBeybladePhotoFrame(
      ctx,
      frameX,
      frameY,
      frameW,
      frameH,
      config,
      palette
    );

    ctx.restore();
  }

  private drawCornerAccents(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    palette: ThemePalette
  ): void {
    ctx.save();
    ctx.fillStyle = palette.primary;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.moveTo(55, 10);
    ctx.lineTo(185, 10);
    ctx.lineTo(170, 22);
    ctx.lineTo(42, 22);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w - 185, 10);
    ctx.lineTo(w - 55, 10);
    ctx.lineTo(w - 42, 22);
    ctx.lineTo(w - 170, 22);
    ctx.closePath();
    ctx.fill();

    const centerX = w / 2;
    const dotY = h - 16;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(centerX + i * 32, dotY, 6, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#ffffff' : palette.primary;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTelemetryWidgets(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    palette: ThemePalette,
    imageSide: ImageSide,
    hasParts: boolean // they are where the row of dots would be
  ): void {
    ctx.save();
    ctx.fillStyle = palette.primary;

    const eqX = imageSide === 'left' ? 485 : 350;
    const eqY = imageSide === 'left' ? 305 : 225;
    for (let i = 0; i < 10 && !hasParts; i++) {
      ctx.globalAlpha = i < 7 ? 0.95 : 0.3;
      ctx.fillRect(eqX + i * 22, eqY, 14, 14);
    }
    ctx.globalAlpha = 1;

    const dashY = imageSide === 'left' ? h - 140 : 195;
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.moveTo(48, dashY);
    ctx.lineTo(w - 48, dashY);
    ctx.stroke();
    ctx.setLineDash([]);

    const matrixX = imageSide === 'left' ? w - 165 : 75;
    const matrixY = imageSide === 'left' ? h - 115 : 75;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle =
          (r + c) % 3 === 0 ? palette.pillBorder : palette.primary;
        ctx.fillRect(matrixX + c * 16, matrixY + r * 14, 10, 8);
      }
    }

    const modX = imageSide === 'left' ? 68 : 570;
    const modY = imageSide === 'left' ? h - 118 : 65;
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 3;
    this.traceChamferedRect(ctx, modX, modY, 210, 74, 14);
    ctx.stroke();
    this.traceChamferedRect(ctx, modX + 225, modY, 210, 74, 14);
    ctx.stroke();

    ctx.restore();
  }

  private drawLabelBanner(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    palette: ThemePalette,
    imageSide: ImageSide,
    isPrimary: boolean,
    showDecorations: boolean
  ): void {
    ctx.save();

    if (showDecorations) {
      ctx.fillStyle = palette.pillBg;
      const chevStart = x + 65;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(chevStart + i * 105, y - 14);
        ctx.lineTo(chevStart + i * 105 + 80, y - 14);
        ctx.lineTo(chevStart + i * 105 + 65, y);
        ctx.lineTo(chevStart + i * 105 - 15, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    const radius = h / 2;
    ctx.beginPath();
    if (imageSide === 'left') {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - radius, y);
      ctx.arc(x + w - radius, y + radius, radius, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else {
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.arc(x + radius, y + radius, radius, Math.PI / 2, -Math.PI / 2);
      ctx.closePath();
    }

    const bannerGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    bannerGrad.addColorStop(0, '#043c4d');
    bannerGrad.addColorStop(0.5, '#075870');
    bannerGrad.addColorStop(1, '#043c4d');
    ctx.fillStyle = bannerGrad;
    ctx.fill();

    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.pillBorder;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = 10;
    ctx.stroke();

    if (showDecorations) {
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.stroke();
    }

    const displayText = (text || ' ').toUpperCase();
    const fontFamily = this.selectedFont();
    let fontSize = isPrimary ? 40 : 35;
    const maxTextWidth = w - 56;

    ctx.font = `700 ${fontSize}px "${fontFamily}", sans-serif`;
    while (ctx.measureText(displayText).width > maxTextWidth && fontSize > 18) {
      fontSize -= 2;
      ctx.font = `700 ${fontSize}px "${fontFamily}", sans-serif`;
    }

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;

    if (imageSide === 'left') {
      ctx.textAlign = 'left';
      ctx.fillText(displayText, x + 28, y + h / 2 + 2);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(displayText, x + w - 28, y + h / 2 + 2);
    }

    ctx.restore();
  }

  /** The ratchet and the bit, if there is a photo of one of them at least. */
  private partTiles(config: BeybladeCardConfig): PartTile[] {
    if (!config.showParts) return [];
    const names = splitLabel(config.bottomLabel);
    const tiles = (['ratchet', 'bit'] as const).map((kind) => ({
      name: names[kind],
      part: this.library.get(config[`${kind}Id`]),
    }));
    if (!tiles.some((t) => t.part?.imageDataUrl)) return [];
    return tiles.filter((t) => t.name || t.part?.imageDataUrl);
  }

  /** A photo of a part with its name over the lower edge. Without a photo, only the name. */
  private drawPartTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    { name, part }: PartTile,
    palette: ThemePalette
  ): void {
    ctx.save();
    this.traceChamferedRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = '#009cb8';
    ctx.strokeStyle = '#5ef7ff';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(0, 240, 255, 0.4)';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    const pad = 12;
    const [ix, iy, iw, ih] = [x + pad, y + pad, w - pad * 2, h - pad * 2];
    const labelH = name ? 52 : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    ctx.fillStyle = '#0a131c';
    ctx.fillRect(ix, iy, iw, ih);

    const img = this.imageOf(part?.imageDataUrl);
    if (img && part) {
      // On a plain background all of the part is shown, else the photo fills the tile.
      const plain = this.backgroundOf(img);
      const seen = ih - labelH;
      if (plain) {
        ctx.fillStyle = plain;
        ctx.fillRect(ix, iy, iw, ih);
      }
      const fit = plain ? Math.min : Math.max;
      const scale = fit(iw / img.width, seen / img.height) * part.imageZoom;
      const [dw, dh] = [img.width * scale, img.height * scale];
      ctx.drawImage(
        img,
        ix + (iw - dw) / 2 + (part.imageOffsetX / 100) * iw,
        iy + (seen - dh) / 2 + (part.imageOffsetY / 100) * seen,
        dw,
        dh
      );
    }

    if (name) {
      const hasPhoto = !!part?.imageDataUrl;
      const top = hasPhoto ? iy + ih - labelH : iy;
      const height = hasPhoto ? labelH : ih;
      const fill = ctx.createLinearGradient(ix, top, ix + iw, top + height);
      fill.addColorStop(0, '#043c4d');
      fill.addColorStop(0.5, '#075870');
      fill.addColorStop(1, '#043c4d');
      ctx.fillStyle = fill;
      ctx.fillRect(ix, top, iw, height);
      if (hasPhoto) {
        ctx.fillStyle = palette.pillBorder;
        ctx.fillRect(ix, top, iw, 3);
      }
      const text = name.toUpperCase();
      const setFont = (size: number) => (ctx.font = `700 ${size}px "${this.selectedFont()}", sans-serif`);
      let size = 35;
      setFont(size);
      while (ctx.measureText(text).width > iw - 20 && size > 16) setFont(--size);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fillText(text, ix + iw / 2, top + height / 2 + 3);
    }
    ctx.restore();

    ctx.strokeStyle = '#022630';
    ctx.lineWidth = 4;
    ctx.strokeRect(ix, iy, iw, ih);
    ctx.restore();
  }

  /** The colour behind a part if its photo has a plain or see-through background, else null. */
  private backgroundOf(img: HTMLImageElement): string | null {
    let found = this.backgrounds.get(img.src);
    if (found === undefined) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, 16, 16);
      const corners = [[0, 0], [15, 0], [0, 15], [15, 15]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
      const apart = Math.max(...[0, 1, 2].map((c) => Math.max(...corners.map((p) => p[c])) - Math.min(...corners.map((p) => p[c]))));
      if (corners.every((p) => p[3] < 128)) found = '#0a131c';
      else if (corners.every((p) => p[3] > 250) && apart < 14)
        found = `rgb(${[0, 1, 2].map((c) => Math.round(corners.reduce((sum, p) => sum + p[c], 0) / 4)).join(' ')})`;
      else found = null;
      this.backgrounds.set(img.src, found);
    }
    return found;
  }

  private drawBeybladePhotoFrame(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    config: BeybladeCardConfig,
    palette: ThemePalette
  ): void {
    ctx.save();

    const tabH = 38;
    const tabW = 165;
    const tabX = config.imageSide === 'left' ? x + 14 : x + w - tabW - 14;

    // Keep the image border & top tab intact even when HUD decorations are hidden
    ctx.fillStyle = '#009cb8';
    ctx.strokeStyle = '#5ef7ff';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(0, 240, 255, 0.4)';
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.moveTo(tabX, y);
    ctx.lineTo(tabX + tabW - 18, y);
    ctx.lineTo(tabX + tabW, y + tabH);
    ctx.lineTo(x + w, y + tabH);
    ctx.lineTo(x + w, y + h - 22);
    ctx.lineTo(x + w - 22, y + h);
    ctx.lineTo(x + 22, y + h);
    ctx.lineTo(x, y + h - 22);
    ctx.lineTo(x, y + tabH);
    ctx.lineTo(tabX - 14, y + tabH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    const dotsStartX = config.imageSide === 'left' ? tabX + 24 : tabX + tabW - 72;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(dotsStartX + i * 20, y + 19, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#032b36';
      ctx.fill();
    }

    const pad = 22;
    const imgX = x + pad;
    const imgY = y + tabH + 12;
    const imgW = w - pad * 2;
    const imgH = h - tabH - pad - 14;

    ctx.save();
    ctx.beginPath();
    ctx.rect(imgX, imgY, imgW, imgH);
    ctx.clip();

    ctx.fillStyle = '#0a131c';
    ctx.fillRect(imgX, imgY, imgW, imgH);

    const img = this.imageOf(config.imageDataUrl);

    if (img) {
      const baseScale = Math.max(imgW / img.width, imgH / img.height);
      const finalScale = baseScale * config.imageZoom;
      const drawW = img.width * finalScale;
      const drawH = img.height * finalScale;
      const drawX =
        imgX + (imgW - drawW) / 2 + (config.imageOffsetX / 100) * imgW;
      const drawY =
        imgY + (imgH - drawH) / 2 + (config.imageOffsetY / 100) * imgH;

      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    } else {
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.lineWidth = 2;
      const cx = imgX + imgW / 2;
      const cy = imgY + imgH / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 110, cy);
      ctx.lineTo(cx + 110, cy);
      ctx.moveTo(cx, cy - 110);
      ctx.lineTo(cx, cy + 110);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `600 20px "${this.selectedFont()}", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CHOOSE A BLADE', cx, cy + 115);
    }

    ctx.restore();

    ctx.strokeStyle = '#022630';
    ctx.lineWidth = 4;
    ctx.strokeRect(imgX, imgY, imgW, imgH);

    const weightText = config.weightLabel.trim().toUpperCase();
    if (weightText) {
      const fontFamily = this.selectedFont();
      ctx.font = `700 30px "${fontFamily}", sans-serif`;
      const textMetrics = ctx.measureText(weightText);
      const badgeW = Math.max(115, textMetrics.width + 38);
      const badgeH = 52;

      const badgeX =
        config.weightPosition === 'bottom-right'
          ? imgX + imgW - badgeW + 6
          : imgX - 6;
      const badgeY = imgY + imgH - badgeH + 14;

      ctx.save();
      this.traceChamferedRect(ctx, badgeX, badgeY, badgeW, badgeH, 10);
      ctx.fillStyle = '#043c4d';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.pillBorder;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 10;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(weightText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 2);
      ctx.restore();
    }

    ctx.restore();
  }

  private traceChamferedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  }
}
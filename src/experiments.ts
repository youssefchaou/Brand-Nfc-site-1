import * as THREE from 'three';

export type CardOrientation = 'horizontal' | 'vertical';

export interface ExperimentItem {
  id: string;
  index: number;
  label: string;
  description: string;
  orientation: CardOrientation;
  aspect: number; // width / height
  imageUrl: string;
}

export interface PaletteOption {
  name: 'BLUSH' | 'RED' | 'GREEN' | 'YELLOW' | 'BLUE';
  rgb: [number, number, number];
  isLight?: boolean;
}

export const CROSS_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261119_115952_fb332608-6f05-451c-9416-bbba87baffce.mp4';

const RAW_CARDS: Array<{
  file: string;
  label: string;
  orientation: CardOrientation;
  description: string;
}> = [
  {
    file: 'Mockup_NFC-01_cfb241d4.png',
    label: 'BNFC WHT',
    orientation: 'horizontal',
    description: 'Carte Brand NFC édition blanche · puce intégrée et architecture circuit imprimé.',
  },
  {
    file: 'Mockup_NFC-02_84f5cd0c.png',
    label: 'BNFC QR',
    orientation: 'horizontal',
    description: 'Verso Brand NFC blanc · QR code haute densité et tracés symétriques.',
  },
  {
    file: 'Mockup_NFC-03_7ab74584.png',
    label: 'HADIL SLN',
    orientation: 'horizontal',
    description: 'Carte NFC Hadil Salon · esthétique pastel rose et signature calligraphique.',
  },
  {
    file: 'Mockup_NFC-04_1f4801e0.png',
    label: 'HADIL QR',
    orientation: 'horizontal',
    description: 'Verso Hadil Salon · QR code bicolore magenta encadré d’aquarelle.',
  },
  {
    file: 'Mockup_NFC-05_0be9d427.png',
    label: 'BNFC DRK',
    orientation: 'horizontal',
    description: 'Verso Brand NFC noir mat · circuits ton sur ton et QR code contrasté.',
  },
  {
    file: 'Mockup_NFC-06_08d0a05b.png',
    label: 'BNFC BLK',
    orientation: 'horizontal',
    description: 'Carte Brand NFC noir absolu · puce centrale gravée et logo furtif.',
  },
  {
    file: 'Mockup_NFC-07_c32a422c.png',
    label: 'SATRI ALU',
    orientation: 'horizontal',
    description: 'Carte Satri Aluminium · typographie chrome brossé sur fond anthracite.',
  },
  {
    file: 'Mockup_NFC-08_ea987216.png',
    label: 'SATRI QR',
    orientation: 'horizontal',
    description: 'Verso Satri Aluminium · QR code métallisé à reflet acier.',
  },
  {
    file: 'Mockup_NFC-09_73d555ad.png',
    label: 'YANGLORY',
    orientation: 'vertical',
    description: 'Carte verticale Yanglory Beauty Studio · monogramme cyan et ligne éditoriale.',
  },
  {
    file: 'Mockup_NFC-10_d6273881.png',
    label: 'ADIL OUT',
    orientation: 'horizontal',
    description: 'Carte Adil Outillage · finition noire mate avec gravure d’outillage technique.',
  },
  {
    file: 'Mockup_NFC-11_65e8743e.png',
    label: 'ADIL QR',
    orientation: 'horizontal',
    description: 'Verso Adil Outillage · QR code central à fort contraste sur noir profond.',
  },
  {
    file: 'Mockup_NFC-12_355a9202.png',
    label: 'LAAZAWI',
    orientation: 'vertical',
    description: 'Carte verticale Laazawi Parfums · illustration botanique et flacon gravé.',
  },
  {
    file: 'Mockup_NFC-13_2226978b.png',
    label: 'LAZW QR',
    orientation: 'vertical',
    description: 'Verso vertical Laazawi Parfums · flacon bleu nuit et QR code intégré.',
  },
  {
    file: 'Mockup_NFC-14_35d2d608.png',
    label: 'GICCO',
    orientation: 'horizontal',
    description: 'Carte Gicco · vernis sélectif noir sur noir avec logotype géométrique.',
  },
  {
    file: 'Mockup_NFC-15_82907457.png',
    label: 'GICCO ID',
    orientation: 'horizontal',
    description: 'Verso Gicco minimal · emblème hibou stylisé centré sur noir mat.',
  },
  {
    file: 'Mockup_NFC-16_39c61560.png',
    label: 'SQUIRTI QR',
    orientation: 'horizontal',
    description: 'Verso Squirti’Com · rosette ornementale sombre et QR code blanc.',
  },
  {
    file: 'Mockup_NFC-17_1778ea52.png',
    label: 'SQUIRTI',
    orientation: 'horizontal',
    description: 'Carte Squirti’Com · communication événementielle en finition noir sélectif.',
  },
  {
    file: 'Mockup_NFC-18_8f2d2c24.png',
    label: 'M9AYES',
    orientation: 'vertical',
    description: 'Carte verticale M9ayes Barbershop · esprit carte à jouer noir et blanc.',
  },
  {
    file: 'Mockup_NFC-19_a89d7d4c.png',
    label: 'M9AYES QR',
    orientation: 'vertical',
    description: 'Verso vertical M9ayes · gravures rasoir, ciseaux et QR code de réservation.',
  },
  {
    file: 'Mockup_NFC-20_b4e584af.png',
    label: 'DR NOUR',
    orientation: 'vertical',
    description: 'Carte verticale Dr Anass Nour · identité médicale anesthésie & réanimation.',
  },
  {
    file: 'Mockup_NFC-21_622d56b3.png',
    label: 'EL FARAH',
    orientation: 'horizontal',
    description: 'Carte Espace El Farah · téléphonie et accessoires en typographie or et noir.',
  },
  {
    file: 'Mockup_NFC-22_7aa76cfb.png',
    label: 'FARAH QR',
    orientation: 'horizontal',
    description: 'Verso Espace El Farah · QR code encadré d’un dégradé doré.',
  },
  {
    file: 'Mockup_NFC-23_0736973c.png',
    label: 'NOUR QR',
    orientation: 'vertical',
    description: 'Verso vertical Dr Anass Nour · tracé ECG turquoise, stéthoscope et QR code.',
  },
];

export const HORIZONTAL_ASPECT = 1004 / 650; // ~1.5446
export const VERTICAL_ASPECT = 650 / 1004; // ~0.6474

export const EXPERIMENTS: ExperimentItem[] = RAW_CARDS.map((card, idx) => ({
  id: card.file,
  index: idx,
  label: card.label,
  description: card.description,
  orientation: card.orientation,
  aspect: card.orientation === 'horizontal' ? HORIZONTAL_ASPECT : VERTICAL_ASPECT,
  imageUrl: `/assets/aistudio/${card.file}`,
}));

export const PALETTES: PaletteOption[] = [
  {name: 'BLUSH', rgb: [0.9765, 0.9294, 0.9412], isLight: true},
  {name: 'RED', rgb: [0.085, 0.05, 0.06], isLight: false},
  {name: 'GREEN', rgb: [0.059, 0.055, 0.078], isLight: false},
  {name: 'YELLOW', rgb: [0.08, 0.075, 0.05], isLight: false},
  {name: 'BLUE', rgb: [0.05, 0.06, 0.09], isLight: false},
];

export function loadOrientedCardAsset(item: ExperimentItem): Promise<{
  texture: THREE.Texture;
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (item.orientation === 'horizontal') {
        const tex = new THREE.Texture(img);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        resolve({texture: tex, previewUrl: item.imageUrl});
        return;
      }

      // Vertical cards are stored rotated -90deg inside 1004x650 PNGs: rotate +90deg CW to upright 650x1004
      const w = img.naturalHeight || 650;
      const h = img.naturalWidth || 1004;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.translate(w, 0);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(img, 0, 0);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      resolve({texture: tex, previewUrl: canvas.toDataURL('image/png')});
    };
    img.onerror = () => reject(new Error(`Failed to load ${item.imageUrl}`));
    img.src = item.imageUrl;
  });
}

export function createProceduralFallbackTexture(item: ExperimentItem): THREE.CanvasTexture {
  const w = item.orientation === 'horizontal' ? 772 : 500;
  const h = item.orientation === 'horizontal' ? 500 : 772;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14131a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(231, 228, 238, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#e7e4ee';
    ctx.font = '500 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, w * 0.5, h * 0.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// WebAudio square-wave blip synthesizer
let audioCtx: AudioContext | null = null;

export function playSquareBlip(freq: number, enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) {
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // Ignore audio errors if blocked
  }
}

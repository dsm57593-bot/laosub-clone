'use client';

import type { CSSProperties, ReactNode } from 'react';

export type SubtitleAnimation =
  | 'pop'
  | 'word'
  | 'highlight'
  | 'typeword'
  | 'type'
  | 'fade'
  | 'slide'
  | 'scale'
  | 'shake';
export type SubtitleSound = 'off' | 'pop' | 'click' | 'dot' | 'magic' | 'telephone';

export const SUBTITLE_ANIMATIONS: { id: SubtitleAnimation; label: string }[] = [
  { id: 'pop', label: 'ເດັ້ງຂຶ້ນມາ' },
  { id: 'word', label: 'ເດັ້ງທີລະຄຳ' },
  { id: 'highlight', label: 'ໄຮໄລ້ສຽງ' },
  { id: 'typeword', label: 'ພິມທີລະຄຳ' },
  { id: 'type', label: 'ພິມທີລະຕົວ' },
  { id: 'fade', label: 'ຄ່ອຍໆປະກົດ' },
  { id: 'slide', label: 'ເລື່ອນຂຶ້ນ' },
  { id: 'scale', label: 'ຂະຫຍາຍອອກ' },
  { id: 'shake', label: 'ກ້ອງສັ່ນທີລະຄຳ' },
];

export const SUBTITLE_FONTS: { id: string; label: string }[] = [
  { id: 'TikTok', label: 'TikTok' },
  { id: 'Phetsarath OT', label: 'Phetsarath OT' },
  { id: 'Kom', label: 'Kom' },
  { id: 'Lao Muang Khong', label: 'Lao Muang Khong' },
  { id: 'Lao Handwriting', label: 'Lao Handwriting' },
  { id: 'Noto Sans Lao', label: 'Noto Sans Lao' },
  { id: 'Noto Sans Lao Bold', label: 'Noto Sans Lao Bold' },
  { id: 'PB Champasak', label: 'PB Champasak' },
  { id: 'PB Melon', label: 'PB Melon' },
  { id: 'THAT PHON', label: 'THAT PHON' },
];

const FONT_STYLES: Record<string, CSSProperties> = {
  TikTok: {
    fontFamily: 'var(--font-noto-sans-lao), sans-serif',
    fontWeight: 700,
    letterSpacing: '-0.025em',
  },
  'Phetsarath OT': {
    fontFamily: 'var(--font-phetsarath), var(--font-noto-sans-lao), sans-serif',
    fontWeight: 700,
  },
  Kom: {
    fontFamily: 'var(--font-mali), var(--font-phetsarath), var(--font-noto-sans-lao), sans-serif',
    fontWeight: 600,
    letterSpacing: '0.01em',
  },
  'Lao Muang Khong': {
    fontFamily: 'var(--font-noto-serif-lao), serif',
    fontWeight: 700,
    letterSpacing: '0.015em',
  },
  'Lao Handwriting': {
    fontFamily: 'var(--font-charm), var(--font-srisakdi), var(--font-phetsarath), var(--font-noto-sans-lao), cursive',
    fontStyle: 'italic',
    letterSpacing: '0.025em',
  },
  'Noto Sans Lao': {
    fontFamily: 'var(--font-noto-sans-lao), sans-serif',
    fontWeight: 400,
  },
  'Noto Sans Lao Bold': {
    fontFamily: 'var(--font-noto-sans-lao), sans-serif',
    fontWeight: 700,
    letterSpacing: '0.005em',
  },
  'PB Champasak': {
    fontFamily: 'var(--font-phetsarath), var(--font-noto-sans-lao), sans-serif',
    fontWeight: 700,
    letterSpacing: '0.035em',
  },
  'PB Melon': {
    fontFamily: 'var(--font-mali), var(--font-phetsarath), var(--font-noto-sans-lao), sans-serif',
    fontWeight: 600,
    letterSpacing: '0.02em',
  },
  'THAT PHON': {
    fontFamily: 'var(--font-noto-serif-lao), serif',
    fontWeight: 700,
    letterSpacing: '0.045em',
    textShadow: '0 1px 0 rgba(255,255,255,0.35)',
  },
};

export function getSubtitleFontStyle(font: string): CSSProperties {
  return FONT_STYLES[font] ?? FONT_STYLES['Noto Sans Lao'];
}

export function getCanvasFontFamily(font: string): string {
  const probe = document.createElement('span');
  probe.style.fontFamily = String(getSubtitleFontStyle(font).fontFamily);
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const resolvedFamily = window.getComputedStyle(probe).fontFamily;
  probe.remove();
  return resolvedFamily || 'sans-serif';
}

export function getSubtitleAnimationClass(animation: SubtitleAnimation): string {
  switch (animation) {
    case 'pop':
      return 'subtitle-pop';
    case 'fade':
      return 'subtitle-fade';
    case 'slide':
      return 'subtitle-slide';
    case 'scale':
      return 'subtitle-scale';
    default:
      return '';
  }
}

export function getSubtitleWordClass(animation: SubtitleAnimation): string {
  switch (animation) {
    case 'word':
      return 'subtitle-word';
    case 'typeword':
      return 'subtitle-typeword';
    case 'highlight':
    case 'shake':
      return '';
    default:
      return '';
  }
}

export const HIGHLIGHT_COLORS = [
  { name: 'ເຫຼືອງ', value: '#FACC15' },
  { name: 'ຂຽວ', value: '#4ADE80' },
  { name: 'ບົວ', value: '#F472B6' },
  { name: 'ຟ້າ', value: '#38BDF8' },
  { name: 'ສົ້ມ', value: '#FB923C' },
  { name: 'ມ່ວງ', value: '#C084FC' },
  { name: 'ຂາວ', value: '#FFFFFF' },
];

let subtitleAudioContext: AudioContext | null = null;

const SOUND_OPTIONS: { id: SubtitleSound; label: string }[] = [
  { id: 'off', label: 'ປິດ' },
  { id: 'pop', label: 'ປ໊ອບ' },
  { id: 'click', label: 'ຄລິກ' },
  { id: 'dot', label: 'ຈຸດ' },
  { id: 'magic', label: 'ເວດມົນ' },
  { id: 'telephone', label: 'ເຕເລເຟມ' },
];

interface SubtitleControlsProps {
  animation: SubtitleAnimation;
  font: string;
  highlightColor: string;
  sound: SubtitleSound;
  muted?: boolean;
  onAnimationChange: (value: SubtitleAnimation) => void;
  onFontChange: (value: string) => void;
  onHighlightColorChange: (value: string) => void;
  onSoundChange: (value: SubtitleSound) => void;
}

function OptionPill({
  selected,
  children,
  onClick,
}: {
  selected: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
        selected
          ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
          : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

export function playSubtitleSound(sound: SubtitleSound) {
  if (sound === 'off' || typeof window === 'undefined') return;

  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return;

  const context = subtitleAudioContext ?? new AudioContextClass();
  subtitleAudioContext = context;
  if (context.state === 'suspended') void context.resume();
  const now = context.currentTime;
  const settings = {
    pop: { frequencies: [620], endFrequencies: [260], duration: 0.12, volume: 0.12, type: 'sine' as OscillatorType },
    click: { frequencies: [1100], endFrequencies: [760], duration: 0.045, volume: 0.07, type: 'square' as OscillatorType },
    dot: { frequencies: [880], endFrequencies: [880], duration: 0.07, volume: 0.08, type: 'sine' as OscillatorType },
    magic: { frequencies: [660, 990, 1320], endFrequencies: [990, 1320, 1760], duration: 0.24, volume: 0.045, type: 'sine' as OscillatorType },
    telephone: { frequencies: [440, 480], endFrequencies: [440, 480], duration: 0.14, volume: 0.045, type: 'square' as OscillatorType },
  }[sound];

  const gain = context.createGain();
  gain.gain.setValueAtTime(settings.volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + settings.duration);
  gain.connect(context.destination);

  settings.frequencies.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const endFrequency = settings.endFrequencies[index];
    oscillator.type = settings.type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + settings.duration);
    }
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + settings.duration);
  });
}

export default function SubtitleControls({
  animation,
  font,
  highlightColor,
  sound,
  muted = false,
  onAnimationChange,
  onFontChange,
  onHighlightColorChange,
  onSoundChange,
}: SubtitleControlsProps) {
  return (
    <div className="w-full space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div>
        <h3 className="mb-2 text-xs font-semibold text-slate-400">ການເຄື່ອນໄຫວ</h3>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SUBTITLE_ANIMATIONS.map((option) => (
            <OptionPill
              key={option.id}
              selected={animation === option.id}
              onClick={() => onAnimationChange(option.id)}
            >
              {option.label}
            </OptionPill>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold text-slate-400">ຟອນ</h3>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SUBTITLE_FONTS.map((option) => (
            <OptionPill
              key={option.id}
              selected={font === option.id}
              onClick={() => onFontChange(option.id)}
            >
              {option.label}
            </OptionPill>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold text-slate-400">ສີໄຮໄລ້</h3>
        <div className="flex gap-3 overflow-x-auto py-1">
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color.value}
              type="button"
              title={color.name}
              aria-label={`ສີ${color.name}`}
              aria-pressed={highlightColor === color.value}
              onClick={() => onHighlightColorChange(color.value)}
              className={`h-8 w-8 shrink-0 rounded-full border-2 transition cursor-pointer ${
                highlightColor === color.value ? 'scale-110 border-white ring-2 ring-indigo-500' : 'border-slate-700'
              }`}
              style={{ backgroundColor: color.value }}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold text-slate-400">ສຽງ</h3>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SOUND_OPTIONS.map((option) => (
            <OptionPill
              key={option.id}
              selected={sound === option.id}
              onClick={() => {
                onSoundChange(option.id);
                if (!muted) playSubtitleSound(option.id);
              }}
            >
              {option.label}
            </OptionPill>
          ))}
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        ຈັບໃສ່ໄດ້ຫຼາຍຢ່າງ — ຕຳແໜ່ງ • ຂະໜາດ • ຄວາມໜາຂອບ • ແກ້ໄຂຂໍ້ຄວາມ
      </p>
    </div>
  );
}

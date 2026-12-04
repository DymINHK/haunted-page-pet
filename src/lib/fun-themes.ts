/**
 * Pure framework-free haunted theme metadata, bilingual copy banks,
 * SVG sanitization, and behaviour/sound profile mapping.
 * Vite-bundled sprite URLs are attached in `src/components/pet-sprites.ts`
 * so `src/lib` remains 100% testable directly in Node without a bundler.
 */

import type { SoundProfile } from './fun-sound.ts';
import type { WidgetLanguage } from './fun-theme-preference.ts';

export type PetBehaviour =
  | 'spectral-float'
  | 'crack-heal'
  | 'inverted-hang'
  | 'combo-glow';

export interface LocalizedText {
  en: string;
  zh: string;
}

export interface FunTheme {
  id: string;
  name: LocalizedText;
  subtitle: LocalizedText;
  actionWord: LocalizedText;
  accentColor: string;
  glowColor: string;
  secondaryColor: string;
  behaviour: PetBehaviour;
  soundProfile: SoundProfile;
  floatTexts: {
    en: string[];
    zh: string[];
  };
  idleSprite?: string;
  activeSprite?: string;
  svgFallback: string;
}

/**
 * Validates that an inline SVG string contains no scripts, event handlers,
 * or external network URI references before DOM rendering.
 */
export function validateInlineSvg(svg: string): boolean {
  const trimmed = svg.trim();
  if (!trimmed.startsWith('<svg') || !trimmed.endsWith('</svg>')) {
    return false;
  }
  const withoutStdXmlns = trimmed.replace(/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/gi, '');
  const forbidden = [
    /<\s*script/i,
    /\bon[a-z]+\s*=/i,
    /javascript\s*:/i,
    /https?:\/\//i,
    /<\s*foreignObject/i,
  ];
  return !forbidden.some((re) => re.test(withoutStdXmlns));
}

export const HAUNTED_THEMES: readonly FunTheme[] = [
  {
    id: 'ghost-cat',
    name: { en: 'Ghost Cat', zh: '幽灵猫' },
    subtitle: { en: 'Phase-drifting moonlight spirit', zh: '穿墙飘浮的月光灵猫' },
    actionWord: { en: 'Boop', zh: '揉猫' },
    accentColor: '#7df9ff',
    glowColor: 'rgba(125, 249, 255, 0.38)',
    secondaryColor: '#b794f4',
    behaviour: 'spectral-float',
    soundProfile: 'ghost-cat',
    floatTexts: {
      en: [
        'Boo~ meow! 🐾',
        'Phase shift +1 ✨',
        'Spectral purr~',
        'Midnight whisker!',
        'Moonlight snack 🌙',
        'Ectoplasm boop!',
      ],
      zh: [
        '幽灵喵呜~ 🐾',
        '穿墙闪现 +1 ✨',
        '灵气呼噜噜~',
        '月光偷袭成功 🌙',
        '摸摸透明小耳朵',
        '能量溢出了！',
      ],
    },
    svgFallback:
      '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none"><path d="M32 45 L38 20 L52 34 Q60 32 68 34 L82 20 L88 45 Q96 64 88 86 Q76 100 60 98 Q44 100 32 86 Q24 64 32 45 Z" fill="#e6f7ff" fill-opacity="0.88" stroke="#7df9ff" stroke-width="3"/><circle cx="48" cy="58" r="4.5" fill="#7c3aed"/><circle cx="72" cy="58" r="4.5" fill="#7c3aed"/><path d="M55 67 Q60 72 65 67" stroke="#7c3aed" stroke-width="2.5" stroke-linecap="round"/></svg>',
  },
  {
    id: 'pumpkin-pal',
    name: { en: 'Pumpkin Pal', zh: '南瓜伙伴' },
    subtitle: { en: 'Cracks open with molten stardust', zh: '轻敲裂开迸发星尘' },
    actionWord: { en: 'Crack', zh: '轻敲' },
    accentColor: '#ff8a2b',
    glowColor: 'rgba(255, 138, 43, 0.42)',
    secondaryColor: '#a855f7',
    behaviour: 'crack-heal',
    soundProfile: 'pumpkin-pal',
    floatTexts: {
      en: [
        'Crack! Stardust +1 🎃',
        'Hollow bonk~',
        'Molten amber glow!',
        'Spooky harvest ✨',
        'Healed back whole!',
        'Candy spark! 🍬',
      ],
      zh: [
        '咔嚓！星尘 +1 🎃',
        '空心敲响~',
        '熔岩琥珀暴走！',
        '南瓜愈合完成 ✨',
        '夜幕糖果掉落 🍬',
        '好清脆的响声！',
      ],
    },
    svgFallback:
      '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none"><path d="M58 24 C56 14 66 12 72 18" stroke="#b48a3e" stroke-width="5" stroke-linecap="round"/><ellipse cx="60" cy="68" rx="40" ry="32" fill="#1e1b24" stroke="#ff8a2b" stroke-width="3"/><polygon points="42,56 50,64 38,66" fill="#ff9e2c"/><polygon points="78,56 70,64 82,66" fill="#ff9e2c"/><path d="M40 78 Q60 90 80 78" stroke="#ff9e2c" stroke-width="4" stroke-linecap="round"/></svg>',
  },
  {
    id: 'vampire-bat',
    name: { en: 'Vampire Bat', zh: '吸血蝙蝠' },
    subtitle: { en: 'Hangs inverted, flips with wings wide', zh: '倒挂休眠，点击翻身展翼' },
    actionWord: { en: 'Flip', zh: '惊醒' },
    accentColor: '#ff2d70',
    glowColor: 'rgba(255, 45, 112, 0.42)',
    secondaryColor: '#c026d3',
    behaviour: 'inverted-hang',
    soundProfile: 'vampire-bat',
    floatTexts: {
      en: [
        'Wing flip! 🦇',
        'Echolocation ping~',
        'Velvet swoop +1',
        'Tiny fang grin! ❤️',
        'Crimson flutter~',
        'Night aristocrat!',
      ],
      zh: [
        '倒挂翻身！🦇',
        '声波探测中~',
        '丝绒振翅 +1',
        '露出了小虎牙 ❤️',
        '绯红夜幕起飞！',
        '优雅小贵族~',
      ],
    },
    svgFallback:
      '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none"><path d="M16 58 Q34 36 52 54 Q60 40 68 54 Q86 36 104 58 Q88 76 72 72 Q60 88 48 72 Q32 76 16 58 Z" fill="#31183b" stroke="#ff2d70" stroke-width="3"/><circle cx="52" cy="56" r="3.5" fill="#ff2d70"/><circle cx="68" cy="56" r="3.5" fill="#ff2d70"/><path d="M55 64 L57 68 M65 64 L63 68" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>',
  },
  {
    id: 'haunted-lantern',
    name: { en: 'Haunted Lantern', zh: '鬼灯笼' },
    subtitle: { en: 'Soul flame brightens with your combo', zh: '连击越快，魂火越炽亮' },
    actionWord: { en: 'Kindle', zh: '燃火' },
    accentColor: '#a855f7',
    glowColor: 'rgba(168, 85, 247, 0.44)',
    secondaryColor: '#ff9e2c',
    behaviour: 'combo-glow',
    soundProfile: 'haunted-lantern',
    floatTexts: {
      en: [
        'Soul flame +1 🏮',
        'Combo kindled! 🔥',
        'Lantern pulse~',
        'Wisp awakened ✨',
        'Brighter & brighter!',
        'Midnight beacon 🕯️',
      ],
      zh: [
        '魂火燃起 +1 🏮',
        '连击升温中！🔥',
        '灯灵苏醒了 ✨',
        '光芒越来越炽热！',
        '木棂咚咚作响~',
        '午夜引路灯 🕯️',
      ],
    },
    svgFallback:
      '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" fill="none"><circle cx="60" cy="20" r="6" stroke="#b49a5a" stroke-width="3"/><rect x="34" y="34" width="52" height="64" rx="8" fill="#1b1426" stroke="#a855f7" stroke-width="3"/><circle cx="60" cy="68" r="14" fill="#c084fc" fill-opacity="0.85"/><path d="M55 66 Q60 52 65 66" stroke="#ff9e2c" stroke-width="3" stroke-linecap="round"/></svg>',
  },
];

export function getThemeLabel(text: LocalizedText, lang: WidgetLanguage): string {
  return text[lang] ?? text.en;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AlertTriangle,
  Anchor,
  Award,
  Backpack,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Coins,
  Compass,
  Crosshair,
  Download,
  Droplets,
  Eye,
  GraduationCap,
  Hammer,
  HeartPulse,
  Hexagon,
  Home,
  Info,
  Lock,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Music,
  Navigation,
  Orbit,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  ScrollText,
  Ship,
  Sparkles,
  Sprout,
  Store,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Undo2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PresetPreviewModal } from './components/PresetPreviewModal';
import type { TimeOfDay } from './scene/atmosphere';
import {
  BLOCK_COLOR_OPTIONS,
  SPECIAL_OPTIONS,
  TOOL_OPTIONS,
  type BlockColorId,
  type DockCategory,
  type GameMode,
  type SpecialBuildingId,
  type ToolId,
} from './scene/constants';
import { hasAnySave, type SaveSlotIndex } from './scene/worldModel';
import type { IslandId, IslandTheme } from './scene/archipelago';
import {
  IslandSceneController,
  type SalvageEvent,
  type SceneHudState,
  type SceneToastEvent,
} from './scene/IslandSceneController';
import type { SailArea } from './scene/oceanPois';
import { PRESET_OPTIONS, type PresetId } from './scene/presets';
import {
  getRequiredBlueprint,
  getShipDef,
  getToolPlacementCost,
  getToolUnlockPrice,
  grantsFreeCharge,
  isUnlockableTool,
  SHIP_DEFS,
  SHIPYARD_STAGES,
  STARTING_CREDITS,
  STARTING_STONE,
  STARTING_WOOD,
  STORE_ITEMS,
  TREE_SOFT_CAP_PER_ISLAND,
  type BlueprintId,
  type ResourceCost,
  type ShipId,
  type UnlockableId,
} from './scene/progression';

const ISLAND_THEME_DOT: Record<IslandTheme, string> = {
  meadow: 'bg-[#7fa66f]',
  sandy: 'bg-[#d9b878]',
  pine: 'bg-[#6f9f4c]',
  cliff: 'bg-[#b77456]',
};

const CATEGORY_TABS: ReadonlyArray<{ id: DockCategory; label: string }> = [
  { id: 'blocks', label: 'Building Block' },
  { id: 'civic', label: 'Civic' },
  { id: 'wonders', label: 'Wonders' },
];

const BLOCK_OPTIONS = TOOL_OPTIONS.filter((o) => o.id !== 'delete');
const CIVIC_OPTIONS = SPECIAL_OPTIONS.filter((o) => o.category === 'civic');
const WONDER_OPTIONS = SPECIAL_OPTIONS.filter((o) => o.category === 'wonders');

const ICON_WALL: Record<BlockColorId, string> = {
  terracotta: '#D47F62',
  cream: '#F0E5D0',
  sage: '#9FB88F',
  blue: '#7BA4B5',
};

const ICON_ACCENT: Record<BlockColorId, string> = {
  terracotta: '#B95F44',
  cream: '#CF7458',
  sage: '#6C8D62',
  blue: '#557589',
};

const ICON_IRON: Record<BlockColorId, string> = {
  terracotta: '#8B5947',
  cream: '#9C8669',
  sage: '#5C7D68',
  blue: '#516C80',
};

const ICON_TAJ_ACCENT: Record<BlockColorId, string> = {
  terracotta: '#DFB6A6',
  cream: '#E2D4C0',
  sage: '#BFD0B8',
  blue: '#B7CAD6',
};

const SWATCH_BG: Record<BlockColorId, string> = {
  terracotta: 'bg-[#d47f62]',
  cream: 'bg-[#f0e5d0]',
  sage: 'bg-[#9fb88f]',
  blue: 'bg-[#7ba4b5]',
};

function SpecialIcon({
  id,
  color,
}: {
  id: SpecialBuildingId;
  color: BlockColorId;
}) {
  const wall = ICON_WALL[color];
  const accent = ICON_ACCENT[color];
  const iron = ICON_IRON[color];
  const tajAccent = ICON_TAJ_ACCENT[color];

  switch (id) {
    case 'house':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="15.5" y="5" width="2.8" height="5" rx="0.4" fill="#DFD5C3" />
          <path d="M3.5 11.5L12 4.8L20.5 11.5H3.5Z" fill={accent} />
          <rect x="5" y="11" width="14" height="8.5" rx="0.6" fill={wall} stroke="#453A30" strokeOpacity="0.18" strokeWidth="0.6" />
          <rect x="10.2" y="14" width="3.6" height="5.5" rx="0.4" fill="#8B6F58" />
          <rect x="6.6" y="13.2" width="2.4" height="2.4" rx="0.3" fill="#FFF0C8" />
          <rect x="15" y="13.2" width="2.4" height="2.4" rx="0.3" fill="#FFF0C8" />
          <rect x="3.5" y="19" width="17" height="1.6" rx="0.4" fill="#DFD5C3" />
        </svg>
      );
    case 'hotel':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="6" width="16" height="14" rx="1.2" fill={wall} stroke="#453A30" strokeOpacity="0.18" strokeWidth="0.7" />
          <rect x="6" y="4" width="7" height="2.5" rx="0.5" fill="#5FB7BA" />
          <rect x="15" y="3" width="4" height="1.5" rx="0.5" fill={accent} />
          <rect x="6" y="9" width="12" height="2" rx="0.4" fill={accent} />
          <rect x="6" y="13" width="12" height="2" rx="0.4" fill="#FBF4E8" />
          <rect x="9.5" y="16" width="5" height="4" rx="0.4" fill="#5E6E7C" />
        </svg>
      );
    case 'skyscraper':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="11.4" y="2" width="1.2" height="4" fill="#EDE4D3" />
          <circle cx="12" cy="2.2" r="1" fill="#FFC86B" />
          <rect x="8.5" y="5.5" width="7" height="3.5" rx="0.5" fill={wall} />
          <rect x="7" y="9" width="10" height="11" rx="0.6" fill={wall} stroke={accent} strokeWidth="0.9" />
          <rect x="9" y="11" width="2" height="2" fill="#FBF4E8" />
          <rect x="13" y="11" width="2" height="2" fill="#FBF4E8" />
          <rect x="9" y="14.5" width="2" height="2" fill="#FBF4E8" />
          <rect x="13" y="14.5" width="2" height="2" fill="#FBF4E8" />
          <rect x="5" y="18.5" width="14" height="2" rx="0.5" fill="#DFD5C3" />
        </svg>
      );
    case 'townhall':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L14.5 6H9.5L12 2.5Z" fill="#627482" />
          <rect x="9.5" y="6" width="5" height="5" fill={wall} />
          <circle cx="12" cy="8.5" r="1.4" fill="#FBF5E8" stroke="#B59F86" strokeWidth="0.6" />
          <path d="M3.5 13L12 9.8L20.5 13H3.5Z" fill={accent} />
          <rect x="4.5" y="13" width="15" height="6" fill={wall} />
          <rect x="6.5" y="13.5" width="1.5" height="5" fill="#FBF4E8" />
          <rect x="16" y="13.5" width="1.5" height="5" fill="#FBF4E8" />
          <rect x="10.2" y="15" width="3.6" height="4" fill="#5E6E7C" />
          <rect x="3.5" y="19" width="17" height="1.8" rx="0.4" fill="#DFD5C3" />
        </svg>
      );
    case 'cafe':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="8" width="16" height="11" rx="0.8" fill={wall} />
          <rect x="4" y="6.8" width="16" height="2" rx="0.5" fill={accent} />
          <path d="M3 10.5H21L19.5 13.5H4.5L3 10.5Z" fill={accent} />
          <rect x="6.5" y="10.5" width="2.8" height="3" fill="#FBF4E8" />
          <rect x="12" y="10.5" width="2.8" height="3" fill="#FBF4E8" />
          <rect x="17.2" y="10.5" width="2" height="3" fill="#FBF4E8" />
          <rect x="6" y="14.5" width="6.5" height="3.2" rx="0.4" fill="#F7E1B5" />
          <rect x="14.5" y="14.5" width="3.2" height="4.5" rx="0.4" fill="#8B6F58" />
          <rect x="3.5" y="19" width="17" height="1.6" rx="0.4" fill="#DFD5C3" />
        </svg>
      );
    case 'windmill':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9.5 7.5H14.5L16.5 19.5H7.5L9.5 7.5Z" fill={wall} stroke="#453A30" strokeOpacity="0.18" strokeWidth="0.7" />
          <path d="M12 4L15 8H9L12 4Z" fill={accent} />
          <path d="M12 10L6.5 4.5M12 10L17.5 15.5M12 10L17.5 4.5M12 10L6.5 15.5" stroke="#8B6F58" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="10" r="1.4" fill="#6D5C50" />
          <rect x="10.5" y="15.5" width="3" height="4" rx="0.4" fill="#8B6F58" />
        </svg>
      );
    case 'lighthouse': {
      const stripe = color === 'cream' ? '#CF7458' : wall;
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L15 6H9L12 2.5Z" fill={accent} />
          <rect x="10" y="6" width="4" height="3" fill="#FFD17A" />
          <rect x="8.8" y="9" width="6.4" height="1.4" rx="0.4" fill="#6D5C50" />
          <path d="M9.5 10.4H14.5L15.1 13.8H8.9L9.5 10.4Z" fill="#F0E5D0" />
          <path d="M8.9 13.8H15.1L15.7 17H8.3L8.9 13.8Z" fill={stripe} />
          <path d="M8.3 17H15.7L16.2 20H7.8L8.3 17Z" fill="#F0E5D0" />
        </svg>
      );
    }
    case 'watertower':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5L16.5 6H7.5L12 2.5Z" fill={accent} />
          <rect x="8" y="6" width="8" height="6.5" rx="0.8" fill="#8AB4C4" />
          <line x1="8" y1="8.4" x2="16" y2="8.4" stroke="#5E5144" strokeOpacity="0.45" strokeWidth="0.8" />
          <line x1="8" y1="10.8" x2="16" y2="10.8" stroke="#5E5144" strokeOpacity="0.45" strokeWidth="0.8" />
          <rect x="7" y="12.5" width="10" height="1.2" rx="0.4" fill="#8B6F58" />
          <path d="M8.8 13.7L7.3 20.5M15.2 13.7L16.7 20.5M12 13.7V20.5" stroke="#8B6F58" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="8.2" y1="17" x2="15.8" y2="17" stroke="#6D5C50" strokeWidth="1" />
        </svg>
      );
    case 'solar':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="18" width="18" height="2.2" rx="0.6" fill="#DFD5C3" />
          <path d="M7.5 14L6 18M16.5 14L18 18" stroke="#6D5C50" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M4.5 9.5L18.5 7.5L20 13.5L6 15.5L4.5 9.5Z" fill="#35506B" stroke="#EDE4D3" strokeWidth="1" />
          <line x1="9.5" y1="8.8" x2="11" y2="14.8" stroke="#EDE4D3" strokeOpacity="0.7" strokeWidth="0.8" />
          <line x1="14.2" y1="8.1" x2="15.7" y2="14.1" stroke="#EDE4D3" strokeOpacity="0.7" strokeWidth="0.8" />
          <line x1="5.2" y1="12.5" x2="19.2" y2="10.5" stroke="#EDE4D3" strokeOpacity="0.7" strokeWidth="0.8" />
        </svg>
      );
    case 'crop':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="14" width="18" height="6.2" rx="1.2" fill="#8B6F58" />
          <rect x="4.5" y="15.2" width="15" height="3.8" rx="0.6" fill="#523A2C" />
          <path d="M7.5 16V10.5M7.5 12.2C6 12.2 5.2 11 5.2 10C6.4 10 7.2 10.7 7.5 12.2ZM7.5 11.8C9 11.8 9.8 10.6 9.8 9.6C8.6 9.6 7.8 10.3 7.5 11.8Z" stroke="#7BA656" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 16V8.5M12 11C10.5 11 9.7 9.6 9.7 8.4C11 8.4 11.8 9.3 12 11ZM12 10.5C13.5 10.5 14.3 9.1 14.3 7.9C13 7.9 12.2 8.8 12 10.5Z" stroke="#D8B65C" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16.5 16V10.5M16.5 12.2C15 12.2 14.2 11 14.2 10C15.4 10 16.2 10.7 16.5 12.2ZM16.5 11.8C18 11.8 18.8 10.6 18.8 9.6C17.6 9.6 16.8 10.3 16.5 11.8Z" stroke="#7BA656" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'mine':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 19L6.5 7.5L12 5.5L17.5 7.5L21 19H3Z" fill="#9E8E7E" />
          <path d="M6.5 19V11.5L12 9.5L17.5 11.5V19H6.5Z" fill="#8B6F58" />
          <path d="M8.5 19V12.8L12 11.5L15.5 12.8V19H8.5Z" fill="#3D342E" />
          <rect x="10.8" y="10.2" width="2.4" height="2" rx="0.4" fill="#FFD27D" />
          <rect x="8.8" y="15.8" width="6.4" height="3.2" rx="0.6" fill="#5E5146" />
          <rect x="9.6" y="14.2" width="2.4" height="2" rx="0.3" fill="#E9E0CE" />
          <rect x="12.2" y="14.5" width="2.2" height="1.7" rx="0.3" fill="#DFD5C3" />
        </svg>
      );
    case 'hospital':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="7" width="16" height="12.5" rx="1" fill="#F8F3EA" stroke="#453A30" strokeOpacity="0.18" strokeWidth="0.7" />
          <rect x="3.2" y="5.8" width="17.6" height="2" rx="0.6" fill="#D97367" />
          <rect x="10.8" y="9.2" width="2.4" height="6" rx="0.4" fill="#D97367" />
          <rect x="9" y="11" width="6" height="2.4" rx="0.4" fill="#D97367" />
          <rect x="10.2" y="16" width="3.6" height="3.5" rx="0.4" fill="#6F8996" />
          <rect x="3" y="19" width="18" height="1.6" rx="0.4" fill="#DFD5C3" />
        </svg>
      );
    case 'school':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.6L14 5.6H10L12 2.6Z" fill="#B95F44" />
          <rect x="10.2" y="5.6" width="3.6" height="3.2" fill="#F4ECDD" />
          <circle cx="12" cy="7.2" r="1.1" fill="#FFF5DF" stroke="#8B6F58" strokeWidth="0.5" />
          <path d="M3 11.4L12 8.4L21 11.4H3Z" fill={accent} />
          <rect x="4.5" y="11.4" width="15" height="7.6" rx="0.6" fill={wall} stroke="#453A30" strokeOpacity="0.18" strokeWidth="0.6" />
          <rect x="6.5" y="13.2" width="2.4" height="2.6" rx="0.3" fill="#FFF0C8" />
          <rect x="15.1" y="13.2" width="2.4" height="2.6" rx="0.3" fill="#FFF0C8" />
          <rect x="10.4" y="14.5" width="3.2" height="4.5" rx="0.4" fill="#8B6F58" />
          <rect x="3" y="19" width="18" height="1.6" rx="0.4" fill="#DFD5C3" />
        </svg>
      );
    case 'eiffel':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <line x1="12" y1="2.2" x2="12" y2="5.5" stroke={iron} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M12 5L9.5 13.5L6 20H9.2L10.3 16.8C10.9 15.6 13.1 15.6 13.7 16.8L14.8 20H18L14.5 13.5L12 5Z" fill={iron} />
          <rect x="8.2" y="13.2" width="7.6" height="1.5" rx="0.4" fill={wall} />
          <rect x="9.7" y="9.5" width="4.6" height="1.2" rx="0.4" fill={wall} />
          <circle cx="12" cy="2.6" r="1" fill="#FFC86B" />
        </svg>
      );
    case 'taj':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="11.6" y="3" width="0.8" height="2.4" fill="#C9A66B" />
          <path d="M12 5C9 5 7.4 7.5 8 10.5H16C16.6 7.5 15 5 12 5Z" fill="#FAF5EC" stroke={tajAccent} strokeWidth="0.7" />
          <rect x="6.5" y="10.5" width="11" height="8.5" rx="0.5" fill="#F6EFE4" stroke={tajAccent} strokeWidth="0.8" />
          <path d="M10.2 19V14C10.2 12.8 13.8 12.8 13.8 14V19H10.2Z" fill={tajAccent} />
          <rect x="3.5" y="10" width="1.8" height="9" rx="0.3" fill="#F6EFE4" stroke={tajAccent} strokeWidth="0.6" />
          <rect x="18.7" y="10" width="1.8" height="9" rx="0.3" fill="#F6EFE4" stroke={tajAccent} strokeWidth="0.6" />
          <rect x="2.5" y="19" width="19" height="1.8" rx="0.4" fill={tajAccent} />
        </svg>
      );
  }
}

function BridgeIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="13.5" width="19" height="3" rx="0.6" fill="#C49A6C" stroke="#6D5037" strokeOpacity="0.25" strokeWidth="0.6" />
      <rect x="5" y="16.5" width="2" height="4.5" rx="0.4" fill="#8B6F58" />
      <rect x="17" y="16.5" width="2" height="4.5" rx="0.4" fill="#8B6F58" />
      <path d="M3.5 13.5V9.2H20.5V13.5" stroke="#A67F58" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="7.8" y1="9.2" x2="7.8" y2="13.5" stroke="#A67F58" strokeWidth="1" />
      <line x1="12" y1="9.2" x2="12" y2="13.5" stroke="#A67F58" strokeWidth="1" />
      <line x1="16.2" y1="9.2" x2="16.2" y2="13.5" stroke="#A67F58" strokeWidth="1" />
      <rect x="2.6" y="7.8" width="2.2" height="1.6" rx="0.4" fill="#CF7458" />
      <rect x="19.2" y="7.8" width="2.2" height="1.6" rx="0.4" fill="#CF7458" />
      <path d="M2 19.6Q5.5 18.4 9 19.6T16 19.6T22 19.6" stroke="#69B3B8" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const TIME_ORDER: readonly TimeOfDay[] = ['day', 'sunset', 'night'];

const TIME_LABELS: Record<TimeOfDay, string> = {
  day: 'Daytime — switch to Sunset',
  sunset: 'Sunset — switch to Night',
  night: 'Night — switch to Daytime',
};

function formatCredits(n: number): string {
  return n.toLocaleString('en-US');
}

function formatRate(n: number): string {
  return Number.isInteger(n) ? `${n}` : n.toFixed(1);
}

function formatCostInline(cost: ResourceCost): string {
  const parts: string[] = [];
  if (cost.credits > 0) parts.push(`${formatCredits(cost.credits)} Cr`);
  if (cost.wood > 0) parts.push(`${cost.wood} W`);
  if (cost.stone > 0) parts.push(`${cost.stone} S`);
  return parts.length > 0 ? parts.join(' · ') : 'Free';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<IslandSceneController | null>(null);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const questsRef = useRef<HTMLDivElement | null>(null);
  const storeItemRefs = useRef<Partial<Record<UnlockableId, HTMLDivElement | null>>>({});
  const shipyardBadgeRef = useRef<HTMLButtonElement | null>(null);
  const blockedHintRef = useRef<HTMLDivElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const importTargetSlotRef = useRef<SaveSlotIndex>(0);
  const toastTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);

  const [dockCategory, setDockCategory] = useState<DockCategory>('blocks');
  const [activeTool, setActiveTool] = useState<ToolId | null>('terracotta');
  const toolByModeRef = useRef<Record<GameMode, ToolId | null>>({
    campaign: 'terracotta',
    creative: 'terracotta',
  });
  const currentModeRef = useRef<GameMode>('campaign');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [breezeOn, setBreezeOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [townModalOpen, setTownModalOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [presetPreviewId, setPresetPreviewId] = useState<PresetId | null>(null);
  const [shipyardOpen, setShipyardOpen] = useState(false);
  const [shipyardTab, setShipyardTab] = useState<'repairs' | 'drydock'>('repairs');
  const [sailPickerOpen, setSailPickerOpen] = useState(false);
  const [salvagePopup, setSalvagePopup] = useState<SalvageEvent | null>(null);
  const [newGameConfirmOpen, setNewGameConfirmOpen] = useState(false);
  const [modeSelectorOpen, setModeSelectorOpen] = useState(true);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [savesOpen, setSavesOpen] = useState(false);
  const [saveSlots, setSaveSlots] = useState<Array<{
    slot: 0 | 1 | 2;
    exists: boolean;
    savedAt: number | null;
    buildingCount: number;
    population: number;
    credits: number;
    townLevel: number;
  }>>([]);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<0 | 1 | 2 | null>(null);
  const [hasEnteredMode, setHasEnteredMode] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [orbitMode, setOrbitMode] = useState(false);
  const orbitDragRef = useRef<{ active: boolean; moved: boolean; lastX: number; lastY: number }>({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });
  const [focusedStoreItem, setFocusedStoreItem] = useState<UnlockableId | null>(null);
  const [toast, setToast] = useState<(SceneToastEvent & { id: number }) | null>(null);
  const [flashingResources, setFlashingResources] = useState<Array<'credits' | 'wood' | 'stone'>>([]);
  const [hud, setHud] = useState<SceneHudState>({
    mode: 'campaign',
    saveSlot: 0,
    timeOfDay: 'day',
    weather: 'clear',
    weatherLabel: 'Sunny',
    weatherShortNote: 'Calm seas',
    weatherCropMultiplier: 1.0,
    muted: false,
    ambientEnabled: false,
    musicEnabled: true,
    weatherAudioEnabled: true,
    canUndo: false,
    canRedo: false,
    undoCount: 0,
    redoCount: 0,
    hasBlocks: false,
    blockCount: 0,
    rotationDeg: 0,
    activeColor: 'terracotta',
    credits: STARTING_CREDITS,
    wood: STARTING_WOOD,
    stone: STARTING_STONE,
    food: 12,
    population: 0,
    peakPopulation: 0,
    townSim: {
      population: 0,
      peakPopulation: 0,
      housingCap: 0,
      waterCap: 0,
      powerCap: 0,
      healthCap: 0,
      educationCap: 0,
      sicknessActive: false,
      educationTier: 0,
      hospitalCount: 0,
      schoolCount: 0,
      food: 12,
      foodPerMin: 0,
      foodConsumptionPerMin: 0,
      netFoodPerMin: 0,
      normalCropCount: 0,
      fertileCropCount: 0,
      cafeCount: 0,
      parkCount: 0,
      prestigeMult: 1,
      happiness: 50,
      status: 'shortage',
      rentPerMin: 0,
      canAttractSettler: false,
      shipyardReadyForSettlers: false,
      missingNeeds: ['Repair the Abandoned Shipyard to Stage 2+ so Settler Ferries can dock.'],
      housingRatio: 0,
      foodRatio: 100,
      powerRatio: 0,
      waterRatio: 0,
      healthRatio: 0,
      educationRatio: 0,
    },
    clipperOwned: false,
    townLevel: 1,
    townLevelTitle: 'Cove Hamlet',
    townScore: 0,
    townNextThreshold: 10,
    townProgressPct: 0,
    shipyardStage: 0,
    shipyardDiscovered: false,
    ownedShips: [],
    activeShip: null,
    sailMode: false,
    sailArea: 'main',
    hasSeaChart: false,
    revealedPoiCount: 0,
    salvagedPoiCount: 0,
    salvagedPois: [],
    totalPoiCount: 6,
    mainPoiCount: 1,
    mainPoiRevealedCount: 0,
    outerPoiCount: 5,
    outerPoiRevealedCount: 0,
    salvagedBlueprints: [],
    unseenInventoryCount: 0,
    blueprintHints: {
      sloop: 'Search wrecks in Main Waters',
      clipper: 'Search wrecks in the Outer Sea',
      eiffel: 'Outer Sea · Distant Ruin Island',
      taj: 'Outer Sea · Deep-Sea Relic Site',
    },
    nearestPoiName: null,
    nearestPoiDist: null,
    discoveredCount: 0,
    totalOuterCount: 3,
    islands: [
      { id: 'main', name: 'Main Isle', shortName: 'Main', theme: 'meadow', discovered: true },
      { id: 'sandy', name: 'Sandy Cove', shortName: 'Sandy', theme: 'sandy', discovered: false },
      { id: 'pine', name: 'Fertile Farm Island', shortName: 'Farm', theme: 'pine', discovered: false },
      { id: 'cliff', name: 'Abandoned Shipyard', shortName: 'Shipyard', theme: 'cliff', discovered: false },
    ],
    focusedIsland: 'main',
    showcasePreset: null,
    unlockedItems: [],
    freeCharges: {},
    placedCounts: {},
    resourceRates: {
      woodPerMin: 4,
      stonePerMin: 0,
      baseWoodPerMin: 4,
      baseStonePerMin: 0,
      islandBonusPct: 0,
      activeTreesTotal: 0,
      maxActiveTreesTotal: TREE_SOFT_CAP_PER_ISLAND,
      mineCount: 0,
      overgrownIslands: [],
      treesByIsland: {
        main: { islandId: 'main', totalTrees: 0, activeTrees: 0, overgrown: false },
        sandy: { islandId: 'sandy', totalTrees: 0, activeTrees: 0, overgrown: false },
        pine: { islandId: 'pine', totalTrees: 0, activeTrees: 0, overgrown: false },
        cliff: { islandId: 'cliff', totalTrees: 0, activeTrees: 0, overgrown: false },
      },
    },
    activeQuests: [],
    readyQuestCount: 0,
    mainObjectives: [
      { id: 'obj-bridge-shipyard', label: 'Bridge to the Abandoned Shipyard', detail: 'Build bridges across the water', done: false },
      { id: 'obj-repair-shipyard', label: 'Repair the Shipyard (Stage 1 → 2)', detail: 'Stage 0/2', done: false },
      { id: 'obj-build-skiff', label: 'Build your first Skiff', detail: 'Open the Shipyard Drydock', done: false },
      { id: 'obj-salvage-wreck', label: 'Sail out and salvage the wreck', detail: 'Enter Sail Mode & follow fog patches', done: false },
      { id: 'obj-wonder', label: 'Recover a Wonder Blueprint & build it', detail: 'Sail past the fog with the Clipper', done: false },
      { id: 'obj-metropolis', label: 'Build a thriving island metropolis', detail: 'Repair Shipyard, build Houses, Crops & Utilities', done: false },
    ],
  });

  const unlockedSet = useMemo(
    () => new Set<UnlockableId>(hud.unlockedItems),
    [hud.unlockedItems],
  );
  const ownedShipsSet = useMemo(
    () => new Set<ShipId>(hud.ownedShips),
    [hud.ownedShips],
  );
  const blueprintSet = useMemo(
    () => new Set<BlueprintId>(hud.salvagedBlueprints),
    [hud.salvagedBlueprints],
  );

  const handleToast = useCallback((event: SceneToastEvent) => {
    if (
      currentModeRef.current === 'creative' &&
      (event.kind === 'questReady' ||
        event.kind === 'levelUp' ||
        event.kind === 'discovered' ||
        event.kind === 'treasure' ||
        event.kind === 'unlocked' ||
        event.kind === 'insufficientCredits' ||
        event.kind === 'insufficientResources' ||
        event.kind === 'shipyardStage' ||
        event.kind === 'resourceCollected' ||
        event.kind === 'shipBuilt' ||
        event.kind === 'poiRevealed' ||
        event.kind === 'blueprintRequired' ||
        event.kind === 'seaChartFound' ||
        event.kind === 'settlerArrived' ||
        event.kind === 'fertileCropPlaced' ||
        event.kind === 'clipperRequired')
    ) {
      return;
    }
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (event.kind === 'insufficientResources' || event.kind === 'insufficientCredits') {
      const toFlash: Array<'credits' | 'wood' | 'stone'> =
        event.kind === 'insufficientCredits'
          ? ['credits']
          : event.missing && event.missing.length > 0
            ? event.missing
            : ['credits', 'wood', 'stone'];
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      setFlashingResources(toFlash);
      flashTimerRef.current = window.setTimeout(() => {
        setFlashingResources([]);
        flashTimerRef.current = null;
      }, 950);
    }
    const id = ++toastSeqRef.current;
    setToast({ ...event, id });
    const durationMs =
      event.kind === 'discovered' || event.kind === 'levelUp' || event.kind === 'shipyardStage'
        ? 3800
        : event.kind === 'questReady'
          ? 3200
          : event.kind === 'resourceCollected'
            ? 1700
            : 2500;
    toastTimerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new IslandSceneController(
      container,
      (nextHud) => {
        setHud(nextHud);
      },
      handleToast,
    );
    controller.setShipyardBadgeElement(shipyardBadgeRef.current);
    controller.setBlockedHintEl(blockedHintRef.current);
    controller.setShipyardClickHandler(() => {
      setPresetsOpen(false);
      setQuestsOpen(false);
      setInventoryOpen(false);
      setTownModalOpen(false);
      setStoreOpen(false);
      setInstructionsOpen(false);
      setSailPickerOpen(false);
      setSoundMenuOpen(false);
      setSavesOpen(false);
      setShipyardOpen(true);
    });
    controller.setSalvageHandler((ev) => {
      setSalvagePopup(ev);
    });
    controllerRef.current = controller;

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      controller.setShipyardBadgeElement(null);
      controller.setBlockedHintEl(null);
      controller.setShipyardClickHandler(null);
      controller.setSalvageHandler(null);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [handleToast]);

  useEffect(() => {
    controllerRef.current?.setShipyardBadgeElement(
      photoMode || hud.mode === 'creative' || modeSelectorOpen
        ? null
        : shipyardBadgeRef.current,
    );
    controllerRef.current?.setBlockedHintEl(
      photoMode || modeSelectorOpen ? null : blockedHintRef.current,
    );
  }, [photoMode, hud.mode, modeSelectorOpen]);

  const refreshSaveSlots = useCallback(() => {
    const c = controllerRef.current;
    if (!c) return;
    setSaveSlots(c.getSaveSlots(hud.mode));
  }, [hud.mode]);

  const openSavesModal = useCallback(() => {
    setPresetsOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setStoreOpen(false);
    setInstructionsOpen(false);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setSoundMenuOpen(false);
    setConfirmDeleteSlot(null);
    setSaveMessage(null);
    const c = controllerRef.current;
    if (c) setSaveSlots(c.getSaveSlots(hud.mode));
    setSavesOpen(true);
  }, [hud.mode]);

  const handleExportSave = useCallback(() => {
    const c = controllerRef.current;
    if (!c) return;
    const json = c.exportCurrentSave();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const modeTag = hud.mode === 'creative' ? 'creative' : 'lifesim';
    link.download = `terrace-isle-${modeTag}-slot${hud.saveSlot + 1}.json`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSaveMessage({ kind: 'ok', text: `Exported Slot ${hud.saveSlot + 1} as JSON.` });
  }, [hud.mode, hud.saveSlot]);

  const handleImportFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = controllerRef.current?.importSaveIntoSlot(
          importTargetSlotRef.current,
          text,
        );
        if (!res) return;
        if (res.ok) {
          setSaveMessage({
            kind: 'ok',
            text: `Imported save into Slot ${importTargetSlotRef.current + 1}.`,
          });
          refreshSaveSlots();
        } else {
          setSaveMessage({ kind: 'err', text: res.error });
        }
      };
      reader.readAsText(file);
    },
    [refreshSaveSlots],
  );

  const openStoreTo = useCallback((itemId: UnlockableId | null = null) => {
    setPresetsOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setInstructionsOpen(false);
    setPresetPreviewId(null);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setStoreOpen(true);
    setFocusedStoreItem(itemId);
    if (itemId) {
      window.setTimeout(() => {
        storeItemRefs.current[itemId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 60);
    }
  }, []);

  const selectTool = useCallback(
    (tool: ToolId) => {
      if (hud.mode !== 'creative' && isUnlockableTool(tool) && !unlockedSet.has(tool)) {
        openStoreTo(tool);
        return;
      }
      if (orbitMode) {
        setOrbitMode(false);
        controllerRef.current?.setOrbitMode(false);
      }
      if (activeTool === tool) {
        toolByModeRef.current[currentModeRef.current] = null;
        setActiveTool(null);
        controllerRef.current?.setTool(null);
        return;
      }
      toolByModeRef.current[currentModeRef.current] = tool;
      setActiveTool(tool);
      controllerRef.current?.setTool(tool);
    },
    [hud.mode, unlockedSet, openStoreTo, orbitMode, activeTool],
  );

  const selectBlockColor = useCallback((color: BlockColorId) => {
    controllerRef.current?.setBlockColor(color);
    if (
      activeTool === 'terracotta' ||
      activeTool === 'cream' ||
      activeTool === 'sage' ||
      activeTool === 'blue'
    ) {
      toolByModeRef.current[currentModeRef.current] = color;
      setActiveTool(color);
    }
  }, [activeTool]);

  const purchaseItem = useCallback((id: UnlockableId) => {
    const ok = controllerRef.current?.purchaseItem(id);
    if (ok) {
      setFocusedStoreItem(null);
      toolByModeRef.current[currentModeRef.current] = id;
      setActiveTool(id);
      controllerRef.current?.setTool(id);
    }
  }, []);

  const claimQuest = useCallback((id: string) => {
    controllerRef.current?.claimQuest(id);
  }, []);

  const repairShipyardStage = useCallback(() => {
    const ok = controllerRef.current?.repairShipyard();
    if (ok && hud.shipyardStage === 1) {
      // Automatically switch to Drydock when reaching Stage 2!
      setShipyardTab('drydock');
    }
  }, [hud.shipyardStage]);

  const buildShip = useCallback((id: ShipId) => {
    controllerRef.current?.buildShip(id);
  }, []);

  const selectShip = useCallback((id: ShipId) => {
    controllerRef.current?.selectShip(id);
  }, []);

  const launchSailMode = useCallback((area: SailArea) => {
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setInventoryOpen(false);
    setStoreOpen(false);
    setQuestsOpen(false);
    setTownModalOpen(false);
    setPresetsOpen(false);
    controllerRef.current?.enterSailMode(area);
  }, []);

  const exitSailMode = useCallback(() => {
    controllerRef.current?.exitSailMode();
  }, []);

  const returnShipToDock = useCallback(() => {
    setSalvagePopup(null);
    controllerRef.current?.returnToDock();
  }, []);

  const focusIsland = useCallback((id: IslandId) => {
    controllerRef.current?.focusIsland(id);
  }, []);

  const rotatePreview = useCallback(() => {
    controllerRef.current?.rotatePlacement();
  }, []);

  const cycleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => {
      const next =
        TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length];
      controllerRef.current?.setTimeOfDay(next);
      return next;
    });
  }, []);

  const toggleBreeze = useCallback(() => {
    setBreezeOn((prev) => {
      const next = !prev;
      if (next && muted) {
        setMuted(false);
        controllerRef.current?.setMuted(false);
      }
      controllerRef.current?.setAmbientEnabled(next);
      return next;
    });
  }, [muted]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      controllerRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const enterPhotoMode = useCallback(() => {
    setPresetsOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setStoreOpen(false);
    setInstructionsOpen(false);
    setPresetPreviewId(null);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setPhotoMode(true);
    controllerRef.current?.setPhotoMode(true);
  }, []);

  const exitPhotoMode = useCallback(() => {
    setPhotoMode(false);
    controllerRef.current?.setPhotoMode(false);
  }, []);

  const capturePhoto = useCallback(() => {
    controllerRef.current?.capturePhotoPng();
  }, []);

  const previewPresetModel = useCallback((preset: PresetId) => {
    setStoreOpen(false);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setInstructionsOpen(false);
    setPresetsOpen(false);
    setPresetPreviewId(preset);
  }, []);

  const exitShowcase = useCallback(() => {
    setPresetPreviewId(null);
    controllerRef.current?.exitPresetShowcase();
  }, []);

  const confirmNewGame = useCallback(() => {
    setNewGameConfirmOpen(false);
    setPresetsOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setStoreOpen(false);
    setInstructionsOpen(false);
    setPresetPreviewId(null);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setSalvagePopup(null);
    controllerRef.current?.startNewGame();
  }, []);

  const handleSelectMode = useCallback((target: GameMode) => {
    setPresetsOpen(false);
    setQuestsOpen(false);
    setInventoryOpen(false);
    setTownModalOpen(false);
    setStoreOpen(false);
    setSoundMenuOpen(false);
    setSavesOpen(false);
    setInstructionsOpen(false);
    setPresetPreviewId(null);
    setShipyardOpen(false);
    setSailPickerOpen(false);
    setSalvagePopup(null);
    setNewGameConfirmOpen(false);
    setFocusedStoreItem(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
    setFlashingResources([]);

    currentModeRef.current = target;
    const restoredTool = toolByModeRef.current[target];
    setActiveTool(restoredTool);
    setDockExpanded(true);
    setOrbitMode(false);
    controllerRef.current?.setOrbitMode(false);
    controllerRef.current?.switchMode(target);
    controllerRef.current?.setTool(restoredTool);
    setHasEnteredMode(true);
    setModeSelectorOpen(false);
  }, []);

  // Pause background keyboard camera/shortcuts while any centered modal is open
  const anyModalOpen =
    modeSelectorOpen ||
    questsOpen ||
    inventoryOpen ||
    townModalOpen ||
    storeOpen ||
    instructionsOpen ||
    presetPreviewId !== null ||
    shipyardOpen ||
    savesOpen ||
    newGameConfirmOpen;

  useEffect(() => {
    controllerRef.current?.setInputPaused(anyModalOpen);
  }, [anyModalOpen]);

  // Close preset dropdown when clicking outside
  useEffect(() => {
    if (!presetsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        presetMenuRef.current &&
        !presetMenuRef.current.contains(e.target as Node)
      ) {
        setPresetsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [presetsOpen]);

  // Quick number keys 1-7 for tools & Escape to exit Photo Mode / overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modeSelectorOpen) {
          if (hasEnteredMode) {
            setModeSelectorOpen(false);
          }
          return;
        }
        if (orbitMode) {
          setOrbitMode(false);
          controllerRef.current?.setOrbitMode(false);
          return;
        }
        if (photoMode) {
          exitPhotoMode();
          return;
        }
        if (newGameConfirmOpen) {
          setNewGameConfirmOpen(false);
          return;
        }
        if (presetPreviewId !== null) {
          setPresetPreviewId(null);
          return;
        }
        if (hud.showcasePreset) {
          exitShowcase();
          return;
        }
        if (salvagePopup) {
          setSalvagePopup(null);
          return;
        }
        if (hud.sailMode) {
          exitSailMode();
          return;
        }
        if (savesOpen) {
          setSavesOpen(false);
          return;
        }
        if (soundMenuOpen) {
          setSoundMenuOpen(false);
          return;
        }
        if (instructionsOpen) {
          setInstructionsOpen(false);
          return;
        }
        if (shipyardOpen) {
          setShipyardOpen(false);
          setSailPickerOpen(false);
          return;
        }
        if (storeOpen) {
          setStoreOpen(false);
          setFocusedStoreItem(null);
          return;
        }
        if (inventoryOpen) {
          setInventoryOpen(false);
          return;
        }
        if (townModalOpen) {
          setTownModalOpen(false);
          return;
        }
        if (questsOpen) {
          setQuestsOpen(false);
          return;
        }
        if (presetsOpen) {
          setPresetsOpen(false);
          return;
        }
      }
      if (
        photoMode ||
        anyModalOpen ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const index = Number(e.key) - 1;
      if (e.key >= '1' && e.key <= '7') {
        if (dockCategory === 'blocks') {
          if (index < TOOL_OPTIONS.length) {
            selectTool(TOOL_OPTIONS[index].id);
          }
        } else if (dockCategory === 'civic') {
          if (index < CIVIC_OPTIONS.length) {
            selectTool(CIVIC_OPTIONS[index].id);
          }
        } else if (index < WONDER_OPTIONS.length) {
          selectTool(WONDER_OPTIONS[index].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectTool,
    dockCategory,
    modeSelectorOpen,
    hasEnteredMode,
    orbitMode,
    photoMode,
    anyModalOpen,
    newGameConfirmOpen,
    presetPreviewId,
    hud.showcasePreset,
    presetsOpen,
    questsOpen,
    inventoryOpen,
    storeOpen,
    savesOpen,
    soundMenuOpen,
    instructionsOpen,
    shipyardOpen,
    salvagePopup,
    hud.sailMode,
    exitPhotoMode,
    exitShowcase,
    exitSailMode,
  ]);

  const isCreative = hud.mode === 'creative';
  const effectiveTimeOfDay = isCreative ? timeOfDay : hud.timeOfDay;
  const isNight = effectiveTimeOfDay === 'night';
  const cardSurface = isNight
    ? 'border-[#5a6b8c]/45 bg-[#242e42]/92 text-[#ece7df] shadow-[0_10px_28px_-12px_rgba(10,14,24,0.55)]'
    : 'border-[#b6a492]/40 bg-[#fbf6ee]/92 text-[#453a30] shadow-[0_8px_24px_-12px_rgba(96,78,60,0.22)]';
  const dividerClass = isNight ? 'bg-[#5a6b8c]/45' : 'bg-[#cbbba7]/60';
  const iconBtnHover = isNight ? 'hover:bg-[#35425c]' : 'hover:bg-[#efe4cf]';
  const iconBtnText = isNight ? 'text-[#e5ded4]' : 'text-[#4c4036]';

  return (
    <main className="relative h-screen w-screen overflow-hidden select-none">
      {/* Isolated full-bleed WebGL canvas container */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Isometric low-poly island builder canvas"
      />

      {photoMode ? (
        /* Ultra-minimal Photo Mode controls for framing & PNG download */
        <div
          className={`fixed bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border px-2 py-1.5 transition-colors duration-300 ${cardSurface}`}
          role="toolbar"
          aria-label="Photo mode controls"
        >
          <span
            className={`px-2 text-[11px] font-medium ${
              isNight ? 'text-[#b8c3d6]' : 'text-[#7c6e5f]'
            }`}
          >
            Drag / Q E frame · Scroll zoom
          </span>
          <span className={`h-4 w-px ${dividerClass}`} aria-hidden="true" />
          <button
            type="button"
            onClick={capturePhoto}
            className={`flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium transition-colors ${
              isNight
                ? 'bg-[#d47f62] text-[#fff8f0] hover:bg-[#dc8d71]'
                : 'bg-[#453a30] text-[#fbf6ee] hover:bg-[#5b4d40]'
            }`}
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Save PNG</span>
          </button>
          <button
            type="button"
            onClick={exitPhotoMode}
            title="Exit Photo Mode (Esc)"
            aria-label="Exit Photo Mode"
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      ) : (
        <>
          {/* Top-Left Quests, Inventory, Store (Life Sim) & Island Focus switcher bar */}
          <header className="pointer-events-none fixed top-5 left-5 z-10 flex max-w-[calc(100vw-2.5rem)] flex-col items-start gap-2">
            {/* Compact Credits, Wood, Stone, Town Level & Discovered badge (Life Sim top-right) */}
            {!isCreative && (() => {
              const rates = hud.resourceRates;
              const flashCredits = flashingResources.includes('credits');
              const flashWood = flashingResources.includes('wood');
              const flashStone = flashingResources.includes('stone');
              const activeIslId: IslandId = hud.focusedIsland ?? 'main';
              const activeIslTrees = rates.treesByIsland[activeIslId];
              const overgrownNames = rates.overgrownIslands
                .map((id) => hud.islands.find((i) => i.id === id)?.shortName ?? id)
                .join(', ');
              const woodTitle = [
                `Wood: +${formatRate(rates.woodPerMin)}/m`,
                `Base: +${rates.baseWoodPerMin}/m`,
                `Trees: ${activeIslTrees.totalTrees}/${TREE_SOFT_CAP_PER_ISLAND} on ${hud.islands.find((i) => i.id === activeIslId)?.shortName ?? 'Isle'} (${rates.activeTreesTotal}/${rates.maxActiveTreesTotal} active overall)`,
                rates.islandBonusPct > 0
                  ? `Outer island bonus: +${rates.islandBonusPct}%`
                  : null,
                rates.overgrownIslands.length > 0
                  ? `Overgrown (${overgrownNames}): -20% Wood yield until trimmed to ${TREE_SOFT_CAP_PER_ISLAND}`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ');
              const stoneTitle = [
                `Stone: +${formatRate(rates.stonePerMin)}/m`,
                rates.mineCount > 0
                  ? `Mines: ${rates.mineCount} (+6/m each)`
                  : 'No Mines — build a Mine in Civic to collect Stone',
                rates.islandBonusPct > 0
                  ? `Outer island bonus: +${rates.islandBonusPct}%`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ');
              const flashPillClass = isNight
                ? 'bg-[#6b2f35]/90 text-[#ffd4cf] ring-1 ring-[#f28479]'
                : 'bg-[#fae0dc] text-[#9b2c20] ring-1 ring-[#d9534f]';
              return (
            <div
              className={`pointer-events-auto fixed top-5 right-5 z-10 flex w-fit flex-wrap items-center justify-end gap-2 rounded-2xl border px-3 py-1.5 transition-colors duration-500 ${cardSurface}`}
              aria-label={`Credits: ${hud.credits}, Wood: ${hud.wood}, Stone: ${hud.stone}, Town Level ${hud.townLevel}, Islands discovered: ${hud.discoveredCount} of ${hud.totalOuterCount}`}
            >
              <div
                className={`flex items-center gap-1 rounded-lg px-1 py-0.5 transition-all duration-200 ${
                  flashCredits ? `${flashPillClass} scale-105` : ''
                }`}
                title="Credits"
              >
                <Coins
                  className={`h-3.5 w-3.5 ${
                    flashCredits
                      ? isNight
                        ? 'text-[#ffb4ab]'
                        : 'text-[#b42318]'
                      : isNight
                        ? 'text-[#ffd27d]'
                        : 'text-[#c48d2c]'
                  }`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="font-mono text-[12.5px] leading-none font-semibold tabular-nums">
                  {formatCredits(hud.credits)}
                </span>
              </div>
              <span className={`h-3.5 w-px ${dividerClass}`} aria-hidden="true" />
              <div
                className={`flex items-center gap-1 rounded-lg px-1 py-0.5 transition-all duration-200 ${
                  flashWood ? `${flashPillClass} scale-105` : ''
                }`}
                title={woodTitle}
              >
                <Trees
                  className={`h-3.5 w-3.5 ${
                    flashWood
                      ? isNight
                        ? 'text-[#ffb4ab]'
                        : 'text-[#b42318]'
                      : isNight
                        ? 'text-[#b7d69c]'
                        : 'text-[#5b854b]'
                  }`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="font-mono text-[12px] leading-none font-semibold tabular-nums">
                  {formatCredits(hud.wood)}
                </span>
                <span
                  className={`font-mono text-[9.5px] leading-none font-medium tabular-nums ${
                    rates.overgrownIslands.length > 0
                      ? isNight
                        ? 'text-[#f8c471]'
                        : 'text-[#b45309]'
                      : isNight
                        ? 'text-[#9ab88a]'
                        : 'text-[#5a7950]'
                  }`}
                >
                  +{formatRate(rates.woodPerMin)}/m
                </span>
              </div>
              <div
                className={`flex items-center gap-1 rounded-lg px-1 py-0.5 transition-all duration-200 ${
                  flashStone ? `${flashPillClass} scale-105` : ''
                }`}
                title={stoneTitle}
              >
                <Hexagon
                  className={`h-3.5 w-3.5 ${
                    flashStone
                      ? isNight
                        ? 'text-[#ffb4ab]'
                        : 'text-[#b42318]'
                      : isNight
                        ? 'text-[#cbd5e1]'
                        : 'text-[#6c757d]'
                  }`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="font-mono text-[12px] leading-none font-semibold tabular-nums">
                  {formatCredits(hud.stone)}
                </span>
                <span
                  className={`font-mono text-[9.5px] leading-none font-medium tabular-nums ${
                    isNight ? 'text-[#9fb0c4]' : 'text-[#6d747d]'
                  }`}
                >
                  +{formatRate(rates.stonePerMin)}/m
                </span>
              </div>
              {rates.overgrownIslands.length > 0 && (
                <div
                  className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[9.5px] leading-none font-semibold ${
                    isNight
                      ? 'bg-[#4b3822] text-[#ffd48a]'
                      : 'bg-[#fef1d6] text-[#9a540e]'
                  }`}
                  title={`Overgrown — Wildlife Crowding on ${overgrownNames}. Keep at most ${TREE_SOFT_CAP_PER_ISLAND} trees per island to avoid the -20% Wood yield penalty.`}
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  <span>Overgrown</span>
                </div>
              )}
              <span className={`h-3.5 w-px ${dividerClass}`} aria-hidden="true" />
              <div
                className="flex items-center gap-1.5"
                title={
                  hud.townNextThreshold !== null
                    ? `Town Level ${hud.townLevel}: ${hud.townLevelTitle} (${hud.townScore}/${hud.townNextThreshold})`
                    : `Town Level ${hud.townLevel}: ${hud.townLevelTitle} (Max)`
                }
              >
                <Award
                  className={`h-3.5 w-3.5 ${isNight ? 'text-[#f2a88d]' : 'text-[#c26a4a]'}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11.5px] leading-none font-semibold tabular-nums">
                  Lv {hud.townLevel}
                </span>
                <div
                  className={`h-1.5 w-9 overflow-hidden rounded-full ${
                    isNight ? 'bg-[#354159]' : 'bg-[#e3d7c3]'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      hud.townProgressPct >= 100
                        ? 'w-full'
                        : hud.townProgressPct >= 80
                          ? 'w-4/5'
                          : hud.townProgressPct >= 66
                            ? 'w-2/3'
                            : hud.townProgressPct >= 50
                              ? 'w-1/2'
                              : hud.townProgressPct >= 33
                                ? 'w-1/3'
                                : hud.townProgressPct >= 20
                                  ? 'w-1/5'
                                  : 'w-0'
                    } ${isNight ? 'bg-[#e0987d]' : 'bg-[#cf7458]'}`}
                  />
                </div>
              </div>
              <span className={`h-3.5 w-px ${dividerClass}`} aria-hidden="true" />
              <button
                type="button"
                onClick={() => {
                  setPresetsOpen(false);
                  setStoreOpen(false);
                  setQuestsOpen(false);
                  setInventoryOpen(false);
                  setInstructionsOpen(false);
                  setPresetPreviewId(null);
                  setShipyardOpen(false);
                  setSailPickerOpen(false);
                  setTownModalOpen((prev) => !prev);
                }}
                aria-expanded={townModalOpen}
                title={`Town Needs & Summary — ${hud.population} / ${hud.townSim.housingCap} residents · ${hud.townSim.happiness}% Happy · +${hud.townSim.rentPerMin.toFixed(1)} Cr/m`}
                className={`flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 font-mono text-[11.5px] leading-none font-semibold tabular-nums transition-colors ${iconBtnHover}`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    hud.townSim.status === 'thriving'
                      ? 'bg-[#4f9f6f]'
                      : hud.townSim.status === 'balanced'
                        ? 'bg-[#d99a38]'
                        : 'bg-[#c95e4c]'
                  }`}
                  aria-hidden="true"
                />
                <Users
                  className={`h-3.5 w-3.5 ${isNight ? 'text-[#9fd4e8]' : 'text-[#437388]'}`}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>
                  {hud.population}/{hud.townSim.housingCap}
                </span>
              </button>
              <span className={`h-3.5 w-px ${dividerClass}`} aria-hidden="true" />
              <div
                className={`flex items-center gap-1 font-mono text-[11.5px] leading-none font-medium tabular-nums ${
                  isNight ? 'text-[#b8d4d2]' : 'text-[#4d7577]'
                }`}
                title="Outer islands discovered"
              >
                <Compass className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>
                  {hud.discoveredCount}/{hud.totalOuterCount}
                </span>
              </div>
            </div>
              );
            })()}

            {/* Quests, Inventory, Store (Life Sim only) + Island Focus switcher bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {!isCreative && (
                <>
                  {/* Quests modal trigger button */}
                  <div ref={questsRef} className="pointer-events-auto relative">
                    <button
                      type="button"
                      onClick={() => {
                        setPresetsOpen(false);
                        setStoreOpen(false);
                        setInventoryOpen(false);
                        setTownModalOpen(false);
                        setInstructionsOpen(false);
                        setPresetPreviewId(null);
                        setShipyardOpen(false);
                        setSailPickerOpen(false);
                        setQuestsOpen((prev) => !prev);
                      }}
                      aria-expanded={questsOpen}
                      aria-label="Toggle quests panel"
                      className={`flex h-8 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-medium transition-colors duration-300 ${cardSurface} ${
                        questsOpen
                          ? isNight
                            ? 'border-[#ffd27d]/60'
                            : 'border-[#c9953b]/55'
                          : ''
                      } ${iconBtnHover}`}
                    >
                      <ScrollText
                        className={`h-3.5 w-3.5 ${isNight ? 'text-[#ffd27d]' : 'text-[#9d6f2a]'}`}
                        strokeWidth={2}
                      />
                      <span>Quests</span>
                      {hud.readyQuestCount > 0 ? (
                        <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#cf7458] px-1 text-[10px] leading-none font-semibold text-[#fff9f2] tabular-nums">
                          {hud.readyQuestCount}
                        </span>
                      ) : (
                        <ChevronDown
                          className={`h-3 w-3 opacity-65 transition-transform ${
                            questsOpen ? 'rotate-180' : ''
                          }`}
                          strokeWidth={2}
                        />
                      )}
                    </button>
                  </div>

                  {/* Compact Inventory button */}
                  <button
                    type="button"
                    onClick={() => {
                      setPresetsOpen(false);
                      setStoreOpen(false);
                      setQuestsOpen(false);
                      setTownModalOpen(false);
                      setInstructionsOpen(false);
                      setPresetPreviewId(null);
                      setShipyardOpen(false);
                      setSailPickerOpen(false);
                      setInventoryOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          controllerRef.current?.markInventorySeen();
                        }
                        return next;
                      });
                    }}
                    aria-expanded={inventoryOpen}
                    aria-label="Open inventory"
                    className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-medium transition-colors duration-300 ${cardSurface} ${
                      inventoryOpen
                        ? isNight
                          ? 'border-[#8fd0e6]/60'
                          : 'border-[#5a94a8]/55'
                        : ''
                    } ${iconBtnHover}`}
                  >
                    <Backpack
                      className={`h-3.5 w-3.5 ${isNight ? 'text-[#9fd4e8]' : 'text-[#437388]'}`}
                      strokeWidth={2}
                    />
                    <span>Inventory</span>
                    {hud.unseenInventoryCount > 0 && (
                      <span
                        className={`ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#cf7458] px-1 text-[10px] leading-none font-semibold text-[#fff9f2] tabular-nums`}
                      >
                        {hud.unseenInventoryCount}
                      </span>
                    )}
                  </button>

                  {/* Compact Store button */}
                  <button
                    type="button"
                    onClick={() => openStoreTo(null)}
                    aria-expanded={storeOpen}
                    aria-label="Open Build Store"
                    className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-medium transition-colors duration-300 ${cardSurface} ${
                      storeOpen
                        ? isNight
                          ? 'border-[#ffd27d]/60'
                          : 'border-[#c9953b]/55'
                        : ''
                    } ${iconBtnHover}`}
                  >
                    <Store
                      className={`h-3.5 w-3.5 ${isNight ? 'text-[#ffd27d]' : 'text-[#9d6f2a]'}`}
                      strokeWidth={2}
                    />
                    <span>Store</span>
                  </button>

                  {/* Dynamic Weather readout (Life Sim is read-only; weather evolves naturally) */}
                  <div
                    role="status"
                    title={`${hud.weatherLabel} — ${hud.weatherShortNote}`}
                    aria-label={`Weather: ${hud.weatherLabel}. ${hud.weatherShortNote}`}
                    className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11.5px] font-medium transition-colors duration-300 ${cardSurface}`}
                  >
                    {hud.weather === 'clear' && (
                      <Sun className={`h-3.5 w-3.5 ${isNight ? 'text-[#ffd27d]' : 'text-[#c9882f]'}`} strokeWidth={2} />
                    )}
                    {hud.weather === 'cloudy' && (
                      <Cloud className={`h-3.5 w-3.5 ${isNight ? 'text-[#b7c4d6]' : 'text-[#6c7d8c]'}`} strokeWidth={2} />
                    )}
                    {hud.weather === 'fog' && (
                      <CloudFog className={`h-3.5 w-3.5 ${isNight ? 'text-[#b2c7cc]' : 'text-[#647b82]'}`} strokeWidth={2} />
                    )}
                    {hud.weather === 'rain' && (
                      <CloudRain className={`h-3.5 w-3.5 ${isNight ? 'text-[#89c4e6]' : 'text-[#3f7da3]'}`} strokeWidth={2} />
                    )}
                    {hud.weather === 'storm' && (
                      <CloudLightning className={`h-3.5 w-3.5 ${isNight ? 'text-[#f0c56e]' : 'text-[#7c5c9c]'}`} strokeWidth={2} />
                    )}
                    <span className="hidden sm:inline">{hud.weatherLabel}</span>
                    {hud.weatherCropMultiplier > 1.15 && (
                      <span
                        className={`rounded-md px-1 py-0.5 text-[9.5px] font-semibold tabular-nums ${
                          isNight
                            ? 'bg-[#2a4a3a] text-[#9de3b7]'
                            : 'bg-[#e3f2e7] text-[#326f48]'
                        }`}
                      >
                        +{Math.round((hud.weatherCropMultiplier - 1) * 100)}%
                      </span>
                    )}
                  </div>
                </>
              )}

              {/* Compact Island Focus Switcher & Weather Toggle (Creative Build only) */}
              {isCreative && (
              <>
              <div
                className={`pointer-events-auto flex h-8 items-center gap-0.5 rounded-xl border p-0.5 transition-colors duration-300 ${cardSurface}`}
                role="group"
                aria-label="Focus camera on island"
              >
                {hud.islands.map((isl) => {
                  const isFocused = hud.focusedIsland === isl.id;
                  return (
                    <button
                      key={isl.id}
                      type="button"
                      onClick={() => focusIsland(isl.id)}
                      aria-pressed={isFocused}
                      title={
                        isl.id === 'main'
                          ? 'Focus Main Isle (H)'
                          : isl.discovered
                            ? `Focus ${isl.name}`
                            : `Peek at ${isl.name} (undiscovered)`
                      }
                      className={`flex h-6.5 items-center gap-1 rounded-[9px] px-2 text-[11px] leading-none font-medium whitespace-nowrap transition-colors ${
                        isFocused
                          ? isNight
                            ? 'bg-[#36445f] text-[#ffd285]'
                            : 'bg-[#efe4cf] text-[#453a30]'
                          : isl.discovered
                            ? iconBtnText + ' ' + iconBtnHover
                            : isNight
                              ? 'text-[#9aa7bd] opacity-80 hover:bg-[#313e56] hover:opacity-100'
                              : 'text-[#7c6e5f] opacity-80 hover:bg-[#f2eadb] hover:opacity-100'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isl.discovered
                            ? ISLAND_THEME_DOT[isl.theme]
                            : isNight
                              ? 'bg-[#6b7891]'
                              : 'bg-[#b5a998]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{isl.shortName}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => controllerRef.current?.cycleWeather()}
                title={`${hud.weatherLabel} — click to cycle weather`}
                aria-label={`Weather: ${hud.weatherLabel}. Click to cycle weather`}
                className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11.5px] font-medium transition-colors duration-300 ${cardSurface} ${iconBtnHover}`}
              >
                {hud.weather === 'clear' && (
                  <Sun className={`h-3.5 w-3.5 ${isNight ? 'text-[#ffd27d]' : 'text-[#c9882f]'}`} strokeWidth={2} />
                )}
                {hud.weather === 'cloudy' && (
                  <Cloud className={`h-3.5 w-3.5 ${isNight ? 'text-[#b7c4d6]' : 'text-[#6c7d8c]'}`} strokeWidth={2} />
                )}
                {hud.weather === 'fog' && (
                  <CloudFog className={`h-3.5 w-3.5 ${isNight ? 'text-[#b2c7cc]' : 'text-[#647b82]'}`} strokeWidth={2} />
                )}
                {hud.weather === 'rain' && (
                  <CloudRain className={`h-3.5 w-3.5 ${isNight ? 'text-[#89c4e6]' : 'text-[#3f7da3]'}`} strokeWidth={2} />
                )}
                {hud.weather === 'storm' && (
                  <CloudLightning className={`h-3.5 w-3.5 ${isNight ? 'text-[#f0c56e]' : 'text-[#7c5c9c]'}`} strokeWidth={2} />
                )}
                <span className="hidden sm:inline">{hud.weatherLabel}</span>
              </button>
              </>
              )}
            </div>
          </header>

          {/* Celebratory Discovery / Treasure / Quest / Unlock Toast */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className={`pointer-events-none fixed top-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-2xl border px-4 py-2.5 transition-colors duration-300 ${
                toast.kind === 'discovered'
                  ? isNight
                    ? 'border-[#ffd27d]/55 bg-[#283349]/95 text-[#fff7e6] shadow-[0_14px_34px_-12px_rgba(10,14,24,0.65)]'
                    : 'border-[#c9953b]/45 bg-[#fff9ee]/95 text-[#453a30] shadow-[0_12px_30px_-12px_rgba(130,94,36,0.28)]'
                  : isNight
                    ? 'border-[#ffd27d]/50 bg-[#2d3442]/95 text-[#fff6e0] shadow-[0_12px_28px_-12px_rgba(10,14,24,0.6)]'
                    : 'border-[#c9953b]/40 bg-[#fffaf0]/95 text-[#453a30] shadow-[0_10px_26px_-12px_rgba(130,94,36,0.25)]'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  isNight ? 'bg-[#463f33] text-[#ffd27d]' : 'bg-[#f6e7c5] text-[#b47c1f]'
                }`}
                aria-hidden="true"
              >
                {toast.kind === 'discovered' ? (
                  <Compass className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'questReady' ? (
                  <ScrollText className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'unlocked' ? (
                  <Store className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'levelUp' ? (
                  <Award className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'shipyardStage' ? (
                  <Anchor className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'resourceCollected' ? (
                  toast.resource === 'wood' ? (
                    <Trees className="h-4 w-4" strokeWidth={2.2} />
                  ) : (
                    <Hexagon className="h-4 w-4" strokeWidth={2.2} />
                  )
                ) : toast.kind === 'shipBuilt' ? (
                  <Ship className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'poiRevealed' ? (
                  <MapPin className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'seaChartFound' ? (
                  <MapIcon className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'settlerArrived' ? (
                  <Users className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'fertileCropPlaced' ? (
                  <Sprout className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'clipperRequired' ? (
                  <Ship className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'foundationRequired' ? (
                  <AlertTriangle className="h-4 w-4" strokeWidth={2.2} />
                ) : toast.kind === 'blueprintRequired' ? (
                  <Lock className="h-4 w-4" strokeWidth={2.2} />
                ) : (
                  <Coins className="h-4 w-4" strokeWidth={2.2} />
                )}
              </span>
              <div className="flex flex-col">
                <span className="font-display text-[14.5px] leading-tight font-medium">
                  {toast.kind === 'discovered'
                    ? 'Island Discovered!'
                    : toast.kind === 'questReady'
                      ? 'Quest Ready to Claim!'
                      : toast.kind === 'unlocked'
                        ? `${toast.itemName} Unlocked!`
                        : toast.kind === 'insufficientCredits'
                          ? 'Not Enough Credits'
                          : toast.kind === 'insufficientResources'
                            ? 'More Resources Needed'
                            : toast.kind === 'levelUp'
                              ? `Level ${toast.level} — ${toast.title}!`
                              : toast.kind === 'shipyardStage'
                                ? `Shipyard Stage ${toast.stage} Complete!`
                                : toast.kind === 'resourceCollected'
                                  ? `+${toast.amount} ${toast.resource === 'wood' ? 'Wood' : 'Stone'}`
                                  : toast.kind === 'shipBuilt'
                                    ? `${toast.shipName} Built!`
                                    : toast.kind === 'poiRevealed'
                                      ? `Charted ${toast.poiName}!`
                                      : toast.kind === 'seaChartFound'
                                        ? 'Sea Chart Found — Outer Sea Unlocked!'
                                        : toast.kind === 'settlerArrived'
                                          ? `Settler Ferry Arrived (+${toast.count})`
                                          : toast.kind === 'fertileCropPlaced'
                                            ? '2.5× Fertile Soil Bonus!'
                                            : toast.kind === 'clipperRequired'
                                              ? 'Heavy Bridge Locked'
                                              : toast.kind === 'foundationRequired'
                                                ? 'Foundation Block Required'
                                                : toast.kind === 'blueprintRequired'
                                                  ? 'Blueprint Required'
                                                  : 'Treasure Found!'}
                </span>
                <span
                  className={`text-[11.5px] leading-snug ${
                    isNight ? 'text-[#d5cbb8]' : 'text-[#75624e]'
                  }`}
                >
                  {toast.kind === 'discovered'
                    ? `${toast.islandName} unlocked · +${toast.bonus} Credits`
                    : toast.kind === 'questReady'
                      ? `${toast.title} · +${toast.reward} Credits`
                      : toast.kind === 'unlocked'
                        ? toast.itemName === 'Bridges'
                          ? 'Available now in your bottom dock'
                          : '1st build FREE — now in your bottom dock'
                        : toast.kind === 'insufficientCredits'
                          ? `Need ${formatCredits(toast.cost)} Credits to place ${toast.itemName}`
                          : toast.kind === 'insufficientResources'
                            ? toast.cost
                              ? `Need ${formatCostInline(toast.cost)} to place ${toast.itemName}`
                              : `Gather more Credits, Wood, or Stone for ${toast.itemName}`
                            : toast.kind === 'levelUp'
                              ? `+${toast.credits} Credits · +${toast.wood} Wood · +${toast.stone} Stone`
                              : toast.kind === 'shipyardStage'
                                ? toast.stage === 3
                                  ? 'Lighthouse beam active — ocean fog cleared!'
                                  : toast.title
                                : toast.kind === 'resourceCollected'
                                  ? 'Added to your archipelago stockpile'
                                  : toast.kind === 'shipBuilt'
                                    ? 'Docked at the Shipyard — open it to Set Sail'
                                    : toast.kind === 'poiRevealed'
                                      ? 'Sail closer to salvage its treasure'
                                      : toast.kind === 'seaChartFound'
                                        ? 'Added to your Inventory — pick Outer Sea at the Shipyard Dock'
                                        : toast.kind === 'settlerArrived'
                                          ? `Population is now ${toast.population} — earning passive rent`
                                          : toast.kind === 'fertileCropPlaced'
                                            ? 'Crops on Fertile Farm Island grow 2.5× faster'
                                            : toast.kind === 'clipperRequired'
                                              ? 'Start from Main Island or extend an existing bridge, or build the Expedition Clipper to start from an outer island'
                                              : toast.kind === 'foundationRequired'
                                                ? `Place a Building Block first before building ${toast.itemName}`
                                                : toast.kind === 'blueprintRequired'
                                                  ? `Find the ${toast.itemName} blueprint at sea`
                                                  : `+${toast.reward} Credits`}
                </span>
              </div>
            </div>
          )}

          {/* Floating on-canvas blocked placement reason pill (positioned imperatively in WebGL loop) */}
          <div
            ref={blockedHintRef}
            aria-hidden="true"
            className="pointer-events-none fixed top-0 left-0 z-[6] rounded-lg border border-[#c84b38]/65 bg-[#fff2ee]/95 px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap text-[#963626] opacity-0 shadow-[0_6px_16px_-6px_rgba(92,32,24,0.35)] transition-opacity duration-150"
          />

          {/* Diegetic floating Shipyard badge (Life Sim only; positioned imperatively in WebGL loop) */}
          {!isCreative && (
          <button
            ref={shipyardBadgeRef}
            type="button"
            onClick={() => {
              setPresetsOpen(false);
              setQuestsOpen(false);
              setInventoryOpen(false);
              setTownModalOpen(false);
              setStoreOpen(false);
              setInstructionsOpen(false);
              setSailPickerOpen(false);
              setShipyardTab(hud.shipyardStage >= 2 ? 'drydock' : 'repairs');
              setShipyardOpen(true);
            }}
            aria-label={
              hud.shipyardDiscovered
                ? 'Open Shipyard Drydock & Repairs'
                : 'Abandoned Shipyard — bridge over to repair'
            }
            className={`fixed top-0 left-0 z-[5] flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap opacity-0 pointer-events-none transition-colors duration-300 ${
              hud.shipyardDiscovered
                ? isNight
                  ? 'border-[#ffd27d]/60 bg-[#2a354b]/94 text-[#ffe29e] shadow-[0_6px_16px_-6px_rgba(8,12,22,0.65)] hover:bg-[#34425c]'
                  : 'border-[#c98b44]/55 bg-[#fff7e7]/94 text-[#7c4d1f] shadow-[0_6px_16px_-6px_rgba(96,70,40,0.3)] hover:bg-[#feefd2]'
                : isNight
                  ? 'border-[#7c8ca8]/45 bg-[#232d40]/88 text-[#c2ccde]'
                  : 'border-[#a79c90]/50 bg-[#f5efe4]/90 text-[#6e6459]'
            }`}
          >
            {hud.shipyardDiscovered ? (
              hud.shipyardStage >= 2 ? (
                <>
                  <Ship className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                  <span>
                    {hud.shipyardStage >= 3 ? 'Drydock · Sail' : `Drydock · Stage ${hud.shipyardStage}/3`}
                  </span>
                </>
              ) : (
                <>
                  <Hammer className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                  <span>Shipyard · Stage {hud.shipyardStage}/3</span>
                </>
              )
            ) : (
              <>
                <Anchor className="h-3 w-3 shrink-0 opacity-75" strokeWidth={2} />
                <span>Abandoned Shipyard</span>
              </>
            )}
          </button>
          )}

          {/* Actions toolbar: horizontal top-right in Creative Build; vertical right-edge middle in Life Sim */}
          <div
            className={`fixed z-10 flex items-center gap-1 rounded-2xl border p-1.5 transition-colors duration-500 ${
              isCreative
                ? 'top-5 right-5 flex-row'
                : 'top-1/2 right-5 -translate-y-1/2 flex-col'
            } ${cardSurface}`}
            role="toolbar"
            aria-label="Island actions"
          >
            {isCreative && (
              <>
                {/* Starter Presets Dropdown */}
                <div ref={presetMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setQuestsOpen(false);
                      setPresetsOpen((prev) => !prev);
                    }}
                    aria-expanded={presetsOpen}
                    aria-haspopup="menu"
                    title="Preview a showcase island model"
                    className={`flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium transition-colors ${iconBtnText} ${iconBtnHover}`}
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span>Presets</span>
                    <ChevronDown
                      className={`h-3 w-3 opacity-70 transition-transform ${
                        presetsOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={2}
                    />
                  </button>

                  {presetsOpen && (
                    <div
                      role="menu"
                      aria-label="Showcase models"
                      className={`absolute top-10 right-0 z-20 w-56 rounded-2xl border p-1.5 ${cardSurface}`}
                    >
                      <div
                        className={`px-2.5 pt-1 pb-1.5 text-[10px] font-medium tracking-[0.02em] ${
                          isNight ? 'text-[#9aa8c0]' : 'text-[#877766]'
                        }`}
                      >
                        Preview inspiration — keeps your build safe
                      </div>
                      {PRESET_OPTIONS.map((preset) => {
                        const viewing = presetPreviewId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="menuitem"
                            onClick={() => previewPresetModel(preset.id)}
                            className={`flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                              viewing
                                ? isNight
                                  ? 'bg-[#36445f] text-[#ffd285]'
                                  : 'bg-[#efe4cf] text-[#453a30]'
                                : iconBtnHover
                            }`}
                          >
                            <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={2} />
                            <span className="flex flex-col">
                              <span className="text-[12.5px] font-medium leading-tight">
                                {preset.name}
                              </span>
                              <span
                                className={`mt-0.5 text-[10.5px] leading-snug ${
                                  isNight ? 'text-[#aab5c9]' : 'text-[#7c6e5f]'
                                }`}
                              >
                                {preset.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <span className={`mx-0.5 h-4 w-px ${dividerClass}`} aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => controllerRef.current?.clearIsland()}
                  disabled={!hud.hasBlocks || hud.showcasePreset !== null}
                  title="Clear Island blocks"
                  aria-label="Clear Island"
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${
                    isNight
                      ? 'text-[#f0b4a2] hover:bg-[#49383c]'
                      : 'text-[#7b5043] hover:bg-[#f2dfd8]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPresetsOpen(false);
                    setQuestsOpen(false);
                    setInventoryOpen(false);
                    setTownModalOpen(false);
                    setStoreOpen(false);
                    setNewGameConfirmOpen(true);
                  }}
                  title="Reset Creative World"
                  aria-label="Reset World"
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.95} />
                </button>

                <span className={`mx-0.5 h-4 w-px ${dividerClass}`} aria-hidden="true" />
              </>
            )}

            {/* Undo & Redo (both modes, full Credits/Wood/Stone refunds in Life Sim) */}
            <button
              type="button"
              onClick={() => controllerRef.current?.undo()}
              disabled={!hud.canUndo}
              title={
                hud.undoCount > 0
                  ? `Undo (${hud.undoCount}) · Ctrl+Z`
                  : 'Undo (Ctrl+Z)'
              }
              aria-label="Undo"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${iconBtnText} ${iconBtnHover}`}
            >
              <Undo2 className="h-4 w-4" strokeWidth={1.9} />
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.redo()}
              disabled={!hud.canRedo}
              title={
                hud.redoCount > 0
                  ? `Redo (${hud.redoCount}) · Ctrl+Y`
                  : 'Redo (Ctrl+Y)'
              }
              aria-label="Redo"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${iconBtnText} ${iconBtnHover}`}
            >
              <Redo2 className="h-4 w-4" strokeWidth={1.9} />
            </button>

            <span
              className={`${
                isCreative ? 'mx-0.5 h-4 w-px' : 'my-0.5 h-px w-4'
              } ${dividerClass}`}
              aria-hidden="true"
            />

            {/* Day / Sunset / Night Toggle (Creative Build only — Life Sim uses natural cycle) */}
            {isCreative && (
              <button
                type="button"
                onClick={cycleTimeOfDay}
                title={TIME_LABELS[timeOfDay]}
                aria-label={TIME_LABELS[timeOfDay]}
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnHover} ${
                  timeOfDay === 'sunset'
                    ? 'text-[#cf6f3e]'
                    : timeOfDay === 'night'
                      ? 'text-[#ffd580]'
                      : 'text-[#b67f36]'
                }`}
              >
                {timeOfDay === 'day' ? (
                  <Sun className="h-4 w-4" strokeWidth={2} />
                ) : timeOfDay === 'sunset' ? (
                  <Sunset className="h-4 w-4" strokeWidth={2} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={2} />
                )}
              </button>
            )}

            {/* Unified Sound Menu (Master, Music, Weather & Rain, Ocean Breeze) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSoundMenuOpen((prev) => !prev);
                  setPresetsOpen(false);
                }}
                title="Sound & Music settings"
                aria-label="Sound & Music settings"
                aria-expanded={soundMenuOpen}
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                  soundMenuOpen
                    ? isNight
                      ? 'bg-[#364d63] text-[#98d4d2]'
                      : 'bg-[#dff0ee] text-[#3a7b7d]'
                    : `${iconBtnText} ${iconBtnHover}`
                }`}
              >
                {hud.muted || muted ? (
                  <VolumeX className="h-4 w-4 opacity-55" strokeWidth={1.9} />
                ) : (
                  <Volume2 className="h-4 w-4" strokeWidth={1.9} />
                )}
              </button>

              {soundMenuOpen && (
                <div
                  className={`absolute z-30 w-52 rounded-2xl border p-2.5 shadow-[0_14px_34px_-12px_rgba(32,42,52,0.35)] ${
                    isCreative ? 'top-10 right-0' : 'top-0 right-10'
                  } ${cardSurface}`}
                >
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold tracking-wide uppercase opacity-75">
                      Sound &amp; Ambience
                    </span>
                    <button
                      type="button"
                      onClick={() => setSoundMenuOpen(false)}
                      aria-label="Close sound menu"
                      className={`rounded-lg p-0.5 ${iconBtnHover}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-1">
                    {[
                      {
                        label: 'Master Sound',
                        on: !hud.muted,
                        icon: hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />,
                        toggle: toggleMute,
                      },
                      {
                        label: 'Ambient Music',
                        on: hud.musicEnabled,
                        icon: <Music className="h-3.5 w-3.5" />,
                        toggle: () => controllerRef.current?.setMusicEnabled(!hud.musicEnabled),
                      },
                      {
                        label: 'Rain & Weather',
                        on: hud.weatherAudioEnabled,
                        icon: <CloudRain className="h-3.5 w-3.5" />,
                        toggle: () =>
                          controllerRef.current?.setWeatherAudioEnabled(!hud.weatherAudioEnabled),
                      },
                      {
                        label: 'Ocean Breeze',
                        on: breezeOn || hud.ambientEnabled,
                        icon: <Wind className="h-3.5 w-3.5" />,
                        toggle: toggleBreeze,
                      },
                    ].map((row) => (
                      <button
                        key={row.label}
                        type="button"
                        onClick={row.toggle}
                        className={`flex items-center justify-between rounded-xl px-2 py-1.5 text-left text-[11.5px] font-medium transition-colors ${iconBtnHover}`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={row.on ? 'text-[#4b8e91]' : 'opacity-45'}>
                            {row.icon}
                          </span>
                          <span>{row.label}</span>
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.on
                              ? isNight
                                ? 'bg-[#2a4a3a] text-[#9de3b7]'
                                : 'bg-[#dff0ee] text-[#2c6f70]'
                              : isNight
                                ? 'bg-[#2b3446] text-[#96a3b8]'
                                : 'bg-[#ebe4d8] text-[#857868]'
                          }`}
                        >
                          {row.on ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <span
              className={`${
                isCreative ? 'mx-0.5 h-4 w-px' : 'my-0.5 h-px w-4'
              } ${dividerClass}`}
              aria-hidden="true"
            />

            {/* Save Slots / Export / Import */}
            <button
              type="button"
              onClick={openSavesModal}
              title={`Save Slots (Slot ${hud.saveSlot + 1}) · Export / Import`}
              aria-label="Open Save Slots"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <Save className="h-4 w-4" strokeWidth={1.9} />
            </button>

            {/* Photo Mode */}
            <button
              type="button"
              onClick={enterPhotoMode}
              title="Photo Mode — hide UI & save PNG"
              aria-label="Photo Mode"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <Camera className="h-4 w-4" strokeWidth={1.9} />
            </button>

            {/* Circled 'i' Instructions Button */}
            <button
              type="button"
              onClick={() => {
                setPresetsOpen(false);
                setQuestsOpen(false);
                setInventoryOpen(false);
                setTownModalOpen(false);
                setStoreOpen(false);
                setSoundMenuOpen(false);
                setSavesOpen(false);
                setPresetPreviewId(null);
                setShipyardOpen(false);
                setSailPickerOpen(false);
                setInstructionsOpen(true);
              }}
              title="Controls & Instructions"
              aria-label="Instructions"
              aria-expanded={instructionsOpen}
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <Info className="h-4 w-4" strokeWidth={2} />
            </button>

            {/* Compact Menu / Switch Mode Button */}
            <button
              type="button"
              onClick={() => {
                setPresetsOpen(false);
                setQuestsOpen(false);
                setInventoryOpen(false);
                setTownModalOpen(false);
                setStoreOpen(false);
                setSoundMenuOpen(false);
                setSavesOpen(false);
                setInstructionsOpen(false);
                setPresetPreviewId(null);
                setShipyardOpen(false);
                setSailPickerOpen(false);
                setModeSelectorOpen(true);
              }}
              title="Menu — Switch between Life Sim & Creative Build"
              aria-label="Switch game mode"
              className={`flex h-8 items-center justify-center gap-1 rounded-xl text-[11.5px] font-medium transition-colors ${
                isCreative ? 'px-2' : 'w-8'
              } ${iconBtnText} ${iconBtnHover}`}
            >
              <Menu className="h-4 w-4" strokeWidth={1.95} />
              {isCreative && <span className="hidden sm:inline">Menu</span>}
            </button>
          </div>

          {/* Creative Build Mode — Vertical Camera Orientation Bar (right-edge middle) */}
          {isCreative && !hud.showcasePreset && (
            <div
              role="toolbar"
              aria-label="Camera controls"
              className={`fixed top-1/2 right-5 z-10 flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border px-1 py-1.5 transition-colors duration-500 ${cardSurface}`}
            >
              <button
                type="button"
                aria-pressed={orbitMode}
                title={
                  orbitMode
                    ? 'Orbit Mode ON — drag anywhere to orbit freely (Esc or click to exit)'
                    : 'Free Orbit — click to toggle drag-orbit, or drag directly on this button'
                }
                aria-label={orbitMode ? 'Exit free orbit mode' : 'Free orbit camera'}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  orbitDragRef.current = {
                    active: true,
                    moved: false,
                    lastX: e.clientX,
                    lastY: e.clientY,
                  };
                }}
                onPointerMove={(e) => {
                  const st = orbitDragRef.current;
                  if (!st.active) return;
                  const dx = e.clientX - st.lastX;
                  const dy = e.clientY - st.lastY;
                  if (!st.moved && Math.hypot(dx, dy) > 3) {
                    st.moved = true;
                  }
                  if (st.moved) {
                    st.lastX = e.clientX;
                    st.lastY = e.clientY;
                    controllerRef.current?.orbitByPixels(dx, dy);
                  }
                }}
                onPointerUp={(e) => {
                  const st = orbitDragRef.current;
                  if (!st.active) return;
                  st.active = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  if (!st.moved) {
                    const next = !orbitMode;
                    setOrbitMode(next);
                    controllerRef.current?.setOrbitMode(next);
                  }
                }}
                onPointerCancel={() => {
                  orbitDragRef.current.active = false;
                }}
                className={`flex h-7 w-7 cursor-grab touch-none items-center justify-center rounded-lg transition-colors active:cursor-grabbing ${
                  orbitMode
                    ? isNight
                      ? 'bg-[#364d63] text-[#9be0dc] shadow-[inset_0_0_0_1.5px_#7ec8c9]'
                      : 'bg-[#d9efec] text-[#2c6f70] shadow-[inset_0_0_0_1.5px_#4b8e91]'
                    : `${iconBtnText} ${iconBtnHover}`
                }`}
              >
                <Orbit className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <span className={`my-0.5 h-px w-4 ${dividerClass}`} aria-hidden="true" />
              <button
                type="button"
                onClick={() => controllerRef.current?.zoomBy(0.8)}
                title="Zoom In"
                aria-label="Zoom in"
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${iconBtnText} ${iconBtnHover}`}
              >
                <ZoomIn className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.zoomBy(1.25)}
                title="Zoom Out"
                aria-label="Zoom out"
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${iconBtnText} ${iconBtnHover}`}
              >
                <ZoomOut className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.resetCameraView()}
                title="Reset Camera View (H)"
                aria-label="Reset camera view"
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${iconBtnText} ${iconBtnHover}`}
              >
                <Crosshair className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <span className={`my-0.5 h-px w-4 ${dividerClass}`} aria-hidden="true" />
              {([
                { id: 'iso', label: 'Iso' },
                { id: 'high', label: 'Top' },
                { id: 'low', label: 'Low' },
                { id: 'front', label: 'Front' },
              ] as const).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => controllerRef.current?.setCameraPreset(preset.id)}
                  title={`Camera angle: ${preset.label}`}
                  className={`h-6.5 w-full rounded-lg px-1.5 text-[10px] font-medium transition-colors ${iconBtnText} ${iconBtnHover}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {/* Showcase Preview Banner, Sail Mode HUD bar, OR standard Building Dock */}
          {hud.showcasePreset ? (
            <div
              role="status"
              aria-label="Showcase preview active"
              className={`fixed bottom-5 left-1/2 z-10 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-2xl border px-3.5 py-2 transition-colors duration-300 ${cardSurface}`}
            >
              <Eye
                className={`h-4 w-4 ${isNight ? 'text-[#ffd27d]' : 'text-[#9d6f2a]'}`}
                strokeWidth={2.1}
              />
              <div className="flex flex-col pr-1">
                <span className="text-[12px] leading-tight font-semibold">
                  Showcase · {PRESET_OPTIONS.find((p) => p.id === hud.showcasePreset)?.name ?? 'Model'}
                </span>
                <span
                  className={`text-[10px] leading-none ${
                    isNight ? 'text-[#b5bfd1]' : 'text-[#756454]'
                  }`}
                >
                  Model preview only — your island build is untouched
                </span>
              </div>
              <button
                type="button"
                onClick={exitShowcase}
                className={`flex h-8 items-center gap-1 rounded-xl px-3 text-[11.5px] font-semibold transition-colors ${
                  isNight
                    ? 'bg-[#36445f] text-[#ffe29e] hover:bg-[#415273]'
                    : 'bg-[#efe4cf] text-[#453a30] hover:bg-[#e5d5ba]'
                }`}
              >
                <X className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>Exit Preview</span>
              </button>
            </div>
          ) : hud.sailMode && hud.activeShip ? (
            <div
              role="toolbar"
              aria-label="Sailing controls"
              className={`fixed bottom-5 left-1/2 z-10 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border px-3 py-2 transition-colors duration-300 ${cardSurface}`}
            >
              <div className="flex items-center gap-2 pr-1">
                <Ship
                  className={`h-4 w-4 ${isNight ? 'text-[#9fd4e8]' : 'text-[#437388]'}`}
                  strokeWidth={2.1}
                />
                <div className="flex flex-col">
                  <span className="text-[12px] leading-tight font-semibold">
                    {hud.sailArea === 'outer' ? 'Outer Sea' : 'Main Waters'} · {getShipDef(hud.activeShip).name}
                  </span>
                  <span
                    className={`text-[10px] leading-none ${
                      isNight ? 'text-[#b5bfd1]' : 'text-[#756454]'
                    }`}
                  >
                    Click water or WASD ·{' '}
                    {hud.sailArea === 'outer'
                      ? hud.activeShip === 'skiff'
                        ? 'Fierce Choppy Seas'
                        : hud.activeShip === 'sloop'
                          ? 'Rough Seas'
                          : 'Heavy Swell'
                      : 'Mild Chop'}
                  </span>
                </div>
              </div>
              <span className={`h-5 w-px ${dividerClass}`} aria-hidden="true" />
              <button
                type="button"
                onClick={returnShipToDock}
                className={`flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11.5px] font-semibold transition-colors ${
                  isNight
                    ? 'bg-[#36445f] text-[#ffe29e] hover:bg-[#415273]'
                    : 'bg-[#efe4cf] text-[#5e3f23] hover:bg-[#e5d5ba]'
                }`}
              >
                <Anchor className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>Return to Shipyard</span>
              </button>
            </div>
          ) : !isCreative && !dockExpanded ? (
          <div
            className={`fixed bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border px-2 py-1.5 transition-colors duration-500 ${cardSurface}`}
            role="toolbar"
            aria-label="Collapsed building controls"
          >
            <button
              type="button"
              onClick={() => setDockExpanded(true)}
              aria-expanded={false}
              className={`flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                isNight
                  ? 'bg-[#36445f] text-[#ffd285] hover:bg-[#415273]'
                  : 'bg-[#efe4cf] text-[#453a30] hover:bg-[#e5d5ba]'
              }`}
            >
              <Hammer className="h-3.5 w-3.5" strokeWidth={2.1} />
              <span>Build</span>
              <ChevronUp className="h-3.5 w-3.5 opacity-75" strokeWidth={2.2} />
            </button>
            <span className={`h-4 w-px ${dividerClass}`} aria-hidden="true" />
            <button
              type="button"
              onClick={rotatePreview}
              title="Rotate preview 90° (R)"
              aria-label={`Rotate preview (${hud.rotationDeg} degrees)`}
              className={`flex h-8 items-center gap-1 rounded-xl px-2 text-[11px] font-medium tabular-nums transition-colors ${iconBtnText} ${iconBtnHover}`}
            >
              <RotateCw className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{hud.rotationDeg}°</span>
            </button>
            <button
              type="button"
              onClick={() => selectTool('delete')}
              title="Delete block (Right-click or Shift+Click)"
              aria-label="Delete tool"
              aria-pressed={activeTool === 'delete'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                activeTool === 'delete'
                  ? isNight
                    ? 'bg-[#543436] text-[#ffb8aa] ring-1 ring-[#e07a66]'
                    : 'bg-[#f4dcd6] text-[#9e3f30] ring-1 ring-[#b84b3a]'
                  : isNight
                    ? 'text-[#e5b3a3] hover:bg-[#313e56]'
                    : 'text-[#7c5347] hover:bg-[#f2eadb]'
              }`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.9} />
            </button>
          </div>
          ) : (
          <nav
            className={`fixed bottom-5 left-1/2 z-10 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-1.5 rounded-2xl border px-2 pt-1.5 pb-2 transition-colors duration-500 ${cardSurface}`}
            aria-label="Building palette"
          >
            {/* Slim category switcher + active block color dots (applies across all tabs) */}
            <div className="flex w-full flex-wrap items-center justify-center gap-2">
              <div className="flex items-center gap-1">
                {CATEGORY_TABS.map((tab) => {
                  const selected = dockCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDockCategory(tab.id)}
                      aria-pressed={selected}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[10.5px] font-medium tracking-[0.01em] transition-colors ${
                        selected
                          ? isNight
                            ? 'bg-[#36445f] text-[#ffd285]'
                            : 'bg-[#efe4cf] text-[#453a30]'
                          : isNight
                            ? 'text-[#aeb8ca] hover:bg-[#313e56]'
                            : 'text-[#7c6e5f] hover:bg-[#f2eadb]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span
                className={`h-3.5 w-px ${dividerClass}`}
                aria-hidden="true"
              />

              <div
                className="flex items-center gap-1.5"
                role="group"
                aria-label="Active block color"
              >
                {BLOCK_COLOR_OPTIONS.map((c) => {
                  const selected = hud.activeColor === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectBlockColor(c.id)}
                      title={`Color: ${c.label}`}
                      aria-label={`Set color to ${c.label}`}
                      aria-pressed={selected}
                      className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
                        SWATCH_BG[c.id]
                      } ${
                        selected
                          ? isNight
                            ? 'scale-110 border-[#ffd285] ring-2 ring-[#ffd285]/45'
                            : 'scale-110 border-[#453a30] ring-2 ring-[#453a30]/25'
                          : 'border-[#453a30]/30 opacity-80 hover:opacity-100'
                      }`}
                    />
                  );
                })}
              </div>

              {!isCreative && (
                <>
                  <span
                    className={`h-3.5 w-px ${dividerClass}`}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => setDockExpanded(false)}
                    title="Collapse build dock"
                    aria-label="Collapse build dock"
                    className={`flex h-5 w-5 items-center justify-center rounded-md transition-colors ${iconBtnText} ${iconBtnHover}`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>
                </>
              )}
            </div>

            {/* Slim active-tool cost / FREE charge / Overgrown status strip */}
            {!isCreative && (() => {
              if (!activeTool || activeTool === 'delete') return null;
              const unlockId = isUnlockableTool(activeTool) ? activeTool : null;
              const isLocked = unlockId ? !unlockedSet.has(unlockId) : false;
              if (isLocked) return null;
              const freeLeft = unlockId ? (hud.freeCharges[unlockId] ?? 0) : 0;
              const cost = getToolPlacementCost(activeTool);
              const isFreeTool =
                cost.credits === 0 && cost.wood === 0 && cost.stone === 0;
              if (freeLeft === 0 && isFreeTool && activeTool !== 'tree') return null;
              const activeIslId: IslandId = hud.focusedIsland ?? 'main';
              const islTrees = hud.resourceRates.treesByIsland[activeIslId];
              const isOvergrownHere = islTrees.overgrown;
              return (
                <div
                  className={`flex items-center gap-2 rounded-lg px-2 py-0.5 font-mono text-[10px] leading-none font-medium tabular-nums ${
                    isNight ? 'bg-[#1e2738] text-[#cbd5e1]' : 'bg-[#f2e9da] text-[#615243]'
                  }`}
                >
                  {freeLeft > 0 ? (
                    <span
                      className={`rounded px-1.5 py-0.5 font-semibold ${
                        isNight
                          ? 'bg-[#234334] text-[#9de6be]'
                          : 'bg-[#dcf1e3] text-[#286843]'
                      }`}
                    >
                      FREE ({freeLeft} left)
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      {cost.credits > 0 && (
                        <span
                          className={
                            hud.credits < cost.credits
                              ? isNight
                                ? 'font-semibold text-[#ff9f94]'
                                : 'font-semibold text-[#b42318]'
                              : ''
                          }
                        >
                          {formatCredits(cost.credits)} Cr
                        </span>
                      )}
                      {cost.wood > 0 && (
                        <span
                          className={
                            hud.wood < cost.wood
                              ? isNight
                                ? 'font-semibold text-[#ff9f94]'
                                : 'font-semibold text-[#b42318]'
                              : ''
                          }
                        >
                          {cost.wood} W
                        </span>
                      )}
                      {cost.stone > 0 && (
                        <span
                          className={
                            hud.stone < cost.stone
                              ? isNight
                                ? 'font-semibold text-[#ff9f94]'
                                : 'font-semibold text-[#b42318]'
                              : ''
                          }
                        >
                          {cost.stone} S
                        </span>
                      )}
                    </span>
                  )}
                  {activeTool === 'tree' && (
                    <span
                      className={`flex items-center gap-1 ${
                        isOvergrownHere
                          ? isNight
                            ? 'font-semibold text-[#ffd48a]'
                            : 'font-semibold text-[#9a540e]'
                          : isNight
                            ? 'text-[#a5c595]'
                            : 'text-[#4c6f43]'
                      }`}
                    >
                      <span>·</span>
                      <span>
                        Trees: {islTrees.totalTrees}/{TREE_SOFT_CAP_PER_ISLAND}
                      </span>
                      {isOvergrownHere && (
                        <span className="flex items-center gap-0.5">
                          <AlertTriangle className="h-2.5 w-2.5" strokeWidth={2.4} />
                          Overgrown — Wildlife Crowding (-20% Wood)
                        </span>
                      )}
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-x-auto">
              {dockCategory === 'blocks' &&
                BLOCK_OPTIONS.map((option) => {
                  const isActive = activeTool === option.id;

                  if (option.swatch) {
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => selectTool(option.id)}
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={isActive}
                        className={`group flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 transition-all ${
                          isActive
                            ? isNight
                              ? 'bg-[#36445f] shadow-[inset_0_0_0_1.5px_#ffd285]'
                              : 'bg-[#efe4cf] shadow-[inset_0_0_0_1.5px_#453a30]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                        }`}
                      >
                        <span
                          className={`block h-6 w-6 rounded-full border border-[#453a30]/25 shadow-[inset_0_2px_3px_rgba(255,255,255,0.35)] transition-transform group-hover:scale-105 ${
                            SWATCH_BG[option.id as BlockColorId] ?? ''
                          }`}
                        />
                        <span
                          className={`mt-1 text-[10px] leading-none font-medium tracking-[0.01em] ${
                            isNight ? 'text-[#d5dce8]' : 'text-[#5e5144]'
                          }`}
                        >
                          {option.label === 'Coastal Blue' ? 'Blue' : option.label}
                        </span>
                      </button>
                    );
                  }

                  if (option.id === 'road') {
                    const roadCost = getToolPlacementCost('road');
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => selectTool('road')}
                        title={
                          isCreative
                            ? 'Road'
                            : `Road (${roadCost.credits} Cr) · Connects buildings, parks & bridges`
                        }
                        aria-label={
                          isCreative
                            ? 'Road'
                            : `Road, ${roadCost.credits} Credits`
                        }
                        aria-pressed={isActive}
                        className={`relative flex flex-col items-center justify-center rounded-xl px-3 py-1.5 transition-all ${
                          isActive
                            ? isNight
                              ? 'bg-[#3d3a34] shadow-[inset_0_0_0_1.5px_#e2d2b5]'
                              : 'bg-[#eee7da] shadow-[inset_0_0_0_1.5px_#5c4f41]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                        }`}
                      >
                        {!isCreative && (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                              isNight
                                ? 'bg-[#3b3932] text-[#ffd27d]'
                                : 'bg-[#f4e4bf] text-[#8c5f18]'
                            }`}
                            aria-hidden="true"
                          >
                            {roadCost.credits}
                          </span>
                        )}
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path d="M5.5 20L9 5H15L18.5 20H5.5Z" fill="#D5CCBC" stroke="#BFB19A" strokeWidth="1" />
                          <rect x="11.2" y="7" width="1.6" height="2.6" rx="0.5" fill="#F5ECDA" />
                          <rect x="11.1" y="11.4" width="1.8" height="3" rx="0.5" fill="#F5ECDA" />
                          <rect x="11" y="16.2" width="2" height="2.4" rx="0.5" fill="#F5ECDA" />
                        </svg>
                        <span
                          className={`mt-1 text-[10px] leading-none font-medium tracking-[0.01em] ${
                            isNight ? 'text-[#d9cfc0]' : 'text-[#5b4e41]'
                          }`}
                        >
                          Road
                        </span>
                      </button>
                    );
                  }

                  if (option.id === 'expand') {
                    const expandCost = getToolPlacementCost('expand');
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => selectTool('expand')}
                        title={
                          isCreative
                            ? 'Expand 3×3 · Grow any island matching its floor color'
                            : `Expand 3×3 (${expandCost.credits} Cr) · Grow any discovered island matching its floor color`
                        }
                        aria-label={
                          isCreative
                            ? 'Expand 3 by 3'
                            : `Expand 3 by 3, ${expandCost.credits} Credits`
                        }
                        aria-pressed={isActive}
                        className={`relative flex flex-col items-center justify-center rounded-xl px-3 py-1.5 transition-all ${
                          isActive
                            ? isNight
                              ? 'bg-[#36445f] shadow-[inset_0_0_0_1.5px_#ffd285]'
                              : 'bg-[#efe4cf] shadow-[inset_0_0_0_1.5px_#453a30]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                        }`}
                      >
                        {!isCreative && (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                              isNight
                                ? 'bg-[#3b3932] text-[#ffd27d]'
                                : 'bg-[#f4e4bf] text-[#8c5f18]'
                            }`}
                            aria-hidden="true"
                          >
                            {expandCost.credits}
                          </span>
                        )}
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect x="3.5" y="3.5" width="4.8" height="4.8" rx="1" fill="#A2BA93" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="9.6" y="3.5" width="4.8" height="4.8" rx="1" fill="#9FB88F" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="15.7" y="3.5" width="4.8" height="4.8" rx="1" fill="#A7BF97" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="3.5" y="9.6" width="4.8" height="4.8" rx="1" fill="#9FB88F" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1" fill="#D47F62" stroke="#9B563F" strokeWidth="0.9" />
                          <rect x="15.7" y="9.6" width="4.8" height="4.8" rx="1" fill="#96AF87" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="3.5" y="15.7" width="4.8" height="4.8" rx="1" fill="#A7BF97" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="9.6" y="15.7" width="4.8" height="4.8" rx="1" fill="#96AF87" stroke="#6E8762" strokeWidth="0.9" />
                          <rect x="15.7" y="15.7" width="4.8" height="4.8" rx="1" fill="#A2BA93" stroke="#6E8762" strokeWidth="0.9" />
                        </svg>
                        <span
                          className={`mt-1 text-[10px] leading-none font-medium tracking-[0.01em] ${
                            isNight ? 'text-[#d9cfc0]' : 'text-[#5b4e41]'
                          }`}
                        >
                          Expand
                        </span>
                      </button>
                    );
                  }

                  const treeCost = getToolPlacementCost('tree');
                  const activeIslId: IslandId = hud.focusedIsland ?? 'main';
                  const islTrees = hud.resourceRates.treesByIsland[activeIslId];
                  return (
                    <div key={option.id} className="flex items-center">
                      <span
                        className={`mr-1.5 h-8 w-px ${dividerClass}`}
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => selectTool('tree')}
                        title={
                          isCreative
                            ? 'Tree / Park'
                            : islTrees.overgrown
                              ? `Tree / Park (${treeCost.credits} Cr) · Trees: ${islTrees.totalTrees}/${TREE_SOFT_CAP_PER_ISLAND} — Overgrown (-20% Wood yield)`
                              : `Tree / Park (${treeCost.credits} Cr) · Trees: ${islTrees.totalTrees}/${TREE_SOFT_CAP_PER_ISLAND} active`
                        }
                        aria-label={
                          isCreative
                            ? 'Tree / Park'
                            : `Tree / Park, ${treeCost.credits} Credits, ${islTrees.totalTrees} of ${TREE_SOFT_CAP_PER_ISLAND} trees`
                        }
                        aria-pressed={isActive}
                        className={`relative flex flex-col items-center justify-center rounded-xl px-3 py-1.5 transition-all ${
                          isActive
                            ? isNight
                              ? 'bg-[#2f4739] shadow-[inset_0_0_0_1.5px_#9ebd86]'
                              : 'bg-[#e6eedf] shadow-[inset_0_0_0_1.5px_#4f6c47]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                        }`}
                      >
                        {!isCreative && (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                              islTrees.overgrown
                                ? isNight
                                  ? 'bg-[#573e20] text-[#ffd48a]'
                                  : 'bg-[#fde7bd] text-[#9a540e]'
                                : isNight
                                  ? 'bg-[#3b3932] text-[#ffd27d]'
                                  : 'bg-[#f4e4bf] text-[#8c5f18]'
                            }`}
                            aria-hidden="true"
                          >
                            {treeCost.credits}
                          </span>
                        )}
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect x="3.5" y="16.5" width="17" height="3.5" rx="1" fill="#DFD5C3" />
                          <rect x="8.5" y="12.5" width="2" height="4.5" rx="0.5" fill="#8B6F58" />
                          <circle cx="9.5" cy="9.5" r="4.5" fill="#9EBD86" />
                          <circle cx="11.5" cy="11" r="2.6" fill="#7FA16D" />
                          <path d="M16.5 6L19.5 16H13.5L16.5 6Z" fill="#64855C" />
                        </svg>
                        <span
                          className={`mt-1 text-[10px] leading-none font-medium tracking-[0.01em] ${
                            isNight ? 'text-[#c2d6b4]' : 'text-[#4c5f44]'
                          }`}
                        >
                          Park
                        </span>
                      </button>
                    </div>
                  );
                })}

              {dockCategory === 'civic' &&
                CIVIC_OPTIONS.map((option) => {
                  const isActive = activeTool === option.id;
                  const unlockId = isUnlockableTool(option.id) ? option.id : null;
                  const price = getToolUnlockPrice(option.id);
                  const cost = getToolPlacementCost(option.id);
                  const isLocked = !isCreative && unlockId !== null && !unlockedSet.has(unlockId);
                  const freeLeft = !isCreative && unlockId ? (hud.freeCharges[unlockId] ?? 0) : 0;
                  const costStr = formatCostInline(cost);
                  const canPay =
                    isCreative ||
                    freeLeft > 0 ||
                    (hud.credits >= cost.credits &&
                      hud.wood >= cost.wood &&
                      hud.stone >= cost.stone);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => selectTool(option.id)}
                      title={
                        isCreative
                          ? option.label
                          : isLocked && price !== null
                            ? `Unlock ${option.label} in Store (${formatCredits(price)} Cr · 1st FREE, then ${costStr})`
                            : freeLeft > 0
                              ? `${option.label} — FREE (${freeLeft} left), then ${costStr}`
                              : option.id === 'mine'
                                ? `${option.label} (${costStr}) · Produces +6 Stone/m`
                                : `${option.label} (${costStr})`
                      }
                      aria-label={
                        isCreative
                          ? option.label
                          : isLocked && price !== null
                            ? `${option.label}, locked, ${price} Credits`
                            : freeLeft > 0
                              ? `${option.label}, free, ${freeLeft} left`
                              : `${option.label}, ${costStr}`
                      }
                      aria-pressed={!isLocked && isActive}
                      className={`group relative flex min-w-[54px] flex-col items-center justify-center rounded-xl px-2 py-1.5 transition-all ${
                        isLocked
                          ? isNight
                            ? 'opacity-72 hover:bg-[#313e56] hover:opacity-100'
                            : 'opacity-72 hover:bg-[#f2eadb] hover:opacity-100'
                          : isActive
                            ? isNight
                              ? 'bg-[#36445f] shadow-[inset_0_0_0_1.5px_#ffd285]'
                              : 'bg-[#efe4cf] shadow-[inset_0_0_0_1.5px_#453a30]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                      }`}
                    >
                      {!isCreative && (
                        isLocked ? (
                          <span
                            className={`absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                              isNight
                                ? 'bg-[#3f4b63] text-[#ffd27d]'
                                : 'bg-[#e6d7be] text-[#7a5b32]'
                            }`}
                            aria-hidden="true"
                          >
                            <Lock className="h-2.5 w-2.5" strokeWidth={2.4} />
                          </span>
                        ) : freeLeft > 0 ? (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8px] leading-tight font-bold tracking-[0.02em] ${
                              isNight
                                ? 'bg-[#234334] text-[#9de6be]'
                                : 'bg-[#d5efe0] text-[#226640]'
                            }`}
                            aria-hidden="true"
                          >
                            FREE
                          </span>
                        ) : option.id === 'crop' && hud.focusedIsland === 'pine' ? (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8px] leading-tight font-bold ${
                              isNight
                                ? 'bg-[#234334] text-[#a7eb9e]'
                                : 'bg-[#d9f0cf] text-[#286320]'
                            }`}
                            aria-hidden="true"
                          >
                            2.5×
                          </span>
                        ) : (
                          cost.credits > 0 && (
                            <span
                              className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                                !canPay
                                  ? isNight
                                    ? 'bg-[#572c32] text-[#ffb4ab]'
                                    : 'bg-[#f8dcd8] text-[#a12c20]'
                                  : isNight
                                    ? 'bg-[#3b3932] text-[#ffd27d]'
                                    : 'bg-[#f4e4bf] text-[#8c5f18]'
                              }`}
                              aria-hidden="true"
                            >
                              {cost.credits}
                            </span>
                          )
                        )
                      )}
                      <span
                        className={`transition-transform group-hover:scale-105 ${
                          isLocked ? 'grayscale-[0.35]' : ''
                        }`}
                      >
                        <SpecialIcon id={option.id} color={hud.activeColor} />
                      </span>
                      <span
                        className={`mt-1 whitespace-nowrap text-[10px] leading-none font-medium tracking-[0.01em] ${
                          isNight ? 'text-[#d5dce8]' : 'text-[#5e5144]'
                        }`}
                      >
                        {isLocked && price !== null ? `${price}` : option.label}
                      </span>
                    </button>
                  );
                })}

              {dockCategory === 'wonders' &&
                WONDER_OPTIONS.map((option) => {
                  const isActive = activeTool === option.id;
                  const unlockId = isUnlockableTool(option.id) ? option.id : null;
                  const price = getToolUnlockPrice(option.id);
                  const cost = getToolPlacementCost(option.id);
                  const isLocked = !isCreative && unlockId !== null && !unlockedSet.has(unlockId);
                  const freeLeft = !isCreative && unlockId ? (hud.freeCharges[unlockId] ?? 0) : 0;
                  const costStr = formatCostInline(cost);
                  const canPay =
                    isCreative ||
                    freeLeft > 0 ||
                    (hud.credits >= cost.credits &&
                      hud.wood >= cost.wood &&
                      hud.stone >= cost.stone);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => selectTool(option.id)}
                      title={
                        isCreative
                          ? option.label
                          : isLocked && price !== null
                            ? `Unlock ${option.label} in Store (${formatCredits(price)} Cr · 1st FREE, then ${costStr})`
                            : freeLeft > 0
                              ? `${option.label} — FREE (${freeLeft} left), then ${costStr}`
                              : `${option.label} (${costStr})`
                      }
                      aria-label={
                        isCreative
                          ? option.label
                          : isLocked && price !== null
                            ? `${option.label}, locked, ${price} Credits`
                            : freeLeft > 0
                              ? `${option.label}, free, ${freeLeft} left`
                              : `${option.label}, ${costStr}`
                      }
                      aria-pressed={!isLocked && isActive}
                      className={`group relative flex min-w-[68px] flex-col items-center justify-center rounded-xl px-3 py-1.5 transition-all ${
                        isLocked
                          ? isNight
                            ? 'opacity-72 hover:bg-[#313e56] hover:opacity-100'
                            : 'opacity-72 hover:bg-[#f2eadb] hover:opacity-100'
                          : isActive
                            ? isNight
                              ? 'bg-[#36445f] shadow-[inset_0_0_0_1.5px_#ffd285]'
                              : 'bg-[#efe4cf] shadow-[inset_0_0_0_1.5px_#453a30]'
                            : isNight
                              ? 'hover:bg-[#313e56]'
                              : 'hover:bg-[#f2eadb]'
                      }`}
                    >
                      {!isCreative && (
                        isLocked ? (
                          <span
                            className={`absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                              isNight
                                ? 'bg-[#3f4b63] text-[#ffd27d]'
                                : 'bg-[#e6d7be] text-[#7a5b32]'
                            }`}
                            aria-hidden="true"
                          >
                            <Lock className="h-2.5 w-2.5" strokeWidth={2.4} />
                          </span>
                        ) : freeLeft > 0 ? (
                          <span
                            className={`absolute top-0.5 right-0.5 rounded px-1 text-[8px] leading-tight font-bold tracking-[0.02em] ${
                              isNight
                                ? 'bg-[#234334] text-[#9de6be]'
                                : 'bg-[#d5efe0] text-[#226640]'
                            }`}
                            aria-hidden="true"
                          >
                            FREE
                          </span>
                        ) : (
                          cost.credits > 0 && (
                            <span
                              className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                                !canPay
                                  ? isNight
                                    ? 'bg-[#572c32] text-[#ffb4ab]'
                                    : 'bg-[#f8dcd8] text-[#a12c20]'
                                  : isNight
                                    ? 'bg-[#3b3932] text-[#ffd27d]'
                                    : 'bg-[#f4e4bf] text-[#8c5f18]'
                              }`}
                              aria-hidden="true"
                            >
                              {cost.credits}
                            </span>
                          )
                        )
                      )}
                      <span
                        className={`transition-transform group-hover:scale-105 ${
                          isLocked ? 'grayscale-[0.35]' : ''
                        }`}
                      >
                        <SpecialIcon id={option.id} color={hud.activeColor} />
                      </span>
                      <span
                        className={`mt-1 whitespace-nowrap text-[10px] leading-none font-medium tracking-[0.01em] ${
                          isNight ? 'text-[#d5dce8]' : 'text-[#5e5144]'
                        }`}
                      >
                        {isLocked && price !== null ? formatCredits(price) : option.label}
                      </span>
                    </button>
                  );
                })}

              {/* Bridge (Building Blocks tab only), Rotate & Delete controls */}
              <span
                className={`mx-0.5 h-8 w-px ${dividerClass}`}
                aria-hidden="true"
              />
              {dockCategory === 'blocks' && (() => {
                const bridgeLocked = !isCreative && !unlockedSet.has('bridge');
                const bridgePrice = getToolUnlockPrice('bridge') ?? 50;
                const bridgeCost = getToolPlacementCost('bridge');
                const bridgeCostStr = formatCostInline(bridgeCost);
                const canAffordBridge =
                  isCreative ||
                  (hud.credits >= bridgeCost.credits &&
                    hud.wood >= bridgeCost.wood &&
                    hud.stone >= bridgeCost.stone);
                return (
                  <button
                    type="button"
                    onClick={() => selectTool('bridge')}
                    title={
                      isCreative
                        ? 'Bridge — free placement connecting islands'
                        : bridgeLocked
                          ? `Unlock Bridges in Store (${bridgePrice} Cr · ${bridgeCostStr} per tile)`
                          : hud.clipperOwned
                            ? `Bridge — ${bridgeCostStr} per segment`
                            : `Bridge — ${bridgeCostStr} per segment (Starting new bridges from outer islands requires Expedition Clipper)`
                    }
                    aria-label={
                      isCreative
                        ? 'Bridge tool'
                        : bridgeLocked
                          ? `Bridge tool, locked, ${bridgePrice} Credits`
                          : `Bridge tool, ${bridgeCostStr} per segment`
                    }
                    aria-pressed={!bridgeLocked && activeTool === 'bridge'}
                    className={`group relative flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 transition-all ${
                      bridgeLocked
                        ? isNight
                          ? 'text-[#c9d6e4] opacity-72 hover:bg-[#313e56] hover:opacity-100'
                          : 'text-[#5c5146] opacity-72 hover:bg-[#f2eadb] hover:opacity-100'
                        : activeTool === 'bridge'
                          ? isNight
                            ? 'bg-[#364d63] text-[#a5dedc] shadow-[inset_0_0_0_1.5px_#7ec8c9]'
                            : 'bg-[#e1f0ef] text-[#356f71] shadow-[inset_0_0_0_1.5px_#4b8e91]'
                          : isNight
                            ? 'text-[#c9d6e4] hover:bg-[#313e56]'
                            : 'text-[#5c5146] hover:bg-[#f2eadb]'
                    }`}
                  >
                    {!isCreative && (
                      bridgeLocked ? (
                        <span
                          className={`absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                            isNight
                              ? 'bg-[#3f4b63] text-[#ffd27d]'
                              : 'bg-[#e6d7be] text-[#7a5b32]'
                          }`}
                          aria-hidden="true"
                        >
                          <Lock className="h-2.5 w-2.5" strokeWidth={2.4} />
                        </span>
                      ) : (
                        <span
                          className={`absolute top-0.5 right-0.5 rounded px-1 text-[8.5px] leading-tight font-semibold tabular-nums ${
                            !canAffordBridge
                              ? isNight
                                ? 'bg-[#572c32] text-[#ffb4ab]'
                                : 'bg-[#f8dcd8] text-[#a12c20]'
                              : isNight
                                ? 'bg-[#3b3932] text-[#ffd27d]'
                                : 'bg-[#f4e4bf] text-[#8c5f18]'
                          }`}
                          aria-hidden="true"
                        >
                          {bridgeCost.credits}
                        </span>
                      )
                    )}
                    <span
                      className={`transition-transform group-hover:scale-105 ${
                        bridgeLocked ? 'grayscale-[0.35]' : ''
                      }`}
                    >
                      <BridgeIcon />
                    </span>
                    <span className="mt-1 text-[10px] leading-none font-medium tracking-[0.01em]">
                      {bridgeLocked ? `${bridgePrice}` : 'Bridge'}
                    </span>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={rotatePreview}
                title="Rotate preview 90° (R)"
                aria-label={`Rotate preview (${hud.rotationDeg} degrees)`}
                className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 transition-colors ${iconBtnText} ${iconBtnHover}`}
              >
                <span className="flex h-6 w-6 items-center justify-center">
                  <RotateCw className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
                <span className="mt-1 text-[10px] leading-none font-medium tabular-nums tracking-[0.01em]">
                  {hud.rotationDeg}°
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectTool('delete')}
                title="Delete block (Right-click or Shift+Click)"
                aria-label="Delete tool"
                aria-pressed={activeTool === 'delete'}
                className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 transition-all ${
                  activeTool === 'delete'
                    ? isNight
                      ? 'bg-[#543436] text-[#ffb8aa] shadow-[inset_0_0_0_1.5px_#e07a66]'
                      : 'bg-[#f4dcd6] text-[#9e3f30] shadow-[inset_0_0_0_1.5px_#b84b3a]'
                    : isNight
                      ? 'text-[#e5b3a3] hover:bg-[#313e56]'
                      : 'text-[#7c5347] hover:bg-[#f2eadb]'
                }`}
              >
                <span className="flex h-6 w-6 items-center justify-center">
                  <Trash2 className="h-[19px] w-[19px]" strokeWidth={1.85} />
                </span>
                <span className="mt-1 text-[10px] leading-none font-medium tracking-[0.01em]">
                  Delete
                </span>
              </button>
            </div>
          </nav>
          )}

          {/* Centered Quests Modal with dimmed backdrop */}
          {questsOpen && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) setQuestsOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Main objectives and active quests"
            >
              <div
                className={`flex max-h-[min(82vh,640px)] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl border transition-colors duration-300 ${cardSurface}`}
              >
                <div className="flex items-center justify-between px-5 pt-4 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ScrollText
                      className={`h-4 w-4 ${isNight ? 'text-[#ffd27d]' : 'text-[#9d6f2a]'}`}
                      strokeWidth={2}
                    />
                    <h2 className="font-display text-[18px] leading-none font-medium">
                      Quests & Objectives
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuestsOpen(false)}
                    aria-label="Close Quests"
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 pb-4">
                  {/* Step-by-step Main Objective Chain */}
                  {(() => {
                    const doneCount = hud.mainObjectives.filter((o) => o.done).length;
                    const total = Math.max(1, hud.mainObjectives.length);
                    const pct = Math.round((doneCount / total) * 100);
                    const firstIncompleteIdx = hud.mainObjectives.findIndex((o) => !o.done);
                    return (
                      <div
                        className={`mb-3 rounded-2xl border p-3 ${
                          isNight
                            ? 'border-[#ffd27d]/25 bg-[#1b2435]'
                            : 'border-[#c9953b]/30 bg-[#fbf3e2]'
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="text-[11px] font-semibold tracking-[0.04em] uppercase opacity-80">
                            Main Objective
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums opacity-75">
                            {doneCount}/{total}
                          </span>
                        </div>
                        <div
                          className={`mb-2.5 h-1.5 w-full overflow-hidden rounded-full ${
                            isNight ? 'bg-[#313e56]' : 'bg-[#e5d8c2]'
                          }`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              pct >= 100
                                ? 'w-full'
                                : pct >= 80
                                  ? 'w-4/5'
                                  : pct >= 60
                                    ? 'w-3/5'
                                    : pct >= 40
                                      ? 'w-2/5'
                                      : pct >= 20
                                        ? 'w-1/5'
                                        : 'w-0'
                            } ${isNight ? 'bg-[#ffd27d]' : 'bg-[#cf7458]'}`}
                          />
                        </div>
                        <ol className="flex flex-col gap-1.5">
                          {hud.mainObjectives.map((step, idx) => {
                            const isCurrent = idx === firstIncompleteIdx;
                            return (
                              <li
                                key={step.id}
                                className={`flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                                  isCurrent
                                    ? isNight
                                      ? 'bg-[#2a364d]'
                                      : 'bg-[#f4e6cc]'
                                    : ''
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold ${
                                    step.done
                                      ? isNight
                                        ? 'bg-[#2c5240] text-[#9be2b8]'
                                        : 'bg-[#dceee2] text-[#2e6b46]'
                                      : isCurrent
                                        ? 'bg-[#cf7458] text-[#fff9f2]'
                                        : isNight
                                          ? 'bg-[#2f3b52] text-[#8d9ab3]'
                                          : 'bg-[#e8dcc8] text-[#8a7a68]'
                                  }`}
                                >
                                  {step.done ? (
                                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                  ) : (
                                    idx + 1
                                  )}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-[12px] leading-snug font-medium ${
                                      step.done
                                        ? 'line-through opacity-55'
                                        : isCurrent
                                          ? 'opacity-100'
                                          : 'opacity-75'
                                    }`}
                                  >
                                    {step.label}
                                  </div>
                                  {isCurrent && (
                                    <div
                                      className={`mt-0.5 text-[10.5px] leading-tight ${
                                        isNight ? 'text-[#ffd27d]' : 'text-[#8c5a20]'
                                      }`}
                                    >
                                      {step.detail}
                                    </div>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    );
                  })()}

                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Side Quests
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isNight ? 'text-[#aeb8ca]' : 'text-[#7c6e5f]'
                      }`}
                    >
                      {hud.activeQuests.length} remaining
                    </span>
                  </div>

                  {hud.activeQuests.length === 0 ? (
                    <div
                      className={`rounded-xl px-3 py-5 text-center text-[12.5px] ${
                        isNight ? 'bg-[#1d2638] text-[#c8d2e2]' : 'bg-[#f3ebde] text-[#6d5e4f]'
                      }`}
                    >
                      All mini-quests completed!
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {hud.activeQuests.map((quest) => {
                        const pct = Math.min(
                          100,
                          Math.round((quest.progress / Math.max(1, quest.target)) * 100),
                        );
                        return (
                          <div
                            key={quest.id}
                            className={`rounded-2xl border px-3.5 py-2.5 transition-colors ${
                              quest.completed
                                ? isNight
                                  ? 'border-[#ffd27d]/45 bg-[#333c4d]'
                                  : 'border-[#c9953b]/45 bg-[#fdf2da]'
                                : isNight
                                  ? 'border-[#5a6b8c]/30 bg-[#1e2738]'
                                  : 'border-[#cbbba7]/40 bg-[#f5ede0]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[12.5px] leading-snug font-medium">
                                  {quest.title}
                                </p>
                                <p
                                  className={`mt-0.5 text-[11px] leading-snug ${
                                    isNight ? 'text-[#aeb8ca]' : 'text-[#786858]'
                                  }`}
                                >
                                  {quest.description}
                                </p>
                              </div>
                              <span
                                className={`flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                  isNight
                                    ? 'bg-[#463f33] text-[#ffd27d]'
                                    : 'bg-[#f4e4bf] text-[#a06c18]'
                                }`}
                              >
                                +{quest.reward}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="flex-1">
                                <div
                                  className={`h-1.5 w-full overflow-hidden rounded-full ${
                                    isNight ? 'bg-[#354159]' : 'bg-[#e3d7c3]'
                                  }`}
                                >
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      pct >= 100
                                        ? 'w-full'
                                        : pct >= 80
                                          ? 'w-4/5'
                                          : pct >= 75
                                            ? 'w-3/4'
                                            : pct >= 66
                                              ? 'w-2/3'
                                              : pct >= 60
                                                ? 'w-3/5'
                                                : pct >= 50
                                                  ? 'w-1/2'
                                                  : pct >= 40
                                                    ? 'w-2/5'
                                                    : pct >= 33
                                                      ? 'w-1/3'
                                                      : pct >= 25
                                                        ? 'w-1/4'
                                                        : pct >= 20
                                                          ? 'w-1/5'
                                                          : 'w-0'
                                    } ${
                                      quest.completed
                                        ? 'bg-[#cf7458]'
                                        : isNight
                                          ? 'bg-[#8db8b5]'
                                          : 'bg-[#6c9898]'
                                    }`}
                                  />
                                </div>
                              </div>
                              {quest.completed ? (
                                <button
                                  type="button"
                                  onClick={() => claimQuest(quest.id)}
                                  className="rounded-lg bg-[#cf7458] px-3 py-1 text-[11px] leading-none font-semibold text-[#fff9f2] transition-colors hover:bg-[#c06346]"
                                >
                                  Claim
                                </button>
                              ) : (
                                <span
                                  className={`text-[11px] leading-none font-medium tabular-nums ${
                                    isNight ? 'text-[#aeb8ca]' : 'text-[#786858]'
                                  }`}
                                >
                                  {quest.progress}/{quest.target}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Centered Instructions Modal */}
          {instructionsOpen && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) setInstructionsOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Controls and Instructions"
            >
              <div
                className={`flex max-h-[min(82vh,620px)] w-full max-w-[440px] flex-col overflow-hidden rounded-3xl border transition-colors duration-300 ${cardSurface}`}
              >
                <div className="flex items-center justify-between px-5 pt-4 pb-3">
                  <div className="flex items-center gap-2">
                    <Info
                      className={`h-4 w-4 ${isNight ? 'text-[#9ec9e8]' : 'text-[#437388]'}`}
                      strokeWidth={2.2}
                    />
                    <h2 className="font-display text-[18px] leading-none font-medium">
                      Controls & Guide
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInstructionsOpen(false)}
                    aria-label="Close Instructions"
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-5 text-[12px] leading-relaxed">
                  <section
                    className={`rounded-2xl border p-3 ${
                      isNight
                        ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                        : 'border-[#cbbba7]/45 bg-[#f5ede0]'
                    }`}
                  >
                    <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase opacity-75">
                      Camera & Movement
                    </h3>
                    <ul className="space-y-1 opacity-90">
                      <li><strong>WASD / Arrow keys</strong> or <strong>Middle-drag</strong> — Pan across islands</li>
                      <li><strong>Q / E</strong> or <strong>Right-drag</strong> — Orbit around the world</li>
                      <li><strong>Scroll wheel</strong> — Zoom in and out</li>
                      <li><strong>H / Home</strong> — Recenter on Main Isle</li>
                    </ul>
                  </section>

                  <section
                    className={`rounded-2xl border p-3 ${
                      isNight
                        ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                        : 'border-[#cbbba7]/45 bg-[#f5ede0]'
                    }`}
                  >
                    <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase opacity-75">
                      Building & Tools
                    </h3>
                    <ul className="space-y-1 opacity-90">
                      <li><strong>Left-click</strong> — Place blocks, trees, houses, or wonders</li>
                      <li><strong>Right-click / Shift+Click</strong> — Delete top block or bridge</li>
                      <li><strong>R</strong> — Rotate placement preview 90°</li>
                      <li><strong>1–7</strong> — Switch tools in the active dock tab</li>
                      <li><strong>Ctrl+Z / Ctrl+Y</strong> — Undo / Redo (with full refunds)</li>
                    </ul>
                  </section>

                  <section
                    className={`rounded-2xl border p-3 ${
                      isNight
                        ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                        : 'border-[#cbbba7]/45 bg-[#f5ede0]'
                    }`}
                  >
                    <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase opacity-75">
                      Bridges, Shipyard & Ocean
                    </h3>
                    <ul className="space-y-1 opacity-90">
                      <li><strong>Bridges</strong> — Connect outward from discovered land or bridges to unlock outer islands</li>
                      <li><strong>Shipyard Dock</strong> — Repair Stages 1–3, build ships, and click Set Sail to choose Main Waters or Outer Sea</li>
                      <li><strong>Sea Chart & Blueprints</strong> — Claim the Shipyard chest to unlock the Outer Sea, and check <strong>Inventory</strong> for maps & blueprints</li>
                    </ul>
                  </section>

                  <section
                    className={`rounded-2xl border p-3 ${
                      isNight
                        ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                        : 'border-[#cbbba7]/45 bg-[#f5ede0]'
                    }`}
                  >
                    <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase opacity-75">
                      Economy & Soft Cap
                    </h3>
                    <ul className="space-y-1 opacity-90">
                      <li>Unlocking any Civic or Wonder grants <strong>1 FREE</strong> build; additional copies cost 50% Credits + Wood & Stone</li>
                      <li>Up to <strong>8 trees per discovered island</strong> boost Wood income; going over triggers an Overgrown penalty (-20%)</li>
                      <li>Every discovered outer island grants <strong>+15%</strong> global Wood & Stone income</li>
                    </ul>
                  </section>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Centered Preset Build Preview Modal */}
          {presetPreviewId && (
            <PresetPreviewModal
              presetId={presetPreviewId}
              timeOfDay={timeOfDay}
              onSelectPreset={(id) => setPresetPreviewId(id)}
              onClose={() => setPresetPreviewId(null)}
            />
          )}

          {/* Centered Build Store Modal with dimmed backdrop */}
          {storeOpen && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) {
                  setStoreOpen(false);
                  setFocusedStoreItem(null);
                }
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Build Store"
            >
            <aside
              className={`flex max-h-[min(82vh,640px)] w-full max-w-[420px] flex-col overflow-hidden rounded-3xl border transition-colors duration-300 ${cardSurface}`}
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-2.5">
                <div className="flex items-center gap-2">
                  <Store
                    className={`h-4 w-4 ${isNight ? 'text-[#ffd27d]' : 'text-[#9d6f2a]'}`}
                    strokeWidth={2}
                  />
                  <h2 className="font-display text-[18px] leading-none font-medium">
                    Build Store
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStoreOpen(false);
                    setFocusedStoreItem(null);
                  }}
                  aria-label="Close Build Store"
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>

              <div
                className={`mx-4 mb-2 flex items-center justify-between rounded-xl px-3 py-2 text-[12px] ${
                  isNight ? 'bg-[#1e2738]' : 'bg-[#f2e9da]'
                }`}
              >
                <span className={isNight ? 'text-[#aeb8ca]' : 'text-[#6e5f4f]'}>
                  Your Credits
                </span>
                <span className="flex items-center gap-1 font-mono font-semibold tabular-nums">
                  <Coins
                    className={`h-3.5 w-3.5 ${isNight ? 'text-[#ffd27d]' : 'text-[#c48d2c]'}`}
                    strokeWidth={2}
                  />
                  {formatCredits(hud.credits)}
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto px-3.5 pt-1 pb-3.5">
                {STORE_ITEMS.map((item) => {
                  const owned = unlockedSet.has(item.id);
                  const reqBlueprint = getRequiredBlueprint(item.id);
                  const hasBlueprint = !reqBlueprint || blueprintSet.has(reqBlueprint);
                  const canAfford = hud.credits >= item.price && hasBlueprint;
                  const isFocused = focusedStoreItem === item.id;
                  return (
                    <div
                      key={item.id}
                      ref={(el) => {
                        storeItemRefs.current[item.id] = el;
                      }}
                      className={`flex flex-col gap-2 rounded-xl border p-2.5 transition-all ${
                        isFocused
                          ? isNight
                            ? 'border-[#ffd27d]/70 bg-[#323e54] ring-2 ring-[#ffd27d]/25'
                            : 'border-[#c9953b]/70 bg-[#fdf3de] ring-2 ring-[#c9953b]/20'
                          : isNight
                            ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                            : 'border-[#cbbba7]/45 bg-[#f6efe2]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isNight ? 'bg-[#2a354b]' : 'bg-[#ece2d0]'
                          }`}
                        >
                          {item.id === 'bridge' ? (
                            <BridgeIcon />
                          ) : (
                            <SpecialIcon id={item.id} color={hud.activeColor} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] leading-tight font-medium">
                              {item.name}
                            </span>
                            <span
                              className={`text-[10px] font-medium tracking-[0.02em] uppercase ${
                                isNight ? 'text-[#9aa8c0]' : 'text-[#877766]'
                              }`}
                            >
                              {item.category}
                            </span>
                          </div>
                          <p
                            className={`mt-0.5 text-[10.5px] leading-snug ${
                              isNight ? 'text-[#aeb8ca]' : 'text-[#756555]'
                            }`}
                          >
                            {item.description}
                          </p>
                          {reqBlueprint && !owned && (
                            <span
                              className={`mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                                hasBlueprint
                                  ? isNight
                                    ? 'bg-[#243d35] text-[#9de0bd]'
                                    : 'bg-[#e1f1e6] text-[#356c47]'
                                  : isNight
                                    ? 'bg-[#364054] text-[#9cc9e8]'
                                    : 'bg-[#e4eff5] text-[#3c6f8c]'
                              }`}
                            >
                              <MapPin className="h-2.5 w-2.5 shrink-0" strokeWidth={2.3} />
                              {hasBlueprint
                                ? 'Blueprint Salvaged'
                                : hud.blueprintHints[reqBlueprint]}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <div className="flex flex-col">
                          <span className="flex items-center gap-1 font-mono text-[11.5px] font-bold tabular-nums">
                            <Coins
                              className={`h-3.5 w-3.5 ${
                                isNight ? 'text-[#ffd27d]' : 'text-[#c48d2c]'
                              }`}
                              strokeWidth={2}
                            />
                            {formatCredits(item.price)}
                          </span>
                          <span
                            className={`mt-0.5 font-mono text-[9.5px] leading-none tabular-nums ${
                              isNight ? 'text-[#9aa8c0]' : 'text-[#7e6f5f]'
                            }`}
                          >
                            {grantsFreeCharge(item.id)
                              ? `1st FREE · then ${formatCredits(item.buildCost)} Cr · ${item.buildWood} W · ${item.buildStone} S`
                              : `${formatCredits(item.buildCost)} Cr · ${item.buildWood} W · ${item.buildStone} S per tile`}
                          </span>
                        </div>

                        {owned ? (
                          <span
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold ${
                              isNight
                                ? 'bg-[#2c4438] text-[#9ed1b1]'
                                : 'bg-[#e1eee0] text-[#456d49]'
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={2.6} />
                            Unlocked
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => purchaseItem(item.id)}
                            className={`rounded-lg px-3 py-1 text-[11px] leading-none font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                              canAfford
                                ? isNight
                                  ? 'bg-[#d47f62] text-[#fff9f2] hover:bg-[#dc8d71]'
                                  : 'bg-[#453a30] text-[#fbf6ee] hover:bg-[#5c4d40]'
                                : isNight
                                  ? 'bg-[#364259] text-[#aeb8ca]'
                                  : 'bg-[#dfd3bf] text-[#7c6e5f]'
                            }`}
                          >
                            {!hasBlueprint
                              ? 'Blueprint'
                              : canAfford
                                ? 'Unlock'
                                : 'Need more'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
            </div>
          )}

          {/* Centered Town Needs & Summary Modal */}
          {townModalOpen && (() => {
            const sim = hud.townSim;
            const barWidth = (pct: number) =>
              pct >= 98
                ? 'w-full'
                : pct >= 80
                  ? 'w-4/5'
                  : pct >= 60
                    ? 'w-3/5'
                    : pct >= 40
                      ? 'w-2/5'
                      : pct >= 15
                        ? 'w-1/5'
                        : 'w-0';
            const barTone = (pct: number) =>
              pct >= 80
                ? 'bg-[#4f9f6f]'
                : pct >= 45
                  ? 'bg-[#d99a38]'
                  : 'bg-[#c95e4c]';
            const needRows = [
              {
                key: 'housing',
                label: 'Housing',
                value: `${sim.population} / ${sim.housingCap}`,
                hint: 'Houses (+4) · Hotels (+12)',
                pct: sim.housingRatio,
                icon: <Home className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
              {
                key: 'food',
                label: 'Food Supply',
                value: `${Math.floor(sim.food)} · ${sim.netFoodPerMin >= 0 ? '+' : ''}${sim.netFoodPerMin.toFixed(1)}/m${
                  hud.weatherCropMultiplier > 1.15
                    ? ` (${hud.weatherLabel} +${Math.round((hud.weatherCropMultiplier - 1) * 100)}%)`
                    : ''
                }`,
                hint:
                  sim.fertileCropCount > 0
                    ? `${sim.fertileCropCount} fertile (2.5×) · ${sim.normalCropCount} standard plots`
                    : 'Crop Plots · 2.5× faster on Fertile Farm Island',
                pct: sim.foodRatio,
                icon: <Sprout className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
              {
                key: 'power',
                label: 'Power',
                value: `${sim.population} / ${sim.powerCap}`,
                hint: 'Windmills (+20) · Solar Grids (+30)',
                pct: sim.powerRatio,
                icon: <Zap className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
              {
                key: 'water',
                label: 'Water',
                value: `${sim.population} / ${sim.waterCap}`,
                hint: 'Water Towers (+20)',
                pct: sim.waterRatio,
                icon: <Droplets className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
              {
                key: 'health',
                label: 'Health',
                value: `${sim.population} / ${sim.healthCap}`,
                hint: 'Hospitals (+25) · prevents sickness & slows ferry/rent penalty',
                pct: sim.healthRatio,
                icon: <HeartPulse className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
              {
                key: 'education',
                label: 'Education',
                value: `${sim.population} / ${sim.educationCap}`,
                hint: 'Schools (+20) · +10% Happiness & rent bonus per tier',
                pct: sim.educationRatio,
                icon: <GraduationCap className="h-3.5 w-3.5" strokeWidth={2.1} />,
              },
            ];

            return (
              <div
                className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setTownModalOpen(false);
                }}
              >
                <aside
                  role="dialog"
                  aria-label="Town Needs & Summary"
                  className={`flex max-h-[84vh] w-[430px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border p-4 transition-colors duration-300 ${cardSurface}`}
                >
                  <div className="flex items-start justify-between gap-2 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isNight ? 'bg-[#2a4557] text-[#9fd4e8]' : 'bg-[#e1f0f6] text-[#356c85]'
                        }`}
                      >
                        <Users className="h-4.5 w-4.5" strokeWidth={2.2} />
                      </span>
                      <div>
                        <h2 className="font-display text-[17px] leading-tight font-medium">
                          Town Needs &amp; Summary
                        </h2>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              sim.status === 'thriving'
                                ? 'bg-[#4f9f6f]'
                                : sim.status === 'balanced'
                                  ? 'bg-[#d99a38]'
                                  : 'bg-[#c95e4c]'
                            }`}
                          />
                          <span className={isNight ? 'text-[#c2ccde]' : 'text-[#6c5d4e]'}>
                            {sim.status === 'thriving'
                              ? 'Thriving'
                              : sim.status === 'balanced'
                                ? 'Growing'
                                : 'Needs Attention'}{' '}
                            · {sim.happiness}% Happiness
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTownModalOpen(false)}
                      aria-label="Close town summary"
                      className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                    >
                      <X className="h-4 w-4" strokeWidth={2.2} />
                    </button>
                  </div>

                  <div className="space-y-3 overflow-y-auto pr-0.5">
                    {sim.sicknessActive && (
                      <div
                        role="alert"
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11.5px] leading-snug ${
                          isNight
                            ? 'border-[#b9534d]/60 bg-[#4b2326]/90 text-[#ffd2cc]'
                            : 'border-[#e08b82] bg-[#fdeae7] text-[#8f2d24]'
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.3} />
                        <div>
                          <span className="font-semibold">Sickness Alert:</span> Population exceeds Health capacity ({sim.population}/{sim.healthCap}). Build a Hospital to lift the -18 Happiness &amp; slower Rent/Ferry penalty.
                        </div>
                      </div>
                    )}
                    {/* Summary KPIs */}
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        className={`rounded-xl border p-2.5 ${
                          isNight ? 'border-[#384661] bg-[#1f293b]' : 'border-[#e5d9c3] bg-[#faf4e8]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                          Residents
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="font-mono text-[18px] leading-none font-semibold tabular-nums">
                            {sim.population}
                          </span>
                          <span className={`font-mono text-[11px] tabular-nums ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                            / {sim.housingCap} cap
                          </span>
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-2.5 ${
                          isNight ? 'border-[#384661] bg-[#1f293b]' : 'border-[#e5d9c3] bg-[#faf4e8]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                          Town Rent Income
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="font-mono text-[18px] leading-none font-semibold tabular-nums text-[#cf7a5d]">
                            +{sim.rentPerMin.toFixed(1)}
                          </span>
                          <span className={`text-[11px] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                            Cr/min
                          </span>
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-2.5 ${
                          isNight ? 'border-[#384661] bg-[#1f293b]' : 'border-[#e5d9c3] bg-[#faf4e8]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                          Food Balance
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span
                            className={`font-mono text-[15px] leading-none tabular-nums ${
                              sim.netFoodPerMin >= 0
                                ? 'font-semibold text-[#4f9f6f]'
                                : 'font-bold text-[#c95e4c]'
                            }`}
                          >
                            {sim.netFoodPerMin >= 0 ? '+' : ''}
                            {sim.netFoodPerMin.toFixed(1)}/m
                          </span>
                          <span className={`font-mono text-[10.5px] tabular-nums ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                            ({sim.foodPerMin.toFixed(1)} in)
                          </span>
                        </div>
                      </div>
                      <div
                        className={`rounded-xl border p-2.5 ${
                          isNight ? 'border-[#384661] bg-[#1f293b]' : 'border-[#e5d9c3] bg-[#faf4e8]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold uppercase tracking-[0.04em] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                          Peak Population
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="font-mono text-[18px] leading-none font-semibold tabular-nums">
                            {sim.peakPopulation}
                          </span>
                          <span className={`text-[10.5px] ${isNight ? 'text-[#9aa7bd]' : 'text-[#877562]'}`}>
                            {sim.prestigeMult > 1 ? `· ${sim.prestigeMult}× prestige` : 'record'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 6 Town Need Bars */}
                    <div className="space-y-2.5 pt-1">
                      {needRows.map((row) => (
                        <div
                          key={row.key}
                          className={`rounded-xl border px-3 py-2 ${
                            isNight ? 'border-[#334059] bg-[#222d40]' : 'border-[#e8dcc6] bg-[#fdf9f0]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <span className={isNight ? 'text-[#9fd4e8]' : 'text-[#437388]'}>
                                {row.icon}
                              </span>
                              {row.label}
                            </span>
                            <span className="text-[11.5px] font-medium tabular-nums">
                              {row.value}
                            </span>
                          </div>
                          <div
                            className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${
                              isNight ? 'bg-[#354159]' : 'bg-[#e3d7c3]'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barWidth(row.pct)} ${barTone(row.pct)}`}
                            />
                          </div>
                          <div
                            className={`mt-1 text-[10px] leading-snug ${
                              isNight ? 'text-[#9fb0c4]' : 'text-[#7b6c5c]'
                            }`}
                          >
                            {row.hint}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Amenities & Settler Ferry status */}
                    <div
                      className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
                        sim.missingNeeds.length === 0
                          ? isNight
                            ? 'border-[#346148] bg-[#1e352a] text-[#a7e6bf]'
                            : 'border-[#b9e0c6] bg-[#edf9f1] text-[#265f3d]'
                          : isNight
                            ? 'border-[#5a4630] bg-[#33291e] text-[#ffd491]'
                            : 'border-[#e6cfa2] bg-[#fef6e4] text-[#7a5315]'
                      }`}
                    >
                      {sim.missingNeeds.length === 0 ? (
                        <span>
                          All town needs met! Settler Ferries will periodically arrive at the Shipyard dock ({sim.cafeCount} Café{sim.cafeCount === 1 ? '' : 's'}, {sim.parkCount} Park{sim.parkCount === 1 ? '' : 's'}).
                        </span>
                      ) : (
                        <ul className="space-y-1">
                          {sim.missingNeeds.map((msg, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2.2} />
                              <span>{msg}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </aside>
              </div>
            );
          })()}

          {/* Centered Inventory Modal (Maps, Ship Blueprints, Landmark Blueprints, Vessels & Relics) */}
          {inventoryOpen && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setInventoryOpen(false);
              }}
            >
              <aside
                role="dialog"
                aria-label="Inventory"
                className={`flex max-h-[82vh] w-[420px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border p-4 transition-colors duration-300 ${cardSurface}`}
              >
                <div className="flex items-start justify-between gap-2 pb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isNight ? 'bg-[#2a4557] text-[#9fd4e8]' : 'bg-[#e1f0f6] text-[#356c85]'
                      }`}
                    >
                      <Backpack className="h-4 w-4" strokeWidth={2.2} />
                    </span>
                    <div>
                      <h2 className="font-display text-[17px] leading-tight font-medium">
                        Inventory
                      </h2>
                      <p
                        className={`mt-0.5 text-[11px] leading-none ${
                          isNight ? 'text-[#aeb8ca]' : 'text-[#786858]'
                        }`}
                      >
                        Maps, blueprints, vessels & salvaged relics
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInventoryOpen(false)}
                    aria-label="Close Inventory"
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${iconBtnText} ${iconBtnHover}`}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>

                <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
                  {/* Maps */}
                  <section>
                    <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Maps
                    </h3>
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        hud.hasSeaChart
                          ? isNight
                            ? 'border-[#8fd0e6]/45 bg-[#243b49]'
                            : 'border-[#5a94a8]/45 bg-[#e7f3f7]'
                          : isNight
                            ? 'border-[#5a6b8c]/25 bg-[#1a2232]/70 opacity-60'
                            : 'border-[#cbbba7]/35 bg-[#f2ebe0]/70 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            hud.hasSeaChart
                              ? isNight
                                ? 'bg-[#31556a] text-[#a7e6fc]'
                                : 'bg-[#d0e9f2] text-[#28637d]'
                              : isNight
                                ? 'bg-[#2a3345] text-[#8492a8]'
                                : 'bg-[#e3dacb] text-[#958574]'
                          }`}
                        >
                          <MapIcon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <div>
                          <p className="text-[12px] leading-tight font-semibold">
                            Sea Chart (Outer Sea)
                          </p>
                          <p className="mt-0.5 text-[10px] leading-snug opacity-75">
                            {hud.hasSeaChart
                              ? 'Unlocks uncharted Outer Sea expeditions'
                              : 'Found in the Abandoned Shipyard chest'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                          hud.hasSeaChart
                            ? isNight
                              ? 'bg-[#2c4438] text-[#9ed1b1]'
                              : 'bg-[#dfeee0] text-[#456d49]'
                            : isNight
                              ? 'bg-[#2a3345] text-[#8f9cb2]'
                              : 'bg-[#e4dacb] text-[#7c6d5d]'
                        }`}
                      >
                        {hud.hasSeaChart ? 'Owned' : 'Missing'}
                      </span>
                    </div>
                  </section>

                  {/* Ship Blueprints */}
                  <section>
                    <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Ship Blueprints
                    </h3>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {(
                        [
                          { id: 'sloop' as BlueprintId, name: 'Sailboat Blueprint', hint: 'Sunken Wreck in Main Waters' },
                          { id: 'clipper' as BlueprintId, name: 'Clipper Blueprint', hint: 'Wreck in Outer Sea' },
                        ] as const
                      ).map((bp) => {
                        const owned = blueprintSet.has(bp.id);
                        return (
                          <div
                            key={bp.id}
                            className={`rounded-xl border px-2.5 py-2 ${
                              owned
                                ? isNight
                                  ? 'border-[#8fd0e6]/45 bg-[#243b49]'
                                  : 'border-[#5a94a8]/45 bg-[#e7f3f7]'
                                : isNight
                                  ? 'border-[#5a6b8c]/25 bg-[#1a2232]/70 opacity-60'
                                  : 'border-[#cbbba7]/35 bg-[#f2ebe0]/70 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11.5px] font-semibold">{bp.name}</span>
                              {owned ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#5aa56a]" strokeWidth={2.5} />
                              ) : (
                                <Lock className="h-3 w-3 shrink-0 opacity-65" strokeWidth={2} />
                              )}
                            </div>
                            <p className="mt-0.5 text-[9.5px] leading-snug opacity-75">
                              {owned ? 'Ready at Shipyard Drydock' : bp.hint}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Landmark Blueprints */}
                  <section>
                    <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Landmark Blueprints
                    </h3>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {(
                        [
                          { id: 'eiffel' as BlueprintId, name: 'Eiffel Tower Blueprint', hint: 'Outer Sea · Ruin Island' },
                          { id: 'taj' as BlueprintId, name: 'Taj Mahal Blueprint', hint: 'Outer Sea · Relic Site' },
                        ] as const
                      ).map((bp) => {
                        const owned = blueprintSet.has(bp.id);
                        return (
                          <div
                            key={bp.id}
                            className={`rounded-xl border px-2.5 py-2 ${
                              owned
                                ? isNight
                                  ? 'border-[#ffd27d]/45 bg-[#3f382d]'
                                  : 'border-[#c9953b]/45 bg-[#f8edd5]'
                                : isNight
                                  ? 'border-[#5a6b8c]/25 bg-[#1a2232]/70 opacity-60'
                                  : 'border-[#cbbba7]/35 bg-[#f2ebe0]/70 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11.5px] font-semibold">{bp.name}</span>
                              {owned ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#5aa56a]" strokeWidth={2.5} />
                              ) : (
                                <Lock className="h-3 w-3 shrink-0 opacity-65" strokeWidth={2} />
                              )}
                            </div>
                            <p className="mt-0.5 text-[9.5px] leading-snug opacity-75">
                              {owned ? 'Unlockable in Build Store' : bp.hint}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Vessels */}
                  <section>
                    <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Vessels
                    </h3>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SHIP_DEFS.map((ship) => {
                        const owned = ownedShipsSet.has(ship.id);
                        return (
                          <div
                            key={ship.id}
                            className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center ${
                              owned
                                ? isNight
                                  ? 'border-[#8fd0e6]/45 bg-[#243b49]'
                                  : 'border-[#5a94a8]/45 bg-[#e7f3f7]'
                                : isNight
                                  ? 'border-[#5a6b8c]/25 bg-[#1a2232]/70 opacity-55'
                                  : 'border-[#cbbba7]/35 bg-[#f2ebe0]/70 opacity-60'
                            }`}
                          >
                            <Ship className="mb-1 h-4 w-4 opacity-80" strokeWidth={2} />
                            <span className="text-[10.5px] leading-tight font-semibold">
                              {ship.id === 'skiff' ? 'Skiff' : ship.id === 'sloop' ? 'Sloop' : 'Clipper'}
                            </span>
                            <span className="mt-0.5 text-[9px] opacity-70">
                              {owned ? (hud.activeShip === ship.id ? 'Active' : 'Owned') : 'Locked'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Salvaged Sites & Relics */}
                  <section>
                    <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase opacity-70">
                      Salvaged Sites
                    </h3>
                    {hud.salvagedPois.length === 0 ? (
                      <p
                        className={`rounded-xl border px-3 py-2 text-[10.5px] opacity-65 ${
                          isNight
                            ? 'border-[#5a6b8c]/25 bg-[#1a2232]/60'
                            : 'border-[#cbbba7]/35 bg-[#f2ebe0]/60'
                        }`}
                      >
                        No sites salvaged yet. Sail into the mist to uncover what lies beyond.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'poi-main-wreck', label: 'Sunken Wreck (Main)' },
                            { id: 'poi-buoy', label: 'Market Buoy' },
                            { id: 'poi-clipper-wreck', label: 'Clipper Wreck' },
                            { id: 'poi-atoll', label: 'Volcanic Atoll' },
                            { id: 'poi-ruin', label: 'Distant Ruin Island' },
                            { id: 'poi-relic', label: 'Deep-Sea Relic Site' },
                          ] as const
                        )
                          .filter((site) => hud.salvagedPois.includes(site.id))
                          .map((site) => (
                            <div
                              key={site.id}
                              className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-medium ${
                                isNight
                                  ? 'border-[#8fd0e6]/35 bg-[#243742]'
                                  : 'border-[#5a94a8]/35 bg-[#e9f4f7]'
                              }`}
                            >
                              <span className="truncate">{site.label}</span>
                              <Check className="h-3 w-3 shrink-0 text-[#5aa56a]" strokeWidth={2.5} />
                            </div>
                          ))}
                      </div>
                    )}
                  </section>
                </div>
              </aside>
            </div>
          )}

          {/* Compact Abandoned Shipyard Repairs, Build Ship Drydock & Destination Picker Modal */}
          {shipyardOpen && (
            <div
              className="fixed inset-0 z-30 flex items-center justify-center bg-[#121722]/60 p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setShipyardOpen(false);
                  setSailPickerOpen(false);
                }
              }}
            >
            <aside
              role="dialog"
              aria-label="Shipyard and Drydock"
              className={`flex max-h-[84vh] w-[368px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border p-4 transition-colors duration-300 ${cardSurface}`}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isNight ? 'bg-[#36445f] text-[#ffd285]' : 'bg-[#f3e3c6] text-[#9b6028]'
                    }`}
                  >
                    {shipyardTab === 'drydock' ? (
                      <Ship className="h-4 w-4" strokeWidth={2.2} />
                    ) : (
                      <Anchor className="h-4 w-4" strokeWidth={2.2} />
                    )}
                  </span>
                  <div>
                    <h2 className="font-display text-[17px] leading-tight font-medium">
                      {shipyardTab === 'drydock'
                        ? sailPickerOpen
                          ? 'Choose Destination'
                          : 'Ship Drydock'
                        : 'Abandoned Shipyard'}
                    </h2>
                    <p
                      className={`mt-0.5 text-[11px] leading-none ${
                        isNight ? 'text-[#aeb8ca]' : 'text-[#786858]'
                      }`}
                    >
                      Stage {hud.shipyardStage}/3
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShipyardOpen(false);
                    setSailPickerOpen(false);
                  }}
                  aria-label="Close Shipyard dialog"
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${iconBtnText} ${iconBtnHover}`}
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>

              {hud.shipyardStage >= 2 && (
                <div className="mb-2.5 flex items-center gap-1 rounded-xl bg-black/5 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShipyardTab('drydock');
                      setSailPickerOpen(false);
                    }}
                    className={`flex-1 rounded-lg py-1 text-[11.5px] font-semibold transition-colors ${
                      shipyardTab === 'drydock'
                        ? isNight
                          ? 'bg-[#36445f] text-[#ffd285]'
                          : 'bg-[#fbf6ee] text-[#453a30] shadow-xs'
                        : isNight
                          ? 'text-[#aeb8ca] hover:bg-[#2f3b54]'
                          : 'text-[#7c6e5f] hover:bg-[#efe4cf]/60'
                    }`}
                  >
                    Build Ship
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShipyardTab('repairs');
                      setSailPickerOpen(false);
                    }}
                    className={`flex-1 rounded-lg py-1 text-[11.5px] font-semibold transition-colors ${
                      shipyardTab === 'repairs'
                        ? isNight
                          ? 'bg-[#36445f] text-[#ffd285]'
                          : 'bg-[#fbf6ee] text-[#453a30] shadow-xs'
                        : isNight
                          ? 'text-[#aeb8ca] hover:bg-[#2f3b54]'
                          : 'text-[#7c6e5f] hover:bg-[#efe4cf]/60'
                    }`}
                  >
                    Repairs ({hud.shipyardStage}/3)
                  </button>
                </div>
              )}

              {shipyardTab === 'drydock' && hud.shipyardStage >= 2 ? (
                sailPickerOpen && hud.activeShip ? (
                  <div className="flex flex-col gap-2.5">
                    <p
                      className={`text-[11px] leading-snug ${
                        isNight ? 'text-[#b5bfd1]' : 'text-[#736353]'
                      }`}
                    >
                      Launching in <strong>{getShipDef(hud.activeShip).name}</strong>. Pick waters to explore:
                    </p>

                    <button
                      type="button"
                      onClick={() => launchSailMode('main')}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                        isNight
                          ? 'border-[#8fd0e6]/45 bg-[#223544] hover:bg-[#2b4356]'
                          : 'border-[#5a94a8]/45 bg-[#e8f4f8] hover:bg-[#d8ecf3]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isNight ? 'bg-[#315267] text-[#9ee3fb]' : 'bg-[#cde8f2] text-[#2a657f]'
                        }`}
                      >
                        <Compass className="h-4 w-4" strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12.5px] font-semibold">Main Waters</span>
                          <span className="text-[10px] font-medium opacity-75">
                            Mild Chop
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug opacity-80">
                          Home archipelago &amp; nearby Sunken Wreck holding the Sailboat Blueprint.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!hud.hasSeaChart}
                      onClick={() => launchSailMode('outer')}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                        hud.hasSeaChart
                          ? isNight
                            ? 'border-[#ffd27d]/45 bg-[#363129] hover:bg-[#443d32]'
                            : 'border-[#c9953b]/45 bg-[#fbf1db] hover:bg-[#f4e4c1]'
                          : isNight
                            ? 'border-[#5a6b8c]/30 bg-[#1a2232]'
                            : 'border-[#cbbba7]/40 bg-[#f1e9dd]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          hud.hasSeaChart
                            ? isNight
                              ? 'bg-[#4f4330] text-[#ffd27d]'
                              : 'bg-[#f0dab0] text-[#966318]'
                            : isNight
                              ? 'bg-[#2a3345] text-[#8492a8]'
                              : 'bg-[#e3dacb] text-[#958574]'
                        }`}
                      >
                        {hud.hasSeaChart ? (
                          <MapIcon className="h-4 w-4" strokeWidth={2.2} />
                        ) : (
                          <Lock className="h-4 w-4" strokeWidth={2.2} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12.5px] font-semibold">
                            Outer Sea · Uncharted Islands
                          </span>
                          <span className="text-[10px] font-medium opacity-75">
                            {hud.hasSeaChart ? 'Rough Seas' : 'Locked'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug opacity-80">
                          {hud.hasSeaChart
                            ? 'Distant reefs, Clipper Wreck, Volcanic Atoll, Ruins & Landmark Blueprints.'
                            : 'Requires the Sea Chart from the Abandoned Shipyard treasure chest.'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSailPickerOpen(false)}
                      className={`mt-0.5 h-8 w-full rounded-xl text-[11.5px] font-medium transition-colors ${iconBtnText} ${iconBtnHover}`}
                    >
                      Back to Drydock
                    </button>
                  </div>
                ) : (
                <div className="flex flex-col gap-2 overflow-y-auto pr-0.5">
                  {SHIP_DEFS.map((ship) => {
                    const owned = ownedShipsSet.has(ship.id);
                    const isActive = hud.activeShip === ship.id;
                    const reqBp = ship.requiredBlueprint ?? null;
                    const hasBp = !reqBp || blueprintSet.has(reqBp);
                    const hasCredits = hud.credits >= ship.credits;
                    const hasWood = hud.wood >= ship.wood;
                    const hasStone = hud.stone >= ship.stone;
                    const canAfford = hasCredits && hasWood && hasStone;
                    const canBuild = hasBp && canAfford;

                    return (
                      <div
                        key={ship.id}
                        className={`rounded-xl border p-2.5 transition-colors ${
                          isActive
                            ? isNight
                              ? 'border-[#8fd0e6]/55 bg-[#263947]'
                              : 'border-[#5a94a8]/55 bg-[#e8f4f7]'
                            : !hasBp && !owned
                              ? isNight
                                ? 'border-[#5a6b8c]/25 bg-[#1a2232]/85 opacity-80'
                                : 'border-[#cbbba7]/40 bg-[#f2ebe0]/85 opacity-85'
                              : isNight
                                ? 'border-[#5a6b8c]/35 bg-[#1e2738]'
                                : 'border-[#cbbba7]/45 bg-[#f5ede0]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[12.5px] leading-snug font-semibold">
                              {ship.name}
                            </p>
                            <p
                              className={`mt-0.5 text-[10.5px] leading-snug ${
                                isNight ? 'text-[#b5bfd1]' : 'text-[#736353]'
                              }`}
                            >
                              {ship.description}
                            </p>
                            <p
                              className={`mt-1 text-[10px] font-medium ${
                                isNight ? 'text-[#9ec9de]' : 'text-[#437286]'
                              }`}
                            >
                              Speed: {ship.speedLabel} · Fog Reveal: {ship.revealLabel}
                            </p>
                            {!owned && !hasBp && reqBp && (
                              <p
                                className={`mt-1 flex items-center gap-1 text-[10px] font-medium ${
                                  isNight ? 'text-[#f3b5a4]' : 'text-[#9b4f3a]'
                                }`}
                              >
                                <Lock className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                                <span>
                                  Requires {reqBp === 'sloop' ? 'Sailboat' : 'Clipper'} Blueprint — {ship.blueprintHint}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          {owned ? (
                            <span
                              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                isNight
                                  ? 'bg-[#2c4438] text-[#9ed1b1]'
                                  : 'bg-[#dfeee0] text-[#456d49]'
                              }`}
                            >
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                              {isActive ? 'Equipped' : 'Owned'}
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold tabular-nums">
                              <span
                                className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                  hasCredits
                                    ? isNight
                                      ? 'bg-[#463f33] text-[#ffd27d]'
                                      : 'bg-[#f4e4bf] text-[#9b6612]'
                                    : isNight
                                      ? 'bg-[#493239] text-[#f3a89a]'
                                      : 'bg-[#f4ddd8] text-[#a64a38]'
                                }`}
                              >
                                <Coins className="h-3 w-3" strokeWidth={2} />
                                {ship.credits}
                              </span>
                              <span
                                className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                  hasWood
                                    ? isNight
                                      ? 'bg-[#2c3f31] text-[#b7d69c]'
                                      : 'bg-[#e3eee0] text-[#49703c]'
                                    : isNight
                                      ? 'bg-[#493239] text-[#f3a89a]'
                                      : 'bg-[#f4ddd8] text-[#a64a38]'
                                }`}
                              >
                                <Trees className="h-3 w-3" strokeWidth={2} />
                                {ship.wood}
                              </span>
                              {ship.stone > 0 && (
                                <span
                                  className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                    hasStone
                                      ? isNight
                                        ? 'bg-[#313d4d] text-[#cbd5e1]'
                                        : 'bg-[#e6e7ea] text-[#4e5760]'
                                      : isNight
                                        ? 'bg-[#493239] text-[#f3a89a]'
                                        : 'bg-[#f4ddd8] text-[#a64a38]'
                                  }`}
                                >
                                  <Hexagon className="h-3 w-3" strokeWidth={2} />
                                  {ship.stone}
                                </span>
                              )}
                            </div>
                          )}

                          {owned ? (
                            isActive ? (
                              <button
                                type="button"
                                onClick={() => setSailPickerOpen(true)}
                                className="flex items-center gap-1 rounded-lg bg-[#4d859c] px-2.5 py-1 text-[10.5px] leading-none font-semibold text-[#f8fcff] transition-colors hover:bg-[#3f7287]"
                              >
                                <Navigation className="h-3 w-3" strokeWidth={2.2} />
                                Set Sail
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => selectShip(ship.id)}
                                className={`rounded-lg px-2.5 py-1 text-[10.5px] leading-none font-semibold transition-colors ${
                                  isNight
                                    ? 'bg-[#354159] text-[#e5ded4] hover:bg-[#42516e]'
                                    : 'bg-[#e1d5c2] text-[#453a30] hover:bg-[#d5c6ae]'
                                }`}
                              >
                                Select
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={!canBuild}
                              onClick={() => buildShip(ship.id)}
                              className={`rounded-lg px-2.5 py-1 text-[10.5px] leading-none font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                canBuild
                                  ? 'bg-[#cf7458] text-[#fff9f2] hover:bg-[#be6246]'
                                  : isNight
                                    ? 'bg-[#354159] text-[#aeb8ca]'
                                    : 'bg-[#e1d5c2] text-[#786858]'
                              }`}
                            >
                              {hasBp ? 'Build' : 'Blueprint Locked'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {hud.activeShip && (
                    <button
                      type="button"
                      onClick={() => setSailPickerOpen(true)}
                      className="mt-1 flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#4d859c] text-[12px] font-semibold text-[#f8fcff] transition-colors hover:bg-[#3e7085]"
                    >
                      <Navigation className="h-3.5 w-3.5" strokeWidth={2.2} />
                      <span>Set Sail ({getShipDef(hud.activeShip).name})</span>
                    </button>
                  )}
                </div>
                )
              ) : (
                <>
                  {!hud.shipyardDiscovered && (
                    <div
                      className={`mb-2.5 flex items-center gap-2 rounded-xl border px-3 py-2 text-[11.5px] ${
                        isNight
                          ? 'border-[#5a6b8c]/40 bg-[#1d2638] text-[#c7d1e3]'
                          : 'border-[#cbbba7]/50 bg-[#f3ebde] text-[#6d5c4c]'
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={2} />
                      <span>Connect a Bridge to reach this island before repairing.</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {SHIPYARD_STAGES.map((st) => {
                      const done = hud.shipyardStage >= st.stage;
                      const isNext = hud.shipyardStage + 1 === st.stage;
                      const hasCredits = hud.credits >= st.credits;
                      const hasWood = hud.wood >= st.wood;
                      const hasStone = hud.stone >= st.stone;
                      const canAfford = hasCredits && hasWood && hasStone;

                      return (
                        <div
                          key={st.stage}
                          className={`rounded-xl border p-2.5 transition-colors ${
                            done
                              ? isNight
                                ? 'border-[#6da88a]/45 bg-[#233630]'
                                : 'border-[#89b186]/50 bg-[#ebf4e9]'
                              : isNext
                                ? isNight
                                  ? 'border-[#ffd27d]/55 bg-[#2f3a4f]'
                                  : 'border-[#c9953b]/55 bg-[#fdf3de]'
                                : isNight
                                  ? 'border-[#5a6b8c]/30 bg-[#1e2738] opacity-70'
                                  : 'border-[#cbbba7]/40 bg-[#f5ede0] opacity-75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[12px] leading-snug font-semibold">
                                Stage {st.stage}: {st.title}
                              </p>
                              <p
                                className={`mt-0.5 text-[10.5px] leading-snug ${
                                  isNight ? 'text-[#b5bfd1]' : 'text-[#736353]'
                                }`}
                              >
                                {st.description}
                              </p>
                            </div>
                            {done && (
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                  isNight
                                    ? 'bg-[#355a48] text-[#a5e0bb]'
                                    : 'bg-[#d4e8d2] text-[#3c6b42]'
                                }`}
                              >
                                <Check className="h-3 w-3" strokeWidth={2.6} />
                              </span>
                            )}
                          </div>

                          {!done && (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold tabular-nums">
                                {st.credits > 0 && (
                                  <span
                                    className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                      hasCredits
                                        ? isNight
                                          ? 'bg-[#463f33] text-[#ffd27d]'
                                          : 'bg-[#f4e4bf] text-[#9b6612]'
                                        : isNight
                                          ? 'bg-[#493239] text-[#f3a89a]'
                                          : 'bg-[#f4ddd8] text-[#a64a38]'
                                    }`}
                                  >
                                    <Coins className="h-3 w-3" strokeWidth={2} />
                                    {st.credits}
                                  </span>
                                )}
                                {st.wood > 0 && (
                                  <span
                                    className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                      hasWood
                                        ? isNight
                                          ? 'bg-[#2c3f31] text-[#b7d69c]'
                                          : 'bg-[#e3eee0] text-[#49703c]'
                                        : isNight
                                          ? 'bg-[#493239] text-[#f3a89a]'
                                          : 'bg-[#f4ddd8] text-[#a64a38]'
                                    }`}
                                  >
                                    <Trees className="h-3 w-3" strokeWidth={2} />
                                    {st.wood}
                                  </span>
                                )}
                                {st.stone > 0 && (
                                  <span
                                    className={`flex items-center gap-0.5 rounded-md px-1.5 py-0.5 ${
                                      hasStone
                                        ? isNight
                                          ? 'bg-[#313d4d] text-[#cbd5e1]'
                                          : 'bg-[#e6e7ea] text-[#4e5760]'
                                        : isNight
                                          ? 'bg-[#493239] text-[#f3a89a]'
                                          : 'bg-[#f4ddd8] text-[#a64a38]'
                                    }`}
                                  >
                                    <Hexagon className="h-3 w-3" strokeWidth={2} />
                                    {st.stone}
                                  </span>
                                )}
                              </div>

                              {isNext && (
                                <button
                                  type="button"
                                  disabled={!hud.shipyardDiscovered || !canAfford}
                                  onClick={repairShipyardStage}
                                  className={`rounded-lg px-2.5 py-1 text-[10.5px] leading-none font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                    hud.shipyardDiscovered && canAfford
                                      ? 'bg-[#cf7458] text-[#fff9f2] hover:bg-[#be6246]'
                                      : isNight
                                        ? 'bg-[#354159] text-[#aeb8ca]'
                                        : 'bg-[#e1d5c2] text-[#786858]'
                                  }`}
                                >
                                  Repair
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </aside>
            </div>
          )}

          {/* Ocean Salvage & Blueprint Discovery Pop-Up */}
          {salvagePopup && (
            <div
              role="dialog"
              aria-label={salvagePopup.name}
              className={`fixed top-1/2 left-1/2 z-30 w-[312px] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-4 transition-colors duration-300 ${cardSurface}`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    salvagePopup.blueprint
                      ? isNight
                        ? 'bg-[#2a4254] text-[#9be4ff]'
                        : 'bg-[#e0f2fa] text-[#2f728f]'
                      : isNight
                        ? 'bg-[#463f33] text-[#ffd27d]'
                        : 'bg-[#f6e7c5] text-[#a56f18]'
                  }`}
                >
                  {salvagePopup.blockedByTier ? (
                    <Lock className="h-4 w-4" strokeWidth={2.2} />
                  ) : salvagePopup.blueprint ? (
                    <Sparkles className="h-4 w-4" strokeWidth={2.2} />
                  ) : (
                    <MapPin className="h-4 w-4" strokeWidth={2.2} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-[17px] leading-tight font-medium">
                    {salvagePopup.name}
                  </h3>
                  <p
                    className={`mt-0.5 text-[11px] leading-snug ${
                      isNight ? 'text-[#b5bfd1]' : 'text-[#736353]'
                    }`}
                  >
                    {salvagePopup.description}
                  </p>
                </div>
              </div>

              {salvagePopup.blockedByTier ? (
                <div
                  className={`mt-3 rounded-xl px-3 py-2 text-[11.5px] font-medium ${
                    isNight ? 'bg-[#363142] text-[#f3b5a4]' : 'bg-[#f5e3df] text-[#8d4536]'
                  }`}
                >
                  Upgrade to a{' '}
                  {salvagePopup.blockedByTier === 3
                    ? 'Expedition Clipper'
                    : 'Sloop / Sailboat'}{' '}
                  at the Drydock to salvage this site.
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
                  {salvagePopup.credits > 0 && (
                    <span
                      className={`flex items-center gap-1 rounded-lg px-2 py-1 ${
                        isNight ? 'bg-[#463f33] text-[#ffd27d]' : 'bg-[#f4e4bf] text-[#9b6612]'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" strokeWidth={2} />+{salvagePopup.credits}
                    </span>
                  )}
                  {salvagePopup.wood > 0 && (
                    <span
                      className={`flex items-center gap-1 rounded-lg px-2 py-1 ${
                        isNight ? 'bg-[#2c3f31] text-[#b7d69c]' : 'bg-[#e3eee0] text-[#49703c]'
                      }`}
                    >
                      <Trees className="h-3.5 w-3.5" strokeWidth={2} />+{salvagePopup.wood}
                    </span>
                  )}
                  {salvagePopup.stone > 0 && (
                    <span
                      className={`flex items-center gap-1 rounded-lg px-2 py-1 ${
                        isNight ? 'bg-[#313d4d] text-[#cbd5e1]' : 'bg-[#e6e7ea] text-[#4e5760]'
                      }`}
                    >
                      <Hexagon className="h-3.5 w-3.5" strokeWidth={2} />+{salvagePopup.stone}
                    </span>
                  )}
                  {salvagePopup.blueprint && (
                    <span
                      className={`flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 ${
                        isNight ? 'bg-[#243d4d] text-[#9ce5ff]' : 'bg-[#def1fa] text-[#2a6d8a]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                      <span>
                        {salvagePopup.blueprint === 'sloop'
                          ? 'Sailboat Blueprint Recovered!'
                          : salvagePopup.blueprint === 'clipper'
                            ? 'Clipper Blueprint Recovered!'
                            : salvagePopup.blueprint === 'eiffel'
                              ? 'Eiffel Tower Blueprint Recovered!'
                              : 'Taj Mahal Blueprint Recovered!'}
                      </span>
                    </span>
                  )}
                  {(salvagePopup.blueprintNeedsTier || salvagePopup.blueprintNeedsClipper) && (
                    <span
                      className={`w-full rounded-lg px-2.5 py-1.5 text-[10.5px] font-medium ${
                        isNight ? 'bg-[#2c364b] text-[#9ec9de]' : 'bg-[#e6f1f6] text-[#3d6c82]'
                      }`}
                    >
                      Return with the{' '}
                      {salvagePopup.blueprintNeedsTier === 2
                        ? 'Sloop / Sailboat'
                        : 'Expedition Clipper'}{' '}
                      to recover this blueprint!
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setSalvagePopup(null)}
                className="mt-3.5 h-8 w-full rounded-xl bg-[#4d859c] text-[12px] font-semibold text-[#f8fcff] transition-colors hover:bg-[#3f7287]"
              >
                {salvagePopup.blockedByTier ? 'Got it' : 'Continue Voyage'}
              </button>
            </div>
          )}

          {/* New Game Confirmation Modal (mode-aware) */}
          {newGameConfirmOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Start new game"
              className={`fixed top-1/2 left-1/2 z-40 w-[310px] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-4 ${cardSurface}`}
            >
              <h2 className="font-display text-[17px] leading-tight font-medium">
                {isCreative ? 'Reset Creative World?' : 'Start New Game?'}
              </h2>
              <p
                className={`mt-1.5 text-[12px] leading-snug ${
                  isNight ? 'text-[#b5bfd1]' : 'text-[#6e5e4e]'
                }`}
              >
                {isCreative
                  ? 'Clear all placed blocks and bridges on a fresh set of 4 pastel scenic islands. Your Life Sim save stays safe.'
                  : 'Your current Life Sim island, credits, ships, and progress will be reset on a freshly scattered random archipelago. Your Creative save stays safe.'}
              </p>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewGameConfirmOpen(false)}
                  className={`h-8 rounded-xl px-3 text-[12px] font-medium transition-colors ${iconBtnText} ${iconBtnHover}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmNewGame}
                  className="h-8 rounded-xl bg-[#cf7458] px-3.5 text-[12px] font-semibold text-[#fff9f2] transition-colors hover:bg-[#bc6347]"
                >
                  {isCreative ? 'Reset World' : 'Start Fresh'}
                </button>
              </div>
            </div>
          )}

          {/* Pastel Dual Mode Selector Overlay (Start Screen & Menu Switcher) */}
          {modeSelectorOpen && (() => {
            const hasCampaignSave = hasAnySave('campaign');
            const hasCreativeSave = hasAnySave('creative');
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Select game mode"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#121722]/45 p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget && hasEnteredMode) {
                    setModeSelectorOpen(false);
                  }
                }}
              >
                <div
                  className={`relative w-full max-w-[660px] rounded-3xl border p-6 transition-colors duration-300 ${
                    isNight
                      ? 'border-[#5a6b8c]/55 bg-[#20293b]/95 text-[#f0eae0] shadow-[0_24px_60px_-20px_rgba(6,10,20,0.75)]'
                      : 'border-[#c8b7a2]/65 bg-[#fbf6ee]/95 text-[#453a30] shadow-[0_24px_60px_-20px_rgba(64,48,32,0.38)]'
                  }`}
                >
                  {hasEnteredMode && (
                    <button
                      type="button"
                      onClick={() => setModeSelectorOpen(false)}
                      aria-label="Close menu"
                      className={`absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnText} ${iconBtnHover}`}
                    >
                      <X className="h-4 w-4" strokeWidth={2.2} />
                    </button>
                  )}

                  <div className="mb-5 flex flex-col items-center text-center">
                    <div className="mb-2 flex items-center gap-2.5">
                      <svg
                        width="28"
                        height="28"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path d="M12 3.5L20 8L12 12.5L4 8L12 3.5Z" fill="#9FB88F" />
                        <path d="M4 8L12 12.5V20L4 15.5V8Z" fill="#CF7A5D" />
                        <path d="M20 8L12 12.5V20L20 15.5V8Z" fill="#C9B9A6" />
                      </svg>
                      <h2 className="font-display text-[28px] leading-none font-medium tracking-[-0.02em]">
                        Terrace Isle
                      </h2>
                    </div>
                    <p
                      className={`max-w-md text-[13px] leading-snug ${
                        isNight ? 'text-[#b5bfd1]' : 'text-[#6e5e4e]'
                      }`}
                    >
                      Choose your island experience. Each mode keeps its own separate save so you can switch freely anytime.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {/* Island Life Sim (Campaign) */}
                    <button
                      type="button"
                      onClick={() => handleSelectMode('campaign')}
                      className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                        isNight
                          ? 'border-[#6f83a8]/45 bg-[#283349] hover:border-[#ffd27d]/70 hover:bg-[#2f3c56]'
                          : 'border-[#d4c3ae] bg-[#f7efe0] hover:border-[#c98b44] hover:bg-[#fdf5e6]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                              isNight
                                ? 'bg-[#3c3a2d] text-[#ffd27d]'
                                : 'bg-[#efe0be] text-[#9a6a1f]'
                            }`}
                          >
                            <Compass className="h-4.5 w-4.5" strokeWidth={2.1} />
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] uppercase ${
                              isNight
                                ? 'bg-[#3a4863] text-[#d5deed]'
                                : 'bg-[#e7dac5] text-[#6d5943]'
                            }`}
                          >
                            Campaign
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-[19px] leading-tight font-medium">
                          Island Life Sim
                        </h3>
                        <p
                          className={`mt-1.5 text-[12px] leading-relaxed ${
                            isNight ? 'text-[#b5bfd1]' : 'text-[#6e5e4e]'
                          }`}
                        >
                          Earn Credits, Wood &amp; Stone, repair the Shipyard, sail the Outer Sea, grow fertile crops, and welcome settlers with Housing, Power, Water, Hospitals &amp; Schools.
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-current/10 pt-3">
                        <span
                          className={`text-[11px] font-medium ${
                            isNight ? 'text-[#9cb3ce]' : 'text-[#7c6a56]'
                          }`}
                        >
                          {hasCampaignSave ? 'Saved village ready' : 'Fresh archipelago'}
                        </span>
                        <span className="rounded-lg bg-[#cf7458] px-3 py-1.5 text-[11.5px] font-semibold text-[#fff9f2] transition-colors group-hover:bg-[#bd6549]">
                          {hasCampaignSave ? 'Continue' : 'Start Fresh'}
                        </span>
                      </div>
                    </button>

                    {/* Creative Build (Sandbox) */}
                    <button
                      type="button"
                      onClick={() => handleSelectMode('creative')}
                      className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                        isNight
                          ? 'border-[#5a7d7f]/45 bg-[#23323e] hover:border-[#8fd0e6]/70 hover:bg-[#293b49]'
                          : 'border-[#b9cec7] bg-[#edf5f2] hover:border-[#4b8e91] hover:bg-[#f2faf7]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                              isNight
                                ? 'bg-[#2a474f] text-[#9be0dc]'
                                : 'bg-[#d5ece7] text-[#2f7572]'
                            }`}
                          >
                            <Sparkles className="h-4.5 w-4.5" strokeWidth={2.1} />
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] uppercase ${
                              isNight
                                ? 'bg-[#2f4b54] text-[#b4e3df]'
                                : 'bg-[#d7eae4] text-[#336966]'
                            }`}
                          >
                            Sandbox
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-[19px] leading-tight font-medium">
                          Creative Build
                        </h3>
                        <p
                          className={`mt-1.5 text-[12px] leading-relaxed ${
                            isNight ? 'text-[#b2c7cc]' : 'text-[#546966]'
                          }`}
                        >
                          Pure relaxed building with every block, civic building &amp; wonder unlocked for free across 4 scenic pastel islands, free bridges, and full camera angles.
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-current/10 pt-3">
                        <span
                          className={`text-[11px] font-medium ${
                            isNight ? 'text-[#96bdbb]' : 'text-[#577571]'
                          }`}
                        >
                          {hasCreativeSave ? 'Saved world ready' : '4 open biomes'}
                        </span>
                        <span className="rounded-lg bg-[#4b8e91] px-3 py-1.5 text-[11.5px] font-semibold text-[#f6fffe] transition-colors group-hover:bg-[#3f7a7d]">
                          {hasCreativeSave ? 'Continue' : 'Start Fresh'}
                        </span>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
          {/* Save Slots, Export & Import Modal (works in both modes) */}
          {savesOpen && (
            <div
              className="fixed inset-0 z-40 flex items-center justify-center bg-[#1c232d]/45 p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) setSavesOpen(false);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Save Slots"
                className={`w-full max-w-lg rounded-3xl border p-5 shadow-[0_24px_60px_-16px_rgba(18,26,34,0.45)] ${cardSurface}`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-[17px] leading-tight font-medium">
                      Save Slots — {isCreative ? 'Creative Build' : 'Island Life Sim'}
                    </h2>
                    <p
                      className={`text-[11.5px] ${
                        isNight ? 'text-[#aab6c9]' : 'text-[#6e6459]'
                      }`}
                    >
                      Keep up to 3 worlds per mode or back up via JSON.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSavesOpen(false)}
                    aria-label="Close Save Slots"
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${iconBtnHover}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {saveMessage && (
                  <div
                    className={`mb-3 rounded-xl border px-3 py-2 text-[11.5px] font-medium ${
                      saveMessage.kind === 'ok'
                        ? isNight
                          ? 'border-[#5aa37e]/45 bg-[#1e352b] text-[#9de3b7]'
                          : 'border-[#5aa37e]/40 bg-[#e6f5ea] text-[#286640]'
                        : isNight
                          ? 'border-[#d96b59]/50 bg-[#3d2524] text-[#f4b4a8]'
                          : 'border-[#d96b59]/45 bg-[#fdeceb] text-[#963626]'
                    }`}
                  >
                    {saveMessage.text}
                  </div>
                )}

                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportFileChange}
                />

                <div className="flex flex-col gap-2.5">
                  {saveSlots.map((slotInfo) => {
                    const isActive = hud.saveSlot === slotInfo.slot;
                    const updatedLabel = slotInfo.savedAt
                      ? new Date(slotInfo.savedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : null;
                    return (
                      <div
                        key={slotInfo.slot}
                        className={`flex flex-col gap-2 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                          isActive
                            ? isNight
                              ? 'border-[#7ec8c9]/65 bg-[#29364c]'
                              : 'border-[#4b8e91]/55 bg-[#eaf4f3]'
                            : isNight
                              ? 'border-[#3a4559] bg-[#1e2636]'
                              : 'border-[#ded4c4] bg-[#faf5ec]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold">
                              Slot {slotInfo.slot + 1}
                            </span>
                            {isActive && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold uppercase ${
                                  isNight
                                    ? 'bg-[#36545a] text-[#9be0dc]'
                                    : 'bg-[#cde6e4] text-[#286366]'
                                }`}
                              >
                                Active
                              </span>
                            )}
                          </div>
                          {slotInfo.exists ? (
                            <p
                              className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                                isNight ? 'text-[#aab6c9]' : 'text-[#6a6054]'
                              }`}
                            >
                              {slotInfo.buildingCount} built
                              {!isCreative &&
                                ` · Pop ${slotInfo.population} · ${slotInfo.credits} Cr`}
                              {updatedLabel ? ` · ${updatedLabel}` : ''}
                            </p>
                          ) : (
                            <p
                              className={`mt-0.5 text-[11.5px] ${
                                isNight ? 'text-[#8794a8]' : 'text-[#8e8274]'
                              }`}
                            >
                              Empty slot
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {slotInfo.exists ? (
                            <button
                              type="button"
                              onClick={() => {
                                controllerRef.current?.loadSaveSlot(slotInfo.slot);
                                refreshSaveSlots();
                                setSaveMessage({
                                  kind: 'ok',
                                  text: `Loaded Slot ${slotInfo.slot + 1}.`,
                                });
                              }}
                              className="rounded-lg bg-[#4b8e91] px-2.5 py-1 text-[11px] font-semibold text-[#f5fffe] hover:bg-[#3f7a7d]"
                            >
                              {isActive ? 'Reload' : 'Load'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                controllerRef.current?.createNewInSlot(slotInfo.slot);
                                refreshSaveSlots();
                                setSaveMessage({
                                  kind: 'ok',
                                  text: `Started fresh world in Slot ${slotInfo.slot + 1}.`,
                                });
                              }}
                              className="rounded-lg bg-[#4b8e91] px-2.5 py-1 text-[11px] font-semibold text-[#f5fffe] hover:bg-[#3f7a7d]"
                            >
                              Start Here
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              importTargetSlotRef.current = slotInfo.slot;
                              importFileInputRef.current?.click();
                            }}
                            title={`Import JSON into Slot ${slotInfo.slot + 1}`}
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                              isNight
                                ? 'border-[#4a5770] hover:bg-[#313e56]'
                                : 'border-[#d3c8b6] hover:bg-[#ede5d6]'
                            }`}
                          >
                            <Upload className="h-3 w-3" />
                            <span>Import</span>
                          </button>
                          {slotInfo.exists && (
                            confirmDeleteSlot === slotInfo.slot ? (
                              <button
                                type="button"
                                onClick={() => {
                                  controllerRef.current?.removeSaveSlot(
                                    hud.mode,
                                    slotInfo.slot,
                                  );
                                  setConfirmDeleteSlot(null);
                                  refreshSaveSlots();
                                  setSaveMessage({
                                    kind: 'ok',
                                    text: `Cleared Slot ${slotInfo.slot + 1}.`,
                                  });
                                }}
                                className="rounded-lg bg-[#c84b38] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#b03f2e]"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSlot(slotInfo.slot)}
                                title={`Delete Slot ${slotInfo.slot + 1}`}
                                aria-label={`Delete Slot ${slotInfo.slot + 1}`}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                                  isNight
                                    ? 'border-[#4a5770] text-[#f0b4a2] hover:bg-[#49383c]'
                                    : 'border-[#d3c8b6] text-[#964234] hover:bg-[#f7e5e2]'
                                }`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-current/10 pt-3">
                  <span
                    className={`text-[11px] ${
                      isNight ? 'text-[#9aa7bc]' : 'text-[#736759]'
                    }`}
                  >
                    Active world autosaves to Slot {hud.saveSlot + 1}
                  </span>
                  <button
                    type="button"
                    onClick={handleExportSave}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                      isNight
                        ? 'border-[#5a6c87] bg-[#2a364b] text-[#e7eef7] hover:bg-[#34435c]'
                        : 'border-[#cbbca5] bg-[#f4ebdc] text-[#4c4237] hover:bg-[#e8dcc8]'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Current JSON</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}

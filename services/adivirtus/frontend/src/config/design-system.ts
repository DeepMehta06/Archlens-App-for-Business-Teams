/**
 * Adivirtus AI Platform - Design System Configuration
 * Centralized design tokens for colors, typography, spacing, and theming
 * ENTIRELY DARK THEMED - No light mode variants
 */

// === FONT FAMILIES ===
export const fonts = {
  primary: "'Helvetica Neue', Arial, sans-serif",
  mono: "'JetBrains Mono', monospace",
} as const;
 
// === COLOR PALETTE ===
export const colors = {
  // Background Colors
  background: {
    primary: '#0A0A0C',           // Deep Black - Main background
    secondary: '#151519',         // Card Dark - Message containers, cards
    card: '#0A0A0C',             // Deep Black - Main card containers
    nested: '#151519',           // Card Dark - Nested components, message bubbles
    interactive: '#1A1A1E',       // Surface Gray - Interactive elements, input areas
    surface: '#1A1A1E',          // Surface Gray - Input areas, interactive surfaces
  },
  
  // Accent Colors
  blue: {
    primary: '#3B82F6',          // Primary actions, links, focus states
    secondary: '#1D4ED8',        // Buttons, progress bars
    border: 'rgba(59, 130, 246, 0.3)',     // Blue border variant
    borderDark: 'rgba(29, 78, 216, 0.3)',  // Darker blue border
  },
  
  rose: {
    primary: '#F43F5E',          // Critical importance, errors
    secondary: '#E11D48',        // Critical progress, urgent states
    border: 'rgba(244, 63, 94, 0.3)',      // Rose border variant
    borderDark: 'rgba(225, 29, 72, 0.3)',  // Darker rose border
  },
  
  amber: {
    primary: '#F59E0B',          // High importance, warnings
    secondary: '#D97706',        // High priority progress
    border: 'rgba(245, 158, 11, 0.3)',     // Amber border variant
    borderDark: 'rgba(217, 119, 6, 0.3)',  // Darker amber border
  },
  
  emerald: {
    primary: '#10B981',          // Success states, completed items
    secondary: '#059669',        // Success progress, positive states
    border: 'rgba(16, 185, 129, 0.3)',     // Emerald border variant
    borderDark: 'rgba(5, 150, 105, 0.3)',  // Darker emerald border
  },
  
  // Text Colors
  text: {
    primary: '#FFFFFF',          // Primary text, headings
    secondary: '#9CA3AF',        // Secondary text, descriptions
    tertiary: '#6B7280',         // Subtle text, metadata
  },
  
  // Border & UI Colors
  border: {
    primary: 'rgba(156, 163, 175, 0.3)',   // Main borders
    secondary: 'rgba(107, 114, 128, 0.3)', // Secondary borders
    subtle: 'rgba(156, 163, 175, 0.1)',    // Very subtle borders
  },
  
  // Gradients
  gradient: {
    background: 'linear-gradient(to bottom, #0A0A0C, #151519)',
    blue: 'linear-gradient(to right, #3B82F6, #1D4ED8)',
    emerald: 'linear-gradient(to right, #10B981, #059669)',
    amber: 'linear-gradient(to right, #F59E0B, #D97706)',
    rose: 'linear-gradient(to right, #F43F5E, #E11D48)',
  },
} as const;

// === TAILWIND CSS CLASSES - ENTIRELY DARK THEMED ===
export const tw = {
  // Background Classes - Dark only
  bg: {
    primary: 'bg-[#0A0A0C]',
    secondary: 'bg-[#151519]',
    card: 'bg-[#0A0A0C]',
    nested: 'bg-[#151519]',
    interactive: 'bg-[#1A1A1E]',
    surface: 'bg-[#1A1A1E]',
    gradient: 'bg-gradient-to-b from-[#0A0A0C] to-[#151519]',
  },
  
  // Text Classes - Dark theme colors only
  text: {
    primary: 'text-white',
    secondary: 'text-gray-400',
    tertiary: 'text-gray-500',
    blue: 'text-blue-400',
    rose: 'text-rose-400',
    amber: 'text-amber-400',
    emerald: 'text-emerald-400',
  },
  
  // Border Classes - Dark theme only
  border: {
    primary: 'border-gray-800/30',
    blue: 'border-blue-900/30',
    rose: 'border-rose-900/30',
    amber: 'border-amber-900/30',
    emerald: 'border-emerald-900/30',
  },
  
  // Background Accent Classes - Dark theme only
  bgAccent: {
    blue: 'bg-blue-500/10',
    rose: 'bg-rose-500/10',
    amber: 'bg-amber-500/10',
    emerald: 'bg-emerald-500/10',
  },
  
  // Hover States - Dark theme only
  hover: {
    blue: 'hover:bg-blue-500/20 hover:border-blue-900/50',
    rose: 'hover:bg-rose-500/20 hover:border-rose-900/50',
    amber: 'hover:bg-amber-500/20 hover:border-amber-900/50',
    emerald: 'hover:bg-emerald-500/20 hover:border-emerald-900/50',
    subtle: 'hover:border-gray-800/60',
  },
  
  // Typography Classes - Dark theme only
  typography: {
    mainHeading: 'text-3xl sm:text-4xl font-bold text-white',
    sectionHeading: 'text-xl font-semibold text-white tracking-wide',
    cardHeading: 'text-lg font-medium text-white tracking-wide',
    bodyText: 'text-sm text-gray-400 font-medium',
    smallLabel: 'text-xs text-gray-500',
    monoNumbers: 'font-mono font-bold text-white',
  },
  
  // Font Family Classes
  font: {
    primary: 'font-sans',
    mono: 'font-mono',
  },
} as const;

// === SPACING SCALE ===
export const spacing = {
  xs: '4px',    // gap-1
  sm: '8px',    // gap-2
  md: '16px',   // gap-4
  lg: '24px',   // gap-6
  xl: '32px',   // gap-8
  xxl: '48px',  // gap-12
} as const;

// === THEME CONFIGURATION ===
export type ThemeMode = 'dark';

export const themes = {
  dark: {
    ...colors,
    mode: 'dark' as const,
  },
} as const;

// === COMPONENT VARIANTS ===
export const components = {
  card: {
    primary: `${tw.bg.card} backdrop-blur-xl rounded-2xl p-6 border ${tw.border.primary}`,
    nested: `${tw.bg.nested} rounded-xl p-4 border ${tw.border.primary}`,
    interactive: `${tw.bg.nested} rounded-xl p-4 border ${tw.border.primary} transition-all duration-300`,
  },
  
  button: {
    primary: `px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors font-medium`,
    secondary: `px-6 py-2 ${tw.bgAccent.blue} ${tw.text.blue} border ${tw.border.blue} rounded-lg ${tw.hover.blue} transition-colors font-medium`,
  },
  
  badge: {
    blue: `${tw.bgAccent.blue} ${tw.text.blue} border ${tw.border.blue}`,
    rose: `${tw.bgAccent.rose} ${tw.text.rose} border ${tw.border.rose}`,
    amber: `${tw.bgAccent.amber} ${tw.text.amber} border ${tw.border.amber}`,
    emerald: `${tw.bgAccent.emerald} ${tw.text.emerald} border ${tw.border.emerald}`,
  },
  
  iconContainer: {
    blue: `w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center border border-blue-400 hover:bg-blue-600 transition-all duration-300`,
    rose: `w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center border border-rose-400 hover:bg-rose-600 transition-all duration-300`,
    amber: `w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center border border-amber-400 hover:bg-amber-600 transition-all duration-300`,
    emerald: `w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center border border-emerald-400 hover:bg-emerald-600 transition-all duration-300`,
  },
} as const;

// === ANIMATION UTILITIES ===
export const animations = {
  css: {
    transition: 'transition-all duration-300',
    hover: 'transform hover:scale-105',
    tap: 'active:scale-95',
  },
} as const;

// === UTILITY CLASSES ===
export const utils = {
  cn: (...classes: (string | undefined | null | boolean)[]) => {
    return classes.filter(Boolean).join(' ');
  },
} as const;

// === CENTRALIZED DESIGN SYSTEM EXPORT ===
export const designSystem = {
  colors,
  fonts,
  tw,
  spacing,
  themes,
  components,
  animations,
  utils,
} as const;

export type DesignSystem = typeof designSystem;
export type ColorPalette = typeof colors;
export type ThemeConfig = typeof themes.dark;
export type ComponentVariants = typeof components;
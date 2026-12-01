import type { ComponentType } from 'preact';

/** Panel id → component. Each `src/ui/panels/<folder>/index.tsx` exports one of these as `panels`. */
export type PanelComponents = Record<string, ComponentType>;

/** Research hub panels (demo content): grants and hardware. The team moved to Research › Talent (S3). */
import { BuyList } from '#ui/kit/BuyList.tsx';
import type { PanelComponents } from '../types.ts';

function Grants() {
  return <BuyList panel="research_grants" title="Grants and hardware" />;
}

export const panels: PanelComponents = { research_grants: Grants };

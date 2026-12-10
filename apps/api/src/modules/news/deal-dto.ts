import type { NewsDealDTO, NewsGroupKey } from '@aih/contracts';

export interface DealJson {
  position: number;
  updated_on: string;
  group_key: NewsGroupKey;
  provider: string;
  name: string;
  original_price: string;
  deal_price: string;
  saving: string;
  how_to: string;
  conditions: string;
  link_label: string;
  link_url: string | null;
}

export function toDealDto(deal: DealJson): NewsDealDTO {
  return {
    position: deal.position,
    updatedOn: deal.updated_on,
    group: deal.group_key,
    provider: deal.provider,
    name: deal.name,
    originalPrice: deal.original_price,
    dealPrice: deal.deal_price,
    saving: deal.saving,
    howTo: deal.how_to,
    conditions: deal.conditions,
    linkLabel: deal.link_label,
    linkUrl: deal.link_url,
  };
}

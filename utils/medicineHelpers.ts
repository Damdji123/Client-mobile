export const getEffectivePrice = (med: any): number => {
  if (!med) return 0;
  const raw = med.final_price !== undefined && med.final_price !== null ? med.final_price : med.price;
  return parseFloat(raw) || 0;
};

export const formatPromoLabel = (promo: any): string => {
  if (!promo) return '';
  const val = parseFloat(promo.discount_value) || 0;
  return promo.discount_type === 'PERCENTAGE'
    ? `-${val}%`
    : `-${val.toLocaleString()} KMF`;
};

export const fields = {
  styles:'Garment styles', sizes:'Sizes', fabrics:'Garment colors',
  colors:'Thread colors', fonts:'Embroidery fonts', monograms:'Monogram styles'
};
export const groups = {
  Baby:['NB','0–3M','3–6M','6–9M','9–12M','12–18M','18–24M'],
  Toddler:['2T','3T','4T','5T'], Youth:['YXS','YS','YM','YL','YXL'],
  Adult:['XS','S','M','L','XL','2XL','3XL']
};
export const presets = [
  {name:'Sweatshirt', styles:['Sweatshirt'], sizes:groups.Adult},
  {name:'Baby bubble', styles:['Bubble'], sizes:groups.Baby},
  {name:'Monogrammed towel', category:'Gifts',prompt:'Initials in stitching order'},
  {name:'Seasonal preorder',availability:'Preorder'},
  {name:'Custom gift',category:'Gifts',prompt:'What would you like stitched?'}
];
export const suggestions = {
  styles:['Bubble','Short sleeve','Long sleeve','Sweatshirt','Onesie'],
  sizes:[], fabrics:['White','Ivory','Pink','Blue','Navy'],
  colors:['White','Black','Pink','Blue','Navy','Olive','Gold'],fonts:[],monograms:[],
  prompts:['Name or initials','Name to embroider','Initials in stitching order']
};
export function sortCatalog(items,order=[]) {
  const rank = new Map(order.map((id,i)=>[id,i]));
  return items.sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity) ||
    a.rank-b.rank || a.title.localeCompare(b.title));
}
export function priceLabel(i) {
  if (!i.pricing) return i.price;
  const {mode,base,rates,extra}=i.pricing;
  const values=mode==='garment'?rates:[base];
  if(!values.length||values.some(n=>n===null))return '';
  return (mode==='starting'||new Set(values).size>1?'From ':'')+money(Math.min(...values))+
    (extra?' · +'+money(extra)+' for personalization':'');
}
export const money=cents=>'$'+(cents/100).toFixed(2).replace(/\.00$/,'');

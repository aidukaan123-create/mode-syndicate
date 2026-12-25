// Everything you are likely to change lives in this file.
export const CONFIG = {
  // WhatsApp number that receives orders: country code + number, digits only, e.g. "9198XXXXXXXX".
  // While it is empty the bag says that ordering opens at launch.
  whatsapp: '',
  currency: '₹',
  price: { polo: 1799, round: 1199 },
};
export const KINDS = { polo: 'Polo', round: 'Round neck' };
export const SEXES = { male: 'Men', female: 'Women' };
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
// cloth = swatch, bg and fg = the shop section while that colour is chosen
export const COLORS = {
  ivory:    { name: 'Ivory',        cloth: '#ece7dd', bg: '#dcd6d3', fg: '#19191b' },
  onyx:     { name: 'Onyx',         cloth: '#19191b', bg: '#202022', fg: '#f0ecea' },
  midnight: { name: 'Midnight',     cloth: '#192338', bg: '#1b2740', fg: '#eceef4' },
  bottle:   { name: 'Bottle green', cloth: '#1c3228', bg: '#1d372c', fg: '#ebf0ec' },
  burgundy: { name: 'Burgundy',     cloth: '#4d1824', bg: '#4f1a27', fg: '#f6eaec' },
};
// Garment measurements in cm, S to XXL. Replace them with the measurements of your real shirts.
export const FIT = {
  male:   { chest: [103, 108, 114, 119, 124], length: [70, 71, 73, 74, 76], body: [88, 93, 98, 104, 109, 114] },
  female: { chest: [93, 98, 104, 109, 115],   length: [64, 65, 67, 68, 70], body: [80, 84, 89, 95, 100, 105] },
};
// Photo used for each shirt: assets/people/<code>-<colour>.webp
export const PHOTO = { male: { polo: 'mp', round: 'mr' }, female: { polo: 'fp', round: 'fr' } };

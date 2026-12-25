// Everything you are likely to change lives here.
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
// cloth = the shirt, bg = the studio paper behind it, leg = trousers, fg = text on the paper
export const COLORS = {
  haldi:   { name: 'Haldi',   cloth: '#e2a00f', bg: '#f5d98c', leg: '#4b3413', fg: '#241804' },
  rani:    { name: 'Rani',    cloth: '#cf1f68', bg: '#f2b3c8', leg: '#4a1029', fg: '#33061a' },
  neem:    { name: 'Neem',    cloth: '#2f5b3c', bg: '#97b48f', leg: '#e6e2d0', fg: '#0d2314' },
  monsoon: { name: 'Monsoon', cloth: '#5b7f9b', bg: '#a9c1d1', leg: '#22303c', fg: '#0c1c29' },
  madder:  { name: 'Madder',  cloth: '#a5301f', bg: '#de8a72', leg: '#f0dfd2', fg: '#2f0a04' },
  indigo:  { name: 'Indigo',  cloth: '#26357e', bg: '#8f9fdc', leg: '#e4e4ee', fg: '#0b1136' },
  salt:    { name: 'Salt',    cloth: '#f2f0ea', bg: '#c9c7c1', leg: '#5a5852', fg: '#1c1b18' },
  kohl:    { name: 'Kohl',    cloth: '#232226', bg: '#8d8a90', leg: '#d6d3d2', fg: '#0d0c0f' },
};
// Garment measurements in cm, S to XXL. They match the 3D pattern the models wear.
export const FIT = {
  male:   { chest: [103, 108, 114, 119, 124], length: [70, 71, 73, 74, 76], body: [88, 93, 98, 104, 109, 114] },
  female: { chest: [93, 98, 104, 109, 115],   length: [64, 65, 67, 68, 70], body: [80, 84, 89, 95, 100, 105] },
};

export type MaterialTexture = {
  label: string;
  en: string;
  swatch: string;
};
export type MaterialCategory = {
  id: string;
  label: string;
  items: MaterialTexture[];
};
const woodSwatch = (base: string, grain: string) =>
  `repeating-linear-gradient(92deg, ${base} 0px, ${base} 6px, ${grain} 7px, ${base} 10px, ${grain} 14px, ${base} 19px)`;
const marbleSwatch = (base: string, vein: string) =>
  `linear-gradient(125deg, ${base} 0%, ${base} 38%, ${vein} 42%, ${base} 46%, ${base} 72%, ${vein} 75%, ${base} 100%)`;
const fabricSwatch = (base: string, thread: string) =>
  `repeating-linear-gradient(0deg, ${base} 0px, ${base} 2px, ${thread} 3px), repeating-linear-gradient(90deg, ${base} 0px, ${base} 2px, ${thread} 3px)`;
export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  {
    id: 'wood',
    label: 'Дерево (20)',
    items: [
      { label: 'Дуб белёный', en: 'bleached white oak wood with soft matte grain', swatch: woodSwatch('#e6dfd3', '#d4c9b8') },
      { label: 'Светлый дуб', en: 'natural light oak wood planks with subtle grain', swatch: woodSwatch('#d6be9b', '#bfa27a') },
      { label: 'Натуральный дуб', en: 'classic natural European oak wood', swatch: woodSwatch('#c4a476', '#a88454') },
      { label: 'Медовый дуб', en: 'warm honey-toned oak wood with satin finish', swatch: woodSwatch('#c89352', '#a67236') },
      { label: 'Копчёный дуб', en: 'smoked dark brown oak wood', swatch: woodSwatch('#6e5540', '#4f3a29') },
      { label: 'Ясень сканди', en: 'pale Scandinavian ash wood with clean straight grain', swatch: woodSwatch('#e4d5be', '#cbb89c') },
      { label: 'Берёза светлая', en: 'light smooth birch wood', swatch: woodSwatch('#ebd9be', '#d8c09e') },
      { label: 'Бук натуральный', en: 'warm pinkish-beige steamed beech wood', swatch: woodSwatch('#cfa786', '#b88b68') },
      { label: 'Клён канадский', en: 'creamy golden Canadian maple wood', swatch: woodSwatch('#e2c79d', '#caa878') },
      { label: 'Орех американский', en: 'rich dark American walnut wood with satin finish', swatch: woodSwatch('#6b4730', '#4a2e1c') },
      { label: 'Тёмный орех', en: 'deep espresso dark walnut wood', swatch: woodSwatch('#4b3222', '#2e1d12') },
      { label: 'Венге', en: 'very dark wenge wood with fine dark grain', swatch: woodSwatch('#362721', '#1f1511') },
      { label: 'Тик золотистый', en: 'warm golden-brown teak wood', swatch: woodSwatch('#a8723d', '#875728') },
      { label: 'Лиственница', en: 'warm amber larch wood with pronounced grain', swatch: woodSwatch('#b9844e', '#946334') },
      { label: 'Сосна брашированная', en: 'textured brushed light pine wood', swatch: woodSwatch('#d9bd93', '#b89566') },
      { label: 'Кедр тёплый', en: 'warm reddish-brown cedar wood', swatch: woodSwatch('#a35d3b', '#804326') },
      { label: 'Палисандр', en: 'exotic rosewood palisander with rich dark streaks', swatch: woodSwatch('#5c3329', '#381b15') },
      { label: 'Эбеновое дерево', en: 'ebony black-brown luxury wood', swatch: woodSwatch('#241d1b', '#120e0d') },
      { label: 'Дуб шеврон', en: 'French chevron parquet in natural oak', swatch: woodSwatch('#caa87a', '#a68252') },
      { label: 'Рейки из дуба', en: 'vertical fluted oak wood slats architectural paneling', swatch: `repeating-linear-gradient(90deg, #c5a173 0px, #c5a173 6px, #6e5232 7px, #6e5232 9px)` },
    ],
  },
  {
    id: 'stone',
    label: 'Камень и мрамор (16)',
    items: [
      { label: 'Мрамор Калакатта', en: 'polished white Calacatta marble with warm grey veining', swatch: marbleSwatch('#f5f3ee', '#b8b2a6') },
      { label: 'Мрамор Каррара', en: 'classic white Carrara marble with soft blue-grey veins', swatch: marbleSwatch('#eef0f2', '#9ca3af') },
      { label: 'Неро Маркина', en: 'black Nero Marquina marble with crisp white veins', swatch: marbleSwatch('#1c1c1e', '#e5e7eb') },
      { label: 'Эмперадор', en: 'rich brown Emperador marble with cream veins', swatch: marbleSwatch('#5c4334', '#d6c3b0') },
      { label: 'Травертин бежевый', en: 'honed natural beige travertine stone', swatch: woodSwatch('#dfd2be', '#cbbba3') },
      { label: 'Травертин серый', en: 'silver-grey honed travertine stone', swatch: woodSwatch('#b8b5ae', '#9c9890') },
      { label: 'Оникс медовый', en: 'translucent warm honey onyx stone', swatch: marbleSwatch('#e8c38e', '#b87d3b') },
      { label: 'Гранит серый', en: 'speckled architectural grey granite', swatch: fabricSwatch('#8d9094', '#6b6e73') },
      { label: 'Сланец графит', en: 'textured dark graphite slate stone', swatch: marbleSwatch('#373a3f', '#23262a') },
      { label: 'Кварцит белый', en: 'crisp white Taj Mahal quartzite with soft gold veins', swatch: marbleSwatch('#f2eee6', '#d4c3a3') },
      { label: 'Базальт тёмный', en: 'matte dark volcanic basalt stone', swatch: fabricSwatch('#2b2c30', '#1f2024') },
      { label: 'Известняк тёплый', en: 'matte warm sand limestone', swatch: fabricSwatch('#dcd2c0', '#ccc0aa') },
      { label: 'Лабрадорит', en: 'dark labradorite stone with subtle blue iridescence', swatch: marbleSwatch('#262c36', '#4c6b8a') },
      { label: 'Зелёный мрамор', en: 'Verde Alpi deep green marble with white veins', swatch: marbleSwatch('#1e4231', '#cbd5e1') },
      { label: 'Песчаник', en: 'natural warm desert sandstone', swatch: woodSwatch('#d4b995', '#bfa078') },
      { label: 'Кварц кремовый', en: 'smooth engineered cream quartz surface', swatch: 'linear-gradient(135deg, #f3ede2, #e8dfd0)' },
    ],
  },
  {
    id: 'plaster',
    label: 'Штукатурка и бетон (12)',
    items: [
      { label: 'Венецианская штукатурка', en: 'matte warm Venetian plaster with soft artisanal texture', swatch: marbleSwatch('#e8e1d5', '#d6ccb9') },
      { label: 'Микроцемент серый', en: 'smooth architectural warm grey microcement', swatch: marbleSwatch('#a8a6a1', '#918f8a') },
      { label: 'Микроцемент тёплый', en: 'warm greige seamless microcement', swatch: marbleSwatch('#c7bfb3', '#b3aa9d') },
      { label: 'Бетон лофт', en: 'raw architectural board-formed grey concrete', swatch: marbleSwatch('#8a8c8f', '#727578') },
      { label: 'Бетон светлый', en: 'smooth pale architectural concrete', swatch: marbleSwatch('#c8c9cb', '#b4b6b8') },
      { label: 'Травертино', en: 'textured travertino mineral plaster', swatch: woodSwatch('#dfd5c5', '#ccc0ad') },
      { label: 'Таделакт', en: 'Moroccan tadelakt polished lime plaster', swatch: marbleSwatch('#d6c6b2', '#bfa991') },
      { label: 'Известковая матовая', en: 'chalky matte limewash wall finish', swatch: marbleSwatch('#ece8e1', '#ded8ce') },
      { label: 'Глина натуральная', en: 'earthy natural clay plaster', swatch: marbleSwatch('#b8977e', '#a17f66') },
      { label: 'Штукатурка шёлк', en: 'soft pearlescent silk decorative plaster', swatch: marbleSwatch('#e6e2dc', '#f5f2ed') },
      { label: 'Мазанка белая', en: 'soft organic white textured plaster', swatch: marbleSwatch('#f5f3ef', '#e3dfd7') },
      { label: 'Терракотовая штукатурка', en: 'warm terracotta mineral plaster', swatch: marbleSwatch('#c26b4a', '#a85638') },
    ],
  },
  {
    id: 'textile',
    label: 'Текстиль и кожа (14)',
    items: [
      { label: 'Букле (крем)', en: 'cozy cream boucle fabric upholstery', swatch: fabricSwatch('#f2ede4', '#ded6c8') },
      { label: 'Букле (графит)', en: 'textured charcoal grey boucle fabric', swatch: fabricSwatch('#45474a', '#323437') },
      { label: 'Лён натуральный', en: 'natural oatmeal linen fabric', swatch: fabricSwatch('#d9cfbe', '#c4b8a4') },
      { label: 'Лён оливковый', en: 'muted olive green linen fabric', swatch: fabricSwatch('#7a8268', '#636b52') },
      { label: 'Велюр изумруд', en: 'plush emerald green velvet upholstery', swatch: 'linear-gradient(135deg, #1f5c48, #143d30)' },
      { label: 'Велюр терракота', en: 'warm terracotta velvet upholstery', swatch: 'linear-gradient(135deg, #b85a3a, #8f4025)' },
      { label: 'Рогожка серая', en: 'coarse woven grey basketweave fabric', swatch: fabricSwatch('#8f9396', '#75797d') },
      { label: 'Шерсть меланж', en: 'soft melange wool upholstery fabric', swatch: fabricSwatch('#b5afa6', '#999288') },
      { label: 'Бархат сапфир', en: 'deep sapphire blue velvet fabric', swatch: 'linear-gradient(135deg, #1e3a5f, #132640)' },
      { label: 'Замша карамель', en: 'soft matte camel suede nubuck upholstery', swatch: 'linear-gradient(135deg, #b5835a, #946640)' },
      { label: 'Нубук коньячный', en: 'rich cognac brown nubuck leather', swatch: 'linear-gradient(135deg, #8c4f2b, #6b391c)' },
      { label: 'Кожа чёрная', en: 'smooth matte black full-grain leather', swatch: 'linear-gradient(135deg, #242426, #141416)' },
      { label: 'Кожа шоколад', en: 'dark chocolate brown leather upholstery', swatch: 'linear-gradient(135deg, #4a3126, #301e16)' },
      { label: 'Хлопок молочный', en: 'crisp off-white cotton fabric', swatch: fabricSwatch('#f7f5f0', '#eae6de') },
    ],
  },
  {
    id: 'tile',
    label: 'Плитка и терраццо (12)',
    items: [
      { label: 'Терраццо светлый', en: 'architectural light terrazzo with natural stone chips', swatch: fabricSwatch('#ebe6dc', '#b8ab96') },
      { label: 'Терраццо тёмный', en: 'dark charcoal terrazzo with contrasting stone chips', swatch: fabricSwatch('#35373a', '#787a7d') },
      { label: 'Терракотовая плитка', en: 'handmade matte terracotta ceramic tiles', swatch: fabricSwatch('#c26543', '#9e4c2e') },
      { label: 'Зеллидж белый', en: 'glossy handmade white Moroccan zellige tiles', swatch: 'linear-gradient(135deg, #f5f4f0, #e2e0d8)' },
      { label: 'Зеллидж шалфей', en: 'glossy sage green handmade zellige tiles', swatch: 'linear-gradient(135deg, #9eb09e, #7f947f)' },
      { label: 'Кабанчик глянец', en: 'classic glossy white subway metro tiles', swatch: 'repeating-linear-gradient(0deg, #ffffff 0px, #ffffff 10px, #d1d5db 11px)' },
      { label: 'Керамогранит беж', en: 'large-format matte beige porcelain stoneware tiles', swatch: 'linear-gradient(135deg, #dfd5c5, #cfc3b0)' },
      { label: 'Керамогранит антрацит', en: 'large-format matte dark anthracite porcelain tiles', swatch: 'linear-gradient(135deg, #33363a, #242629)' },
      { label: 'Декоративный кирпич', en: 'textured painted whitewashed brick wall', swatch: 'repeating-linear-gradient(0deg, #e8e4dc 0px, #e8e4dc 8px, #c4beb2 9px)' },
      { label: 'Гексагон серый', en: 'matte grey hexagonal ceramic tiles', swatch: fabricSwatch('#9ca3af', '#6b7280') },
      { label: 'Плитка под оникс', en: 'large glossy onyx-look porcelain slab', swatch: marbleSwatch('#efe6d5', '#c9ad7f') },
      { label: 'Клинкер состаренный', en: 'aged reddish-brown clinker brick tiles', swatch: fabricSwatch('#8f4733', '#6b3222') },
    ],
  },
  {
    id: 'paint',
    label: 'Краска матовая (14)',
    items: [
      { label: 'Покраска стен (белый)', en: 'smooth matte warm white painted wall finish', swatch: '#f7f5f0' },
      { label: 'Слоновая кость', en: 'smooth matte ivory cream painted finish', swatch: '#f0e8d8' },
      { label: 'Кашемир', en: 'smooth matte soft cashmere beige paint', swatch: '#d6c9b8' },
      { label: 'Серо-бежевый (Greige)', en: 'smooth matte warm greige architectural paint', swatch: '#bfb7aa' },
      { label: 'Шалфей', en: 'smooth matte muted sage green painted finish', swatch: '#9caf9e' },
      { label: 'Оливковый', en: 'smooth matte deep olive green paint', swatch: '#687355' },
      { label: 'Пыльная роза', en: 'smooth matte dusty rose terracotta paint', swatch: '#cfa39c' },
      { label: 'Терракота', en: 'smooth matte warm terracotta painted wall', swatch: '#c26342' },
      { label: 'Охра тёплая', en: 'smooth matte warm ochre yellow paint', swatch: '#c9934b' },
      { label: 'Графит', en: 'smooth matte charcoal graphite grey paint', swatch: '#4a4e54' },
      { label: 'Антрацит', en: 'smooth matte deep anthracite paint', swatch: '#2c3035' },
      { label: 'Глубокий синий', en: 'smooth matte deep navy blue painted finish', swatch: '#223652' },
      { label: 'Изумрудный', en: 'smooth matte deep forest emerald paint', swatch: '#1e473a' },
      { label: 'Чёрный матовый', en: 'ultra-matte deep black painted finish', swatch: '#18181b' },
    ],
  },
  {
    id: 'metal',
    label: 'Металл (8)',
    items: [
      { label: 'Латунь матовая', en: 'brushed warm satin brass metal surface', swatch: 'linear-gradient(135deg, #d4af5a, #9e7b2f)' },
      { label: 'Бронза состаренная', en: 'dark aged architectural bronze metal', swatch: 'linear-gradient(135deg, #6e553e, #402f20)' },
      { label: 'Хром полированный', en: 'mirror-polished chrome metal', swatch: 'linear-gradient(135deg, #f3f4f6, #9ca3af, #e5e7eb)' },
      { label: 'Никель сатин', en: 'brushed satin nickel metal finish', swatch: 'linear-gradient(135deg, #d1d5db, #9ca3af)' },
      { label: 'Медь тёплая', en: 'brushed warm copper metal finish', swatch: 'linear-gradient(135deg, #d17b54, #9c4d2b)' },
      { label: 'Сталь нержавеющая', en: 'brushed stainless steel metal', swatch: 'linear-gradient(135deg, #cbd5e1, #94a3b8)' },
      { label: 'Чёрный металл', en: 'powder-coated matte black steel metal', swatch: 'linear-gradient(135deg, #27272a, #18181b)' },
      { label: 'Шампань', en: 'anodized warm champagne gold metal', swatch: 'linear-gradient(135deg, #e0cfa9, #b8a378)' },
    ],
  },
];

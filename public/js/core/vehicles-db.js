// Base automobile : les modèles les plus courants en France, avec leurs dimensions.
//
// Le cahier des charges impose : « L'IA aide à identifier. Elle ne doit jamais inventer
// les dimensions. » Les dimensions affichées à l'utilisateur viennent donc UNIQUEMENT de
// cette table (ou d'une saisie manuelle signalée comme telle).
//
// Source : longueurs / largeurs hors rétroviseurs publiées par les constructeurs
// (fiches techniques), en millimètres. Cette base est un échantillon des modèles les plus
// vendus en France : avant la mise en production, elle doit être vérifiée et remplacée
// par une base professionnelle (ex. données constructeurs, base SIV/AAA Data, etc.).
//
// Format : [marque, modèle, génération, année début, année fin (null = en cours),
//           longueur mm, largeur mm, alias supplémentaires]
export const DB_VERSION = '2026-12-a';
// (Dimensions issues des fiches techniques des constructeurs : à revérifier modèle par modèle.)
export const DB_SOURCE = 'Dimensions indicatives, d’après les fiches techniques des constructeurs.';

const RAW = [
  // Renault
  ['Renault', 'Twingo', 'III', 2014, 2018, 3595, 1646],
  ['Renault', 'Twingo', 'III phase 2', 2019, 2024, 3615, 1646, ['twingo electric']],
  ['Renault', 'Clio', 'IV', 2012, 2019, 4062, 1732],
  ['Renault', 'Clio', 'V', 2019, null, 4050, 1798],
  ['Renault', 'Captur', 'I', 2013, 2019, 4122, 1778],
  ['Renault', 'Captur', 'II', 2019, 2023, 4227, 1797],
  ['Renault', 'Captur', 'II phase 2', 2024, null, 4239, 1797],
  ['Renault', 'Zoe', 'I', 2012, 2024, 4087, 1730, ['zoé']],
  ['Renault', 'Mégane', 'IV', 2016, 2023, 4359, 1814, ['megane']],
  ['Renault', 'Mégane E-Tech', 'I', 2022, null, 4199, 1768, ['megane e-tech', 'megane electrique']],
  ['Renault', '5 E-Tech', 'I', 2024, null, 3922, 1774, ['r5', 'renault 5', 'r5 e-tech']],
  ['Renault', 'Scénic', 'IV', 2016, 2022, 4406, 1866, ['scenic']],
  ['Renault', 'Scénic E-Tech', 'V', 2024, null, 4470, 1864, ['scenic e-tech']],
  ['Renault', 'Kadjar', 'I', 2015, 2022, 4449, 1836],
  ['Renault', 'Arkana', 'I', 2021, null, 4568, 1821],
  ['Renault', 'Austral', 'I', 2022, null, 4510, 1825],
  ['Renault', 'Symbioz', 'I', 2024, null, 4413, 1797],
  ['Renault', 'Espace', 'V', 2015, 2023, 4857, 1888],
  ['Renault', 'Espace', 'VI', 2023, null, 4722, 1843],
  ['Renault', 'Rafale', 'I', 2024, null, 4710, 1866],
  ['Renault', 'Kangoo', 'III', 2021, null, 4486, 1919],

  // Peugeot
  ['Peugeot', '108', 'I', 2014, 2021, 3475, 1615],
  ['Peugeot', '208', 'I', 2012, 2019, 3962, 1739],
  ['Peugeot', '208', 'II', 2019, null, 4055, 1745, ['e-208', 'e208']],
  ['Peugeot', '2008', 'I', 2013, 2019, 4159, 1739],
  ['Peugeot', '2008', 'II', 2019, null, 4300, 1770, ['e-2008', 'e2008']],
  ['Peugeot', '308', 'II', 2013, 2021, 4253, 1804],
  ['Peugeot', '308', 'III', 2021, null, 4367, 1852, ['e-308']],
  ['Peugeot', '3008', 'II', 2016, 2023, 4447, 1841],
  ['Peugeot', '3008', 'III', 2024, null, 4542, 1895, ['e-3008']],
  ['Peugeot', '408', 'I', 2022, null, 4687, 1848],
  ['Peugeot', '508', 'II', 2018, null, 4750, 1859],
  ['Peugeot', '5008', 'II', 2017, 2023, 4641, 1844],
  ['Peugeot', '5008', 'III', 2024, null, 4791, 1895, ['e-5008']],
  ['Peugeot', 'Rifter', 'I', 2018, null, 4403, 1848],

  // Citroën / DS
  ['Citroën', 'Ami', 'I', 2020, null, 2410, 1390],
  ['Citroën', 'C1', 'II', 2014, 2022, 3466, 1615],
  ['Citroën', 'C3', 'III', 2016, 2024, 3996, 1749],
  ['Citroën', 'C3', 'IV', 2024, null, 4015, 1755, ['e-c3', 'ë-c3', 'ec3']],
  ['Citroën', 'C3 Aircross', 'I', 2017, 2024, 4154, 1756],
  ['Citroën', 'C4', 'III', 2020, null, 4360, 1800, ['e-c4', 'ë-c4']],
  ['Citroën', 'C5 Aircross', 'I', 2018, null, 4500, 1859],
  ['Citroën', 'Berlingo', 'III', 2018, null, 4403, 1848],
  ['DS', 'DS 3', 'I', 2019, null, 4118, 1791, ['ds3', 'ds 3 crossback', 'ds3 crossback']],

  // Dacia
  ['Dacia', 'Spring', 'I', 2021, null, 3734, 1622],
  ['Dacia', 'Sandero', 'II', 2012, 2020, 4069, 1733],
  ['Dacia', 'Sandero', 'III', 2020, null, 4088, 1848],
  ['Dacia', 'Sandero Stepway', 'III', 2020, null, 4099, 1848, ['stepway']],
  ['Dacia', 'Logan', 'III', 2021, null, 4396, 1848],
  ['Dacia', 'Duster', 'II', 2018, 2023, 4341, 1804],
  ['Dacia', 'Duster', 'III', 2024, null, 4343, 1813],
  ['Dacia', 'Jogger', 'I', 2022, null, 4547, 1848],

  // Volkswagen
  ['Volkswagen', 'up!', 'I', 2011, 2023, 3600, 1641, ['up', 'e-up']],
  ['Volkswagen', 'Polo', 'VI', 2017, null, 4053, 1751],
  ['Volkswagen', 'Golf', 'VII', 2012, 2019, 4255, 1799],
  ['Volkswagen', 'Golf', 'VIII', 2019, null, 4284, 1789],
  ['Volkswagen', 'T-Cross', 'I', 2019, null, 4108, 1760, ['tcross']],
  ['Volkswagen', 'T-Roc', 'I', 2017, null, 4234, 1819, ['troc']],
  ['Volkswagen', 'Tiguan', 'II', 2016, 2023, 4486, 1839],
  ['Volkswagen', 'Tiguan', 'III', 2024, null, 4539, 1859],
  ['Volkswagen', 'ID.3', 'I', 2020, null, 4261, 1809, ['id3', 'id 3']],
  ['Volkswagen', 'ID.4', 'I', 2021, null, 4584, 1852, ['id4', 'id 4']],

  // Toyota
  ['Toyota', 'Aygo X', 'I', 2022, null, 3700, 1740, ['aygo']],
  ['Toyota', 'Yaris', 'III', 2011, 2020, 3950, 1695],
  ['Toyota', 'Yaris', 'IV', 2020, null, 3940, 1745],
  ['Toyota', 'Yaris Cross', 'I', 2021, null, 4180, 1765],
  ['Toyota', 'C-HR', 'I', 2016, 2023, 4360, 1795, ['chr']],
  ['Toyota', 'C-HR', 'II', 2023, null, 4362, 1832, ['chr']],
  ['Toyota', 'Corolla', 'XII', 2019, null, 4370, 1790],
  ['Toyota', 'RAV4', 'V', 2019, null, 4600, 1855, ['rav 4']],

  // Fiat
  ['Fiat', '500', 'II', 2007, 2024, 3571, 1627],
  ['Fiat', '500e', 'III', 2020, null, 3632, 1683, ['500 electrique', '500 e']],
  ['Fiat', 'Panda', 'III', 2012, null, 3653, 1643],
  ['Fiat', 'Tipo', 'II', 2016, null, 4368, 1792],

  // Opel / Ford
  ['Opel', 'Corsa', 'F', 2019, null, 4060, 1765, ['corsa-e']],
  ['Opel', 'Mokka', 'B', 2020, null, 4151, 1791, ['mokka-e']],
  ['Ford', 'Fiesta', 'VII', 2017, 2023, 4040, 1735],
  ['Ford', 'Puma', 'II', 2019, null, 4186, 1805],

  // Asiatiques
  ['Nissan', 'Micra', 'V', 2017, 2023, 3999, 1743],
  ['Nissan', 'Juke', 'II', 2019, null, 4210, 1800],
  ['Nissan', 'Qashqai', 'III', 2021, null, 4425, 1835],
  ['Hyundai', 'i10', 'III', 2019, null, 3670, 1680],
  ['Hyundai', 'i20', 'III', 2020, null, 4040, 1775],
  ['Hyundai', 'Kona', 'II', 2023, null, 4350, 1825],
  ['Hyundai', 'Tucson', 'IV', 2020, null, 4500, 1865],
  ['Kia', 'Picanto', 'III', 2017, null, 3595, 1595],
  ['Kia', 'Niro', 'II', 2022, null, 4420, 1825, ['e-niro']],
  ['Kia', 'Sportage', 'V', 2021, null, 4515, 1865],
  ['Suzuki', 'Swift', 'V', 2017, 2024, 3840, 1735],
  ['MG', 'MG4', 'I', 2022, null, 4287, 1836, ['mg 4']],
  ['BYD', 'Dolphin', 'I', 2023, null, 4290, 1770],

  // Groupe VW (autres marques)
  ['Skoda', 'Fabia', 'IV', 2021, null, 4108, 1780],
  ['Skoda', 'Octavia', 'IV', 2020, null, 4689, 1829],
  ['Seat', 'Ibiza', 'V', 2017, null, 4059, 1780],
  ['Cupra', 'Born', 'I', 2021, null, 4322, 1809],
  ['Audi', 'A3 Sportback', '8Y', 2020, null, 4343, 1816, ['a3']],
  ['Audi', 'Q3', 'F3', 2018, null, 4484, 1849],

  // Premium / autres
  ['Tesla', 'Model 3', 'I', 2017, 2023, 4694, 1849],
  ['Tesla', 'Model 3', 'Highland', 2023, null, 4720, 1848],
  ['Tesla', 'Model Y', 'I', 2020, 2025, 4751, 1921],
  ['BMW', 'Série 1', 'F40', 2019, 2024, 4319, 1799, ['serie 1', '118i', '118d', '116d']],
  ['BMW', 'X1', 'U11', 2022, null, 4500, 1845],
  ['Mercedes', 'Classe A', 'W177', 2018, null, 4419, 1796, ['a180', 'a200', 'classe a']],
  ['MINI', 'Cooper 3 portes', 'F56', 2014, 2023, 3821, 1727, ['cooper', 'mini cooper']],
  ['Smart', 'Fortwo', 'III', 2014, 2024, 2695, 1663, ['for two', 'eq fortwo']],
  ['Volvo', 'XC40', 'I', 2017, null, 4425, 1863, ['xc 40']],
  ['Jeep', 'Avenger', 'I', 2023, null, 4084, 1776],
];

function slug(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const VEHICLES = RAW.map(([brand, model, generation, from, to, lengthMm, widthMm, aliases]) => ({
  id: slug(`${brand}-${model}-${generation}`),
  brand,
  model,
  generation,
  from,
  to,
  lengthCm: Math.round(lengthMm / 10),
  widthCm: Math.round(widthMm / 10),
  aliases: aliases || [],
}));

export const BRAND_ALIASES = {
  renault: ['renault', 'renaut', 'reno'],
  peugeot: ['peugeot', 'peugot', 'pegeot', 'peujot'],
  'citroën': ['citroen', 'citroën', 'citroene'],
  ds: ['ds'],
  dacia: ['dacia', 'dacya'],
  volkswagen: ['volkswagen', 'vw', 'volkswagon', 'wolkswagen'],
  toyota: ['toyota', 'toyotta'],
  fiat: ['fiat'],
  opel: ['opel'],
  ford: ['ford'],
  nissan: ['nissan', 'nisan'],
  hyundai: ['hyundai', 'hyundaï', 'hyndai', 'hundai'],
  kia: ['kia'],
  suzuki: ['suzuki'],
  mg: ['mg'],
  byd: ['byd'],
  skoda: ['skoda', 'škoda'],
  seat: ['seat'],
  cupra: ['cupra'],
  audi: ['audi'],
  tesla: ['tesla'],
  bmw: ['bmw'],
  mercedes: ['mercedes', 'mercedes-benz', 'mercedes benz', 'merco', 'benz'],
  mini: ['mini'],
  smart: ['smart'],
  volvo: ['volvo'],
  jeep: ['jeep'],
};

export function findVehicleById(id) {
  return VEHICLES.find((v) => v.id === id) || null;
}

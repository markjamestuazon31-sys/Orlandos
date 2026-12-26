import type { MenuItem } from '../types';

// Extracted from Orlando's Grill menu photos
export const MENU_ITEMS: MenuItem[] = [
  // ALL TIME BREAKFAST
  { id: 'tapsilog', name: 'Tapsilog', category: 'Breakfast', price: 180 },
  { id: 'spamsilog', name: 'Spamsilog', category: 'Breakfast', price: 180 },
  { id: 'longsilog', name: 'Longsilog', category: 'Breakfast', price: 180 },

  // COMBO MEALS
  { id: 'chicken-inasal-rice', name: 'Chicken Inasal w/ Rice', category: 'Combo Meals', price: 150 },
  { id: 'pork-inasal-rice', name: 'Pork Inasal w/ Rice', category: 'Combo Meals', price: 115 },
  { id: 'grilled-malasugi-rice', name: 'Grilled Malasugi w/ Rice', category: 'Combo Meals', price: 210 },
  { id: 'pork-sisig-rice', name: 'Pork Sisig w/ Rice', category: 'Combo Meals', price: 120 },
  { id: 'beef-linaga-rice', name: 'Beef Nilaga w/ Rice', category: 'Combo Meals', price: 175 },
  { id: 'spicy-fish-tinola-rice', name: 'Spicy Fish Tinola w/ Rice', category: 'Combo Meals', price: 210 },

  // PORK
  { id: 'pork-inasal', name: 'Pork Inasal', category: 'Pork', price: 43 },
  { id: 'crispy-pata-reg', name: 'Crispy Pata (Reg)', category: 'Pork', price: 1140 },
  { id: 'crispy-pata-large', name: 'Crispy Pata (Large)', category: 'Pork', price: 1140 },
  { id: 'crispy-pata-xl', name: 'Crispy Pata (XL)', category: 'Pork', price: 1855 },
  { id: 'crispy-ulo-reg', name: 'Crispy Ulo (Reg)', category: 'Pork', price: 1355 },
  { id: 'crispy-ulo-large', name: 'Crispy Ulo (Large)', category: 'Pork', price: 1370 },
  { id: 'crispy-ulo-xl', name: 'Crispy Ulo (XL)', category: 'Pork', price: 1870 },
  { id: 'lechon-kawali', name: 'Lechon Kawali', category: 'Pork', price: 340 },
  { id: 'sweet-and-sour', name: 'Sweet and Sour', category: 'Pork', price: 370 },
  { id: 'sizzling-pork-sisig', name: 'Sizzling Pork Sisig', category: 'Pork', price: 270 },
  { id: 'fried-ribs', name: 'Fried Ribs', category: 'Pork', price: 330 },
  { id: 'lumpia-shanghai', name: 'Lumpia Shanghai', category: 'Pork', price: 235 },
  { id: 'grilled-liempo', name: 'Grilled Liempo', category: 'Pork', price: 370 },
  { id: 'crispy-tungol', name: 'Crispy Tungol', category: 'Pork', price: 275 },
  { id: 'pork-adobo', name: 'Pork Adobo', category: 'Pork', price: 375 },
  { id: 'pork-dinuguan', name: 'Pork Dinuguan', category: 'Pork', price: 370 },
  { id: 'pata-nilaga', name: 'Pata Nilaga', category: 'Pork', price: 475 },
  { id: 'kuiking', name: 'Kuiking', category: 'Pork', price: 310 },

  // BEEF
  { id: 'beef-nilaga', name: 'Beef Nilaga', category: 'Beef', price: 145 },
  { id: 'bulalo', name: 'Bulalo', category: 'Beef', price: 650 },
  { id: 'bistek-tagalog', name: 'Bistek Tagalog', category: 'Beef', price: 385 },
  { id: 'beef-calderita', name: 'Beef Calderita', category: 'Beef', price: 395 },

  // SEAFOOD - SHELL
  { id: 'kinilaw-binga', name: 'Kinilaw Binga', category: 'Seafood', price: 370 },

  // SHRIMP
  { id: 'garlic-shrimp', name: 'Garlic Shrimp', category: 'Seafood', price: 390 },
  { id: 'sinigang-pasayan', name: 'Sinigang Pasayan', category: 'Seafood', price: 340 },
  { id: 'shrimp-tempura', name: 'Shrimp Tempura', category: 'Seafood', price: 295 },

  // SQUID
  { id: 'grilled-squid', name: 'Grilled Squid', category: 'Seafood', price: 330 },
  { id: 'calamares', name: 'Calamares', category: 'Seafood', price: 330 },
  { id: 'adobong-pusit', name: 'Adobong Pusit', category: 'Seafood', price: 300 },
  { id: 'sizzling-squid', name: 'Sizzling Squid', category: 'Seafood', price: 300 },

  // FISH
  { id: 'spicy-fish-tinola', name: 'Spicy Fish Tinola', category: 'Seafood', price: 310 },
  { id: 'fish-tinola-1pc', name: '1 PC Fish Tinola', category: 'Seafood', price: 160 },
  { id: 'grilled-malasugi', name: 'Grilled Malasugi', category: 'Seafood', price: 510 },
  { id: 'grilled-whole-fish', name: 'Grilled Whole Fish', category: 'Seafood', price: 510 },
  { id: 'fish-kinilaw', name: 'Fish Kinilaw', category: 'Seafood', price: 330 },
  { id: 'grilled-tuna-belly', name: 'Grilled Tuna Belly', category: 'Seafood', price: 0, unit: 'per gram', gramRate: 1 },
  { id: 'grilled-malasugi-belly', name: 'Grilled Malasugi Belly', category: 'Seafood', price: 0, unit: 'per gram', gramRate: 1 },
  { id: 'lapu-lapu', name: 'Lapu-Lapu', category: 'Seafood', price: 0, unit: 'per gram' },
  { id: 'pampano-reg', name: 'Pampano (Regular)', category: 'Seafood', price: 395 },
  { id: 'pampano-med', name: 'Pampano (Medium)', category: 'Seafood', price: 495 },
  { id: 'pampano-large', name: 'Pampano (Large)', category: 'Seafood', price: 625 },

  // CHICKEN
  { id: 'chicken-inasal', name: 'Chicken Inasal', category: 'Chicken', price: 120 },
  { id: 'buttered-chicken-half', name: 'Buttered Chicken (Half)', category: 'Chicken', price: 240 },
  { id: 'buttered-chicken-whole', name: 'Buttered Chicken (Whole)', category: 'Chicken', price: 410 },
  { id: 'lutong-bahay-half', name: 'Lutong Bahay (Half)', category: 'Chicken', price: 235 },
  { id: 'lutong-bahay-whole', name: 'Lutong Bahay (Whole)', category: 'Chicken', price: 400 },
  { id: 'fried-chicken-half', name: 'Fried Chicken (Half)', category: 'Chicken', price: 235 },
  { id: 'fried-chicken-whole', name: 'Fried Chicken (Whole)', category: 'Chicken', price: 400 },
  { id: 'chicken-adobo', name: 'Chicken Adobo', category: 'Chicken', price: 400 },

  // PANCIT
  { id: 'lomi', name: 'Lomi', category: 'Pancit', price: 310 },
  { id: 'bihon', name: 'Bihon', category: 'Pancit', price: 310 },
  { id: 'canton', name: 'Canton', category: 'Pancit', price: 310 },
  { id: 'miki', name: 'Miki', category: 'Pancit', price: 310 },
  { id: 'bam-i', name: 'Bam-i', category: 'Pancit', price: 310 },
  { id: 'sotanghon', name: 'Sotanghon', category: 'Pancit', price: 310 },

  // VEGETABLES
  { id: 'chopsuey', name: 'Chopsuey', category: 'Vegetables', price: 300 },
  { id: 'pork-ampalaya', name: 'Pork Ampalaya', category: 'Vegetables', price: 300 },
  { id: 'insaladang-talong', name: 'Insaladang Talong', category: 'Vegetables', price: 290 },
  { id: 'stir-fry-mixed', name: 'Stir Fry Mixed Veggies', category: 'Vegetables', price: 290 },
  { id: 'stir-fry-patola', name: 'Stir Fry Patola', category: 'Vegetables', price: 265 },
  { id: 'fried-eggplant', name: 'Fried Eggplant', category: 'Vegetables', price: 265 },
  { id: 'eggplant-with-pork', name: 'Eggplant with Pork', category: 'Vegetables', price: 285 },

  // SNACK & DESSERTS
  { id: 'french-fries', name: 'French Fries', category: 'Snacks', price: 90 },
  { id: 'cheese-stick', name: 'Cheese Stick', category: 'Snacks', price: 165 },
  { id: 'dynamite', name: 'Dynamite', category: 'Snacks', price: 215 },

  // RICE
  { id: 'plain-rice-cup', name: 'Plain Rice (Cup)', category: 'Rice', price: 35 },
  { id: 'plain-rice-platter', name: 'Plain Rice (Platter)', category: 'Rice', price: 155 },
  { id: 'half-platter-rice', name: 'Half Platter Rice', category: 'Rice', price: 80 },
  { id: 'garlic-rice-cup', name: 'Garlic Rice (Cup)', category: 'Rice', price: 45 },
  { id: 'garlic-rice-platter', name: 'Garlic Rice (Platter)', category: 'Rice', price: 210 },
  { id: 'bagoong-rice', name: 'Bagoong Rice', category: 'Rice', price: 270 },
  { id: 'p-yangchow', name: 'P. Yangchow', category: 'Rice', price: 310 },

  // DRINKS
  { id: 'water-350', name: 'Bottled Water 350ml', category: 'Drinks', price: 20 },
  { id: 'water-500', name: 'Bottled Water 500ml', category: 'Drinks', price: 25 },
  { id: 'water-1l', name: 'Bottled Water 1L', category: 'Drinks', price: 50 },
  { id: 'blue-lemonade', name: 'Blue Lemonade', category: 'Drinks', price: 50 },
  { id: 'cucumber-juice', name: 'Cucumber Juice', category: 'Drinks', price: 50 },
  { id: 'iced-tea-glass', name: 'Iced Tea (Glass)', category: 'Drinks', price: 50 },
  { id: 'iced-tea-pitcher', name: 'Iced Tea (Pitcher)', category: 'Drinks', price: 150 },
  { id: 'cucumber-pitcher', name: 'Cucumber Juice (Pitcher)', category: 'Drinks', price: 150 },
  { id: 'pineapple', name: 'Pineapple', category: 'Drinks', price: 50 },
  { id: 'red-iced-tea', name: 'Red Iced Tea', category: 'Drinks', price: 50 },
  { id: 'blue-lemonade-pitcher', name: 'Blue Lemonade (Pitcher)', category: 'Drinks', price: 150 },
  { id: 'pineapple-pitcher', name: 'Pineapple (Pitcher)', category: 'Drinks', price: 150 },
  { id: 'red-iced-tea-pitcher', name: 'Red Iced Tea (Pitcher)', category: 'Drinks', price: 150 },
  { id: 'coke-1.5', name: 'Coke / Royal / Sprite 1.5L', category: 'Drinks', price: 117 },
  { id: 'coke-mismo', name: 'Coke / Royal / Sprite Mismo', category: 'Drinks', price: 38 },

  // ALCOHOLIC
  { id: 'san-mig-light', name: 'San Mig Light', category: 'Alcoholic', price: 85 },
  { id: 'san-mig-apple', name: 'San Mig Apple', category: 'Alcoholic', price: 70 },
  { id: 'pale-pilsen', name: 'Pale Pilsen', category: 'Alcoholic', price: 70 },
  { id: 'red-horse-stallion', name: 'Red Horse Stallion', category: 'Alcoholic', price: 70 },
  { id: 'cerveza-negra', name: 'Cerveza Negra', category: 'Alcoholic', price: 105 },
  { id: 'red-horse-1l', name: 'Red Horse 1L', category: 'Alcoholic', price: 145 },
  { id: 'red-horse-super-1l', name: 'Red Horse Super 1L', category: 'Alcoholic', price: 155 },
  { id: 'san-mig-light-1l', name: 'San Mig Light 1L', category: 'Alcoholic', price: 150 },
  { id: 'san-mig-light-bucket', name: 'San Mig Light Bucket', category: 'Alcoholic', price: 500 },
  { id: 'san-mig-apple-bucket', name: 'San Mig Apple Bucket', category: 'Alcoholic', price: 410 },
  { id: 'pale-pilsen-bucket', name: 'Pale Pilsen Bucket', category: 'Alcoholic', price: 410 },
];

export const CATEGORIES = [
  'Breakfast',
  'Combo Meals',
  'Pork',
  'Beef',
  'Seafood',
  'Chicken',
  'Pancit',
  'Vegetables',
  'Snacks',
  'Rice',
  'Drinks',
  'Alcoholic',
];

export function getItemById(id: string): MenuItem | undefined {
  return MENU_ITEMS.find(item => item.id === id);
}

export function getItemsByCategory(category: string): MenuItem[] {
  return MENU_ITEMS.filter(item => item.category === category);
}

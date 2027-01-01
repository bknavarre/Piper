// Hosting/pantry/recipes icons (Brandon 2026-12-29: turkey not loved, pantry
// box fallback, Recipes tab home icon -> open cookbook).
// Run: node scripts/test-icons.mjs
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const hosting = readFileSync(new URL('../src/components/HostingMenu.tsx', import.meta.url), 'utf8');
assert.ok(!existsSync(new URL('../src/components/TurkeyIcon.tsx', import.meta.url)), 'turkey icon removed');
assert.ok(!app.includes('TurkeyIcon') && !hosting.includes('TurkeyIcon'), 'no turkey refs');
assert.ok(app.includes("['pantry',<PantryIcon/>,'Pantry']"), 'pantry tab uses PantryIcon, not Package box');
assert.ok(app.includes('<HostingIcon className="ui-icon"/> Hosting?'), 'hosting entry uses cloche');
assert.ok(hosting.includes('<HostingIcon className="ui-icon"/>'), 'hosting modal uses cloche');
for (const f of ['HostingIcon', 'PantryIcon']) {
  const src = readFileSync(new URL(`../src/components/${f}.tsx`, import.meta.url), 'utf8');
  assert.ok(src.includes('viewBox="0 0 24 24"') && src.includes('strokeWidth="2"'), `${f} Lucide geometry`);
  assert.ok(src.includes('aria-hidden="true"'), `${f} decorative`);
}
assert.ok(app.includes("['recipes',<BookOpen/>,'Recipes']"), 'recipes tab uses open cookbook, not Home');
assert.ok(app.includes("{icon:<BookOpen/>,tab:'Recipes'"), 'tour slide recipes icon matches tab');
assert.ok(app.includes("['Recipes',<BookOpen/>]") && app.includes("['Pantry',<PantryIcon/>]"), 'tour mini-nav matches real tabs');
console.log('test-icons ok');
// Pantry icon set doubled 71 -> 142 (Brandon 2027-01-01): every mapped icon
// file exists, and specific items beat generic catch-alls.
import { readdirSync } from 'node:fs';
const iconFiles = readdirSync(new URL('../public/pantry-icons/', import.meta.url)).filter(f => f.endsWith('.webp'));
assert.ok(iconFiles.length >= 222, `pantry icons over 200, got ${iconFiles.length}`);
const pairs = [...app.matchAll(/\[\/(.+?)\/,'([a-z-]+)'\]/g)].map(m => [new RegExp(m[1]), m[2]]);
assert.ok(pairs.length > 100, 'PANTRY_ICONS pairs parsed');
for (const [, ic] of pairs) assert.ok(iconFiles.includes(ic + '.webp'), `icon file exists: ${ic}`);
const key = n => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const iconFor = n => { const t = key(n); for (const [re, ic] of pairs) { if (re.test(t)) { if (ic === 'soda' && /\b(?:baking|washing|caustic) soda\b/.test(t)) continue; return ic; } } return 'generic'; };
const cases = { 'lime': 'lime', 'lemon': 'lemon', 'raspberries': 'raspberries', 'blackberries': 'blackberries',
  'cauliflower': 'cauliflower', 'green beans': 'green-beans', 'sweet potatoes': 'sweet-potato', 'potatoes': 'potato',
  'jalapeños': 'jalapeno', 'bell pepper': 'bell-pepper', 'cilantro': 'cilantro', 'kale': 'kale', 'lettuce': 'lettuce',
  'celery': 'celery', 'peas': 'peas', 'eggplant': 'eggplant', 'ginger': 'ginger', 'ginger ale': 'soda', 'peach': 'peach',
  'plum': 'plum', 'mango': 'mango', 'kiwi': 'kiwi', 'deli turkey': 'deli-turkey', 'turkey': 'chicken',
  'ground beef': 'ground-beef', 'steak': 'steak', 'pork chops': 'pork-chops', 'ham': 'ham', 'hot dogs': 'hot-dogs',
  'sausage': 'sausage', 'chicken wings': 'chicken-wings', 'tuna': 'tuna-can', 'tortillas': 'tortillas',
  'crackers': 'crackers', 'pretzels': 'pretzels', 'granola bars': 'granola-bars', 'popcorn': 'popcorn',
  'almonds': 'almonds', 'almond butter': 'peanut-butter', 'walnuts': 'walnuts', 'raisins': 'raisins',
  'cookies': 'cookies', 'donuts': 'donuts', 'mayonnaise': 'mayonnaise', 'mustard': 'mustard', 'mustard powder': 'spices',
  'ranch dressing': 'ranch-dressing', 'salsa': 'salsa', 'soy sauce': 'soy-sauce', 'bbq sauce': 'bbq-sauce',
  'vanilla extract': 'vanilla-extract', 'cocoa powder': 'cocoa-powder', 'chocolate chips': 'chocolate',
  'brown sugar': 'brown-sugar', 'powdered sugar': 'powdered-sugar', 'sugar': 'sugar', 'cornstarch': 'cornstarch',
  'chicken broth': 'chicken-broth', 'tomato sauce': 'tomato-sauce', 'diced tomatoes': 'canned-tomatoes',
  'quinoa': 'quinoa', 'breadcrumbs': 'breadcrumbs', 'parmesan': 'parmesan', 'mozzarella': 'mozzarella',
  'cream cheese': 'cream-cheese', 'cheese': 'cheese', 'sour cream': 'sour-cream', 'heavy cream': 'heavy-cream',
  'milk': 'milk', 'orange juice': 'orange-juice', 'orange': 'orange', 'lemonade': 'lemonade', 'wine': 'wine',
  'beer': 'beer', 'root beer': 'soda', 'baking soda': 'flour', 'dish soap': 'dish-soap', 'hand soap': 'hand-soap',
  'laundry detergent': 'laundry-detergent', 'bleach': 'bleach', 'sponges': 'sponges', 'aluminum foil': 'aluminum-foil',
  'plastic wrap': 'plastic-wrap', 'parchment paper': 'parchment-paper', 'batteries': 'batteries',
  'light bulbs': 'light-bulbs', 'shampoo': 'shampoo', 'dog food': 'dog-food',
  'limón': 'lemon', 'aguacate': 'avocado', 'camote': 'sweet-potato', 'queso crema': 'cream-cheese',
  'jugo de naranja': 'orange-juice', 'cerveza': 'beer', 'jamón': 'ham', 'fresas': 'strawberry',
  'grapefruit': 'grapefruit', 'clementine': 'clementine', 'orange': 'orange', 'cantaloupe': 'cantaloupe',
  'watermelon': 'watermelon', 'coconut': 'coconut', 'pomegranate': 'pomegranate', 'cranberries': 'cranberries',
  'asparagus': 'asparagus', 'cabbage': 'cabbage', 'brussels sprouts': 'brussels-sprouts', 'arugula': 'arugula',
  'edamame': 'edamame', 'green onions': 'green-onions', 'onion': 'onion', 'radish': 'radish',
  'butternut squash': 'butternut-squash', 'pumpkin': 'pumpkin', 'plantain': 'plantain', 'banana': 'banana',
  'tomatillo': 'tomatillo', 'basil': 'basil', 'mint': 'mint', 'rosemary': 'rosemary', 'dried basil': 'basil',
  'ground turkey': 'ground-turkey', 'chicken breast': 'chicken-breast', 'chicken thighs': 'chicken-thighs',
  'pepperoni': 'pepperoni', 'salami': 'salami', 'chorizo': 'chorizo', 'bratwurst': 'bratwurst',
  'sausage': 'sausage', 'ribs': 'ribs', 'crab': 'crab', 'lobster': 'lobster', 'scallops': 'scallops',
  'tofu': 'tofu', 'cottage cheese': 'cottage-cheese', 'ricotta': 'ricotta', 'feta': 'feta',
  'string cheese': 'string-cheese', 'whipped cream': 'whipped-cream', 'coffee creamer': 'coffee-creamer',
  'almond milk': 'almond-milk', 'apple juice': 'apple-juice', 'pickles': 'pickles', 'cucumber': 'cucumber',
  'olives': 'olives', 'hummus': 'hummus', 'guacamole': 'guacamole', 'avocado': 'avocado',
  'cashews': 'cashews', 'pistachios': 'pistachios', 'trail mix': 'trail-mix', 'tortilla chips': 'tortilla-chips',
  'chips': 'chips', 'taco shells': 'taco-shells', 'pancake mix': 'pancake-mix', 'cake mix': 'cake-mix',
  'pie crust': 'pie-crust', 'pizza dough': 'pizza-dough', 'pizza': 'pizza', 'hamburger buns': 'hamburger-buns',
  'english muffins': 'english-muffins', 'croissants': 'croissants', 'bread': 'bread',
  'canned corn': 'canned-corn', 'corn': 'corn', 'lentils': 'lentils', 'ramen': 'ramen', 'pasta': 'pasta',
  'marshmallows': 'marshmallows', 'french fries': 'french-fries', 'chicken nuggets': 'chicken-nuggets',
  'waffles': 'waffles', 'hash browns': 'hash-browns', 'dumplings': 'dumplings', 'burritos': 'burritos',
  'garlic bread': 'garlic-bread', 'garlic': 'garlic', 'conditioner': 'conditioner', 'shampoo': 'shampoo',
  'body wash': 'body-wash', 'deodorant': 'deodorant', 'toothbrush': 'toothbrush', 'dental floss': 'dental-floss',
  'mouthwash': 'mouthwash', 'razors': 'razors', 'disinfectant wipes': 'disinfectant-wipes',
  'glass cleaner': 'glass-cleaner', 'cat food': 'cat-food', 'cat litter': 'cat-litter',
  'coffee filters': 'coffee-filters', 'coffee': 'coffee', 'storage containers': 'storage-containers',
  'toronja': 'grapefruit', 'espárragos': 'asparagus', 'repollo': 'cabbage', 'cebollines': 'green-onions',
  'calabaza': 'pumpkin', 'plátano macho': 'plantain', 'albahaca': 'basil', 'pavo molido': 'ground-turkey',
  'pechuga de pollo': 'chicken-breast', 'costillas': 'ribs', 'cangrejo': 'crab', 'langosta': 'lobster',
  'leche de almendras': 'almond-milk', 'jugo de manzana': 'apple-juice', 'pepinillos': 'pickles',
  'aceitunas': 'olives', 'totopos': 'tortilla-chips', 'lentejas': 'lentils', 'papas fritas': 'french-fries',
  'pan de ajo': 'garlic-bread', 'acondicionador': 'conditioner', 'desodorante': 'deodorant',
  'cepillo de dientes': 'toothbrush', 'hilo dental': 'dental-floss', 'enjuague bucal': 'mouthwash',
  'comida para gato': 'cat-food', 'arena para gato': 'cat-litter' };
for (const [name, want] of Object.entries(cases)) assert.equal(iconFor(name), want, `${name} -> ${want}`);
console.log('pantry icons ok:', iconFiles.length, 'files,', Object.keys(cases).length, 'mapping cases');

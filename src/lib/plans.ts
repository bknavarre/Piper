// Piper plans and App Store products - Pass 30
export const ADMIN_EMAILS = ['bknavarre@gmail.com'];
export const isAdminEmail = (email?: string | null) =>
  !!email && ADMIN_EMAILS.includes(email.trim().toLowerCase());

export type Plan = 'free' | 'pro' | 'family';
export type PaidPlan = 'pro' | 'family';
export type Billing = 'annual' | 'monthly';
export type ProReason = 'general' | 'ai' | 'recipes' | 'bulkImport' | 'socialImport' | 'family';

export const FREE_RECIPE_LIMIT = 50;
export const FAMILY_MAX_MEMBERS = 5;
export const LIMITS = {
  free:   { recipes: FREE_RECIPE_LIMIT, aiPerMonth: 5,   bulkImport: false, socialImport: false },
  pro:    { recipes: Infinity,          aiPerMonth: 100, bulkImport: true,  socialImport: true },
  family: { recipes: Infinity,          aiPerMonth: 100, bulkImport: true,  socialImport: true },
} as const;

// Create these exact product IDs in App Store Connect and attach them to one
// subscription group named "Piper Membership".
export const PRICES = {
  pro: {
    annual: {
      productId: 'com.mypiperapp.piper.pro.annual',
      price: '$99.99/year', perMonth: '$8.33/month', badge: 'BEST VALUE · Save 17%',
      trial: '3 months free, then $99.99/year. Renews automatically until canceled.',
    },
    monthly: {
      productId: 'com.mypiperapp.piper.pro.monthly',
      price: '$9.99/month', perMonth: '', badge: '',
      trial: '3 months free, then $9.99/month. Renews automatically until canceled.',
    },
  },
  family: {
    annual: {
      productId: 'com.mypiperapp.piper.family.annual',
      price: '$149.99/year', perMonth: '$12.50/month', badge: 'BEST VALUE · Save 17%',
      trial: '3 months free, then $149.99/year. Renews automatically until canceled.',
    },
    monthly: {
      productId: 'com.mypiperapp.piper.family.monthly',
      price: '$14.99/month', perMonth: '', badge: '',
      trial: '3 months free, then $14.99/month. Renews automatically until canceled.',
    },
  },
} as const;

export const PRODUCT_IDS = Object.values(PRICES).flatMap(p => Object.values(p).map(x => x.productId));
export const PLAN_NAME: Record<Plan, string> = { free: 'Piper Free', pro: 'Piper Pro', family: 'Piper Family' };
export const ENTITLEMENT_IDS = { pro: 'pro', family: 'family' } as const;

export const RECIPES = {
  collection: (uid: string) => `users/${uid}/recipes`, titleField: 'title', imageField: 'image',
  favoriteField: 'favorite', updatedField: 'updatedAt', archivedField: 'archived',
};
export const isArchived = (r: any) => r?.[RECIPES.archivedField] === true;

export const TERMS_URL = 'https://upswingtx.com/piper/terms';
export const PRIVACY_URL = 'https://upswingtx.com/piper/privacy';
export const SUPPORT_URL = 'https://upswingtx.com/piper/support';
export const SUPPORT_EMAIL = 'owner@upswingtx.com';
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

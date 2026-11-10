/**
 * API Endpoints Registry
 * Centralized location for all API routes to avoid hardcoded strings throughout the app.
 */
export const ENDPOINTS = {
  AUTH: {
    SEND_OTP: '/user/auth/create',
    VERIFY_OTP: '/user/auth/verify-otp',
    LOGOUT: '/user/auth/logout',
    RESEND_OTP: '/user/auth/resend-otp',
    /** POST { refreshToken } → { accessToken, refreshToken }. Single-use: see api-client. */
    REFRESH_TOKEN: '/user/auth/refresh-token',
  },
  USER: {
    /** One resource, two verbs: GET reads the profile, PATCH updates it. */
    PROFILE: '/user/profile',
  },
  /** Saved addresses. The list puts the default first, then the most recently updated. */
  ADDRESS: {
    LIST: '/user/address/all-addresses',
    CREATE: '/user/address',
    /** PATCH edits (or makes default), DELETE removes. */
    BY_ID: (id: number) => `/user/address/${id}`,
  },
  /**
   * The backend's Google lookups: the app never calls Google's Geocoding or
   * Places APIs itself. 30 a minute and 500 a day per customer, all three combined.
   */
  LOCATION: {
    REVERSE_GEOCODE: '/user/location/reverse-geocode',
    AUTOCOMPLETE: '/user/location/autocomplete',
    PLACE: (placeId: string) =>
      `/user/location/place/${encodeURIComponent(placeId)}`,
  },
  MENU: {
    // CATEGORIES: '/menu/categories',
    // ITEMS: '/menu/items',
    // ITEM_DETAILS: (id: string) => `/menu/items/${id}`,
  },
  ORDERS: {
    // LIST: '/orders',
    // CREATE: '/orders/create',
    // DETAILS: (id: string) => `/orders/${id}`,
    // TRACKING: (id: string) => `/orders/track/${id}`,
  },
  CART: {
    // SYNC: '/cart/sync',
  },
} as const;

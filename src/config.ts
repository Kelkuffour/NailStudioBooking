// Your own WhatsApp number (international format, digits only, e.g. '233241234567').
// When set, every "Get your booking link" button opens a chat with you. Until then
// those buttons scroll to the setup section, which shows a placeholder.
export const SALES_WHATSAPP = '';

// Your Instagram handle (without @) for the footer. Empty shows a placeholder.
export const SALES_INSTAGRAM = '';

// Real quotes from real shops. Leave empty until you have them; never invent these.
export const TESTIMONIALS: { quote: string; name: string; shop: string; result?: string }[] = [];

// While true, empty slots above (WhatsApp, Instagram, testimonials) show visible
// "goes here" placeholders so you can see where they will sit. Set false before launch.
export const SHOW_PLACEHOLDERS = false;

// Demo only: how long a first visit to each screen takes to "fetch", so the loading
// states can be seen. Set to 0 to turn the delay off. Real data replaces this.
export const DEMO_LATENCY_MS = 900;

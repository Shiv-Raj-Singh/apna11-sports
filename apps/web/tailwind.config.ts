import type { Config } from "tailwindcss";

// Mobile-first default breakpoints (NFR-002): base styles target 360px.
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
} satisfies Config;

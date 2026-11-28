import type { Config } from "tailwindcss";

/**
 * "Club poster" system: royal-blue grid panels, electric-lime accents, white
 * surfaces on a cool off-white page, ink for text. Legacy token names
 * (coal/cream/ember/emberdark) are kept and remapped so vendored components
 * inherit the look.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  // hover: variants only apply on devices that can actually hover.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        royal: "#1B3FE4", // poster panels (hero, headers, feature blocks)
        royaldeep: "#1430C2", // pressed / deeper blue
        ink: "#0C0F0A", // primary text
        pitch: "#151A12", // raised surface on ink
        turf: "#1F2619", // hairlines / hover on ink
        mist: "#EEF1FA", // page background (cool, sits with the blue)
        chalk: "#FCFDFF", // sections on the page
        lime: "#C6F135", // the one accent
        limeink: "#4A7000", // lime-family text on light surfaces (AA)
        coral: "#FF6A3D",
        // legacy names -> new values
        coal: "#0C0F0A",
        cream: "#F3F5EE",
        ember: "#1B3FE4",
        emberdark: "#1430C2",
        // outcome colours (on ink)
        home: "#C6F135",
        draw: "#C9CEC0",
        away: "#FF6A3D",
      },
      fontFamily: {
        display: ["var(--font-display)", "Impact", "sans-serif"],
        mono: ["var(--font-sans)", "sans-serif"], // no mono in the brand; Sofia Sans tabular figures
        sans: ["var(--font-sans)", "sans-serif"],
      },
      borderRadius: {
        panel: "1.5rem", // sections; posters use 2.5rem, cards rounded-2xl
      },
    },
  },
  plugins: [],
};

export default config;

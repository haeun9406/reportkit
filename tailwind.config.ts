import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
    "./services/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#f5efe4",
        ink: "#1d1b18",
        ember: "#b14a1f",
        pine: "#23443a",
        sand: "#e7dcc7",
        paper: "#fffdf7"
      },
      boxShadow: {
        card: "0 18px 60px rgba(35, 68, 58, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;

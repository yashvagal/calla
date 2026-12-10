import process from "node:process";
import type { AppMeta } from "@calcom/types/App";

export const metadata = {
  // Shown as Rondo (Yash, Dec 10): every booking gets its own room on rondo.studiko.app.
  name: "Rondo",
  description: "Rondo is the built-in video room: every booking gets its own room on rondo.studiko.app.",
  installed: !!(process.env.RONDO_URL || process.env.DAILY_API_KEY),
  type: "daily_video",
  variant: "conferencing",
  url: "https://rondo.studiko.app",
  categories: ["conferencing"],
  logo: "icon.svg",
  publisher: "Calla",
  category: "conferencing",
  slug: "daily-video",
  title: "Rondo",
  isGlobal: true,
  email: "support@studiko.app",
  appData: {
    location: {
      linkType: "dynamic",
      type: "integrations:daily",
      label: "Rondo",
    },
  },
  key: { apikey: process.env.DAILY_API_KEY },
  dirName: "dailyvideo",
  isOAuth: false,
} as AppMeta;

export default metadata;

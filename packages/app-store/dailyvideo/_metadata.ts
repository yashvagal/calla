import process from "node:process";
import type { AppMeta } from "@calcom/types/App";

export const metadata = {
  name: "Calla Video",
  description: process.env.RONDO_URL
    ? "Calla Video is the built-in video call room, powered by Rondo."
    : "Calla Video is the built-in video call room, powered by Daily.co.",
  installed: !!(process.env.RONDO_URL || process.env.DAILY_API_KEY),
  type: "daily_video",
  variant: "conferencing",
  url: "https://daily.co",
  categories: ["conferencing"],
  logo: "icon.svg",
  publisher: "Calla",
  category: "conferencing",
  slug: "daily-video",
  title: "Calla Video",
  isGlobal: true,
  email: "support@studiko.app",
  appData: {
    location: {
      linkType: "dynamic",
      type: "integrations:daily",
      label: "Calla Video",
    },
  },
  key: { apikey: process.env.DAILY_API_KEY },
  dirName: "dailyvideo",
  isOAuth: false,
} as AppMeta;

export default metadata;

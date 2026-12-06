import type { AppMeta } from "@calcom/types/App";

export const metadata = {
  name: "Giphy",
  description:
    "GIPHY is your top source for the best & newest GIFs & Animated Stickers online. Find everything from funny GIFs, reaction GIFs, unique GIFs and more.",
  installed: true,
  categories: ["other"],
  logo: "icon.svg",
  publisher: "Calla",
  slug: "giphy",
  title: "Giphy",
  type: "giphy_other",
  url: "https://giphy.com",
  variant: "other",
  extendsFeature: "EventType",
  email: "support@studiko.app",
  dirName: "giphy",
  isOAuth: false,
} as AppMeta;

export default metadata;

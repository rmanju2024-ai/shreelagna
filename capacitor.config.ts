import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "in.marriageconnect.app",
  appName: "Marriage Connect",
  webDir: "public",
  server: {
    url: "https://www.marriageconnect.in",
    androidScheme: "https",
    cleartext: false,
  },
};

export default config;

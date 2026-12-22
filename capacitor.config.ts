import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ca.urgencesquebec.app",
  appName: "Urgences Québec",
  webDir: "out",
  server: {
    // Native shells load the Vercel app so Next.js API routes stay available.
    url: process.env.CAPACITOR_SERVER_URL || "https://urgences-hopitaux.vercel.app",
    cleartext: false,
  },
  ios: {
    contentInset: "automatic",
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;

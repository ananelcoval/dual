
// ==================================================
// DUAL. — System Configuration
// ==================================================
 
export const CONFIG = {

  // Application
  app: {
    id: "dual",
    name: "DUAL.",
    tagline: "Two worlds. One space.",
    version: "1.0.0",
    environment: "production",
    language: "ru",
    defaultProfile: "ananel"
  },

  // Deployment
  deployment: {
    owner: "ananelcoval",
    repository: "dual",
    branch: "main",
    basePath: "/dual/",
    baseUrl: "https://ananelcoval.github.io/dual/"
  },

  // GitHub connection
  github: {
    apiUrl: "https://api.github.com",
    owner: "ananelcoval",
    repository: "ananel-hosting",
    branch: "main"
  },

  // Storage configuration
  storage: {

    local: {
      enabled: true,
      namespace: "dual",
      schemaVersion: 1
    },

    github: {
      enabled: true,
      owner: "ananelcoval",
      repository: "ananel-hosting",
      branch: "main",
      publicUrl:
        "https://ananelcoval.github.io/ananel-hosting/"
    },

    private: {
      enabled: false,
      provider: null
    }
  },

  // Storage paths
  paths: {
    data: "data",
    shared: "data/shared",
    test: "data/_test",
    sole: "data/sole",
    extra: "data/extra"
  },

  // System resources
  resources: {
    apps: "apps/",
    icons: "assets/icons/",
    wallpapers: "assets/wallpapers/",
    graphics: "assets/graphics/"
  },

  // Security
  security: {
    rememberTokenByDefault: false,
    requireConfirmationForDelete: true,
    allowApplicationRepositoryWrites: false
  },

  // System features
  features: {
    profileSwitching: true,
    appRegistry: true,
    desktopWidgets: true,
    commandCenter: true,
    notifications: true,

    cloudSync: false,
    webPush: false,
    automation: false,
    aiAssistant: false
  }

};

export default CONFIG;

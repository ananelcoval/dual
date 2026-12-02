
// ==================================================
// DUAL. — System Configuration
// ==================================================

// --------------------------------------------------
// Deployment resolution
// --------------------------------------------------

const APPLICATION_URL = new URL("../", import.meta.url);

const DEPLOYMENT_DEFAULTS = {
  owner: "ananelcoval",
  repository: "dual",
  branch: "main"
};

const LEGACY_STORAGE = {
  owner: "ananelcoval",
  repository: "ananel-hosting",
  branch: "main",
  publicUrl:
    "https://ananelcoval.github.io/ananel-hosting/"
};

// --------------------------------------------------
// System configuration
// --------------------------------------------------

export const CONFIG = {

  // Application identity

  app: {
    id: "dual",
    name: "DUAL.",
    tagline: "Two worlds. One space.",
    version: "1.0.0",
    architectureVersion: "2.0.0",
    environment: "production",
    language: "ru",
    defaultProfile: "ananel"
  },

  // Deployment
  // Runtime paths are resolved independently
  // of the current hosting provider.

  deployment: {
    ...DEPLOYMENT_DEFAULTS,

    provider: "github-pages",

    basePath: APPLICATION_URL.pathname,
    baseUrl: APPLICATION_URL.href,

    portable: true
  },

  // Project constraints

  project: {
    singleUser: true,
    mandatoryBudget: 0,
    currency: "CHF",

    requireApprovalForExternalServices: true,
    requireApprovalForPaidDependencies: true
  },

  // GitHub connection
  // Legacy compatibility configuration.
  // New applications must use Storage providers.

  github: {
    apiUrl: "https://api.github.com",
    owner: LEGACY_STORAGE.owner,
    repository: LEGACY_STORAGE.repository,
    branch: LEGACY_STORAGE.branch
  },

  // Storage configuration

  storage: {

    local: {
      enabled: true,

      // Preserve existing user data.
      namespace: "dual",
      schemaVersion: 1
    },

    github: {
      enabled: true,
      owner: LEGACY_STORAGE.owner,
      repository: LEGACY_STORAGE.repository,
      branch: LEGACY_STORAGE.branch,
      publicUrl: LEGACY_STORAGE.publicUrl
    },

    private: {
      enabled: false,
      provider: null
    },

    // Provider-independent architecture.
    // Reserved until Storage integration.

    policy: {
      localFirst: true,
      defaultVisibility: "private",

      allowPublicFallbackForPrivateData: false,
      requireConfirmedWrites: true,
      preserveUnknownData: true,
      preservePendingOperations: true,

      allowSilentOverwrite: false,
      allowAutomaticDestructiveReset: false
    },

    providers: {
      default: "local",

      local: {
        enabled: true
      },

      github: {
        enabled: false
      }
    },

    registry: {
      enabled: false,
      allowMultipleProviders: true,
      allowMultipleStorages: true,

      capacityWarningThresholds: [
        0.70,
        0.85,
        0.95
      ]
    }
  },

  // Storage paths
  // Existing paths remain unchanged.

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
    graphics: "assets/graphics/",
    fonts: "assets/fonts/"
  },

  // Workspace architecture

  workspaces: {
    initialIds: [
      "ananel",
      "milena"
    ],

    sharedScope: "shared",
    systemScope: "system",

    preserveStableIds: true,

    lifecycle: {
      active: "active",
      hidden: "hidden",
      paused: "paused",
      archived: "archived"
    },

    allowAdditionalWorkspaces: false,
    allowRename: false,
    allowArchive: false
  },

  // Data compatibility
  // Individual modules retain their own schema versions.

  data: {
    requireStableIds: true,
    requireSchemaVersions: true,

    preserveExistingIds: true,
    preserveHistory: true,
    preserveRelationships: true,
    preserveUnknownFields: true,

    rejectUnsupportedNewerSchemas: true,
    requireBackupBeforeMigration: true,
    requireMigrationValidation: true,

    allowSilentDataLoss: false
  },

  // History and retrospective processing

  history: {
    enabled: false,

    preserveArchivedRecords: true,
    supportRetrospectiveProcessing: true,
    preventDuplicateProcessing: true,

    distinguishFactsFromEstimates: true,
    allowAnalysisExclusions: true,

    collectBehavioralObservationsByDefault: false
  },

  // Synchronization
  // No cloud operations until implementation
  // and explicit provider configuration.

  sync: {
    enabled: false,

    localFirst: true,
    resumeOnStartup: true,
    resumeOnReconnect: true,

    requireOperationIds: true,
    requireRevisionChecks: true,
    requireRemoteConfirmation: true,

    preserveConflictingVersions: true,
    allowBlindOverwrite: false,

    statuses: {
      localSaved: "local-saved",
      pending: "pending",
      syncing: "syncing",
      synced: "synced",
      error: "error",
      conflict: "conflict"
    }
  },

  // Offline architecture

  offline: {
    enabled: false,

    preservePendingOperations: true,
    preserveLocalDrafts: true,

    cacheApplicationResources: true,
    cacheFonts: true,
    cacheIcons: true,

    downloadEntireMediaArchive: false,

    allowSelectiveMediaCache: true,
    allowOfflineImageProcessing: true,

    requireCoherentResourceVersions: true
  },

  // Backup and recovery

  backup: {
    enabled: false,

    format: "dual-backup",
    formatVersion: 1,

    includePendingOperations: true,
    includeHistory: true,
    includeRelationships: true,
    includeSchemaVersions: true,

    excludeCredentials: true,

    requireIntegrityChecks: true,
    requireRestoreValidation: true,
    requireConfirmationForReplacement: true,

    allowSelectiveExport: true,
    allowMediaExport: true,
    allowFullSystemExport: true,

    automaticLocalFileWrites: false
  },

  // Application updates

  updates: {
    automaticResourceVersioning: false,

    requireCompatibleResources: true,
    preserveUserData: true,
    preservePendingOperations: true,

    allowAutomaticStorageReset: false,
    allowAutomaticDatabaseDeletion: false
  },

  // Time architecture
  // Existing Time Manager remains authoritative.

  time: {
    workingDay: {
      enabled: false,

      // Pending user approval.
      mode: null,
      boundary: null,

      preserveActualDeadlines: true,
      preserveActualTimestamps: true,

      supportedModes: [
        "fixed",
        "manual",
        "session",
        "combined"
      ]
    },

    dateDisplay: {
      mode: "calendar"
    }
  },

  // Working sessions

  timers: {
    enabled: false,

    optional: true,
    persistActiveSession: true,

    allowMultipleSessionsPerAction: true,
    allowConcurrentActiveSessions: false,

    allowManualCorrection: true,
    allowStatisticsExclusion: true
  },

  // Quick Capture

  quickCapture: {
    enabled: false,

    contextual: true,
    preserveOriginalInput: true,

    reuseKnownData: true,
    clarifyAmbiguousValues: true,

    allowUnconfirmedAmbiguousMatches: false
  },

  // Security

  security: {
    rememberTokenByDefault: false,
    requireConfirmationForDelete: true,
    allowApplicationRepositoryWrites: false,

    defaultDataVisibility: "private",

    allowCredentialsInExports: false,
    allowCredentialsInLogs: false,
    allowCredentialsInUrls: false,

    lock: {
      enabled: false,

      lockOnStartup: true,
      allowManualLock: true,
      allowOfflineUnlock: true,

      // Preliminary value.
      inactivityMinutes: 15,

      hidePrivateContentBeforeUnlock: true
    },

    encryption: {
      enabled: false,
      provider: null
    }
  },

  // Diagnostics

  diagnostics: {
    enabled: true,

    independentPage: true,
    isolateTestData: true,

    redactCredentials: true,
    redactPrivateContent: true,

    preserveErrorHistory: true,

    quickCheckEnabled: false,
    fullCheckEnabled: false
  },

  // System features
  // Flags describe actual availability.
  // Reserved features remain disabled.

  features: {
    profileSwitching: true,
    appRegistry: true,
    desktopWidgets: true,
    commandCenter: true,
    notifications: true,

    cloudSync: false,
    webPush: false,
    automation: false,
    aiAssistant: false,

    workspaceManagement: false,
    applicationLifecycle: false,

    workingDate: false,
    workingSessions: false,

    quickCapture: false,
    contextualNavigation: false,

    compass: false,
    adaptivePlanning: false,
    personalAdaptation: false,
    crossWorkspaceAttention: false,

    historicalProcessing: false,
    dataMigrations: false,

    storageRegistry: false,
    providerAdapters: false,
    durableSyncQueue: false,

    offlineMode: false,
    automaticResourceUpdates: false,

    lockScreen: false,
    dataEncryption: false,

    backupRecovery: false,
    fullSystemExport: false,
    mediaExport: false,

    hostingEngine: false,
    productCatalog: false,
    orderProcessing: false,
    bbcodeEngine: false,
    deliveryProcessing: false,

    lifeLab: false,
    utilityLab: false,

    universalSearch: false,
    sessionRestore: false,

    advancedDiagnostics: false
  }

};

export default CONFIG;

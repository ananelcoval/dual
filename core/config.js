
// ==================================================
// DUAL. — System Configuration
// Architecture 2.0.0
// Foundation — Temporal Architecture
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

  // ------------------------------------------------
  // Application identity
  // ------------------------------------------------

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

  // ------------------------------------------------
  // Deployment
  // ------------------------------------------------

  // Runtime paths are resolved independently
  // of the current hosting provider.

  deployment: {
    ...DEPLOYMENT_DEFAULTS,

    provider: "github-pages",

    basePath: APPLICATION_URL.pathname,
    baseUrl: APPLICATION_URL.href,

    portable: true
  },

  // ------------------------------------------------
  // Project constraints
  // ------------------------------------------------

  project: {
    singleUser: true,
    mandatoryBudget: 0,
    currency: "CHF",

    requireApprovalForExternalServices: true,
    requireApprovalForPaidDependencies: true
  },

  // ------------------------------------------------
  // GitHub connection
  // ------------------------------------------------

  // Legacy compatibility configuration.
  // New applications must use Storage providers.

  github: {
    apiUrl: "https://api.github.com",
    owner: LEGACY_STORAGE.owner,
    repository: LEGACY_STORAGE.repository,
    branch: LEGACY_STORAGE.branch
  },

  // ------------------------------------------------
  // Storage configuration
  // ------------------------------------------------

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

  // ------------------------------------------------
  // Storage paths
  // ------------------------------------------------

  // Existing paths remain unchanged.

  paths: {
    data: "data",
    shared: "data/shared",
    test: "data/_test",
    sole: "data/sole",
    extra: "data/extra"
  },

  // ------------------------------------------------
  // System resources
  // ------------------------------------------------

  resources: {
    apps: "apps/",
    icons: "assets/icons/",
    wallpapers: "assets/wallpapers/",
    graphics: "assets/graphics/",
    fonts: "assets/fonts/"
  },

  // ------------------------------------------------
  // Workspace architecture
  // ------------------------------------------------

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

  // ------------------------------------------------
  // Data compatibility
  // ------------------------------------------------

  // Individual modules retain their own
  // schema versions.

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

  // ------------------------------------------------
  // History and retrospective processing
  // ------------------------------------------------

  history: {
    enabled: false,

    preserveArchivedRecords: true,
    supportRetrospectiveProcessing: true,
    preventDuplicateProcessing: true,

    distinguishFactsFromEstimates: true,
    allowAnalysisExclusions: true,

    collectBehavioralObservationsByDefault: false
  },

  // ------------------------------------------------
  // Synchronization
  // ------------------------------------------------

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

  // ------------------------------------------------
  // Offline architecture
  // ------------------------------------------------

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

    requireCoherentResourceVersions: true,

    // Session entry may select a local-only mode
    // after offline support is implemented.

    allowOfflineSessionEntry: true,

    requireLocalResourcesForOfflineStartup: true,

    requireDurableStorageForPendingMedia: true,

    preserveSessionOnConnectionLoss: true,
    preserveWorkingDayOnConnectionLoss: true,

    requireConfirmedLocalSave: true,

    allowSilentSaveFailure: false
  },

  // ------------------------------------------------
  // Connectivity architecture
  // ------------------------------------------------

  // Connectivity is independent of the session,
  // working day and active workspace.
  //
  // AUTO and OFFLINE are the only user modes.
  //
  // Network availability and user permission
  // to use the network are different concepts.

  connectivity: {
    enabled: false,

    schemaVersion: 1,

    scope: "system",

    storageKey: "system/connectivity",

    defaultMode: "auto",

    modes: {
      auto: "auto",
      offline: "offline"
    },

    availability: {
      unknown: "unknown",
      online: "online",
      offline: "offline"
    },

    persistSelectedMode: true,

    allowSelectionAtSessionEntry: true,

    allowChangeThroughSessionScreen: true,

    preserveModeOnUnexpectedClosure: true,

    preserveSessionOnModeChange: true,

    preserveWorkingDayOnModeChange: true,

    auto: {
      detectAvailabilityOnEntry: true,

      monitorAvailabilityDuringSession: true,

      allowRemoteOperationsWhenAvailable: true,

      resumePendingOperationsWhenAvailable: true,

      requireVerifiedProviderAvailability: true
    },

    forcedOffline: {
      allowLocalOperations: true,

      allowRemoteOperations: false,

      allowBackgroundSync: false,

      allowAutomaticRemoteRetries: false,

      preservePendingOperations: true,

      requireExplicitModeChange: true,

      leaveOnReconnect: false
    },

    indicators: {
      distinguishSelectedMode: true,
      distinguishNetworkAvailability: true,
      distinguishLocalSaveState: true,
      distinguishSynchronizationState: true
    }
  },

  // ------------------------------------------------
  // Backup and recovery
  // ------------------------------------------------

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

  // ------------------------------------------------
  // Application updates
  // ------------------------------------------------

  updates: {
    automaticResourceVersioning: false,

    requireCompatibleResources: true,
    preserveUserData: true,
    preservePendingOperations: true,

    allowAutomaticStorageReset: false,
    allowAutomaticDatabaseDeletion: false,

    preserveActiveWorkingDay: true,
    preserveActiveSession: true,

    preserveUnfinishedLifecycleOperations: true
  },

  // ------------------------------------------------
  // Time architecture
  // ------------------------------------------------

  // Time Manager remains authoritative for
  // actual timestamps and calendar time.
  //
  // Working dates never replace actual timestamps.
  //
  // Calendar events and deadlines retain
  // their original temporal meaning.

  time: {

    actualTime: {
      source: "device",

      timestampFormat: "unix-milliseconds",

      serializationFormat: "iso-8601-utc",

      preserveOriginalTimestamp: true,

      preserveOriginalTimeZone: true,

      allowAutomaticTimestampRewriting: false
    },

    calendarDay: {
      boundary: "00:00",

      useEffectiveProfileTimeZone: true,

      independentOfWorkingDay: true,

      independentOfSession: true
    },

    clock: {

      // Reference configuration for the
      // existing Time Manager.
      //
      // Runtime scheduling remains owned
      // by core/time.js until integration.

      refreshInterval: 15000,

      minimumRefreshDelay: 25,

      alignWithMinuteBoundary: true,

      observeAllWorkspaces: true,

      clockDiscontinuityThreshold: 60000,

      clockDriftThreshold: 5000,

      refreshOnVisibilityChange: true,

      refreshOnWindowFocus: true,

      refreshOnPageShow: true,

      refreshOnProfileChange: true,

      detectDeviceTimeZoneChanges: true,

      detectEffectiveTimeZoneChanges: true,

      detectClockDiscontinuities: true,

      inferSessionEndFromClockGap: false,

      inferActivityFromClockGap: false
    },

    // ----------------------------------------------
    // Working day
    // ----------------------------------------------

    // A working day is explicitly controlled
    // by the user.
    //
    // A working day may contain multiple sessions.
    //
    // Crossing midnight does not close it.

    workingDay: {
      enabled: false,

      schemaVersion: 1,

      scope: "system",

      storageKey: "system/working-day",

      historyStorageKey: "system/working-day-history",

      mode: "manual",

      boundary: null,

      preserveActualDeadlines: true,

      preserveActualTimestamps: true,

      supportedModes: [
        "fixed",
        "manual",
        "session",
        "combined"
      ],

      // Only manual mode is planned
      // for the initial implementation.

      initialAvailableModes: [
        "manual"
      ],

      states: {
        active: "active",
        closing: "closing",
        closed: "closed"
      },

      requireStableId: true,

      requireExplicitStart: true,

      requireExplicitEnd: true,

      allowMultipleSessions: true,

      allowMultipleWorkingDaysPerCalendarDate: true,

      allowCrossMidnight: true,

      allowMultipleCalendarDays: true,

      allowContinuationAfterSessionEnd: true,

      preserveOnApplicationClose: true,

      preserveOnDeviceRestart: true,

      preserveOnUnexpectedClosure: true,

      preserveOnProfileChange: true,

      preserveOnTimeZoneChange: true,

      preserveOnConnectionModeChange: true,

      preserveOnApplicationUpdate: true,

      autoEndAtMidnight: false,

      autoEndOnInactivity: false,

      autoEndOnSessionEnd: false,

      autoEndOnApplicationClose: false,

      autoEndOnProfileChange: false,

      autoEndOnTimeZoneChange: false,

      autoEndOnConnectionLoss: false,

      dateAssignment: {
        defaultSource: "calendar-date-at-start",

        persistAssignedDate: true,

        preserveDateAcrossMidnight: true,

        preserveDateAcrossTimeZones: true,

        allowExplicitDateSelection: true,

        allowSilentDateReassignment: false
      },

      transitions: {
        requireOperationId: true,

        requireRevisionCheck: true,

        preventDuplicateTransitions: true,

        requireSessionEndBeforeDayClosure: true,

        requireExplicitNewDay: true
      },

      corrections: {
        enabled: false,

        preserveOriginalRecord: true,

        distinguishCorrectedValues: true,

        requireCorrectionHistory: true
      }
    },

    dateDisplay: {
      mode: "calendar",

      preserveExistingSystemBar: true,

      allowSeparateWorkingDate: true,

      replaceCalendarDateWithWorkingDate: false
    }
  },

  // ------------------------------------------------
  // System sessions
  // ------------------------------------------------

  // A system session represents a continuous
  // user-defined working period.
  //
  // It is not a browser session, authentication
  // session, task timer or activity measurement.
  //
  // A single session may span multiple launches
  // and multiple calendar dates.

  sessions: {
    enabled: false,

    schemaVersion: 1,

    scope: "system",

    storageKey: "system/session",

    historyStorageKey: "system/session-history",

    transitionStorageKey: "system/session-transition",

    requireStableId: true,

    requireWorkingDayId: true,

    requireRevision: true,

    requireOperationId: true,

    states: {
      active: "active",
      closing: "closing",
      closed: "closed"
    },

    // System-wide session.
    //
    // Switching between Ananel and Milena
    // does not create another session.

    sharedAcrossWorkspaces: true,

    allowMultipleActiveSessions: false,

    allowMultipleSessionsPerWorkingDay: true,

    allowCrossMidnight: true,

    allowMultipleCalendarDays: true,

    start: {
      requireExplicitAction: true,

      resumeExistingSessionByDefault: true,

      createNewSessionWhenPreviousClosed: true,

      createNewWorkingDayAutomatically: false,

      allowSameWorkingDayContinuation: true,

      allowConnectionModeSelection: true,

      requireTaskPlanning: false,

      requireCompassAvailability: false
    },

    persistence: {
      localFirst: true,

      persistOnCreation: true,

      persistTransitionsImmediately: true,

      preserveOnApplicationClose: true,

      preserveOnBrowserReload: true,

      preserveOnDeviceRestart: true,

      preserveOnUnexpectedClosure: true,

      preserveOnProfileChange: true,

      preserveOnTimeZoneChange: true,

      preserveOnConnectionLoss: true,

      preserveOnConnectionModeChange: true,

      preserveOnApplicationUpdate: true
    },

    termination: {
      requireExplicitAction: true,

      requireLocalSaveConfirmation: true,

      requireConfirmedRemoteSync: false,

      preservePendingRemoteOperations: true,

      preserveLocalDrafts: true,

      allowWithoutTaskReview: true,

      returnToEntryScreen: true,

      closeBrowserTab: false,

      closeApplicationProcess: false,

      autoEndAtMidnight: false,

      autoEndOnInactivity: false,

      autoEndOnBrowserClose: false,

      autoEndOnDeviceShutdown: false,

      autoEndOnProfileChange: false,

      autoEndOnTimeZoneChange: false,

      autoEndOnConnectionLoss: false,

      autoEndOnConnectionModeChange: false,

      autoEndOnScreenLock: false,

      endWorkingDayAutomatically: false
    },

    history: {
      preserveCompletedSessions: true,

      preserveActualStartTime: true,

      preserveActualEndTime: true,

      preserveWorkingDayId: true,

      preserveTemporalContext: true,

      preserveStartTimeZone: true,

      preserveEndTimeZone: true,

      preserveTransitionReasons: true,

      allowSilentHistoryDeletion: false
    },

    recovery: {
      restoreActiveSession: true,

      preserveExistingSessionId: true,

      restoreIncompleteTransition: true,

      distinguishUnexpectedClosure: true,

      preventDuplicateSessionCreation: true,

      preventDuplicateSessionCompletion: true,

      allowResumeAfterLongAbsence: true,

      automaticallyCloseOldSessions: false,

      allowReopenClosedSession: false,

      requireCorrectionHistory: true
    },

    concurrency: {
      preventDuplicateActiveSessions: true,

      coordinateSameOriginTabs: true,

      requireAtomicLocalTransitions: true,

      requireRevisionChecks: true,

      allowSilentConflictResolution: false,

      preserveConflictingVersions: true,

      // Cross-device coordination requires
      // the future synchronization layer.

      crossDeviceCoordinationEnabled: false
    },

    activity: {

      // System session duration is not
      // equivalent to actual work duration.

      trackingEnabled: false,

      countOpenApplicationAsWork: false,

      countInactiveTimeAsWork: false,

      inferUserActivityFromSession: false,

      allowFutureTaskTimers: true
    }
  },

  // ------------------------------------------------
  // System lifecycle
  // ------------------------------------------------

  // Lifecycle controls application state.
  //
  // It does not replace Session Manager,
  // Time Manager or authentication.
  //
  // Screen locking and ending a session
  // are independent operations.

  lifecycle: {
    enabled: false,

    schemaVersion: 1,

    scope: "system",

    storageKey: "system/lifecycle",

    transitionStorageKey: "system/lifecycle-transition",

    states: {
      starting: "starting",
      entry: "entry",
      active: "active",
      locked: "locked",
      transitioning: "transitioning",
      recovering: "recovering",
      error: "error"
    },

    actions: {
      enter: "enter",

      resumeSession: "resume-session",

      lock: "lock",

      endSession: "end-session",

      endWorkingDay: "end-working-day",

      changeConnectionMode: "change-connection-mode"
    },

    startup: {
      restorePersistedState: true,

      restoreUnfinishedTransition: true,

      showEntryScreenByDefault: true,

      resumeExistingSessionByDefault: true,

      automaticallyCreateSession: false,

      automaticallyCreateWorkingDay: false,

      automaticallyCompleteWorkingDay: false
    },

    locking: {
      preserveSession: true,

      preserveWorkingDay: true,

      preserveLocalDrafts: true,

      preservePendingOperations: true
    },

    transitions: {
      serializeOperations: true,

      requireOperationIds: true,

      requireRevisionChecks: true,

      preventDuplicateOperations: true,

      persistTransitionState: true,

      supportInterruptedTransitionRecovery: true,

      preventConcurrentTransitions: true
    },

    persistence: {
      saveBeforeExplicitExit: true,

      verifyLocalSaveBeforeExit: true,

      preserveUnfinishedOperations: true,

      preservePendingRemoteOperations: true,

      requireRemoteSyncBeforeExit: false,

      relyOnUnloadEventForPersistence: false,

      allowSilentSaveFailure: false
    },

    failureHandling: {
      allowRetry: true,

      allowCancelBeforeCommit: true,

      preserveCurrentSessionOnSaveFailure: true,

      preventSuccessOnIncompleteSave: true,

      allowAutomaticDestructiveReset: false
    },

    recovery: {
      enabled: false,

      restoreLastValidState: true,

      preserveUnfinishedTransition: true,

      preserveUnknownData: true,

      requireRecoveryValidation: true,

      allowSilentDataLoss: false,

      inferSessionEndFromMissingHeartbeat: false,

      inferWorkingDayEndFromInactivity: false
    }
  },

  // ------------------------------------------------
  // Session interface
  // ------------------------------------------------

  // The entry screen is system-wide.
  //
  // It does not belong to the Ananel
  // or Milena workspace theme.
  //
  // Authentication will be attached later.
  //
  // A visual entry screen is not a
  // security boundary.

  sessionInterface: {
    enabled: false,

    schemaVersion: 1,

    scope: "system",

    storageKey: "appearance/session-screen",

    entry: {
      showOnApplicationStartup: true,

      showAfterSessionEnd: true,

      showAfterWorkingDayEnd: true,

      showOnManualLock: true,

      showForConnectionModeChange: true,

      allowResumeSession: true,

      allowStartSession: true,

      allowContinueWorkingDay: true,

      allowStartWorkingDay: true,

      allowConnectionModeSelection: true,

      requireExplicitNewDaySelection: true,

      requireTaskPlanning: false,

      requireDailyReview: false,

      requireCompassReview: false
    },

    exit: {
      requireExplicitConfirmation: true,

      distinguishSessionEndFromWorkingDayEnd: true,

      distinguishLockFromSessionEnd: true,

      allowCancelBeforeCommit: true,

      displayLocalSaveState: true,

      displayPendingOperationState: true,

      showSaveFailure: true,

      returnToEntryScreen: true
    },

    controls: {
      desktopSystemBar: true,

      mobileMenu: true,

      commandCenterIntegration: true,

      allowManualLock: true,

      allowSessionEnd: true,

      allowWorkingDayEnd: true,

      allowConnectionModeChange: true,

      closeBrowserTab: false
    },

    appearance: {
      independentTheme: true,

      inheritActiveWorkspaceTheme: false,

      themeScope: "system",

      defaultTheme: null,

      customizationEnabled: false,

      supportWallpaper: true,

      supportTypography: true,

      supportColorPalette: true,

      supportClockLayout: true,

      supportDateLayout: true,

      supportBranding: true
    },

    privacy: {
      hideWorkspaceContent: true,

      hideTaskDetailsBeforeEntry: true,

      hidePrivateNotificationsBeforeEntry: true,

      hidePrivateSessionDetailsBeforeAuthentication: true,

      authenticationRequired: false
    }
  },

  // ------------------------------------------------
  // Lifecycle integrations
  // ------------------------------------------------

  // Foundation provides lifecycle contracts.
  //
  // Daily owns tasks, recurrence and planning.
  //
  // Compass owns intelligent review, attention
  // management and retrospective recommendations.
  //
  // Neither module is required for a system
  // session to start or end.

  lifecycleIntegrations: {
    enabled: false,

    requireCoreIndependence: true,

    requireExplicitParticipantRegistration: true,

    requireOperationIds: true,

    preventDuplicateProcessing: true,

    preserveUnfinishedIntegrationOperations: true,

    allowMissingOptionalParticipants: true,

    daily: {
      enabled: false,

      required: false,

      receiveSessionStarted: true,

      receiveSessionEnded: true,

      receiveWorkingDayStarted: true,

      receiveWorkingDayEnded: true,

      refreshTaskStateOnSessionEntry: true,

      preventDuplicateDailyCycles: true,

      distinguishSessionRefreshFromDayRollover: true,

      allowAutomaticDeadlineRewriting: false,

      allowAutomaticTaskCompletion: false
    },

    compass: {
      enabled: false,

      required: false,

      allowSessionReview: true,

      allowWorkingDayReview: true,

      allowLongAbsenceReview: true,

      allowTaskSpecificReviewPolicies: true,

      requireRelevantTaskSelection: true,

      allowReviewCancellation: true,

      allowReviewDeferral: true,

      preserveDeferredReviewState: true,

      requireUserConfirmationForTaskChanges: true,

      allowAutomaticDeadlineRewriting: false
    }
  },

  // ------------------------------------------------
  // Working sessions / task timers
  // ------------------------------------------------

  // Existing timer configuration is retained.
  //
  // Task timers are independent of the
  // system-wide session defined above.

  timers: {
    enabled: false,

    optional: true,

    persistActiveSession: true,

    allowMultipleSessionsPerAction: true,

    allowConcurrentActiveSessions: false,

    allowManualCorrection: true,

    allowStatisticsExclusion: true
  },

  // ------------------------------------------------
  // Quick Capture
  // ------------------------------------------------

  quickCapture: {
    enabled: false,

    contextual: true,

    preserveOriginalInput: true,

    reuseKnownData: true,

    clarifyAmbiguousValues: true,

    allowUnconfirmedAmbiguousMatches: false
  },

  // ------------------------------------------------
  // Security
  // ------------------------------------------------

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

      // Automatic locking remains disabled
      // until its behavior is implemented
      // and explicitly approved.

      automaticLockEnabled: false,

      inactivityMinutes: 15,

      hidePrivateContentBeforeUnlock: true,

      preserveActiveSession: true,

      preserveWorkingDay: true,

      preservePendingOperations: true,

      endSessionOnLock: false
    },

    authentication: {
      enabled: false,

      provider: null,

      requireAuthenticationBeforePrivateContent: true,

      allowFutureOfflineAuthentication: true,

      allowPlaintextPasswordStorage: false,

      allowCredentialsInSessionRecords: false,

      allowCredentialsInDiagnostics: false
    },

    encryption: {
      enabled: false,
      provider: null
    }
  },

  // ------------------------------------------------
  // Diagnostics
  // ------------------------------------------------

  diagnostics: {
    enabled: true,

    independentPage: true,

    isolateTestData: true,

    redactCredentials: true,

    redactPrivateContent: true,

    preserveErrorHistory: true,

    quickCheckEnabled: false,

    fullCheckEnabled: false,

    suites: {

      responsive: {
        enabled: true,

        viewports: 9,

        profiles: 2,

        checksPerConfiguration: 36
      },

      clockLifecycle: {
        enabled: false,

        verifyIndependentProfileSnapshots: true,

        verifyCalendarDateTransitions: true,

        verifyMonitoringStartStop: true,

        verifyMonitoringRecovery: true,

        verifyClockDiscontinuities: true,

        verifyNoImplicitMonitoringRestart: true
      },

      workingDay: {
        enabled: false,

        verifyCrossMidnightContinuation: true,

        verifyExplicitDayTransitions: true,

        verifyIndependentSessionTransitions: true
      },

      sessions: {
        enabled: false,

        verifyPersistentSessionIdentity: true,

        verifyRealReloadRecovery: true,

        verifyDuplicateProtection: true,

        verifyInterruptedCompletionRecovery: true,

        verifyProfileIndependence: true
      },

      lifecycle: {
        enabled: false,

        verifyEntryAndExit: true,

        verifySaveFailureProtection: true,

        verifyLockIndependence: true,

        verifyTransitionRecovery: true
      },

      connectivity: {
        enabled: false,

        verifyAutomaticMode: true,

        verifyForcedOfflineMode: true,

        verifySessionPreservation: true,

        verifyPendingOperationPreservation: true
      }
    }
  },

  // ------------------------------------------------
  // System features
  // ------------------------------------------------

  // Flags describe actual availability.
  //
  // Reserved features remain disabled.
  // Architectural policies do not imply
  // implemented functionality.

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

    // Temporal features

    workingDate: false,
    workingSessions: false,

    systemSessions: false,
    workingDayManagement: false,
    systemLifecycle: false,

    sessionEntryScreen: false,
    sessionExitScreen: false,

    sessionRecovery: false,

    sessionConnectionMode: false,

    sessionScreenAppearance: false,

    // Planning and navigation

    quickCapture: false,
    contextualNavigation: false,

    compass: false,
    adaptivePlanning: false,
    personalAdaptation: false,
    crossWorkspaceAttention: false,

    sessionReview: false,
    workingDayReview: false,
    longAbsenceReview: false,

    // Data architecture

    historicalProcessing: false,
    dataMigrations: false,

    storageRegistry: false,
    providerAdapters: false,
    durableSyncQueue: false,

    offlineMode: false,
    automaticResourceUpdates: false,

    // Security

    lockScreen: false,
    dataEncryption: false,

    sessionAuthentication: false,

    // Backup and export

    backupRecovery: false,
    fullSystemExport: false,
    mediaExport: false,

    // Atelier

    hostingEngine: false,
    productCatalog: false,
    orderProcessing: false,
    bbcodeEngine: false,
    deliveryProcessing: false,

    // Additional modules

    lifeLab: false,
    utilityLab: false,

    universalSearch: false,
    sessionRestore: false,

    advancedDiagnostics: false
  }

};

export default CONFIG;

// ==================================================
// DUAL. — System Configuration
// Architecture 2.0.0
// Foundation — 01.8
// Session Interface & Lifecycle
// ==================================================


// --------------------------------------------------
// Deployment resolution
// --------------------------------------------------

const APPLICATION_URL =
  new URL("../", import.meta.url);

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


// ==================================================
// SYSTEM CONFIGURATION
// ==================================================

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
  // Legacy GitHub connection
  // ------------------------------------------------

  // Existing compatibility configuration.
  // New applications use Storage providers.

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

      // Never change the existing namespace
      // without a controlled data migration.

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

  // Forced local-only connection mode is separate
  // from complete offline application startup.
  //
  // Application caching and durable remote queues
  // remain future capabilities.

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

  // Connectivity is independent of the active
  // profile, working day and system session.
  //
  // Network availability does not imply
  // permission to execute remote operations.

  connectivity: {
    enabled: true,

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
    },

    integration: {
      requireRemoteProviderGuard: true,

      automaticExternalProbes: false,

      durableSynchronizationImplemented: false,

      completeOfflineStartupImplemented: false,

      globalRemoteOperationGuardVerified: false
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
    preserveUnfinishedLifecycleOperations: true,

    preserveAppearanceOverrides: true,
    preserveUserCollections: true,
    preserveDeletedAppearanceSeeds: true,
    preservePersonalPhotographs: true
  },


  // ------------------------------------------------
  // Time architecture
  // ------------------------------------------------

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

    // A working day is controlled explicitly.
    // Midnight does not terminate the working day.
    //
    // Multiple working days may share a date.

    workingDay: {
      enabled: true,

      schemaVersion: 1,

      scope: "system",

      storageKey: "system/working-day",

      historyStorageKey:
        "system/working-day-history",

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

  // A system session is a user-defined period.
  //
  // It is not an authentication session,
  // task timer or activity measurement.
  //
  // Switching profiles never creates a new session.

  sessions: {
    enabled: true,

    schemaVersion: 1,

    scope: "system",

    storageKey: "system/session",

    historyStorageKey:
      "system/session-history",

    transitionStorageKey:
      "system/session-transition",

    requireStableId: true,
    requireWorkingDayId: true,

    requireRevision: true,
    requireOperationId: true,

    states: {
      active: "active",
      closing: "closing",
      closed: "closed"
    },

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

      crossDeviceCoordinationEnabled: false
    },

    activity: {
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

  // Lifecycle owns system-level transitions.
  //
  // Visual locking does not terminate a session.
  // Recoverable replacement operations use the
  // existing Session Lifecycle domain controller.

  lifecycle: {
    enabled: true,

    schemaVersion: 1,

    scope: "system",

    storageKey:
      "system/lifecycle",

    transitionStorageKey:
      "system/lifecycle-transition",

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

      replaceSession: "replace-session",

      replaceWorkingDay: "replace-working-day",

      changeConnectionMode:
        "change-connection-mode"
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

      preservePendingOperations: true,

      visualLockOnly: true,

      requireAuthentication: false,

      triggerTaskReview: false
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

    replacement: {
      allowSessionReplacement: true,

      allowWorkingDayReplacement: true,

      requireExplicitConfirmation: true,

      requireOriginalRecordIds: true,

      requireOriginalRecordRevisions: true,

      preserveOriginalHistory: true,

      persistPreparedWorkingDate: true,

      useDeterministicChildOperationIds: true,

      verifyCompletedChildOperations: true,

      recoverInterruptedReplacement: true,

      automaticallyCloseOldSessions: false,

      automaticallyCloseOldWorkingDays: false
    },

    persistence: {
      saveBeforeExplicitExit: true,

      verifyLocalSaveBeforeExit: true,

      preserveUnfinishedOperations: true,

      preservePendingRemoteOperations: true,

      requireRemoteSyncBeforeExit: false,

      relyOnUnloadEventForPersistence: false,

      allowSilentSaveFailure: false,

      persistRequiredParticipantIds: true
    },

    failureHandling: {
      allowRetry: true,

      allowCancelBeforeCommit: true,

      preserveCurrentSessionOnSaveFailure: true,

      preventSuccessOnIncompleteSave: true,

      allowAutomaticDestructiveReset: false
    },

    recovery: {
      enabled: true,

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

  // The system screen remains independent
  // of Ananel and Milena workspace themes.
  //
  // Initial entry is a visual access gate,
  // not an authentication boundary.

  sessionInterface: {
    enabled: true,

    schemaVersion: 1,

    scope: "system",

    storageKey: "appearance/session-screen",

    design: {
      entry: "personal-suite",

      lock: "coffee-break",

      exit: "minimal",

      loading: "signature",

      defaultAppearanceId: "coffee"
    },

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

      allowReplaceSession: true,

      allowReplaceWorkingDay: true,

      allowEditableWorkingDate: true,

      allowConnectionModeSelection: true,

      requireExplicitNewDaySelection: true,

      requireReplacementConfirmation: true,

      requireTaskPlanning: false,

      requireDailyReview: false,

      requireCompassReview: false
    },

    clock: {
      timeZoneSource: "device",

      refreshIntervalMs: 1000,

      defaultFormat: "24h",

      defaultPosition: "left",

      defaultSize: "large",

      defaultDateLayout: "two-lines",

      showSecondsByDefault: false,

      showWeekdayByDefault: true,

      greetings: {
        morningStartsAt: 5,

        afternoonStartsAt: 12,

        eveningStartsAt: 18,

        nightStartsAt: 23
      }
    },

    breakScreen: {
      enabled: true,

      title: "На обеде!",

      actionLabel: "Перерыв",

      resumeLabel: "Вернуться к работе",

      preserveSession: true,

      preserveWorkingDay: true,

      preserveWorkspaceLayout: true,

      preserveOpenWindows: true,

      preserveDrafts: true,

      requestTaskReview: false,

      automatic: {
        enabled: true,

        inactivityMinutes: 15,

        minimumMinutes: 1,

        maximumMinutes: 120,

        activityScope: "application",

        checkAfterWake: true,

        deferDuringCriticalOperations: true,

        requireExplicitResume: true,

        preserveSession: true,

        preserveWorkingDay: true,

        trackProductivity: false
      },

      phrases: {
        enabled: true,

        schemaVersion: 1,

        scope: "system",

        storageKey:
          "appearance/break-phrases",

        allowAdd: true,
        allowEdit: true,
        allowDelete: true,

        allowDisableIndividual: true,

        allowDisableAll: true,

        allowFactoryReset: true,

        randomSelection: true,

        preventImmediateRepeat: true,

        preservePhraseDuringBreak: true,

        persistLastSelectedPhrase: false,

        maxPhrases: 500,

        maxPhraseLength: 240
      }
    },

    exit: {
      requireExplicitConfirmation: true,

      distinguishSessionEndFromWorkingDayEnd: true,

      distinguishLockFromSessionEnd: true,

      allowCancelBeforeCommit: true,

      displayLocalSaveState: true,

      displayPendingOperationState: true,

      showSaveFailure: true,

      returnToEntryScreen: true,

      displaySessionDuration: true,

      displayWorkingDayDuration: true,

      displaySessionCount: true,

      includeActiveSessionInDayCount: true,

      distinguishDurationFromActivity: true,

      respectClockDiscontinuity: true,

      requireRemoteSyncBeforeExit: false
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

      customizationEnabled: true,

      supportWallpaper: true,

      supportTypography: true,

      supportColorPalette: true,

      supportClockLayout: true,

      supportDateLayout: true,

      supportBranding: true,

      supportCalendarAppearance: true,

      supportManualAppearance: true,

      supportTemporaryPreview: true
    },

    responsive: {
      mobileMaxWidth: 600,

      hideSystemIllustrationOnMobile: true,

      loadSystemIllustrationOnMobile: false,

      centerClockOnMobile: true,

      preserveAllSessionActionsOnMobile: true,

      respectSafeAreaInsets: true,

      supportReducedMotion: true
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
  // Universal appearance architecture
  // ------------------------------------------------

  // Appearance is a temporary presentation layer.
  //
  // Factory presets are owned by:
  // core/appearance-presets.js
  //
  // Pattern definitions are owned by:
  // core/appearance-patterns.js
  //
  // User overrides are owned by:
  // core/session-appearance.js
  //
  // Do not duplicate mutable appearance records
  // or holiday dates in this configuration.

  appearance: {
    enabled: true,

    schemaVersion: 1,

    storageProvider: "local",

    storageScope: "system",

    storageKey: "appearance/session-screen",

    defaultAppearanceId: "coffee",

    scopes: [
      "system",
      "ananel",
      "milena"
    ],

    modes: {
      automatic: "auto",

      manual: "manual"
    },

    registry: {
      preserveFactoryDefinitions: true,

      installUserSeedsOnce: true,

      preserveDeletedUserSeeds: true,

      preserveStableIds: true,

      allowUserOverrides: true,

      allowCustomAppearances: true,

      allowCustomCollections: true,

      allowDisableWithoutDelete: true,

      protectBuiltinAppearancesFromDeletion: true,

      protectBuiltinCollectionsFromDeletion: true,

      requireName: true,

      requireCollection: true,

      requireDeleteConfirmation: true,

      requireResetConfirmation: true
    },

    collections: {
      independentScopeAvailability: true,

      allowCollectionDisable: true,

      allowCollectionReordering: true,

      allowAppearanceReordering: true,

      allowMoveBetweenCollections: true,

      preserveContentsOnDisable: true,

      preserveCalendarRulesOnDisable: true
    },

    scheduling: {
      enabled: true,

      calendarDateSource: "device",

      useWorkingDayDate: false,

      refreshIntervalMs: 30000,

      refreshOnVisibilityChange: true,

      refreshOnWindowFocus: true,

      refreshOnPageShow: true,

      manualOverridesCalendar: true,

      manualSelectionRestrictedByDate: false,

      manualSelectionPersists: true,

      allowReturnToAutomaticMode: true,

      allowAnnualDateRules: true,

      allowAnnualRangeRules: true,

      allowOneTimeDateRules: true,

      allowOneTimeRangeRules: true,

      allowCrossYearRanges: true,

      supportLeapYears: true,

      rangeBoundariesInclusive: true,

      ignoreDisabledCollections: true,

      ignoreDisabledAppearances: true,

      fallbackToAvailableAppearance: true,

      fallbackToNeutralSystemStyles: true,

      preserveBaseProfileTheme: true,

      allowDateSimulation: true,

      changeSystemClockForTests: false
    },

    patterns: {
      procedural: true,

      externalDependencies: false,

      animated: false,

      supportMultipleColors: true,

      supportOpacity: true,

      supportScale: true,

      supportDensity: true,

      supportRotation: true,

      defaultSeasonalOpacity: 0.15,

      defaultDesktopOpacity: 0.15,

      applyOpacityToPatternOnly: true
    },

    gallery: {
      enabled: true,

      visualPreviews: true,

      collectionFilters: true,

      scopeFilters: true,

      showDisabledOnRequest: true,

      allowManualActivation: true,

      allowTemporaryPreview: true,

      persistPreview: false,

      allowCreate: true,

      allowEdit: true,

      allowDuplicate: true,

      allowMove: true,

      allowImport: true,

      allowExport: true,

      allowFactoryReset: true,

      allowDisable: true,

      allowDeleteUserAppearances: true
    },

    desktop: {
      enabled: true,

      defaultLevel: "medium",

      defaultPatternOpacity: 0.15,

      levels: [
        "none",
        "light",
        "medium",
        "full",
        "custom"
      ],

      defaultDecoration: {
        pattern: true,

        background: false,

        systemBar: false,

        signature: true,

        widgetAccents: true,

        systemIcons: false
      },

      preserveProfileTheme: true,

      preserveProfileTypography: true,

      preserveProfileLayout: true,

      preserveDock: true,

      preserveApplicationBranding: true,

      preserveUserPhotographs: true,

      separateTemporaryOverlay: true,

      writeCalendarColorsToProfileTheme: false,

      respectUserDefinedWidgetColors: true,

      respectUserWallpaper: true,

      removeTemporaryVariablesOnDeactivate: true,

      independentProfileSettings: true,

      independentAppearanceSettings: true,

      applyToApplicationWindowsByDefault: false
    },

    persistence: {
      localFirst: true,

      requireRevisionChecks: true,

      requireVerifiedWrites: true,

      requireCrossTabLock: true,

      preservePersonalPhotographsOnReset: true,

      preserveUserSettingsOnApplicationUpdate: true,

      persistManualActivation: true,

      persistDisabledCollections: true,

      persistDisabledAppearances: true,

      persistUserCalendarRules: true,

      persistCustomCollectionOrder: true,

      persistCustomAppearanceOrder: true
    },

    integration: {

      // Engine capabilities and interface availability
      // are intentionally tracked separately.

      workspaceOverlayVerified: true,

      browserVisualTestsCompleted: true,

      privateMediaResolutionImplemented: true,

      privateMediaOwnershipVerified: true,

      privateMediaUploadImplemented: false,

      crossDeviceSynchronizationImplemented: false
    }
  },


  // ------------------------------------------------
  // Application appearance
  // ------------------------------------------------

  applicationAppearance: {
    enabled: false,

    schemaVersion: 1,

    storageProvider: "local",

    storageScope: "system",

    storageKey: "appearance/applications",

    profiles: [
      "ananel",
      "milena"
    ],

    defaultMode: "inherit",

    modes: {
      inherit: "inherit",
      profile: "profile",
      brand: "brand"
    },

    policy: {
      preserveApplicationIdentity: true,

      inheritSystemTypography: true,

      inheritSystemMotionSettings: true,

      inheritSystemAccessibility: true,

      inheritSeasonalColors: false,

      independentProfilePalettes: true,

      separateAppearanceFromAvailability: true,

      allowUserOverrides: true,

      preserveUserOverridesOnUpdate: true,

      allowProfileReset: true,

      allowApplicationReset: true,

      requireValidColorValues: true,

      requireReadableContrast: true,

      preserveUnknownApplications: true,

      allowGlobalThemeMutation: false
    },

    window: {
      applyPaletteToWindow: true,

      applyPaletteToApplicationContent: true,

      preserveExistingWindowGeometry: true,

      preserveExistingWindowControls: true,

      preserveExistingWindowAnimations: true,

      preserveExistingWindowLoading: true,

      useApplicationScopedVariables: true,

      title: {
        enabled: true,

        alignment: "center",

        typography: "system-heading",

        color: "#FFFFFF",

        trailingPeriod: true,

        allowSectionTitle: true
      },

      icon: {
        inheritSystemSize: true,

        inheritSystemBackground: true,

        inheritSystemStroke: true
      }
    },

    palette: {
      requiredFields: [
        "accent",
        "background"
      ],

      derivedFields: [
        "surface",
        "softAccent",
        "border",
        "text",
        "mutedText",
        "onAccent"
      ],

      deriveMissingFields: true,

      fallbackToProfileTheme: true
    },

    applications: {

      settings: {
        mode: "profile",

        palettes: {

          ananel: {
            accent: "#535657"
          },

          milena: {
            accent: "#646260"
          }
        }
      },

      gallery: {
        mode: "profile",

        palettes: {

          ananel: {
            accent: "#244B54",

            background: "#F3EEE3"
          },

          milena: {
            accent: "#547D85",

            background: "#FBF7F0"
          }
        }
      },

      sole: {
        mode: "brand",

        palettes: {

          ananel: {
            accent: "#5C1616"
          },

          milena: {
            accent: "#5C1616"
          }
        }
      },

      extra: {
        mode: "brand",

        palettes: {

          ananel: {
            accent: "#5F3F52"
          },

          milena: {
            accent: "#5F3F52"
          }
        }
      }
    }
  },


  // ------------------------------------------------
  // Illustration architecture
  // ------------------------------------------------

  // Images belong to independent display scopes.
  //
  // Horizontal system images follow appearances.
  //
  // Square workspace images follow both
  // the active appearance and the profile.
  //
  // Existing personal photographs always win.
  //
  // Do not persist temporary object URLs.

  illustrations: {
    enabled: true,

    schemaVersion: 1,

    supportedMimeTypes: [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/avif"
    ],

    allowExternalImageURLs: false,

    allowSVGUploads: false,

    allowPrivateMediaReferences: true,

    persistTemporaryObjectURLs: false,

    requireLoadVerification: true,

    loadTimeoutMs: 8000,

    priority: [
      "user-photograph",
      "active-appearance",
      "base-appearance",
      "profile-placeholder",
      "neutral-default"
    ],

    personalPhotographs: {
      highestPriority: true,

      allowCalendarReplacement: false,

      preserveOnAppearanceChange: true,

      preserveOnCollectionDisable: true,

      preserveOnProfileThemeChange: true,

      preserveOnSettingsReset: true,

      preserveDisplayOnReadFailure: true,

      preserveDisplayOnLoadFailure: true
    },

    system: {
      enabled: true,

      automaticReplacement: true,

      defaultSource:
        "assets/graphics/session/default.png",

      baseIllustrationsFollowPalette: true,

      inheritActiveProfileImage: false,

      aspectRatio: "16:9",

      recommendedWidth: 1600,

      recommendedHeight: 900,

      fit: "contain",

      mobileMaxWidth: 600,

      hideOnMobile: true,

      loadOnMobile: false,

      allowSeasonalIllustrations: true,

      allowHolidayIllustrations: true,

      allowHogwartsIllustrations: true
    },

    desktop: {
      enabled: true,

      automaticReplacement: true,

      independentProfileImages: true,

      useExistingPolaroidPlaceholders: true,

      allowCrossProfileFallback: false,

      aspectRatio: "1:1",

      recommendedWidth: 1000,

      recommendedHeight: 1000,

      fit: "contain",

      allowSeasonalIllustrations: false,

      allowHolidayIllustrations: true,

      allowHogwartsIllustrations: true,

      ananel: {
        useExistingPlaceholder: true,

        allowHogwartsCollectionByDefault: true
      },

      milena: {
        useExistingPlaceholder: true,

        allowHogwartsCollectionByDefault: false
      }
    },

    assetReadiness: {

      // The initial implementation uses
      // the neutral system image and existing
      // workspace polaroid placeholders.

      neutralSystemIllustrationExpected: true,

      existingProfilePlaceholdersExpected: true,

      fullIllustrationLibraryCompleted: false
    },

    privateMedia: {
      uploadEnabled: false,

      provider: null,

      requireLocalPrivateStorage: true,

      allowPublicHostingFallback: false,

      synchronizeBetweenDevices: false
    }
  },


  // ------------------------------------------------
  // Lifecycle integrations
  // ------------------------------------------------

  // Daily and Compass will be implemented later.
  //
  // Foundation exposes optional contracts only.
  // Core lifecycle must remain independently usable.

  lifecycleIntegrations: {
    enabled: false,

    requireCoreIndependence: true,

    requireExplicitParticipantRegistration: true,

    requireOperationIds: true,

    preventDuplicateProcessing: true,

    preserveUnfinishedIntegrationOperations: true,

    allowMissingOptionalParticipants: true,

    hooks: {

      sessionResume: {
        enabled: false,

        phase: "after-workspace-entry",

        optional: true
      },

      sessionEntry: {
        enabled: false,

        phase: "after-workspace-entry",

        optional: true
      },

      workingDayEntry: {
        enabled: false,

        phase: "after-workspace-entry",

        optional: true
      },

      sessionExit: {
        enabled: false,

        phase: "before-final-confirmation",

        optional: true
      },

      workingDayExit: {
        enabled: false,

        phase: "before-final-confirmation",

        optional: true,

        includeUnreviewedActiveSession: true
      },

      visualLock: {
        triggerReview: false
      }
    },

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

  // Task timers remain independent
  // of system sessions.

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

  // Visual session locking does not constitute
  // implemented authentication or encryption.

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
        enabled: true,

        verifyIndependentProfileSnapshots: true,

        verifyCalendarDateTransitions: true,

        verifyMonitoringStartStop: true,

        verifyMonitoringRecovery: true,

        verifyClockDiscontinuities: true,

        verifyNoImplicitMonitoringRestart: true
      },

      workingDay: {
        enabled: true,

        verifyCrossMidnightContinuation: true,

        verifyExplicitDayTransitions: true,

        verifyIndependentSessionTransitions: true
      },

      sessions: {
        enabled: true,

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

        verifyTransitionRecovery: true,

        verifySessionReplacement: true,

        verifyWorkingDayReplacement: true,

        verifyPreparedWorkingDate: true,

        verifyRequiredParticipantRecovery: true,

        verifyExplicitCancellation: true,

        verifyCrossTabCoordination: true,

        verifyWorkspaceAccessGate: true
      },

      connectivity: {
        enabled: false,

        verifyAutomaticMode: true,

        verifyForcedOfflineMode: true,

        verifySessionPreservation: true,

        verifyPendingOperationPreservation: true,

        verifyModePersistence: true,

        verifyProviderGuards: true,

        verifyNoAutomaticOfflineExit: true
      },

      sessionAppearance: {
        enabled: false,

        verifyFactoryRegistry: true,

        verifyAllPatternRenderers: true,

        verifyCalendarRules: true,

        verifyAllManualActivations: true,

        verifyIndependentScopes: true,

        verifyCollectionAvailability: true,

        verifyDisabledAppearanceFallback: true,

        verifyUserOverridePersistence: true,

        verifyDeletedSeedPersistence: true,

        verifyPreviewIsolation: true,

        verifyDesktopThemePreservation: true,

        verifyTemporaryVariableCleanup: true,

        verifyCrossTabWrites: true
      },

      illustrations: {
        enabled: false,

        verifyPersonalPhotographPriority: true,

        verifySystemBaseFallback: true,

        verifyProfilePlaceholderFallback: true,

        verifyMissingImageHandling: true,

        verifyPrivateMediaReferences: true,

        verifyMobileLoadSuppression: true,

        verifyStaleRequestCancellation: true,

        verifyObjectURLCleanup: true
      },

      sessionInterface: {
        enabled: false,

        verifyEntryModels: true,

        verifyGreetingBoundaries: true,

        verifyConnectionSelection: true,

        verifyWorkingDateEditing: true,

        verifyLockScreen: true,

        verifyBreakPhraseManagement: true,

        verifySessionExitDialog: true,

        verifyWorkingDayExitDialog: true,

        verifyReplacementDialogs: true,

        verifyRecoveryScreen: true,

        verifyKeyboardFocus: true,

        verifyMobileLayout: true,

        verifyNoWorkspaceFlash: true
      }
    }
  },


  // ------------------------------------------------
  // System features
  // ------------------------------------------------

  // Existing features remain unchanged.
  //
  // Session features are enabled for integration.
  // Features that still require implementation
  // remain disabled.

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

    workingDate: true,

    workingSessions: false,

    systemSessions: true,

    workingDayManagement: true,

    systemLifecycle: true,

    sessionEntryScreen: true,

    sessionExitScreen: true,

    sessionRecovery: true,

    sessionConnectionMode: true,

    sessionScreenAppearance: true,

    sessionReplacement: true,

    workingDayReplacement: true,

    visualSessionLock: true,

    automaticSessionBreak: true,

    // Appearance features

    applicationAppearance: false,

    calendarAppearance: true,

    manualAppearanceActivation: true,
    
    appearanceGallery: true,

    customAppearanceEditor: true,

    desktopCalendarAppearance: true,

    automaticIllustrationSelection: true,

    desktopIllustrationIntegration: true,

    breakPhraseCustomization: true,

    privateIllustrationUpload: false,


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

    storageRegistry: true,

    providerAdapters: true,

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

    hostingEngine: true,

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

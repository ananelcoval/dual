
# DUAL. — Changelog

> Two worlds. One space.

This document records significant changes,
accepted releases and architectural milestones
throughout the development of DUAL.

All dates use the ISO format YYYY-MM-DD.

Release versions, application versions,
module versions and data schema versions
are maintained independently.

---

## [Unreleased]

### Current development direction

Release 02 — Hosting.

### Documentation

- Updated README.md to reflect Foundation completion.
- Updated the Architecture specification to version 3.0.0.
- Established the Foundation technical reference.
- Updated the Design specification to version 3.0.0.
- Established the Development Guide.
- Established the updated Development Roadmap.
- Established the Testing and Diagnostics standard.
- Introduced centralized release history.

### Roadmap changes

The confirmed development sequence is:

1. Foundation.
2. Hosting.
3. Constructor.
4. Atelier.
5. Daily.

Further development directions:

- Cloud.
- Autonomy.
- Compass Adaptive.
- Expansion.

The final numbering of subsequent directions
remains subject to approval.

Required infrastructure may be implemented earlier
when necessary for an active release.

### Next

- Complete Documentation Review.
- Establish the Foundation 1.0 repository reference.
- Review existing Hosting infrastructure.
- Define Hosting requirements.
- Approve the Hosting data model.
- Approve the Hosting visual concept.
- Establish implementation milestones.
- Establish acceptance criteria.

---

## [Foundation 1.0.0] — 2026-12-07

Release: 01 — Foundation.

Status: Completed / Accepted.

Foundation readiness: 100%.

Accepted milestones: 11/11.

Accumulated passed checks: 2398.

Foundation establishes the common system architecture
for subsequent DUAL applications.

This release represents a stable architectural baseline,
not the completion of the entire DUAL project.

### Added — System architecture

- Centralized system configuration.
- Independent workspace profiles.
- Application registration architecture.
- Application availability rules.
- Stable application identifiers.
- Unified internal navigation contracts.
- Centralized event system.
- System and application command registration.
- Extensible system service architecture.
- Shared application integration contracts.

### Added — Storage and data integrity

- Provider-oriented storage architecture.
- Logical data scopes.
- Structured storage records.
- Schema version handling.
- Record revision control.
- Expected revision validation.
- Local operation serialization.
- Supported cross-tab coordination.
- Storage diagnostics.
- Explicit handling of incompatible data schemas.
- Separation of application data and visual presentation.

### Added — Data Lifecycle

- Shared managed-object lifecycle.
- Structured object references.
- Application lifecycle adapters.
- Active object state.
- Archived object state.
- Trashed object state.
- Controlled lifecycle transitions.
- Coordinated managed-object mutations.
- Incoming dependency verification.
- Revision-aware lifecycle operations.
- Protection against unsupported state transitions.
- Controlled permanent deletion.

### Added — Archives and Trash

- Independent application archive architecture.
- Unified system trash service.
- System trash interface within Settings.
- Object filtering.
- Object search.
- Source application identification.
- Workspace identification.
- Restoration to the source application archive.
- Dependency-aware deletion checks.
- Explicit confirmation for permanent deletion.
- Handling of incomplete dependency verification.

The system trash does not maintain
an independent duplicate of application data.

There is no global system archive.

Application archives remain the responsibility
of their corresponding applications.

### Added — Settings architecture

- Centralized Settings integration.
- Extensible settings registry.
- Application-specific settings modules.
- Namespaced setting identifiers.
- Persistent settings contracts.
- Temporary settings contracts.
- Toggle controls.
- Selection controls.
- Numeric controls.
- Text controls.
- Information controls.
- Action controls.
- Custom settings interfaces.
- Conditional control availability.
- Setting validation.
- Confirmation requirements.
- Custom interface lifecycle management.

### Added — Connectivity

- Centralized connectivity policy.
- AUTO connection mode.
- OFFLINE connection mode.
- Separation of local and remote operations.
- Provider availability verification contracts.
- Remote operation authorization rules.
- Supported operation cancellation.
- Connectivity diagnostics.

OFFLINE represents a connection policy.

It does not establish complete offline startup
or full cross-device synchronization.

### Added — Time architecture

- Centralized time management.
- Calendar date context.
- Working date context.
- Persistent working-day lifecycle.
- Persistent system session lifecycle.
- Explicit working-day transitions.
- Explicit session transitions.
- System lifecycle recovery.
- Separation of calendar dates and working dates.

System sessions do not represent
confirmed productive task duration.

### Added — Session interface

- Working lifecycle presentation.
- Session entry controls.
- Manual break.
- Return from break.
- Session completion.
- Working-day completion.
- System action confirmations.
- Workspace interaction gating.
- Recovery presentation.
- Integration with system appearance.
- Integration with connection mode selection.

The session interface controls workspace interaction.

It is not a password authentication
or encrypted data protection mechanism.

### Added — Automatic Break

- Centralized inactivity monitoring.
- Configurable inactivity behavior.
- Automatic break integration.
- Pause and resume coordination.
- System state validation.
- Protection against inappropriate transitions
  during supported active operations.
- Asynchronous transition safeguards.
- Idle Monitor diagnostics.

### Added — Appearance architecture

- Independent system appearance.
- Workspace-specific appearance.
- Calendar appearance mechanism.
- Appearance scope separation.
- Seasonal appearance directions.
- Holiday appearance directions.
- Thematic appearance directions.
- Appearance Gallery.
- Contextual appearance selection.
- Manual appearance selection.
- Appearance preview handling.
- Background pattern presentation.
- Pattern opacity.
- Pattern scale.
- Pattern density.
- Illustration resolution.
- Calendar media integration.
- Personal media preservation.

### Added — Personalization integration

- Independent workspace themes.
- Custom color palettes.
- Semantic color roles.
- Configurable typography.
- Shared color calculations.
- Personal polaroid support.
- Automatic caption mode.
- Custom caption mode.
- Intentionally empty caption mode.
- Independent workspace presentation.
- Separation of temporary previews
  from confirmed settings.

### Improved — Desktop

- Independent workspace configuration.
- Application group management.
- Application pinning.
- Application unpinning.
- Application ordering.
- Desktop editing behavior.
- Confirmation and cancellation of layout changes.
- Dock integration.
- Desktop widget integration.
- Responsive desktop composition.
- Independent column layout.
- Preservation of existing user configuration.

### Improved — Window architecture

- Common application window contracts.
- Application identity presentation.
- Workspace-specific window state.
- Singleton behavior.
- Internal navigation integration.
- Window lifecycle management.
- Application instance cleanup.
- Application visibility handling.
- Workspace bounds.
- Responsive window behavior.
- Mobile application workspace integration.

### Improved — System interface

- Independent system bar layer.
- System menu stacking.
- Application library.
- Command Center.
- Notification Center.
- Mobile navigation.
- System action accessibility.
- Overlay coordination.
- Workspace access coordination.
- Responsive viewport handling.
- Temporary visual viewport adjustments.
- System interface resource cleanup.

### Improved — Notifications

- Workspace-aware notification presentation.
- Notification filtering.
- Unread notification counters.
- Mobile notification indicators.
- Multiple record selection.
- Selection reset.
- Batch read operations.
- Batch unread operations.
- Batch deletion.
- Confirmation of destructive operations.
- Linked application actions.
- Linked command execution.
- Restrictions on implicit confirmation.

### Improved — Desktop widgets

- Calendar presentation.
- Upcoming event ticket.
- Notes presentation.
- Personal polaroid.
- Workspace-specific presentation.
- Shared calendar data usage.
- Appearance integration.
- Responsive behavior.
- Navigation to corresponding sources.

### Fixed — Responsive integration

- System menus being hidden behind ordinary windows.
- System menus being hidden behind maximized windows.
- Mobile system bar disappearing when applications open.
- Incorrect mobile application workspace geometry.
- Excessive mobile window header spacing.
- System bar dependence on desktop stacking context.
- Redundant mobile window spacing.
- Relevant system interface visibility issues.

The system bar now remains an independent
workspace interface layer.

Mobile application windows use
the available workspace below the system bar.

### Fixed — State and interaction safety

- Relevant asynchronous inactivity monitor issues.
- Stale transition handling.
- Workspace access coordination.
- Custom settings resource cleanup.
- Supported revision conflict handling.
- Destructive operation confirmation behavior.
- Relevant notification selection behavior.
- Conditional visibility of unavailable controls.

### Added — Diagnostics

- Centralized Diagnostics Center.
- Registered diagnostic suites.
- Independent diagnostic execution.
- Automated diagnostic reporting.
- Manual verification workflows.
- Runtime error reporting.
- Startup error reporting.
- System status reporting.
- Storage violation reporting.
- Coverage reporting.
- Diagnostic result classification.
- Sensitive token sanitization.
- Foundation integration diagnostics.

### Added — Foundation Lab

A temporary integration application was introduced
to verify the common Foundation contracts.

Source directory:

    apps/foundation-lab/

Source modules:

    index.js
    data.js
    settings.js
    styles.css

Integration areas included:

- Application registration.
- Application navigation.
- Window integration.
- Profile context.
- Local data persistence.
- Application settings.
- Persistent setting behavior.
- Temporary setting behavior.
- Custom settings controls.
- Application commands.
- Managed object creation.
- Archive integration.
- System trash integration.
- Restoration.
- Dependency-aware deletion.
- Revision conflicts.
- Cross-tab coordination.
- AUTO and OFFLINE behavior.
- Responsive application behavior.

A synthetic provider was used
to verify connectivity policies.

This did not constitute verification
of real cloud infrastructure.

### Retired — Foundation Lab

After integration acceptance:

- Temporary test objects were removed.
- Temporary application settings were removed.
- Cleanup was confirmed in the checked environments.
- Foundation Lab was removed from the working application registry.
- Temporary initialization was removed.
- The temporary cleanup command was removed.
- Related temporary imports were removed.

The owner confirmed successful operation
after the laboratory was retired.

The laboratory source code remains available
for future controlled integration testing.

### Architecture decisions

The following decisions were established
or clarified during Foundation development:

- Applications own their corresponding data.
- Applications maintain independent archives.
- The system provides one unified trash.
- Trash restoration returns objects to their source archives.
- Permanent deletion requires dependency verification.
- Incomplete dependency verification blocks ordinary deletion.
- Managed object identity is independent of visual identity.
- Application business states are independent of lifecycle states.
- Local persistence is independent of cloud synchronization.
- Connectivity policy is independent of offline startup.
- System breaks are independent of authentication.
- System sessions are independent of task timers.
- Application service lifecycle is independent of window lifecycle.
- System appearance is independent of workspace appearance.
- The system bar is independent of the desktop stacking context.
- Future functionality is implemented when practically required.

### Foundation boundary

Foundation includes mechanisms
whose absence would require substantial changes
to system architecture, data formats
or integration contracts during subsequent development.

Capabilities that can be safely introduced later
through independent modules and minimal integration
are deferred to their corresponding releases.

The number of files is not an absolute restriction.

Architectural independence and compatibility
remain the primary criteria.

### Automated diagnostics

Latest documented automatic regression:

2026-12-07T12:59:24.842Z

| Suite | Passed | Failed |
|---|---:|---:|
| Appearance core | 646 | 0 |
| Browser integration | 321 | 0 |
| Automatic break | 83 | 0 |
| Data lifecycle and trash | 50 | 0 |
| Total | 1100 | 0 |

Additional report metadata:

| Parameter | Result |
|---|---|
| Passed suites | 4 |
| Skipped manual suites | 2 |
| Runtime errors | 0 |
| Storage violations | 0 |
| Report valid | true |
| Run complete | true |
| Full coverage | false |
| Recorded duration | Approximately 3.70 seconds |

Accumulated historical result:

2398 PASS.

Repeated regression runs
are not automatically added
to the accumulated result.

### Manual acceptance

Manual integration verification
was performed separately.

Checked environments included:

- Mac browser.
- Installed Mac web application.
- iPhone browser.

The owner confirmed
the final Foundation Lab cleanup
and successful system operation
after its retirement.

The latest preserved automatic report
predates the final laboratory retirement.

A separate post-retirement automatic report
is not recorded in this release entry.

### Known limitations

Foundation 1.0 does not establish:

- Complete cross-device synchronization.
- Production cloud storage integration.
- Durable general synchronization queues.
- Complete offline application startup.
- Full Service Worker update management.
- Distributed transaction guarantees.
- Complete backup and recovery.
- Complete legacy migration.
- Master-password protection.
- Encrypted user data storage.
- Complete application identity personalization.
- Complete global entity search.
- Complete task timer architecture.
- Complete adaptive planning.

The system Data Lifecycle contract
applies to correctly integrated managed objects.

Existing legacy records
are not automatically covered
by every new lifecycle guarantee.

The standalone scenario of disabling
and subsequently re-enabling an application
without data loss does not have
a separately preserved acceptance result.

It remains a future application integration check.

### Deliberately deferred

The following directions
remain part of the project concept:

- Hosting.
- Constructor.
- BBCode Engine.
- SÓLE.
- EXTRA.
- Catalog.
- Order Processing.
- Delivery Processing.
- Full Calendar application.
- Full Notes application.
- Compass.
- Life Lab.
- Utility Lab.
- Quick Capture.
- Task timers.
- Cloud synchronization.
- Private cloud storage.
- Backup and Recovery.
- Autonomy.
- Legacy migration.
- Advanced search.
- Favorites.
- Recent actions.
- Advanced application personalization.
- Automation Studio.
- Compass Adaptive.

Deferred functionality
is not considered unfinished Foundation work.

### Acceptance statement

Foundation 1.0 is accepted
within its agreed system scope.

Subsequent releases may extend
the existing architecture
when justified by actual requirements.

Further maintenance and regression corrections
do not automatically invalidate
the accepted Foundation baseline.

---

## [Pre-Foundation] — Historical baseline

Status: Historical development record.

This section preserves the documented baseline
that existed before the completion
of Release 01 — Foundation.

An exact release version and complete commit history
are not assigned to this historical period.

### Established

- DUAL project concept.
- Product name and identity.
- GitHub repository.
- GitHub Pages deployment.
- Initial modular architecture.
- Independent workspace concept.
- Initial system configuration.
- Initial system services.
- Initial application registry.
- Initial local storage architecture.
- Initial desktop interface.
- Initial window interface.
- Initial personalization mechanisms.
- Initial system widgets.
- Initial diagnostics.
- Initial visual specification.

### Initial documentation

- Architecture specification.
- Design specification.
- README.
- Initial development roadmap.
- General project requirements.

### Previously documented diagnostic results

| Suite | Result |
|---|---:|
| Core | 32/32 |
| Themes | 38/38 |
| Appearance | 38/38 |
| Desktop | 40/40 |
| Time | 50/50 |
| Calendar | 60/60 |
| Notes | 50/50 |
| Integration | 50/50 |
| UI | 30/30 |
| Total | 388/388 |

These results refer
to previously tested versions.

They are retained for historical continuity.

They do not constitute a separate addition
to the accumulated Foundation result.

---

## Release history policy

### Purpose

The Changelog records
significant accepted changes,
release milestones,
architectural decisions
and relevant limitations.

It does not replace
the complete Git commit history.

### Entry order

New release entries
are added above previous releases.

Historical release entries
are preserved.

### Unreleased

The Unreleased section
records relevant changes
and current development directions
that have not yet been assigned
to an accepted release.

When a release is accepted,
its corresponding completed changes
are moved into the release entry.

Unfinished changes remain under Unreleased.

### Change categories

Use applicable categories:

- Added.
- Changed.
- Improved.
- Fixed.
- Deprecated.
- Removed.
- Retired.
- Security.
- Documentation.
- Diagnostics.
- Architecture decisions.
- Known limitations.
- Deferred functionality.

Not every category
is required for every release.

### Release metadata

Where available, record:

- Release name.
- Release version.
- Acceptance date.
- Commit reference.
- Repository tag.
- Release status.
- Relevant diagnostic results.
- Manual acceptance.
- Known limitations.
- Migration requirements.

Unknown values remain unspecified.

Commit identifiers and repository tags
must not be invented.

### Verification integrity

Do not record functionality
as accepted solely because:

- Its implementation was started.
- A file was created.
- A commit was prepared.
- A visual placeholder exists.
- A specification was written.
- A diagnostic test was planned.

### Historical integrity

Previous releases are not rewritten
to imply that later functionality
was already available.

Corrections to historical entries
must preserve factual accuracy.

### Version independence

The following versions
are maintained independently:

- Product version.
- Release version.
- Foundation version.
- Module version.
- Data schema version.
- Documentation version.
- Backup format version.

### Data preservation

Release changes must document
significant data compatibility requirements
and necessary migration procedures.

A new release must not silently
invalidate existing user records.

---

## Documentation

- [README](README.md)
- [Architecture](docs/architecture.md)
- [Foundation](docs/foundation.md)
- [Design specification](docs/design.md)
- [Development guide](docs/development.md)
- [Development roadmap](docs/roadmap.md)
- [Testing and Diagnostics](docs/testing.md)

---

DUAL. — Two worlds. One space.

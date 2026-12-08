
# DUAL.

> Two worlds. One space.

Personal modular workspace.

DUAL brings personal life, creative projects,
store management and everyday planning
into a single editorial environment.

Designed to evolve with its owner,
preserve accumulated knowledge
and reduce repetitive work.

## Workspace

https://ananelcoval.github.io/dual/

## Spaces

### ananel.

Creative and virtual workspace.

- SÓLE
- EXTRA
- Creative projects
- Store management
- Products and collections
- Orders and deliveries
- BBCode and templates
- Creative tools

### milena.

Personal and everyday workspace.

- Personal planning
- Education
- Life management
- Life Lab
- Utility Lab
- Everyday tools

### Shared

Common applications and system services.

- Hosting
- Calendar
- Notes
- Compass
- Settings
- Notifications
- Commands
- Diagnostics

Each workspace maintains independent
personalization, application availability
and private data.

Shared capabilities use common system services
without unnecessary duplication.

Applications are introduced progressively.

## Principles

- Modular architecture.
- Editorial design.
- Independent workspace personalization.
- Stable data identity.
- Single source of truth.
- Local-first data storage.
- Provider-independent infrastructure.
- Backward compatibility.
- Historical data preservation.
- Controlled data lifecycle.
- Reversible operations where possible.
- Progressive automation.
- User control.
- Data portability.
- Independent backups and recovery.
- Zero mandatory operating costs.

Cloud synchronization, full offline operation
and advanced automation are long-term
architectural requirements.

Their implementation status is tracked separately.

## Foundation 1.0

Status: Completed.

Completed: 2026-12-07.

Foundation establishes the common system
architecture for all subsequent applications.

### System capabilities

- Centralized configuration.
- Independent workspace profiles.
- Application registry.
- Application availability management.
- Internal navigation contracts.
- Centralized event system.
- Registered system and application commands.
- Provider-oriented storage architecture.
- Schema versioning and revision control.
- Local operation coordination.
- Application data lifecycle.
- Independent application archives.
- Unified system trash.
- Dependency-aware permanent deletion.
- Extensible application settings.
- Persistent and temporary settings.

### Workspace interface

- Independent system bar.
- Configurable desktop.
- Application groups.
- Dock.
- Application library.
- Command center.
- Notification center.
- Responsive window management.
- Mobile navigation.
- Calendar widget.
- Upcoming event ticket.
- Notes widget.
- Personal polaroid.
- Startup and recovery interface.

### Personalization

- Independent workspace themes.
- Custom color palettes.
- Semantic design tokens.
- Configurable typography.
- Calendar-based appearances.
- Seasonal and holiday collections.
- Background patterns.
- Appearance icons.
- Personal and calendar illustrations.
- Independent system and workspace appearances.

### Time and sessions

- Calendar date.
- Working date.
- Persistent working-day lifecycle.
- System session lifecycle.
- Manual breaks.
- Automatic inactivity breaks.
- Session completion.
- Working-day completion.
- AUTO and OFFLINE connection modes.

### Integration

The Foundation architecture was validated
through an independent integration application.

Foundation Lab verified application registration,
local persistence, settings, commands,
data lifecycle and system integration.

The temporary application has been retired.

Its source code is retained
for future integration diagnostics.

## Data architecture

Each managed entity has a stable identity
independent of its visual presentation.

Applications own their data and archives.

The system provides a unified trash interface
without creating an independent copy
of application data.

The standard managed data lifecycle is:

    Active
      -> Application archive
      -> System trash
      -> Permanent deletion

Restoration from the system trash
returns an entity to its original
application archive.

Permanent deletion requires confirmation
and successful dependency verification.

Local revision control and operation coordination
protect supported data operations
against conflicting local changes.

Cross-device synchronization remains
a separate development direction.

## Development roadmap

| Release | Direction | Status |
|---|---|---|
| 01 | Foundation | Completed |
| 02 | Hosting | Next |
| 03 | Constructor | Planned |
| 04 | Atelier | Planned |
| 05 | Daily | Planned |

### Hosting

Image management, media storage,
image optimization, upload workflows,
stable media references and verified public links.

### Constructor

Reusable constructors, BBCode generation,
templates and structured content preparation.

### Atelier

SÓLE and EXTRA, product catalogs,
collections, orders, packaging
and delivery workflows.

### Daily

Calendar, personal planning,
daily actions, Compass and everyday tools.

### Further development

- Cloud synchronization.
- Private cloud storage.
- Backup and recovery.
- Full offline operation.
- Legacy data migration.
- Compass Adaptive.
- Advanced automation.
- Life Lab expansion.
- Utility Lab expansion.
- Additional applications and providers.

Required infrastructure may be implemented
earlier when needed by an active release.

Each release extends the existing system
without unnecessarily replacing its foundation.

Reserved capabilities are not considered
implemented functionality.

## Documentation

| Document | Purpose |
|---|---|
| [Architecture](docs/architecture.md) | System architecture and long-term requirements |
| [Foundation](docs/foundation.md) | Implemented system foundation and integration contracts |
| [Design specification](docs/design.md) | Visual identity and interface requirements |
| [Development guide](docs/development.md) | Development and integration standards |
| [Development roadmap](docs/roadmap.md) | Releases, priorities, dependencies and progress |
| [Testing and Diagnostics](docs/testing.md) | Testing standards and acceptance history |
| [Changelog](CHANGELOG.md) | Release history and significant changes |

Architecture defines the long-term system concept
and permanent architectural requirements.

Foundation documents the accepted system baseline.

Design defines the approved visual language
and interface requirements.

Application-specific specifications are introduced
progressively with their corresponding releases.

Technical documentation distinguishes
implemented capabilities from reserved functionality.

## Diagnostics

[DUAL Diagnostics Center](tests/index.html)

### Foundation acceptance

| Metric | Result |
|---|---:|
| Foundation milestones | 11/11 |
| Foundation readiness | 100% |
| Accumulated passed checks | 2398 |

### Latest documented regression run

Date: 2026-12-07.

| Suite | Result |
|---|---:|
| Appearance core | 646/646 |
| Browser integration | 321/321 |
| Automatic break | 83/83 |
| Data lifecycle and trash | 50/50 |
| Total | 1100/1100 |

- Failed tests: 0.
- Runtime errors: 0.
- Storage violations: 0.
- Report validity: confirmed.
- Automated suites passed: 4.
- Manual-execution suites skipped: 2.

Manual integration and device acceptance
were performed separately.

These results describe tested versions
and covered scenarios.

They do not represent complete coverage
of all current and future functionality.

Repeated regression runs are not added
to the accumulated acceptance count.

Subsequent changes require
appropriate regression testing.

## Technology

- HTML5
- CSS3
- JavaScript ES Modules
- JSON
- Browser APIs
- LocalStorage
- IndexedDB
- Web Locks API
- GitHub Pages

GitHub REST API is part of the planned
external storage integration.

GitHub is the current infrastructure provider,
not a permanent architectural dependency.

No mandatory application framework,
build system or paid service is required.

## Current limitations

Foundation provides the system architecture,
not the complete final product.

The following capabilities are not yet
fully implemented:

- Cross-device data synchronization.
- Durable synchronization queues.
- Production media hosting.
- Full offline application startup.
- Complete backup and recovery.
- Legacy data migration.
- Advanced application automation.
- Master-password protection and encryption.

The browser, installed web application
and other devices may maintain
independent local data.

Local saving does not imply
successful cloud synchronization.

## Privacy

This repository contains application code,
system resources, documentation
and diagnostic tools.

Private user data, credentials and access tokens
must not be committed to this repository.

Workspace separation is a logical data boundary,
not an authentication mechanism.

System breaks and session screens
control interface access.

They do not provide server-side authentication
or encrypted data protection.

Public media publication requires
explicit authorization.

## Development philosophy

Design broadly.
Implement progressively.
Preserve existing functionality.
Preserve data and history.
Reuse established system contracts.
Verify before declaring completion.
Extend without unnecessary rewrites.

New applications should primarily introduce
their own functionality rather than duplicate
or reconstruct existing system services.

Future capabilities are implemented
when their dependencies and practical
requirements justify their introduction.

DUAL should become more useful with every release
without destroying the value accumulated
by previous versions.

---

DUAL. — Two worlds. One space.

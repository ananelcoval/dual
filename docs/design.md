
# DUAL. — Design Specification

> Two worlds. One space.

Version: 3.0.0
Status: Approved Foundation / Progressive application design
Foundation version: 1.0
Created: 2026-12-01
Updated: 2026-12-08

Architecture: [architecture.md](architecture.md)
Foundation: [foundation.md](foundation.md)

---

## 1. Design principles

DUAL is a modular personal workspace
combining desktop operating system mechanics
with light editorial aesthetics.

Initial workspaces:

- ananel.
- milena.

The interface must remain useful
when the owner's interests, workload,
character or lifestyle change.

### Core principles

- Light and balanced surfaces.
- Readable typography.
- Editorial composition.
- Independent workspace personalization.
- Independent system appearance.
- Consistent system components.
- Individual application identities.
- Minimal visual noise.
- Functional widgets.
- Responsive layouts.
- Reversible interactions where possible.
- Protection against accidental destructive actions.
- Progressive disclosure.
- Minimal mandatory interaction.
- Accurate system feedback.
- Preservation of user data.

Design is an essential part of DUAL.

It is not an optional layer
added after functional implementation.

Every working release must provide
a visually complete experience
within its implemented scope.

Future functionality may be documented
without displaying unfinished controls
in the ordinary user interface.

### Specification boundary

This document contains:

- Approved visual foundations.
- Implemented system interface requirements.
- Permanent interaction principles.
- Reserved application design directions.
- Requirements for future visual development.

A reserved design direction
is not an approved final application layout.

Foundation completion does not imply
completion of every future application design.

---

## 2. Profile themes

### Ananel — Slytherin Editorial

| Token | Default |
|---|---|
| Primary | #102E22 |
| Accent | #94134F |
| Secondary | #C57A25 |
| Tertiary | #666A43 |
| Background | #F5F0E5 |
| Surface | #FAF9F6 |
| Text | #342720 |
| Note | #DDA6BD |

### Milena — Dark Cherry

| Token | Default |
|---|---|
| Primary | #390B17 |
| Accent | #990C30 |
| Secondary | #CE795D |
| Tertiary | #2F201C |
| Background | #FFF9F4 |
| Surface | #FFFFFF |
| Text | #424246 |
| Note | #F2DCE1 |

### 2.1. Personalization

The workspace personalization system includes:

- Eight configurable base colors.
- HEX input.
- Hue controls.
- Saturation controls.
- Lightness controls.
- Named custom themes.
- Theme selection.
- Theme duplication.
- Theme deletion.
- Default theme restoration.
- Background patterns.
- Independent typography.
- Independent desktop configuration.
- Independent Dock configuration.
- Workspace-specific widget preferences.
- Independent polaroid image and caption.

Individual controls are available
according to their implementation status.

Default themes remain protected
from unintended modification or deletion.

### 2.2. Semantic colors

The baseline semantic mapping is:

- System bar: Accent.
- Dock: Surface.
- Main heading: Primary.
- Heading punctuation: Accent.
- Ticket date stub: Secondary.
- Decorative details: semantic theme colors.
- Paper stack: neutral paper and Note.

Calendar appearances and independent
system appearances may introduce
approved contextual overrides.

Reusable components must consume
resolved semantic values.

Do not hardcode workspace-specific colors
inside reusable system components.

### 2.3. Derived colors

Derived colors are calculated
through common system mechanisms.

Contrast and readable foreground colors
must remain consistent with the active presentation.

Changing a semantic color
updates its dependent elements.

The ticket does not require
an independent baseline color setting.

### 2.4. Preview behavior

Appearance previews must be reversible.

Distinguish:

- Current saved appearance.
- Temporary preview.
- Confirmed selection.
- Default appearance.

Cancelling a preview
must preserve the previous saved state.

Interactive previews do not initiate
continuous cloud writes.

---

## 3. Typography

Typography is managed
through the common typography system.

### 3.1. Roles

- Display.
- Heading.
- Body.
- Handwritten.
- Monospace.

Users can configure supported
font families and sizes independently
for each workspace.

Font weight, spacing and line height
remain controlled by the design system
unless an approved customization requires otherwise.

### 3.2. Semantic typography

System components use
semantic typography variables.

Applications should reuse
the established typography roles.

Application-specific typography
may be introduced when justified
by an approved application identity.

### 3.3. Fixed identity exceptions

The DUAL. wordmark uses Montserrat
independently of workspace typography.

The system date preserves
its approved editorial appearance.

Changing the Display role
must not unintentionally change
the wordmark or system date composition.

### 3.4. Readability

Typography must account for:

- Long application names.
- Long Russian words.
- Numeric values.
- Dates.
- Multiline descriptions.
- Small application windows.
- Mobile screens.
- User-selected font sizes.

Decorative typography
must not reduce the accessibility
of ordinary application content.

### 3.5. Typography preferences

Supported controls
must preserve valid saved values.

Reset actions should only be presented
where an applicable reset exists.

An unavailable or irrelevant action
must not appear as a misleading active control.

---

## 4. Appearance architecture

Status: Foundation implemented.

DUAL distinguishes the permanent
workspace theme from contextual
calendar and system appearances.

### 4.1. Appearance scopes

- system
- ananel
- milena

Each scope has its own
resolved appearance presentation.

Changing the system appearance
must not automatically overwrite
the permanent theme of a workspace.

Changing one workspace
must not overwrite the other workspace.

### 4.2. Appearance layers

The visual architecture distinguishes:

- Base workspace theme.
- Custom workspace theme.
- Calendar-based appearance.
- Manually selected appearance.
- Temporary appearance preview.
- Personal media selection.
- System presentation.

These layers must not be treated
as interchangeable persistent settings.

### 4.3. Appearance consistency

The interface should consume
the resolved appearance state
provided by the corresponding system service.

Individual components must not
independently reproduce calendar rules
or appearance selection algorithms.

### 4.4. Independence from data

Changing appearance must not modify:

- Application identifiers.
- Entity identifiers.
- Application records.
- Orders.
- Calendar events.
- Notes.
- Working history.
- Storage references.

Personalization changes presentation,
not the logical identity of information.

---

## 5. Calendar appearances

Status: Foundation implemented.

Calendar appearances provide
contextual visual variation
without replacing the underlying workspace.

### 5.1. Appearance directions

- Base appearances.
- Seasonal appearances.
- Holiday appearances.
- Hogwarts appearances.
- Other approved thematic collections.
- Custom appearances.

The availability of individual appearances
depends on registered collections and resources.

### 5.2. Calendar selection

Calendar-based selection uses
the common appearance mechanism.

An individual visual component
must not independently determine
which calendar collection is active.

Calendar rules remain separate
from image and icon resources.

### 5.3. Manual selection

The owner may select
an available appearance manually.

The interface must distinguish
a manual selection from an automatic
calendar-based selection.

The selected presentation
must remain understandable
when the calendar date changes.

### 5.4. Visual integrity

Seasonal and thematic appearances
must preserve:

- DUAL identity.
- Readable typography.
- Consistent controls.
- Accessible contrast.
- Workspace functionality.
- Existing application navigation.
- Responsive behavior.

A thematic appearance
must not become a separate
incompatible design system.

### 5.5. Extensibility

New appearance collections
should primarily introduce:

- Visual resources.
- Appearance definitions.
- Appropriate calendar rules.
- Required metadata.

They should not require
a new independent appearance engine.

---

## 6. Backgrounds and illustrations

### 6.1. Background presentation

Backgrounds may include:

- Plain surfaces.
- Dots.
- Grid patterns.
- Thematic patterns.
- Other approved appearances.

Background treatment
must remain subordinate
to the functional interface.

### 6.2. Pattern properties

Supported appearance properties
may include:

- Pattern selection.
- Opacity.
- Scale.
- Density.
- Background color.

Pattern properties must use
the corresponding resolved appearance.

Do not duplicate pattern layers
unnecessarily across containers.

Decorative background elements
must not block interaction.

### 6.3. Illustrations

Illustrations are visual resources
associated with a specific context.

Potential contexts include:

- Session entry.
- Working-day completion.
- Session completion.
- Break screen.
- Calendar appearance.
- Workspace presentation.

Illustration selection uses
the common resolution mechanism.

### 6.4. Image composition

Illustrations should preserve:

- Consistent visual quality.
- Appropriate proportions.
- Natural composition.
- Appropriate cropping.
- Cohesion with the active appearance.

Images must not be stretched
to fill incompatible dimensions.

### 6.5. Missing resources

A missing optional image
must not prevent the interface
from remaining functional.

Fallback presentation
should preserve the composition
without displaying a broken image.

### 6.6. Personal media independence

Calendar illustrations
and personal photographs
are different sources.

A temporary thematic presentation
must not destroy
a saved personal photograph.

---

## 7. Appearance gallery

Status: Foundation implemented.

The Appearance Gallery provides
a common interface for browsing
and configuring system and workspace appearances.

### 7.1. Scope selection

The interface must clearly distinguish:

- System appearance.
- ananel. appearance.
- milena. appearance.

The owner must understand
which presentation is being modified.

### 7.2. Appearance browsing

The gallery may display:

- Appearance previews.
- Collections.
- Available themes.
- Calendar appearances.
- Background treatments.
- Supported personalization controls.

### 7.3. Selection states

Distinguish:

- Available appearance.
- Currently active appearance.
- Previewed appearance.
- Saved manual selection.
- Automatic selection.

Selection and preview
must not be visually ambiguous.

### 7.4. Preview and confirmation

Temporary presentation changes
must remain reversible.

Closing or cancelling the gallery
must follow the defined preview contract.

A preview must not be represented
as confirmed persistence.

### 7.5. System integration

The gallery is an independent
system interface layer.

It must respect:

- Workspace access.
- System lifecycle.
- Confirmation interfaces.
- Overlay coordination.
- Responsive viewport behavior.

The gallery must not remain
interactively accessible
behind a system confirmation
when workspace interaction is restricted.

---

## 8. System bar

Approved style: Editorial Control Center.

Status: Foundation implemented.

The system bar is a floating
rounded editorial panel.

Its resolved presentation
uses the active system appearance
and corresponding semantic values.

### 8.1. Independent layer

The system bar is independent
from the desktop stacking context.

It remains visible and accessible
when ordinary application windows
are opened or maximized.

System menus must not be hidden
behind application windows.

The bar is not implemented
as an application window.

### 8.2. Left section

- DUAL. wordmark.
- Montserrat.
- Regular font weight.
- Contrasting text.
- Distinct final dot.

The final dot is typographic punctuation.

It remains on the text baseline.

It is not a separate decorative circle.

Small optical adjustments
to size and spacing are permitted.

### 8.3. Center section

- Current date.
- Large day number.
- Light rounded date tile.
- Uppercase English month.
- Lowercase Russian weekday.
- Month and weekday arranged vertically.
- No permanent clock.

### 8.4. Date typography

The day number preserves
the approved Times New Roman
editorial appearance.

Requirements:

- Regular font weight.
- Tall numeral composition.
- Consistent sizing for days 1–31.
- Balanced vertical margins.
- Square-like tile for single-digit dates.
- Horizontal expansion for two-digit dates.
- No clipped numerals.
- No unnecessary fixed-width description.

The month uses Montserrat.

A thin translucent horizontal line
separates the month and weekday.

The complete date group
is centered as a single visual unit.

### 8.5. Date semantics

The system distinguishes:

- Calendar date.
- Working date.

The displayed date
follows the supported system preference.

The actual calendar date
must remain understandable.

A continuing working day
must not imply that a real deadline
has been postponed.

### 8.6. System controls

The system bar provides
the appropriate available controls:

- Notification bell.
- Workspace selection.
- System actions.
- Session-related actions.
- Mobile menu access.

The exact composition
depends on the device mode.

Search and Settings
do not require permanent additional
desktop system bar buttons.

### 8.7. Notification indicator

The desktop notification bell
represents the unread count
of the active workspace.

Zero unread notifications
must not produce an empty badge.

### 8.8. System menus

Menus must:

- Open within accessible viewport bounds.
- Remain above ordinary application windows.
- Preserve readable labels.
- Provide clear focus states.
- Respect the current system lifecycle.
- Close without leaving blocking elements.

---

## 9. Workspace selector

Approved style: Editorial list.

### 9.1. Closed state

- Small uppercase WORKSPACE label.
- Large lowercase workspace name.
- Serif typography.
- Contrasting final dot.
- Dropdown chevron.
- No avatar.
- No initials.

### 9.2. Dropdown

- Heading: Выберите пространство.
- Available workspace names.
- Checkmark for the active workspace.
- Active workspace accent.
- Thin separators.
- Light surface.
- Rounded corners.
- Subtle shadow.

Ordinary workspace selection
does not require descriptions
of every workspace.

### 9.3. Initial entries

- ananel.
- milena.

Displayed names are not
permanent internal identifiers.

### 9.4. Workspace transition

Switching workspaces updates
the corresponding presentation:

- Theme.
- Typography.
- Desktop.
- Dock.
- Widgets.
- Polaroid.
- Application availability.
- Notification counter.
- Workspace-specific window state.

### 9.5. Future workspaces

The visual architecture
must support additional spaces
without replacing the selector.

Hidden and archived spaces
should not clutter ordinary navigation
when their lifecycle controls are implemented.

---

## 10. System actions and connectivity

Status: Foundation implemented.

### 10.1. System actions

Available actions may include:

- Перерыв.
- Завершить сессию.
- Завершить рабочий день.
- Режим AUTO.
- Режим OFFLINE.

Actions use the common
system lifecycle and connectivity mechanisms.

Do not implement independent copies
of these actions in individual applications.

### 10.2. Confirmation behavior

System actions that require confirmation
must clearly communicate their consequences.

Distinguish:

- Temporary break.
- Session completion.
- Working-day completion.

These actions are not interchangeable.

Cancelling confirmation
must preserve the previous system state.

### 10.3. Connection modes

AUTO and OFFLINE
are user-selected connection policies.

The interface must distinguish
the selected policy
from actual provider availability.

AUTO does not guarantee connectivity.

OFFLINE does not guarantee
that every application can start
without internet access.

### 10.4. Future synchronization indicators

Future interfaces may additionally show:

- Provider availability.
- Pending operations.
- Synchronization progress.
- Synchronization conflicts.
- Confirmed remote state.

These indicators must not appear
as working features
before their underlying mechanisms exist.

---

## 11. Main heading

Approved style: Quiet luxury.

Main text:

    Всё под
    контролем.

Secondary handwritten text:

    почти.

### Rules

- Lightweight display typography.
- Main text uses Primary.
- Final dot uses Accent.
- Thin horizontal line
  before the handwritten text.
- No additional heading above.
- No workspace name above.
- No promotional tagline above.

The handwritten text
must remain visually connected
to the main heading.

It must not appear isolated
at the far edge of the column.

The composition preserves
the approved editorial hierarchy.

Application groups are positioned
directly below the heading.

Mobile typography adapts
without losing the original character.

Future modifications to spacing
must preserve the approved composition.

---

## 12. Application identity

Approved style: Classic apps.

### 12.1. Application icons

Each application has:

- Rounded square icon.
- Individual background color.
- Contrasting symbol.
- Readable name.
- Consistent dimensions.
- Hover state.
- Focus state.
- Accessible label.

### 12.2. Approved identity colors

| Application | Color |
|---|---|
| Hosting | Profile primary |
| SÓLE | #5B1F1D |
| EXTRA | #634C58 |
| Contacts | Profile accent |

### 12.3. Reserved identity colors

| Function | Color |
|---|---|
| BBCode | Profile tertiary |
| Deliveries | Profile secondary |

The final Constructor identity
is approved during its design phase.

BBCode and Deliveries may be presented
through standalone tools,
store sections or shared interfaces
according to their application architecture.

Their previous identity colors
remain available where appropriate.

### 12.4. Identity consistency

Application identity should remain consistent
across:

- Desktop.
- Dock.
- Application library.
- Command center.
- Application windows.
- Related navigation.

Application metadata
is the common source
for baseline identity.

A contextual window title
may provide additional information
without changing the application ID.

### 12.5. Future application personalization

User-defined application names,
icons and colors are reserved
for further development.

They must not change
application data identity.

### 12.6. Reserved application identities

Compass, Life Lab and Utility Lab
receive individual visual concepts
before implementation.

Their final palettes
are not yet approved.

Existing approved system icons
must not be changed unnecessarily.

---

## 13. Desktop application groups

Approved style: Grouped workspace.

### 13.1. Appearance

- Light surface.
- Rounded corners.
- Subtle border.
- Small category heading.
- Grid of application icons.

Groups are independently configurable
for each workspace.

### 13.2. Normal mode

- Applications can be opened.
- Removal controls are hidden.
- Editing controls remain unobtrusive.
- System settings are not presented
  as ordinary desktop application groups.

### 13.3. Edit mode

An explicit edit action enables
supported desktop configuration:

- Removing icons.
- Adding applications.
- Reordering applications.
- Creating groups.
- Renaming groups.
- Organizing groups.

### 13.4. Confirmation

Changes are staged
according to the desktop editing contract.

Primary actions:

- Done: apply changes.
- Cancel: discard changes.

### 13.5. Removal semantics

Removing an icon
only unpins the application.

It must never delete:

- The application.
- Its settings.
- Its user data.
- Its archived objects.

### 13.6. New applications

Applications can be pinned again
through the appropriate library controls.

Registering a new application
must not unnecessarily overwrite
existing user-defined groups.

---

## 14. Dock and Application Library

Approved style: Light editorial.

### 14.1. Dock appearance

- Floating light panel.
- Rounded corners.
- Subtle border.
- Soft shadow.

### 14.2. Application section

- Pinned application icons.
- Running application indicators.
- Access to minimized windows.

### 14.3. System section

- All applications.
- Quick search.
- Settings.

A thin divider
separates the sections.

The system section
remains part of the Dock.

### 14.4. Workspace independence

Pinned applications
are configured independently
for each workspace.

### 14.5. Application library

Provides access
to registered applications
according to workspace availability.

Supported directions:

- Opening applications.
- Browsing categories.
- Searching.
- Pinning.
- Unpinning.
- Group configuration.
- Dock configuration.

### 14.6. Availability presentation

Applications in development
must not be represented
as fully working tools.

Planned or unavailable applications
must preserve accurate availability states.

### 14.7. Mobile behavior

The mobile interface
does not use a separate bottom Dock.

Relevant navigation remains available
through the mobile menu.

---

## 15. Command Center

Status: Foundation implemented.

The Command Center provides
a shared search and action interface.

### 15.1. Current search directions

- Registered applications.
- Registered commands.
- Available application actions.

### 15.2. Future search directions

- Images.
- Products.
- Orders.
- Calendar events.
- Notes.
- Obligations.
- Other registered entities.

Future entity search
is not part of the completed
Foundation search scope.

### 15.3. Result presentation

A result should provide
sufficient context to identify:

- Its name.
- Its source.
- Its application.
- Its availability.
- Its intended action.

Results must not imply
that an unavailable operation
can be executed successfully.

### 15.4. Keyboard shortcuts

- Command + K on macOS.
- Control + K on Windows.
- Escape to close.

### 15.5. Destructive commands

Executing a command
must not bypass
its confirmation requirements.

Search navigation
does not constitute consent
to a destructive operation.

---

## 16. Calendar widget

Approved style: Classic editorial.

### 16.1. Appearance

- Light rounded card.
- Serif month heading.
- Small year label.
- Previous month control.
- Next month control.
- Seven-column calendar grid.
- Highlighted current date.
- Selected date outline.
- Colored event indicators.

The default week starts on Monday.

Weekend styling uses
the appropriate theme treatment.

### 16.2. Current and selected dates

Current date and selected date
are independent states.

The current date uses
its approved filled treatment.

The selected date uses
its approved outline treatment.

Both treatments may appear together.

This is intentional.

### 16.3. Interaction contract

The calendar presentation
supports the corresponding
implemented navigation actions:

- Browse months.
- Return to the current month.
- Preview available events.
- Select a date.
- Open the corresponding Calendar route.

Month navigation within the widget
does not unnecessarily open
the full Calendar application.

### 16.4. Touch interaction

On touch devices,
event previews should use
the appropriate supported interaction.

Hover must not be
the only available means
of accessing essential information.

### 16.5. Data source

Calendar and Upcoming Event Ticket
use the same underlying calendar records.

### 16.6. Date integrity

The widget uses calendar dates.

A working-date preference
does not move calendar events.

### 16.7. Application boundary

The completed system widget
does not imply completion
of the future full Calendar application.

---

## 17. Notes widget

Approved style: Paper stack.

### 17.1. Appearance

- Same nominal width as Calendar.
- One physical sheet per displayed note.
- Warm off-white paper.
- Dusty pink paper.
- Subtle shadows.
- Slightly different rotation angles.
- Every displayed sheet is tilted.
- A single remaining sheet is tilted.

The visual spread remains bounded
as the number of notes increases.

Paper color belongs
to the corresponding note presentation.

It must not change arbitrarily
during stack navigation.

### 17.2. Existing free notes

The underlying free-note model supports
appropriate fields such as:

- Stable identifier.
- Text.
- Deadline.
- Priority.
- Completion state.
- Creation date.
- Modification date.

Existing records remain valid
when Compass is introduced.

### 17.3. Existing ordering

For manually managed active notes,
the established ordering direction is:

1. Overdue deadlines.
2. Deadlines today.
3. Deadlines tomorrow.
4. Future deadlines in ascending order.
5. Notes without deadlines.

For equal deadlines,
higher priority comes first.

Stable creation order
resolves remaining ties.

The most relevant note
should appear first
when the workspace opens
or the underlying ordering
meaningfully changes.

### 17.4. Priority indicator

- Low: one filled bar.
- Normal: two filled bars.
- High: three filled bars.

Bars have increasing heights.

Color reinforces priority.

Accessible labels and tooltips
explain the indicator.

### 17.5. Paper color

Paper color and priority
are independent parameters.

Neutral ivory is preferred
for substantial or demanding actions.

Pink may represent:

- Genuinely critical actions.
- Small and quickly achievable actions.

Pink must not become
the universal overdue color.

### 17.6. Stack navigation

Next:

- Move the top sheet
  to the bottom.
- Reveal the next sheet.

Previous:

- Move the bottom sheet
  to the top.

Navigation is cyclic.

Manual navigation must not
immediately reset the stack.

The counter displays
the current position
relative to the displayed notes.

Example:

    1 / 4

### 17.7. Existing controls

The established manual note controls
may remain available
until corresponding replacements
are implemented and verified:

- Edit.
- Delete.
- Previous.
- Counter.
- Next.
- Add.

Destructive actions
follow their confirmation contract.

### 17.8. Future daily focus

After Compass integration,
the stack represents
the current working day's
relevant actions.

Possible sources:

- Compass.
- Calendar.
- SÓLE.
- EXTRA.
- Life Lab.
- Other registered applications.

Generated notes link
to their original source.

They must not duplicate
the entire obligation backlog.

The final default selection size
remains a future design decision.

### 17.9. Future controls

- Open source.
- Complete.
- Pin.
- Not now.
- Hide.
- Rephrase.
- Previous.
- Counter.
- Next.
- Optional timer.

Hiding a generated note
does not delete its source.

Completing a generated note
updates the corresponding source.

Direct desktop note creation
may be replaced only after
an appropriate alternative exists.

### 17.10. Free notes preservation

Free notes remain supported.

Future interfaces provide
their appropriate creation,
editing, completion, archive,
restoration and sorting workflows.

Existing notes must not be lost
during the Compass transition.

### 17.11. Wording

Notes present concrete,
achievable actions.

Avoid:

- Unnecessary alarm.
- Abstract motivational messages.
- Overwhelming backlog summaries.
- Misleading representations of urgency.

Actual deadlines and risks
remain available.

---

## 18. Upcoming event widget

Approved style: Date ticket.

### 18.1. Appearance

- Ticket-shaped card.
- Colored date stub.
- Dashed perforation line.
- Small perforation edge cutouts.
- Large day number.
- Uppercase month label.
- Serif event name.
- Countdown.
- Previous control.
- Next control.
- Position counter.

The baseline date stub uses Secondary.

### 18.2. Behavior

- Present the nearest relevant upcoming event.
- Allow browsing upcoming events.
- Calculate the countdown automatically.
- Read events from Calendar.
- Avoid duplicating calendar records.
- Open the corresponding source where available.

Navigation controls
must not accidentally
trigger event opening.

### 18.3. Date semantics

The ticket uses
actual event dates.

The ticket does not become
a general task list
or a replacement for Compass.

---

## 19. Polaroid widget

Approved style: Personal corner.

### 19.1. Appearance

- White photographic frame.
- Square image area.
- Larger bottom margin.
- Handwritten caption.
- Permanent slight rotation.
- Subtle shadow.

### 19.2. Desktop placement

- Below the upcoming event ticket.
- Visually balanced within the central column.
- Aligned with the lower composition
  where sufficient space exists.

### 19.3. Personalization

Supported personalization directions:

- Image upload.
- Image preview.
- Custom caption.
- Default caption restoration.
- Image replacement.
- Image removal with confirmation.

### 19.4. Caption modes

The automatic caption uses
the appropriate current month
in lowercase English,
followed by a period.

Examples:

- december.
- january.
- february.

Distinguish:

- Automatic caption.
- Custom caption.
- Intentionally empty caption.

A custom caption
must not be overwritten automatically.

### 19.5. Appearance integration

The resolved polaroid presentation
may use the appropriate
personal or calendar image source.

Personal and contextual images
must remain logically distinct.

Changing a calendar appearance
must not destroy a saved personal image.

### 19.6. Empty state

If no applicable image exists,
hide the empty polaroid.

The remaining composition
must adapt without
displaying an unnecessary empty frame.

Caption controls should not
be presented as active
when there is no applicable photograph.

### 19.7. Storage

Personal image preparation
uses the common Media mechanism.

Settings are independent
for each workspace.

Personal Media Foundation
is not the production Hosting application.

Cross-device image synchronization
belongs to future cloud integration.

---

## 20. Desktop composition

Approved layout:

Three equal independent columns.

### 20.1. Left column

- Main heading.
- Handwritten secondary text.
- Application groups.

Groups appear directly
below the heading composition.

### 20.2. Center column

- Upcoming event ticket.
- Large polaroid.

### 20.3. Right column

- Calendar.
- Paper stack.

### 20.4. Alignment

- Equal nominal column widths.
- Independent vertical flow.
- Ticket and Calendar aligned at top.
- Polaroid and paper stack aligned at bottom
  when space permits.
- Calendar and notes have equal nominal widths.

Unrelated components
must not be forced
into shared grid rows.

Rotated paper and photo edges
may extend slightly
beyond nominal component boundaries.

### 20.5. Bottom area

Floating centered Dock.

### 20.6. Viewport behavior

The standard desktop composition
should fit within one viewport
under supported ordinary conditions.

Internal application content
may scroll.

Compact spacing may be used
for shorter screens.

Accessibility takes priority
over forced single-screen composition.

### 20.7. Empty components

Missing optional widgets
must not create
unnecessary permanent gaps.

The layout adapts
to supported visibility changes.

---

## 21. Tablet layout

The tablet layout uses
two independent columns.

### 21.1. Left column

1. Main heading.
2. Application groups.
3. Upcoming event ticket.
4. Polaroid.

### 21.2. Right column

1. Calendar.
2. Paper stack.

Vertical scrolling is permitted.

The layout does not need
to fit within one screen.

Independent columns prevent
unnecessary vertical gaps
caused by unrelated widget heights.

The system bar retains
the appropriate workspace controls.

The Dock remains available
at the bottom.

Application windows adapt
to the available workspace.

---

## 22. Mobile layout

The mobile layout uses
a single main column
with vertical scrolling.

### 22.1. Content order

1. Compact system bar.
2. Main heading and small polaroid.
3. Application groups.
4. Upcoming event ticket.
5. Calendar.
6. Paper stack.

The heading and small polaroid
appear side by side.

If the polaroid is absent,
the heading can use
the available width.

### 22.2. Mobile system bar

- DUAL. wordmark.
- Compact date.
- Notification indicator.
- Hamburger menu.

The ordinary desktop workspace selector
is replaced by mobile navigation.

### 22.3. Notification indicator

The mobile notification indicator:

- Uses the active workspace count.
- Matches the corresponding desktop count.
- Remains non-interactive.
- Does not create a second
  notification navigation mechanism.

Notifications are opened
through the mobile menu.

### 22.4. Mobile menu

Provides appropriate access to:

- Workspace selection.
- Pinned applications.
- All applications.
- Quick search.
- Settings.
- Notifications.
- Available system actions.

The approved footer is preserved:

    DUAL.
    Two worlds. One space.

### 22.5. Mobile application area

Applications open
within the available workspace
under the system bar.

The system bar remains
visible and accessible.

Mobile windows do not cover
the entire browser viewport
when doing so would hide
the permanent system bar.

### 22.6. Mobile application controls

Disable ordinary desktop:

- Window dragging.
- Window resizing.
- Floating positioning.
- Minimization to Dock.

Closing an application
returns to the workspace.

Internal application content
may scroll.

There is no separate
bottom Dock on mobile.

### 22.7. Mobile safety

Account for:

- Safe areas.
- Standalone mode.
- Dynamic viewport height.
- Orientation changes.
- Small screen widths.
- Touch target dimensions.
- Virtual keyboard.
- Browser zoom.

The system bar and date
must not collide
with the notification indicator
or hamburger menu.

---

## 23. Application windows

Approved style: Application identity.

Status: Foundation implemented.

### 23.1. Window appearance

Each application window provides:

- Header in application identity color.
- Application icon.
- Readable application title.
- Supported window controls.
- Light content area.
- Rounded corners.
- Subtle border.
- Shadow.

The title and icon
must remain readable
at supported window sizes.

### 23.2. Desktop behavior

- Drag by supported header area.
- Resize by supported edges and corners.
- Minimize.
- Maximize.
- Restore.
- Close.
- Focus on interaction.
- Maintain stacking order.
- Preserve workspace-specific window state
  during the supported session.

Specific operations
depend on application window metadata.

### 23.3. Workspace bounds

Windows remain within
the available working area.

Desktop maximization
must respect the system interface.

Mobile application geometry
must respect the permanent system bar.

### 23.4. Header efficiency

Window headers
must not consume unnecessary
vertical content space.

In mobile mode,
avoid large empty colored header areas.

Safe-area compensation
must not be applied redundantly
at multiple interface levels.

### 23.5. State preservation

Minimizing or closing a window
must not unnecessarily destroy
important unfinished work.

Where appropriate,
applications preserve their drafts
through their own data contracts.

Full restoration of the window set
after restarting DUAL
remains a future capability.

### 23.6. System stacking

Ordinary application windows
must not cover
the system bar's menus or controls.

System confirmation interfaces
must retain their intended priority.

### 23.7. Responsive content

Application layouts
must account for available window width,
not only full device width.

A narrow floating window
may require a compact application layout
even on a desktop device.

---

## 24. Internal application navigation

Approved style: Hybrid navigation.

Complex applications may use:

- Main sections in a left sidebar.
- Icons and labels.
- Additional content tabs.
- Application identity color
  for active navigation.
- Consistent controls.

Simple applications
do not require unnecessary navigation.

### 24.1. Responsive navigation

Sidebar behavior adapts
to available application width.

On mobile or in narrow windows,
navigation may become collapsible.

### 24.2. Internal routes

Foundation provides
the common internal navigation contract.

Applications should open
the corresponding section
and entity when requested.

Examples:

- Calendar event.
- Obligation.
- Collection.
- Order.
- Image.
- Settings section.

A user should not need
to manually locate an entity again
after opening its direct reference.

### 24.3. Navigation preservation

Opening an existing singleton application
without a new navigation request
should preserve the current route
according to the system contract.

### 24.4. Navigation safety

Ordinary navigation
must not implicitly:

- Delete records.
- Publish media.
- Confirm payments.
- Confirm deliveries.
- Commit destructive settings changes.

---

## 25. Notification center

Status: Foundation implemented.

The established visual identity
of notification cards is preserved.

### 25.1. Filters

- Все.
- ananel.
- milena.
- Непрочитанные.

The unread filter includes
the corresponding unread notifications
from both workspaces.

The combined feed preserves
chronological ordering.

Workspace identity is indicated
through an unobtrusive label.

### 25.2. Counters

- System bell: active workspace unread count.
- Mobile indicator: corresponding count.
- Notification center: active filter count.

Counters update
after relevant notification changes.

### 25.3. Individual actions

- Mark as read.
- Mark as unread.
- Delete.
- Open linked source.

### 25.4. Batch actions

- Select multiple.
- Select all in current filter.
- Mark selected as read.
- Mark selected as unread.
- Delete selected.
- Clear read notifications.

### 25.5. Selection safety

The interface must distinguish:

- Current filter.
- Selected records.
- Total records.
- Unread records.

Mass operations must remain
within their intended scope.

Destructive batch actions
require confirmation.

Selection reset
must not modify underlying records.

### 25.6. Attention behavior

Notifications represent:

- Meaningful changes.
- Reminders.
- Required decisions.
- Errors.
- Critical warnings.

They do not duplicate
every daily note or calendar event.

Advanced cross-workspace alerts
belong to future Attention integration.

---

## 26. Working date presentation

DUAL distinguishes:

- Actual calendar date.
- Logical working date.
- Working day.
- System session.
- Task-related measured duration.

The working date may continue
after calendar midnight.

### 26.1. Display rules

Calendar:

- Actual calendar dates.

Ticket:

- Actual event dates.

Notes:

- Relevant working date context.

Compass:

- Both dates where relevant.

Orders:

- Actual transaction date.

Timers:

- Actual duration.
- Associated working date.

Statistics:

- Appropriate calendar
  or working-date grouping.

System logs:

- Actual timestamps.

### 26.2. Date distinction

When calendar and working dates differ,
the interface must remain understandable.

Avoid unnecessary duplication
or excessive visual emphasis.

### 26.3. Deadline integrity

Working-date presentation
must never visually imply
that a real deadline has changed.

### 26.4. Future time preferences

Additional working-day modes
and advanced time preferences
may extend the existing system.

Their exact controls
are approved with their implementation.

---

## 27. Session interface

Status: Foundation implemented.

The session interface
provides a coherent visual presentation
of the DUAL working lifecycle.

It is distinct
from the ordinary desktop
and application window system.

### 27.1. Visual direction

- DUAL identity.
- Editorial composition.
- Resolved system appearance.
- Contextual typography.
- Appropriate illustration.
- Clear primary action.
- Minimal secondary controls.
- Balanced spacing.

The session interface
must not resemble
an unrelated generic login form.

### 27.2. Working-day entry

The interface presents
the appropriate available action
for beginning or continuing work.

It must reflect
the actual system lifecycle state.

Starting a working day
must not be confused
with merely opening the browser.

### 27.3. Session entry

The interface supports
the corresponding system session action.

Session entry must preserve
existing working-day information.

### 27.4. Break screen

The break screen represents
a temporary interruption of work.

It may use:

- Contextual illustration.
- A concise editorial phrase.
- The appropriate return action.
- Resolved system appearance.

Break phrases should remain
consistent with the owner's
approved tone and system identity.

The screen must not imply
that the working day has ended.

### 27.5. Return from break

Returning to the workspace
must restore the appropriate
available system context.

The action must not
create unnecessary new sessions
or discard existing application data.

### 27.6. Session completion

Session completion has
its own visual and functional meaning.

The interface must distinguish it
from a temporary break
and working-day completion.

### 27.7. Working-day completion

Working-day completion
represents the end
of the current logical working cycle.

The interface must communicate
the correct scope of the action.

### 27.8. Automatic break

The automatic inactivity mechanism
uses the same approved break presentation.

It does not require
a separate incompatible visual system.

### 27.9. Recovery states

The interface must communicate:

- Incomplete transition.
- Required recovery.
- Unavailable operation.
- Confirmed successful transition.

It must not present
an unfinished transition
as successfully completed.

---

## 28. Workspace access and confirmation

Status: Foundation implemented.

### 28.1. Access states

When the workspace
is not accessible according to
the current system lifecycle,
ordinary application content
must not remain interactively available.

### 28.2. System confirmation

A confirmation interface must:

- Identify the action.
- Explain relevant consequences.
- Provide an explicit confirmation action.
- Provide a cancellation action.
- Prevent unintended background interaction.
- Preserve readable focus states.

### 28.3. Context preservation

Cancelling a confirmation
must not unnecessarily reset:

- Current workspace.
- Open application context.
- Saved appearance.
- Existing records.

### 28.4. Security boundary

Workspace access gating
is a visual and interaction mechanism.

It is not:

- Server authentication.
- Master-password protection.
- Encryption.
- Cryptographic access control.

Future security interfaces
must not be confused
with the existing session interface.

---

## 29. Settings application

Status: Foundation implemented.

Settings is a common application
with a consistent editorial interface.

### 29.1. System settings

System directions include:

- Appearance.
- Typography.
- Desktop.
- Widgets.
- Time.
- Workspaces.
- Applications.
- Notifications.
- Data.
- Trash.
- Storage.
- Synchronization.
- Security.
- Backup and Recovery.
- Diagnostics.
- About.

Only implemented mechanisms
may appear as working controls.

Reserved sections
must not simulate functionality.

### 29.2. Application settings

Individual applications
can contribute their own settings.

Application settings
reuse the common Settings interface.

The interface must clearly identify
the source application
and affected scope.

### 29.3. Control types

The common architecture supports
appropriate settings controls:

- Toggle.
- Select.
- Number.
- Text.
- Information.
- Action.
- Custom interface.

### 29.4. Persistent and temporary values

The interface must distinguish
settings that are saved permanently
from temporary application state
where the distinction is relevant.

Temporary values
must not be represented
as permanently persisted preferences.

### 29.5. Conditional visibility

Controls should appear
only in their appropriate context.

Unavailable operations
must not be represented
as ordinary active controls.

### 29.6. Appearance controls

Use the appropriate common interface for:

- Theme selection.
- Appearance selection.
- Color controls.
- Named palettes.
- Background patterns.
- Preview.
- Restore defaults.
- Save.
- Cancel.

### 29.7. Typography controls

Supported directions:

- Role selection.
- Font selection.
- Size selection.
- Preview.
- Save.
- Restore defaults.

### 29.8. Workspace management

Future directions:

- Rename.
- Change appearance.
- Configure applications.
- Hide.
- Pause.
- Archive.
- Restore.

Extended lifecycle controls
are not considered implemented
solely because their design is reserved.

### 29.9. Custom settings

Application-specific settings
may require custom visual components.

These components
must remain consistent
with system typography,
spacing and interaction principles.

---

## 30. Application archives

Status: Foundation contract implemented.

Each application
provides its own archive
for the corresponding managed objects.

There is no global system archive.

### 30.1. Archive location

The archive belongs
to the source application.

Its navigation should remain
clearly associated with that application.

### 30.2. Archive presentation

Archived records
remain identifiable.

The interface may show:

- Record name.
- Relevant image.
- Record type.
- Archive date.
- Previous application context.
- Available restoration actions.

Exact fields depend
on the type of application.

### 30.3. Available operations

- Restore to active use.
- Inspect record details.
- Move to system trash.

Archive restoration
does not create a duplicate entity.

### 30.4. Visual distinction

Archived records
must remain distinguishable
from active records.

The presentation
must not imply permanent deletion.

### 30.5. Application-specific design

Foundation provides
the common lifecycle contract.

The archive's final visual composition
is approved separately
for each application.

---

## 31. System Trash

Status: Foundation implemented.

The system trash
is accessible through Settings.

### 31.1. Purpose

Provides a unified interface
for managed objects
moved to the trash
by their source applications.

### 31.2. Record presentation

Where applicable, display:

- Object title.
- Source application.
- Workspace.
- Object type.
- Trash date.
- Relevant availability information.

### 31.3. Search and filtering

The interface supports
the corresponding available controls:

- Search.
- Application filter.
- Workspace filter.
- Object type filter.
- Refresh.

An unavailable source
must not be represented
as a successfully checked empty source.

### 31.4. Restore

Restoration returns the object
to the archive of its source application.

The interface must not imply
direct restoration into active use.

### 31.5. Permanent deletion

Permanent deletion
requires a distinct confirmation.

The interface must explain
when deletion cannot proceed because of:

- Existing dependencies.
- Incomplete dependency verification.
- Unavailable sources.
- Revision conflicts.
- Other applicable restrictions.

### 31.6. Empty state

A confirmed empty trash
must be distinguishable
from an unavailable or incomplete result.

### 31.7. Safety

No automatic permanent removal
is implied by the age of an object.

The trash does not replace
independent backup and recovery.

---

## 32. Hosting design

Status: Next release.
Detailed visual concept pending.

Hosting is a shared application
for managing image resources.

Store Hosting sections
reuse appropriate components
and common functional mechanisms.

### 32.1. Main functions

- Storage selection.
- Collection navigation.
- Folder navigation.
- Image gallery.
- Search.
- Filtering.
- Upload.
- Copy link.
- File details.
- Archive.

### 32.2. Gallery

Images preserve
their original proportions.

Transparent product images
must remain clearly visible.

The gallery should support
appropriate alignment
for images with different dimensions.

Models and decorative materials
remain distinguishable.

The gallery must not require
loading the entire media archive
before becoming useful.

### 32.3. Transparent images

The presentation must preserve
the distinction between:

- Transparent image.
- Image with a white background.
- Preview surface.
- Actual saved image.

Preview backgrounds
must not be incorporated
into the resulting file
without explicit authorization.

### 32.4. Upload interface

Target capabilities:

- Single upload.
- Multiple files.
- Drag and drop.
- File selection.
- Upload queue.
- Per-file status.
- Overall progress.
- Retry.
- Cancellation where possible.

The interface must distinguish
files awaiting preparation
from files undergoing remote upload.

### 32.5. Optimization preview

Display relevant comparisons:

- Original image.
- Optimized image.
- Original dimensions.
- Result dimensions.
- Original file size.
- Result file size.
- Size reduction.
- Selected format.
- Quality settings.

Detail inspection
must be available where necessary.

Preserve:

- Transparency.
- Proportions.
- Fine details.
- Text.
- Texture.
- Edges.
- Color appearance.

The owner can reject
an unacceptable optimization result.

### 32.6. File states

Clearly distinguish:

- Local draft.
- Optimized.
- Pending upload.
- Uploading.
- Uploaded.
- Published URL verified.
- Error.

A local preview
must never appear
as a verified public URL.

### 32.7. Storage selection

Storage controls use
understandable logical names.

Repository-specific information
is available on demand.

Ordinary image workflows
must not require direct interaction
with the physical repository structure.

### 32.8. Multiple storage providers

The interface must remain usable
when additional storage locations
are connected.

Adding a storage location
should not require
an entirely new gallery interface.

### 32.9. Archive and deletion

Hosting uses
the common Data Lifecycle architecture.

Logical archiving
must not be visually confused
with physical file removal.

Known dependencies
must remain visible
when they prevent permanent deletion.

### 32.10. Final design approval

The following remain
separate design decisions:

- Hosting overview composition.
- Gallery layout.
- Navigation structure.
- Upload workspace.
- Optimization comparison interface.
- File details presentation.
- Batch operations.
- Archive interface.
- Mobile adaptation.

These decisions are approved
during Release 02 — Hosting.

---

## 33. Constructor design

Status: Planned.
Detailed visual concept pending.

Constructor is a reusable
content preparation environment.

### 33.1. Design direction

- Clear editorial composition.
- Structured input.
- Reusable templates.
- Contextual controls.
- Readable generated content.
- Immediate access to relevant preview.
- Minimal repetitive interaction.

### 33.2. Template selection

The interface should distinguish:

- Template category.
- Template name.
- Applicable context.
- Supported options.
- Required information.

### 33.3. Content preparation

Supported future directions:

- Structured fields.
- Image selection.
- Automatic data insertion.
- Text editing.
- Template parameters.
- BBCode generation.
- Relevant preview.
- Copy action.

### 33.4. Preview integrity

Preview presentation
must correspond to the supported
capabilities of the selected output format.

The system must not claim
perfect external rendering
when the target forum's behavior
cannot be fully reproduced.

### 33.5. Output integrity

Distinguish:

- Unsaved draft.
- Prepared content.
- Generated BBCode.
- Copied result.
- Confirmed external publication.

Copying generated content
does not constitute publication.

### 33.6. Image integration

Known images should be selectable
through the corresponding Hosting integration.

The owner should not need
to manually search repositories
for an already registered image.

### 33.7. Application boundary

Constructor may provide
independent tools
and reusable embedded interfaces.

The final identity,
layout and navigation
are approved during
Release 03 — Constructor.

---

## 34. Store application design

Status: Planned.
Detailed visual concepts pending.

SÓLE and EXTRA
are independent applications
using common mechanisms.

### 34.1. Shared principles

Each store has:

- Individual identity.
- Editorial overview.
- Own logical catalog.
- Hosting integration.
- Orders.
- BBCode and templates.
- Deliveries.

The main page
is not merely a collection
of technical forms.

### 34.2. SÓLE

Approved identity color:

    #5B1F1D

Visual direction:

- Shoe atelier.
- Product-oriented composition.
- Collection imagery.
- Clear hierarchy.
- Individual store identity.

### 34.3. EXTRA

Approved identity color:

    #634C58

Visual direction:

- Accessories studio.
- Product-oriented composition.
- Category imagery.
- Collection imagery.
- Individual store identity.

### 34.4. Product catalog

Product presentation may include:

- Image.
- Name.
- Collection.
- Category.
- Variant.
- Price.
- Availability.
- Preparation status.

Decoration and packaging
remain visually distinguishable
from purchasable products.

### 34.5. Product progress

Distinguish:

- Idea.
- Development.
- Approved.
- Prepared.
- Formatted.
- Published.

Archived is a separate
system lifecycle state.

Image generation
does not imply approval.

Image upload
does not imply product publication.

### 34.6. Order import

Target workflow:

1. Paste transfer.
2. Review recognition.
3. Resolve necessary ambiguities.
4. Prepare delivery.
5. Copy BBCode.
6. Confirm actual delivery.

Known values
are filled automatically
where recognition is reliable.

### 34.7. Payment validation

Display:

- Received amount.
- Expected amount.
- Difference where applicable.
- Recognized products.
- Unresolved positions.

A mismatch
must remain visible.

### 34.8. Order status

Distinguish:

- Imported.
- Recognized.
- Verified.
- Prepared.
- Partially delivered.
- Delivered.
- Cancelled.
- Refunded.

Copying delivery content
does not automatically
mark an order as delivered.

### 34.9. Delivery generator

Target controls:

- Contextual product selection.
- Recipient.
- Delivery location.
- Packaging.
- Price.
- Signature.
- Gift note.
- Internal notes.
- Preview.
- Copy action.

Previously recognized information
must not require repeated entry.

### 34.10. Final approval

The detailed layouts
of SÓLE and EXTRA
are approved separately
during Release 04 — Atelier.

---

## 35. Compass design direction

Status: Reserved.
Detailed visual concept pending.

Compass is a shared application
for adaptive personal planning.

It should feel like
a personal editorial planning space,
not a corporate project management tool.

### 35.1. Reserved sections

- Overview.
- Plans.
- Obligations.
- Inbox.
- Horizon.
- Working sessions.
- Statistics.
- Personal adaptation.
- Scenarios.
- Paper bridge.

Sections become available progressively.

### 35.2. Overview

Prioritize:

- Current working day.
- Relevant obligations.
- Available capacity.
- Next achievable actions.
- Meaningful deadlines.
- Important changes.

Detailed information
remains available on demand.

The overview must not become
an overwhelming list
of every unfinished task.

### 35.3. Planning states

Visually distinguish:

- Fixed events.
- Actual deadlines.
- Flexible plans.
- Optional actions.
- Blocked actions.
- Waiting actions.
- User-confirmed decisions.
- Algorithmic recommendations.

The owner must understand
which values are flexible
and which represent
actual external obligations.

### 35.4. Progress

Distinguish:

- Initial planned volume.
- Current planned volume.
- Completed volume.
- Remaining volume.
- Changes to scope.

Reducing planned volume
must not visually imply
that additional work was completed.

### 35.5. Capacity

Show meaningful workload information
without requiring constant manual input.

When a plan exceeds capacity,
explain the problem
and provide practical adjustments.

### 35.6. Attention

Prioritize the active workspace.

Critical obligations
from another workspace
may appear when appropriate.

Their source must remain clear.

### 35.7. Return after absence

Do not present
an indiscriminate accumulation
of missed routine actions.

Show:

- Current relevant obligations.
- Changed circumstances.
- Nearest real deadlines.
- Opportunities to recalculate the plan.

### 35.8. Interaction modes

Reserved:

- Minimal.
- Normal.
- Detailed.

No mandatory daily check-in.

### 35.9. Explainability

Recommendations may explain:

- Why today?
- Why this priority?
- Why this duration?
- Which constraints were considered?
- Which rule was applied?

Explanations remain available
without overwhelming
the primary interface.

### 35.10. Paper bridge

Support information preparation for:

- Kinbor.
- Pocket notebook.
- Filofax where relevant.

Do not require duplicate
digital and handwritten entries.

### 35.11. Final approval

Compass identity,
palette, typography and layout
are approved separately.

---

## 36. Task timer design

Status: Two shortlisted directions.
Final selection pending.

Task timers are distinct
from the implemented
system session lifecycle.

Completing an action
does not require starting a timer.

### 36.1. Variant 02 — Handwritten

- Small handwritten duration.
- Minimal play or pause control.
- Minimal completion control.
- Integration into paper composition.
- No prominent corporate-style buttons.

Example:

    42 мин.

### 36.2. Variant 03 — Thin progress line

- Thin progress line.
- Actual duration.
- Estimated duration where available.
- Minimal controls.
- Unobtrusive completion action.

Example:

    42 / 90 мин

### 36.3. Shared requirements

- Start.
- Pause.
- Resume.
- Finish.
- Correct.
- Cancel.

The timer must remain consistent
across applications and widgets.

An active timer
must remain understandable
after supported reopening scenarios.

### 36.4. Forgotten timers

A forgotten timer
must not be presented
as confirmed productive work.

### 36.5. Correction interface

Where necessary, offer:

- Confirm measured duration.
- Correct duration.
- Exclude from statistics.

### 36.6. Feedback

Optional feedback supports:

- Multiple reasons.
- Custom reasons.
- Free comment.
- Skip.

Feedback must not interrupt
every ordinary completed action.

Learning questions
can be reduced or disabled.

---

## 37. Quick Capture

Status: Reserved.

Quick Capture is a reusable
contextual input interface.

It is not a mandatory
standalone application.

### 37.1. Principles

- One primary input.
- Context-sensitive processing.
- Automatic use of known data.
- Minimal clarification.
- Visible recognition result.
- Editable ambiguous values.
- Clear confirmation.

### 37.2. Contexts

Compass:

- Obligation.
- Action.
- Free thought.

Calendar:

- Event.
- Date.
- Deadline.

SÓLE and EXTRA:

- Forum transfer.
- Order.
- Delivery information.

Life Lab:

- Household action.

### 37.3. Interaction

The owner should be able
to paste structured or unstructured text
without opening
multiple independent forms.

Recognized values
are displayed for review.

Missing or ambiguous information
is highlighted where necessary.

The interface does not claim
successful recognition
when a value remains uncertain.

---

## 38. Life Lab

Status: Reserved application.

Life Lab combines
small personal household tools.

The visual direction remains
personal, light and practical.

### 38.1. First module — Home Reset

Provides:

- Small achievable actions.
- A clear starting point.
- Flexible sequence.
- Optional timer.
- Partial completion.
- Connection to Compass.

The interface should not require
a detailed household report
before suggesting an action.

### 38.2. Reserved modules

- Last Time.
- Routines.
- Routine Builder.
- Just 5 Minutes.
- Cleaning Roulette.
- Guest Panic.
- Reset Day.
- Pack & Go.
- Laundry Lab.
- Home Stock.
- Meal Lab.
- Life Manual.
- Life Kit.

### 38.3. Extension behavior

Future modules
are added without replacing
the complete application.

The final identity,
palette and layout
require separate approval.

---

## 39. Utility Lab

Status: Reserved application.

Utility Lab combines
small practical instruments.

### Reserved modules

- Time Lab.
- Countdown.
- Time Budget.
- Credit Tracker.
- Link Library.
- Quick Copy.
- Calc Lab.
- Decision Lab.
- Decision Maker.
- Pick One.
- Worth It?
- Subscription Radar.
- Split It.
- Conversion Kit.
- Time Zones.
- Future Me.
- Waiting Room.

Small instruments
should not require complex navigation.

Shared components
and system mechanisms are reused.

The final identity,
palette and composition
require separate approval.

---

## 40. Storage and synchronization UI

Status: Future implementation.

Storage management
uses the appropriate Settings interfaces.

### 40.1. Storage overview

Target information:

- Connected providers.
- Logical storage names.
- Purpose.
- Visibility.
- Connection state.
- Write availability.
- Capacity.
- Queue.
- Last synchronization.
- Errors.

Technical provider details
remain available on demand.

### 40.2. Synchronization states

Distinguish:

- Saved locally.
- Pending.
- Synchronizing.
- Synchronized.
- Error.
- Conflict.

Local saving and cloud saving
must not appear
as the same confirmed state.

### 40.3. Connection state

Future connection presentation
may provide a compact indication of:

- Actual connectivity.
- Provider availability.
- Pending operations.
- Synchronization problems.

Existing AUTO and OFFLINE controls
remain distinct
from synchronization indicators.

The exact placement
of advanced synchronization indicators
requires separate approval.

### 40.4. Conflict interface

Show relevant differences
between conflicting versions.

Possible resolution actions:

- Keep local version.
- Keep remote version.
- Merge compatible changes.
- Preserve both.
- Review later.

No destructive option
is silently preselected.

### 40.5. Capacity warnings

Initial thresholds:

- 70%.
- 85%.
- 95%.

Display the actual measurement
and its corresponding limit.

Do not imply that all providers
share the same capacity restrictions.

---

## 41. Backup and Recovery UI

Status: Reserved.
Detailed visual concept pending.

Backup and Recovery
is a direction within Settings.

### 41.1. Overview

Target information:

- Last backup date.
- Backup type.
- Backup completeness.
- Integrity verification.
- Restore test status.
- Unsynchronized data status.

### 41.2. Actions

- Create backup.
- Restore from archive.
- Export data.
- Export media.
- Transfer DUAL.
- View backup history.
- Configure reminders.

### 41.3. Backup selection

Support appropriate options:

- Quick data backup.
- Full system backup.
- Media backup.
- Selected workspace.
- Selected application.

Advanced options
remain secondary.

### 41.4. Restore preview

Before importing:

- Identify archive version.
- Show included data.
- Show missing components.
- Show compatibility.
- Show possible conflicts.
- Explain the selected restore mode.

Restore must not begin
with an irreversible replacement
without explicit confirmation.

### 41.5. Visual direction

- Editorial utility interface.
- Clear typography.
- Minimal decorative elements.
- Accurate verification results.

The previously demonstrated
Backup and Recovery mockup
remains a conceptual reference,
not an approved production layout.

---

## 42. Future security interface

Status: Reserved.

The existing Session Interface
does not provide master-password protection.

A future security interface
must preserve the DUAL visual identity
while accurately representing
the implemented security mechanism.

### 42.1. Reserved visual elements

- DUAL. identity.
- Editorial composition.
- Light or neutral surface.
- Restrained animation.
- Password entry.
- Clear unlock action.
- Optional contextual date and clock.

The exact composition
requires separate approval.

### 42.2. Privacy

Before a future authenticated
or cryptographically protected unlock,
the interface must not expose
protected workspace information:

- Personal notes.
- Calendar contents.
- Orders.
- Personal photographs.
- Polaroids.
- Private application contents.

Decorative previews
must not reveal protected data.

### 42.3. Reserved states

- Locked.
- Unlocking.
- Incorrect password.
- Offline unlock.
- Unprepared device.
- Recovery required.

### 42.4. Security integrity

A client-side interface
must not be presented
as server authentication
unless that mechanism exists.

Visual restriction alone
does not provide encrypted storage.

---

## 43. Loading and recovery screens

Status: Foundation implemented
within the current startup scope.

Preserve the approved
DUAL startup identity.

### 43.1. Loading

Present meaningful startup states.

Avoid unnecessary technical detail
during ordinary successful initialization.

### 43.2. Startup failure

When initialization fails,
the interface should provide
appropriate access to:

- Error information.
- Retry.
- Diagnostic report.
- Copy report.
- Independent diagnostics.
- Recovery instructions where available.

### 43.3. Error presentation

Failure messages must be readable.

Technical details
must not intentionally expose:

- Credentials.
- Tokens.
- Secrets.
- Private record contents.

### 43.4. Future update states

Reserved directions:

- Preparing update.
- Update available.
- Updating.
- Restart required.
- Update failed.

Do not simulate
a completed update
before the new version
is ready for use.

---

## 44. Diagnostics interface

Status: Foundation implemented
within the current diagnostic scope.

Diagnostics is accessible
through appropriate system settings
and independent diagnostic pages.

### 44.1. Diagnostic directions

- Registered test suites.
- Automated checks.
- Manual checks.
- Error history.
- Diagnostic reporting.
- Copy report.
- Version information.
- Relevant system status.

Additional provider,
synchronization and recovery checks
are introduced with their mechanisms.

### 44.2. Result states

Clearly distinguish:

- Passed.
- Failed.
- Warning.
- Skipped.
- Not run.
- Unavailable.

### 44.3. Coverage integrity

Previously passed tests
must not be represented
as verification of newer code.

A successful test suite
does not imply complete coverage
of the entire application.

### 44.4. Test isolation

Diagnostic data
must remain separate
from ordinary user records.

### 44.5. Foundation Lab

The temporary Foundation Lab
has been retired
after integration acceptance.

Its source code remains available
for future diagnostic use.

It is not presented
as an ordinary working application.

---

## 45. Common application components

Future applications reuse
consistent system interaction patterns.

### 45.1. Buttons

Distinguish:

- Primary action.
- Secondary action.
- Contextual action.
- Destructive action.
- Disabled action.

An interface should not
assign equal visual priority
to every available action.

### 45.2. Forms

Forms should provide:

- Clear labels.
- Appropriate input types.
- Understandable validation.
- Visible required fields.
- Useful default values.
- Contextual error messages.

Known data
should not require repeated input.

### 45.3. Lists and galleries

Use the appropriate
presentation for the data type.

Support relevant directions:

- Search.
- Filtering.
- Sorting.
- Selection.
- Batch operations.
- Detail inspection.

These capabilities
are implemented according to
individual application requirements.

### 45.4. Selection

Selected records
must remain distinguishable
from ordinary records.

Selection must not imply
a destructive operation.

### 45.5. Confirmation dialogs

Destructive actions
require suitable confirmation.

The interface must explain
the affected operation and scope.

### 45.6. Feedback

Use appropriate system feedback
for confirmed results.

Do not introduce
an independent notification system
inside each application.

### 45.7. Application independence

Common components
must not erase
individual application identity.

---

## 46. Interaction design

DUAL minimizes repetitive
manual interaction.

### 46.1. Target interaction budget

| Action | Target |
|---|---:|
| Add simple task | 1–2 actions |
| Import order | 1–2 actions |
| Copy prepared BBCode | 1 action |
| Start timer | 1 action |
| Complete task | 1 action |
| Postpone note | 1–2 actions |
| Change planned volume | 1–2 actions |
| Switch workspace | 1–2 actions |

These are design targets,
not absolute restrictions.

Complex or destructive operations
may require additional review.

### 46.2. Progressive disclosure

Show essential information first.

Detailed options
remain available on demand.

### 46.3. Drafts

Preserve meaningful unfinished work
according to the application contract.

Closing an application
must not unexpectedly erase
an important persistent draft.

### 46.4. Empty states

Empty states should be:

- Clear.
- Compact.
- Contextual.
- Visually consistent.

Do not fill empty areas
with unnecessary promotional text.

A confirmed empty state
must remain distinguishable
from an unavailable source.

### 46.5. Loading states

Loading must be distinguishable
from an empty result.

Long operations should communicate
their actual progress
where that information is available.

### 46.6. Error states

Explain:

- What failed.
- Whether data was saved.
- Whether the result is partial.
- What can be done next.

Avoid vague success
or failure representations.

### 46.7. Success states

Success feedback
must represent a confirmed result.

Do not report a successful:

- Save.
- Upload.
- Publication.
- Synchronization.
- Delivery.
- Backup.
- Restore.
- Permanent deletion.

before the corresponding mechanism
has confirmed the operation.

---

## 47. Accessibility and interaction safety

### 47.1. General requirements

- Keyboard-accessible controls.
- Visible focus states.
- Accessible labels.
- Sufficient text contrast.
- Touch-compatible controls.
- Reduced motion support.
- Appropriate focus management.
- Confirmation for destructive actions.
- Clear disabled states.
- Clear loading states.
- Clear error states.

### 47.2. Color

Essential information
must not be communicated
through color alone.

Status and priority colors
should have corresponding
textual or semantic indicators.

### 47.3. Decorative elements

Decorative rotation,
background patterns and illustrations
must not make content inaccessible.

Decorative layers
must not intercept ordinary interaction.

### 47.4. Hidden interfaces

A hidden interface
must not remain an invisible
interactive obstruction.

Inactive system layers
must respect the applicable
workspace access state.

### 47.5. Animation

Animations support:

- Orientation.
- Feedback.
- Atmosphere.
- Understanding of transitions.

They must not unnecessarily
delay ordinary interaction.

---

## 48. Persistence and appearance safety

### 48.1. Workspace-specific persistence

Relevant persistent directions:

- Active theme.
- Custom palettes.
- Typography.
- Desktop configuration.
- Dock configuration.
- Polaroid image.
- Caption.
- Caption mode.
- Applicable widget preferences.
- Application settings.

### 48.2. Independent system appearance

System appearance
is maintained separately
from workspace presentation.

### 48.3. Preview state

Interactive previews
must not be confused
with saved persistent values.

Cancelling a preview
must preserve the intended
previous configuration.

### 48.4. Browser storage

The browser,
installed web application
and other devices may maintain
independent local state.

The interface must not imply
that a local appearance change
has been synchronized everywhere.

### 48.5. Data preservation

Changing visual presentation
must not destroy underlying data.

Private information
must not be published
through public repositories
without explicit authorization.

---

## 49. Responsive implementation rules

Baseline device breakpoints:

- Mobile: up to 600 CSS px.
- Tablet: 601–1024 CSS px.
- Desktop: from 1025 CSS px.

### 49.1. Device adaptation

Account for:

- Small desktop viewports.
- Tablet scrolling.
- Mobile browsers.
- Standalone web applications.
- Safe areas.
- Dynamic viewport height.
- Orientation changes.
- Touch interaction.

### 49.2. Window adaptation

Application content must additionally
consider the available window width.

A desktop application
may need compact internal navigation
when its window is narrow.

### 49.3. System geometry

Distinguish:

- Layout viewport.
- Visual viewport.
- Desktop workspace bounds.
- Mobile application workspace.
- Temporary keyboard adjustments.

### 49.4. Keyboard behavior

Temporary visual viewport changes
must not unnecessarily overwrite
persistent window geometry.

Essential controls
must remain reachable
during text entry.

### 49.5. Native zoom

Do not unnecessarily block
native browser zoom.

### 49.6. Consistency

Do not introduce separate
incompatible visual systems
for different devices.

### 49.7. Device verification

Relevant interfaces
must be checked
in their supported environments.

Foundation acceptance included:

- Mac browser.
- Installed Mac web application.
- iPhone browser.

Additional device scenarios
require corresponding verification.

---

## 50. Progressive interface development

### 50.1. Working releases

Every application
must have a coherent visual structure
within its implemented scope.

Advanced modules
may be introduced progressively.

### 50.2. Reserved functionality

Future modules may be:

- Documented.
- Reserved.
- Hidden.
- Disabled with an explanation.
- Available in development mode.

### 50.3. Ordinary user mode

Unfinished sections
should not clutter
the primary experience.

A basic application
should feel complete
within its available scope.

### 50.4. Development mode

Reserved sections
may display their actual status.

Diagnostic examples
must not be represented
as real user data.

### 50.5. Extension behavior

Adding a new application section
should not require redesigning
the entire application
without objective necessity.

Use common components
and stable navigation patterns.

Individual application identity
remains intact.

### 50.6. Foundation boundary

Do not create
unnecessary future controls
solely to demonstrate
architectural extensibility.

A future interface
is designed when its requirements
and underlying functionality
justify implementation.

---

## 51. Design Definition of Done

An interface is ready
within its approved scope
when it:

- Matches its approved visual concept.
- Uses the common design system.
- Preserves application identity.
- Works at supported viewport sizes.
- Accounts for available window width.
- Provides readable typography.
- Maintains accessible contrast.
- Provides clear interaction states.
- Handles empty states.
- Handles loading states.
- Handles errors.
- Protects destructive actions.
- Does not misrepresent system state.
- Preserves user data.
- Avoids unnecessary clutter.
- Uses appropriate system services.
- Passes relevant visual checks.
- Passes relevant functional checks.

Functional completion alone
does not imply design completion.

Visual completion alone
does not imply functional completion.

---

## 52. Foundation implementation status

Updated: 2026-12-08.

Foundation status: Completed.

### 52.1. Implemented visual foundation

- Profile themes.
- Typography roles.
- Independent system appearance.
- Calendar appearance mechanism.
- Background pattern mechanism.
- Illustration resolution.
- Appearance Gallery.
- Editorial system bar.
- Workspace selector.
- Quiet luxury heading.
- Application identity.
- Desktop application groups.
- Light Dock.
- Application library.
- Command Center.
- Notification center.
- Notification filters and batch actions.
- Mobile navigation.
- Calendar widget.
- Upcoming event ticket.
- Paper stack.
- Polaroid.
- Application windows.
- Internal navigation contract.
- Desktop composition.
- Tablet composition.
- Mobile composition.
- Independent system bar layer.
- Session interface.
- Manual break presentation.
- Automatic break integration.
- Working-day lifecycle presentation.
- AUTO and OFFLINE controls.
- Extensible Settings interface.
- System Trash.
- Startup and diagnostic interfaces.

The list describes
the accepted system foundation.

It does not imply completion
of every optional setting,
application interface
or future personalization capability.

### 52.2. Accepted visual corrections

Foundation integration included:

- Independent system bar positioning.
- System menu visibility above windows.
- Mobile system bar preservation.
- Mobile application workspace bounds.
- Removal of unnecessary mobile header spacing.
- Appropriate workspace-specific persistence.
- Common system settings integration.

Future regressions
must be corrected
without unnecessarily changing
the approved visual direction.

### 52.3. Reserved design concepts

- Full Hosting application.
- Constructor.
- Full Calendar application.
- Full Notes application.
- SÓLE.
- EXTRA.
- Compass.
- Life Lab.
- Utility Lab.
- Quick Capture.
- Task timers.
- Backup and Recovery.
- Cloud synchronization interfaces.
- Conflict resolution.
- Future security interface.
- Advanced diagnostics.
- Widget Studio.
- Advanced application identity personalization.

### 52.4. Pending design decisions

- Hosting identity details and composition.
- Hosting gallery and upload workspace.
- Constructor identity and composition.
- Final SÓLE application layout.
- Final EXTRA application layout.
- Full Calendar application layout.
- Full Notes application layout.
- Compass identity.
- Life Lab identity.
- Utility Lab identity.
- Task timer variant 02 or 03.
- Advanced working-date presentation.
- Advanced working-day preferences.
- Future security interface composition.
- Synchronization indicator placement.
- Daily focus default selection size.
- Advanced application personalization.

Reserved concepts
must not be treated
as approved production layouts.

Interactive prototypes
are design references,
not production implementations.

---

## 53. Application design workflow

Each future application
receives an appropriate visual specification
before its detailed implementation.

### Workflow

1. Define the application purpose.
2. Identify the primary user workflows.
3. Identify existing Foundation components.
4. Determine required navigation.
5. Define application identity.
6. Approve the primary composition.
7. Define important interaction states.
8. Define data and storage presentation.
9. Define responsive behavior.
10. Implement the approved interface.
11. Verify actual device behavior.
12. Record accepted design decisions.

Detailed application specifications
are introduced progressively.

### Current priority

Release 02 — Hosting.

The Hosting design phase
must reuse the existing Foundation
rather than introduce
an incompatible visual system.

---

## 54. Permanent design rules

- Preserve the editorial identity.
- Keep the interface personal.
- Do not sacrifice design for speed.
- Do not introduce unnecessary visual noise.
- Do not duplicate information unnecessarily.
- Do not create unnecessary forms.
- Do not require repeated entry of known data.
- Do not display the entire backlog
  when only current actions are relevant.
- Do not confuse calendar dates
  with working dates.
- Do not confuse priority
  with paper color.
- Do not confuse visual appearance
  with data identity.
- Do not confuse local saving
  with cloud synchronization.
- Do not confuse OFFLINE
  with confirmed offline startup.
- Do not confuse system breaks
  with authentication.
- Do not confuse archiving
  with permanent deletion.
- Do not confuse copied BBCode
  with confirmed delivery.
- Do not confuse uploaded images
  with verified public links.
- Do not expose private information
  through inappropriate visual presentation.
- Do not present reserved functions
  as working functionality.
- Preserve existing approved designs
  unless a change is explicitly required.
- Extend the interface progressively.
- Preserve user control.
- Preserve user data.
- Verify visual and functional behavior.

DUAL should remain recognizable
as the same personal workspace
throughout its development.

New applications extend its usefulness
without unnecessarily replacing
its established visual identity.

---

DUAL. — Two worlds. One space.

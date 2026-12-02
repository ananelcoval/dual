
# DUAL. — Design Specification

> Two worlds. One space.

Version: 2.0.0
Status: Approved foundation / Progressive implementation
Created: 2026-12-01
Updated: 2026-12-02

Architecture specification: docs/architecture.md

---

## 1. Design principles

DUAL is a modular personal workspace combining
desktop operating system mechanics
with light editorial aesthetics.

Initial workspaces:

- ananel.
- milena.

The design must remain useful
when the user's interests, workload,
character or lifestyle change.

### Core principles

- Light backgrounds.
- Readable typography.
- Editorial composition.
- Independent workspace personalization.
- Consistent system components.
- Individual application identities.
- Minimal visual noise.
- Functional rather than decorative widgets.
- Responsive desktop, tablet and mobile layouts.
- Protection against accidental destructive actions.
- Progressive disclosure of complex information.
- Minimal mandatory interaction.
- Clear feedback about actual system state.

Design is an essential part of DUAL,
not an optional layer added after implementation.

Every working release must provide
a visually complete experience
for its active functionality.

Future functionality may be reserved
without displaying unfinished controls
in the ordinary user interface.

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

### Personalization

Each workspace supports:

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
- Dots background pattern.
- Grid background pattern.
- Plain background.
- Independent typography settings.
- Independent desktop configuration.
- Independent Dock configuration.
- Independent widget preferences.
- Independent polaroid image and caption.

Default themes are protected
from modification and deletion.

Theme colors must be consumed
through semantic CSS variables.

Do not hardcode workspace colors
inside reusable system components.

### Semantic color usage

- System bar: Accent.
- Dock: Surface.
- Main heading: Primary.
- Heading punctuation: Accent.
- Ticket date stub: Secondary.
- Decorative details: semantic theme colors.
- Paper stack: neutral paper and Note.

Derived colors are calculated automatically.

Changing Secondary updates
the ticket and other related elements.

The ticket does not require
an independent color setting.

### Preview behavior

Appearance previews must be reversible.

Interactive previews do not initiate
continuous cloud writes.

Confirmed settings are persisted
through the common Storage layer.

---

## 3. Typography

Typography is managed
through the existing typography module.

Supported roles:

- Display.
- Heading.
- Body.
- Handwritten.
- Monospace.

Users can change font family
and font size independently
for each role and workspace.

Font weight, spacing and line height
remain controlled by the design system.

System components use semantic
typography variables.

Application-specific typography
may be introduced when justified
by the application identity.

### Fixed identity exceptions

The DUAL. wordmark uses Montserrat
independently of workspace typography.

The system date uses its approved
editorial typography.

Changing the workspace Display font
must not unintentionally change
the DUAL. wordmark or date composition.

---

## 4. System bar

Approved style: Editorial Control Center.

The system bar is a floating
rounded accent panel.

Background:

- Active workspace Accent color.

### Left section

- DUAL. wordmark.
- Montserrat.
- Regular font weight.
- Contrasting text.
- Distinct final dot.

The final dot is typographic punctuation.

It remains on the text baseline.

It is not a separate decorative circle.

A small optical adjustment of its size
and spacing is permitted.

### Center section

- Current date.
- Large day number.
- Light rounded date tile.
- Uppercase English month.
- Lowercase Russian weekday.
- Month and weekday arranged vertically.
- No clock.

### Date typography

The day number uses the approved
Times New Roman editorial appearance.

Requirements:

- Regular font weight.
- Tall numeral composition.
- Consistent font size for days 1–31.
- Balanced vertical margins.
- Square-like tile for single-digit dates.
- Horizontal expansion for two-digit dates.
- No clipped numerals.
- No unnecessary fixed-width date description.

The month uses Montserrat.

A thin translucent horizontal line
separates the month and weekday.

The line follows the month composition.

The complete date group is centered
as a single visual unit.

### Date semantics

The system supports:

- Calendar date.
- Working date.

The displayed date mode
is configurable.

The actual calendar date remains accessible.

When the working date differs
from the calendar date,
the interface must provide
a clear but unobtrusive distinction.

The system bar must not imply
that a real deadline has moved
because the working day continues.

The final indicator for differing dates
requires separate visual approval.

### Right section

- Notification bell.
- Thin vertical divider.
- Workspace selector.

Search and settings are not placed
in the desktop system bar.

### Notification bell

Displays the unread count
of the active workspace.

The count updates immediately
after relevant notification changes.

Zero unread notifications
must not produce an empty counter badge.

### Responsive behavior

The date remains visually centered
where available space permits.

The layout must prevent collisions
between the wordmark, date and controls.

Mobile and standalone Safari layouts
must respect safe areas.

---

## 5. Workspace selector

Approved style: Editorial list.

### Closed state

- Small uppercase WORKSPACE label.
- Large lowercase workspace name.
- Serif typography.
- Contrasting final dot.
- Dropdown chevron.
- No avatar.
- No initials.

### Dropdown

- Heading: Выберите пространство.
- Available workspace names.
- Checkmark for the active workspace.
- Accent color for the active workspace.
- Thin divider between entries.
- Light surface.
- Rounded corners.
- Subtle shadow.

No workspace descriptions
in the ordinary dropdown.

Initial entries:

- ananel.
- milena.

The component must support
additional workspaces in the future.

Workspace names are display values,
not permanent internal identifiers.

Switching workspaces updates:

- Theme.
- Typography.
- Desktop.
- Dock.
- Widgets.
- Polaroid.
- Available applications.
- Notification counter.
- Workspace-specific window state.

Hidden and archived workspaces
do not clutter the ordinary selector.

---

## 6. Main heading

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

The handwritten text must remain
visually connected to the main heading.

It must not appear isolated
at the far edge of the column.

The composition should preserve
the approved editorial hierarchy.

The exact spacing and alignment
of the handwritten element
remain subject to final visual verification.

Mobile typography adapts
without losing the original character.

Application groups are positioned
directly below the heading composition.

---

## 7. Application icons

Approved style: Classic apps.

Each application has:

- Rounded square icon.
- Individual background color.
- Contrasting symbol.
- Name below the icon.
- Consistent dimensions.
- Hover state.
- Focus state.
- Accessible label.

Application colors are defined
by application metadata.

### Approved identity colors

| Application | Color |
|---|---|
| Hosting | Profile primary |
| SÓLE | #5B1F1D |
| EXTRA | #634C58 |
| Contacts | Profile accent |

### Reserved identity colors

| Function | Color |
|---|---|
| BBCode | Profile tertiary |
| Deliveries | Profile secondary |

BBCode and Deliveries are now primarily
functional sections inside stores.

Their previous identity colors
remain available where appropriate.

They are not required
to appear as standalone desktop apps.

Compass, Life Lab and Utility Lab
receive individual visual concepts
before implementation.

Their final identity colors
are not yet approved.

Application symbols may be refined
during implementation.

Existing approved Dock icons
must not be changed without a reason
and separate visual agreement.

---

## 8. Desktop application groups

Approved style: Grouped workspace.

Applications are organized
into semantic groups.

### Group appearance

- Light surface.
- Rounded corners.
- Subtle border.
- Small category heading.
- Grid of application icons.

Desktop groups are independently
configurable for each workspace.

### Normal mode

- Applications can be opened.
- Removal controls are hidden.
- Editing controls remain unobtrusive.
- System settings are not displayed
  as ordinary desktop applications.

### Edit mode

An explicit pencil action enables:

- Removal crosses.
- Adding applications.
- Reordering applications.
- Creating groups.
- Renaming groups.
- Organizing groups.

The edit action is visually associated
with the application groups.

Changes are staged until confirmed.

Actions:

- Done: apply changes.
- Cancel: discard changes.

Removing an icon only unpins
the application.

It must never delete
the application or its data.

Applications can be pinned again
from the application library.

Adding a new application
must not overwrite existing
user-defined groups.

---

## 9. Dock

Approved style: Light editorial.

The Dock is a floating light panel.

Appearance:

- Rounded corners.
- Subtle border.
- Soft shadow.

### Left section

- Pinned application icons.
- Running application indicators.
- Access to minimized windows.

### Right section

- All applications.
- Quick search.
- Settings.

A thin divider separates
the two sections.

The system section is permanent.

Pinned applications are configurable
independently for each workspace.

### Application library

Provides access to applications
available for the active workspace.

Supports:

- Opening applications.
- Browsing categories.
- Searching.
- Pinning.
- Unpinning.
- Moving applications between groups.
- Configuring Dock availability.

Reserved applications
do not appear as working tools.

### Quick search

Quick search is a system-wide
command center.

Supported results:

- Applications.
- Registered commands.
- Available application actions.
- Other searchable content
  when corresponding modules exist.

Future searchable content:

- Products.
- Orders.
- Images.
- Calendar events.
- Notes.
- Obligations.
- Internal records.

Keyboard shortcuts:

- Command + K on macOS.
- Control + K on Windows.
- Escape to close.

---

## 10. Calendar widget

Approved style: Classic editorial.

### Appearance

- Light rounded card.
- Serif month heading.
- Small year label.
- Previous month control.
- Next month control.
- Seven-column calendar grid.
- Highlighted current date.
- Selected date outline.
- Colored event indicators.

The week starts on Monday.

Weekend styling uses the appropriate
theme accent treatment.

### Current and selected dates

Current date and selected date
are independent states.

The current date uses
its approved filled treatment.

The selected date uses
its approved outline treatment.

Both treatments may appear together
when the current date is selected.

This is intentional.

### Interactions

Hovering over a date with events:

- Show an event preview.

Clicking a date:

- Open Calendar.
- Navigate to the selected month.
- Highlight the selected date.

Clicking month navigation arrows:

- Change the month inside the widget.
- Do not open Calendar.

Clicking the month heading:

- Return to the current month.

An explicit calendar link
opens the displayed month.

On touch devices,
event previews use long press
or an equivalent touch interaction.

### Data

Calendar data is shared
with the upcoming event ticket.

The widget uses actual calendar dates.

Working date settings
do not move calendar events.

---

## 11. Notes widget

Approved style: Paper stack.

The widget represents
a physical stack of paper.

Its visual identity is preserved
when Compass and additional
note sources are introduced.

### 11.1. Appearance

- Same nominal width as Calendar.
- One physical sheet per displayed note.
- Warm off-white paper.
- Dusty pink paper.
- Subtle shadows.
- Slightly different rotation angles.
- Every sheet is tilted.
- A single remaining sheet is tilted.

The visual spread remains bounded
when the number of sheets increases.

Paper color belongs to the note
and does not change arbitrarily
during stack navigation.

### 11.2. Existing notes

The existing notes mechanism supports:

- Stable identifier.
- Text.
- Optional deadline.
- Priority.
- Completion status.
- Creation date.
- Modification date.

Existing records remain valid
when Compass is introduced.

### 11.3. Existing automatic ordering

For manually managed active notes:

1. Overdue deadlines.
2. Deadlines today.
3. Deadlines tomorrow.
4. Future deadlines in ascending order.
5. Notes without deadlines.

For equal deadlines,
higher priority comes first.

Stable creation order
resolves remaining ties.

The most urgent note appears first
when the workspace opens
or the underlying ordering
meaningfully changes.

### 11.4. Future daily focus

With Compass integration,
the desktop stack becomes
a representation of the current
working day's relevant actions.

It must not display
the entire obligation backlog.

Sources may include:

- Compass.
- Calendar.
- SÓLE.
- EXTRA.
- Life Lab.
- Other registered applications.

Each generated note links
to its original source.

The number of displayed sheets
corresponds to the actual
daily focus selection.

The final default selection size
is not yet approved.

### 11.5. Priority indicator

Priority is represented visually.

- Low: one filled bar.
- Normal: two filled bars.
- High: three filled bars.

Bars have increasing heights.

Color reinforces priority.

Accessible labels and tooltips
explain the indicator.

### 11.6. Paper color

Paper color and priority
are independent parameters.

Neutral ivory is preferred
for substantial or demanding actions.

Pink may be used for:

- Genuinely critical actions.
- Small and quickly achievable actions.

Pink must not become
the universal overdue color.

The interface must communicate
actual urgency through priority,
context and relevant deadlines.

### 11.7. Stack navigation

Next:

- Move the top sheet
  to the bottom of the stack.
- Reveal the next sheet.

Previous:

- Move the bottom sheet
  to the top.

Navigation is cyclic.

Manual navigation must not
immediately reset the stack.

The counter displays
the current position relative
to the number of displayed notes.

Example: 1 / 4.

### 11.8. Transitional controls

The existing manual notes interface
may retain its current controls
until the corresponding replacement
is implemented and verified.

Existing controls:

- Edit.
- Delete.
- Previous.
- Counter.
- Next.
- Add.

Deletion requires confirmation.

### 11.9. Target controls

After Compass integration:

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

Direct note creation
is removed from the desktop stack
once an appropriate creation
interface exists.

Hiding a generated note
does not delete its source obligation.

Completing a generated note
updates the corresponding source.

### 11.10. Free notes

Free notes remain supported.

They provide:

- Creation.
- Editing.
- Completion.
- Archive.
- Restoration.
- Deletion.
- Sorting.

Their final application placement
is determined during Compass design.

Existing free notes must not be lost
during this transition.

### 11.11. Wording

Notes should present
concrete achievable actions.

Avoid unnecessary alarm,
abstract motivational phrases
and overwhelming backlog summaries.

Actual deadlines and risks
remain visible through
the appropriate interface.

---

## 12. Upcoming event widget

Approved style: Date ticket.

### Appearance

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

The date stub uses Secondary.

### Behavior

- Show the nearest relevant
  upcoming event first.
- Allow browsing upcoming events.
- Calculate countdown automatically.
- Read events from Calendar.
- Do not duplicate calendar records.
- Open the corresponding event
  when the ticket is clicked.

Navigation controls
must not trigger event opening.

The ticket uses actual event dates,
not the logical working date.

The ticket represents
the nearest significant event.

It does not become
a general task list.

---

## 13. Polaroid widget

Approved style: Personal corner.

### Appearance

- White photographic frame.
- Square image area.
- Larger bottom margin.
- Handwritten caption.
- Permanent slight rotation.
- Subtle shadow.

### Desktop placement

- Below the upcoming event ticket.
- Enlarged relative to the initial concept.
- Aligned with the lower edge
  of the desktop composition.

### Personalization

Settings contain:

- Image upload.
- Image preview.
- Custom caption.
- Restore default caption.
- Image replacement.
- Image removal with confirmation.

The default caption is
the current month in English,
lowercase, followed by a period.

Examples:

- december.
- january.
- february.

A custom caption is never
overwritten automatically.

An intentionally empty caption
is supported.

Default, custom and empty modes
must remain distinguishable.

Image and caption settings
are independent per workspace.

The existing Media module
handles local storage and optimization.

Synchronization uses the common
provider-independent Storage layer.

If no image exists,
hide the polaroid.

The remaining layout adapts
without displaying an empty frame.

---

## 14. Application windows

Approved style: Application identity.

Each application window has:

- Header in application identity color.
- Application icon.
- Application title.
- Minimize control.
- Maximize or restore control.
- Close control.
- Light content area.
- Rounded corners.
- Subtle border.
- Shadow.

### Desktop behavior

- Drag by window header.
- Resize by edges and corners.
- Minimize to Dock.
- Maximize.
- Restore.
- Close.
- Focus on interaction.
- Support multiple applications.
- Maintain stacking order.
- Preserve workspace-specific
  window state during the session.

Windows remain accessible
within the viewport.

Window behavior is controlled
by the existing Window Manager.

### State preservation

Closing or minimizing a window
must not unnecessarily destroy
unfinished user work.

Where appropriate,
applications preserve drafts
and restore their internal state.

Future session restoration
must not duplicate windows
or create conflicting active sessions.

---

## 15. Internal application navigation

Approved style: Hybrid navigation.

Complex applications use:

- Main sections in a left sidebar.
- Icons and labels.
- Additional content tabs.
- Application identity color
  for active navigation.
- Consistent controls.

Simple applications
do not require unnecessary navigation.

Sidebar behavior adapts
to the available window width.

On mobile,
navigation becomes collapsible.

### Internal links

Applications support navigation
to specific sections and entities.

Examples:

- Open a calendar event.
- Open an obligation.
- Open a collection.
- Open an order.
- Open a settings section.

The user should not have to
manually locate an entity
after opening it from a widget,
notification or search result.

---

## 16. Desktop composition

Approved layout:
three equal independent columns.

### Left column

- Main heading.
- Handwritten secondary text.
- Application groups.

Groups appear directly below
the heading composition.

### Center column

- Upcoming event ticket.
- Large polaroid.

### Right column

- Calendar.
- Paper stack.

### Alignment

- Equal nominal column widths.
- Independent vertical flow.
- Ticket and Calendar aligned at top.
- Polaroid and paper stack
  aligned at bottom when space permits.
- Calendar and notes
  have equal nominal widths.

The layout must not force
unrelated components
into shared grid rows.

Rotated paper and photo edges
may extend slightly
beyond their nominal boundaries.

### Bottom

Floating centered Dock.

### Viewport behavior

The standard desktop composition
fits within one viewport
without general page scrolling.

Internal application content
may scroll.

Compact spacing may be used
for shorter screens.

Content must not overlap
or become inaccessible
when the viewport is unusually small.

Accessibility takes priority
over forced single-screen composition.

---

## 17. Tablet layout

The tablet layout uses
two independent columns.

### Left column

1. Main heading.
2. Application groups.
3. Upcoming event ticket.
4. Polaroid.

### Right column

1. Calendar.
2. Paper stack.

Vertical scrolling is allowed.

The layout does not need
to fit within one screen.

Independent columns prevent
unnecessary vertical gaps
caused by unrelated widget heights.

The system bar retains
the workspace selector.

The Dock remains available
at the bottom.

Application windows adapt
to the available screen size.

---

## 18. Mobile layout

The mobile layout uses
a single main column
with vertical scrolling.

### Content order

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

### Mobile system bar

- DUAL. wordmark.
- Compact date.
- Notification indicator.
- Hamburger menu.

The desktop workspace selector
is replaced by the hamburger menu.

The mobile notification indicator:

- Uses the active workspace count.
- Matches the desktop bell count.
- Is non-interactive.
- Does not create a second
  notification navigation mechanism.

Notifications are opened
through the mobile menu.

### Mobile menu

Contains:

- Workspace selection.
- Pinned Dock applications.
- All applications.
- Quick search.
- Settings.
- Notifications.

The approved footer is preserved:

    DUAL.
    Two worlds. One space.

There is no separate
bottom Dock on mobile.

### Mobile applications

Applications open fullscreen.

Disable:

- Window dragging.
- Window resizing.
- Window minimization.
- Floating window positioning.

Closing an application
returns to the workspace.

Internal content may scroll.

### Mobile safety

Account for:

- Safe areas.
- Standalone Safari.
- Dynamic viewport height.
- Orientation changes.
- Small screen widths.
- Touch target dimensions.

The system bar and date
must not collide with
the notification indicator
or hamburger menu.

---

## 19. Notification center

The existing visual identity
of notification cards is preserved.

### Filters

- Все.
- ananel.
- milena.
- Непрочитанные.

The unread filter includes
unread notifications
from both workspaces.

The combined feed
uses chronological ordering.

Workspace identity is indicated
through a small unobtrusive label
using the corresponding workspace color.

### Counters

- System bell: active workspace unread count.
- Mobile indicator: same count.
- Notification center: active filter count.

Counters update immediately
after relevant changes.

### Individual actions

- Mark as read.
- Mark as unread.
- Delete.
- Open linked source.

### Batch actions

- Select multiple.
- Select all in current filter.
- Mark selected as read.
- Mark selected as unread.
- Delete selected.
- Clear read notifications.

Destructive batch actions
require confirmation.

Batch operations must not affect
records outside the intended selection.

### Attention behavior

Notifications represent:

- Meaningful changes.
- Reminders.
- Required decisions.
- Errors.
- Critical warnings.

They do not duplicate
every daily note or calendar event.

Future critical cross-workspace alerts
are distinct from the ordinary
active-workspace unread counter.

---

## 20. Working date presentation

DUAL distinguishes:

- Actual calendar date.
- Logical working date.
- Working session.

The working date may continue
after calendar midnight.

### Display rules

Calendar:

- Actual calendar dates.

Ticket:

- Actual event dates.

Notes:

- Current working date.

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

### Settings

Provide a clear explanation
of the selected working-day boundary.

Reserved modes:

- Fixed time.
- Manual completion.
- Session-based.
- Combined.

The final default mode
and boundary are not yet approved.

### Visual distinction

When calendar and working dates differ,
the interface must remain understandable
without introducing unnecessary clutter.

The exact visual treatment
requires separate approval.

Real deadlines remain unchanged.

---

## 21. Compass design direction

Status: Architecture approved.
Detailed visual concept pending.

Compass is a shared application
for adaptive personal planning.

It should feel like
a personal editorial planning space,
not a corporate project management tool.

### Reserved sections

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

Sections become available
progressively.

### Overview

The overview prioritizes:

- Current working day.
- Relevant obligations.
- Available capacity.
- Next achievable actions.
- Meaningful deadlines.
- Important changes.

Detailed information
is available on demand.

The overview must not become
an overwhelming list
of every unfinished task.

### Planning

Visually distinguish:

- Fixed events.
- Actual deadlines.
- Flexible plans.
- Optional actions.
- Blocked actions.
- Waiting actions.
- User-confirmed decisions.
- Algorithmic recommendations.

The user must be able
to identify what can be changed
and what represents
a real external obligation.

### Progress

Distinguish:

- Initial planned volume.
- Current planned volume.
- Completed volume.
- Remaining volume.
- Changes to scope.

Reducing a planned volume
does not visually imply
that additional work was completed.

### Capacity

Show meaningful workload information
without requiring constant manual input.

When a plan exceeds available capacity,
the interface explains the problem
and offers practical adjustments.

### Attention

Prioritize the active workspace.

Critical obligations
from another workspace
may appear when necessary.

Their source must be clear.

### Return after absence

Avoid presenting
an indiscriminate accumulation
of overdue routine actions.

Show:

- Current relevant obligations.
- Changed circumstances.
- Nearest real deadlines.
- Opportunities to recalculate the plan.

### Interaction modes

Reserved:

- Minimal.
- Normal.
- Detailed.

No mandatory daily check-in.

### Explainability

Recommendations may provide:

- Why today?
- Why this priority?
- Why this duration?
- Which rule was applied?

Explanations are available
without overwhelming
the primary interface.

### Paper bridge

Support preparation
of information for:

- Kinbor.
- Pocket notebook.
- Filofax when relevant.

Do not require duplicate
digital and handwritten entries.

The exact Compass layout,
identity and typography
will be approved separately.

---

## 22. Timer design

Status: Two shortlisted directions.
Final selection pending.

Timers are optional.

Completing an action
does not require starting a timer.

### Variant 02 — Handwritten

- Small handwritten duration.
- Minimal play or pause control.
- Minimal completion control.
- Integrated into the paper composition.
- No prominent corporate-style buttons.

Example:

    42 мин.

### Variant 03 — Thin progress line

- Thin progress line.
- Actual duration.
- Estimated duration when available.
- Minimal controls.
- Unobtrusive completion action.

Example:

    42 / 90 мин

### Shared requirements

- Start.
- Pause.
- Resume.
- Finish.
- Correct.
- Cancel.

The timer must remain consistent
across applications and widgets.

An active timer remains understandable
after reopening the application.

A forgotten timer
must not be presented
as confirmed productive work.

### Correction interface

When necessary, offer:

- Confirm measured duration.
- Correct duration.
- Exclude from statistics.

### Feedback interface

Optional feedback supports:

- Multiple reasons.
- Custom reasons.
- Free comment.
- Skip.

Feedback must not interrupt
every ordinary completed action.

Learning questions can be reduced
or disabled.

---

## 23. Quick Capture

Quick Capture is a reusable
contextual interface component.

It is not a mandatory
standalone application.

### Principles

- One primary input.
- Context-sensitive processing.
- Automatic use of known data.
- Minimal clarification.
- Visible recognition result.
- Editable ambiguous values.
- Clear confirmation.

### Contexts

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

### Interaction

The user should be able
to paste unstructured or structured text
without manually opening
multiple independent forms.

Recognized values are displayed
for review.

Missing or ambiguous information
is highlighted only where necessary.

The interface does not claim
successful recognition
when a value remains uncertain.

---

## 24. Store application design

### Shared principles

SÓLE and EXTRA are independent
applications using common mechanisms.

Each store has:

- Individual identity.
- Editorial overview.
- Own logical catalog.
- Own Hosting section.
- Orders.
- BBCode.
- Deliveries.

The main page is not merely
a collection of technical forms.

### SÓLE

Approved identity color:

    #5B1F1D

Visual direction:

- Shoe atelier.
- Product-oriented composition.
- Collection imagery.
- Clear hierarchy.
- Individual store identity.

### EXTRA

Approved identity color:

    #634C58

Visual direction:

- Accessories studio.
- Product-oriented composition.
- Category and collection imagery.
- Individual store identity.

The final layouts
of both applications
require separate approval.

### Product catalog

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
are visually distinguishable
from purchasable products.

### Product progress

Distinguish:

- Idea.
- Development.
- Approved.
- Prepared.
- Formatted.
- Published.
- Archived.

Image generation or upload
does not automatically imply
product approval or publication.

### Order import

The store overview provides
contextual Quick Capture.

The primary workflow:

1. Paste transfer.
2. Review recognition.
3. Resolve necessary ambiguities.
4. Prepare delivery.
5. Copy BBCode.
6. Confirm actual delivery.

Known values are filled automatically.

### Payment validation

Show:

- Received amount.
- Expected amount.
- Difference when applicable.
- Recognized products.
- Unresolved positions.

A mismatch must remain visible.

### Order status

Distinguish:

- Imported.
- Recognized.
- Verified.
- Prepared.
- Partially delivered.
- Delivered.
- Cancelled.
- Refunded.

Copying a delivery code
does not mark an order
as delivered automatically.

### Delivery generator

Provide:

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

---

## 25. Hosting design

Hosting is a shared application.

Store Hosting sections
reuse the same visual
and functional components
where appropriate.

### Main functions

- Storage selection.
- Collection navigation.
- Folder navigation.
- Image gallery.
- Search.
- Filtering.
- Upload.
- Copy link.
- File details.

### Gallery

Images preserve their proportions.

Transparent product images
must remain clearly visible.

The gallery should support
appropriate alignment
for products with different dimensions.

Models and decorative materials
remain distinguishable.

The exact gallery layout
is approved during implementation.

### Upload interface

Support:

- Single upload.
- Multiple files.
- Drag and drop.
- File selection.
- Upload queue.
- Per-file status.
- Overall progress.
- Retry.
- Cancellation where possible.

### Optimization preview

Display:

- Original image.
- Optimized image.
- Original dimensions.
- Result dimensions.
- Original file size.
- Result file size.
- Size reduction.
- Selected format.
- Quality settings.

Provide detail inspection
where appropriate.

Preserve:

- Transparency.
- Proportions.
- Fine details.
- Text.
- Texture.
- Edges.
- Color appearance.

The user can reject
an unacceptable optimization result.

### File states

Distinguish:

- Local draft.
- Optimized.
- Pending upload.
- Uploading.
- Uploaded.
- Published URL verified.
- Error.

A local preview
must not appear
as a confirmed public link.

### Storage selection

Storage controls
use understandable logical names.

Repository-specific details
are available on demand.

Ordinary product workflows
must not require direct interaction
with GitHub repository structure.

---

## 26. Life Lab

Status: Reserved application.
First functional module approved.

Life Lab combines
small personal household tools.

The visual direction
should remain personal,
light and practical.

### First module — Home Reset

Provides:

- Small achievable actions.
- A clear starting point.
- Flexible sequence.
- Optional timer.
- Partial completion.
- Connection to Compass.

The interface should not
require a detailed household report
before suggesting an action.

### Reserved modules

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

Future modules are added
without replacing the application.

The final Life Lab identity,
palette and layout
require separate approval.

---

## 27. Utility Lab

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

Small instruments should not
require complex navigation.

Shared components are reused.

The final identity,
palette and composition
require separate approval.

---

## 28. Settings application

Settings is a shared application
with a consistent editorial interface.

### Reserved sections

- Appearance.
- Typography.
- Desktop.
- Widgets.
- Time.
- Workspaces.
- Applications.
- Notifications.
- Compass preferences.
- Storage.
- Synchronization.
- Security.
- Backup and Recovery.
- Diagnostics.
- About.

Only implemented settings
are presented as active controls.

### Appearance

Support:

- Theme preview.
- Color controls.
- Named palettes.
- Background patterns.
- Restore defaults.
- Save.
- Cancel.

### Typography

Support:

- Role selection.
- Font selection.
- Size selection.
- Live preview.
- Save.
- Restore defaults.

### Widgets

Support appropriate settings
for:

- Calendar.
- Ticket.
- Notes.
- Polaroid.
- Future registered widgets.

### Time

Support:

- Timezone settings.
- Time format.
- Working-day boundary.
- Date display mode.
- Future working-day modes.

### Workspace management

Reserved controls:

- Rename.
- Change appearance.
- Configure applications.
- Hide.
- Pause.
- Archive.
- Restore.

Destructive actions
remain separate from ordinary
workspace configuration.

---

## 29. Storage and synchronization UI

Storage is managed
through Settings.

### Storage overview

Display:

- Connected storage providers.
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
are available when needed.

### Synchronization states

Distinguish:

- Saved locally.
- Pending.
- Synchronizing.
- Synchronized.
- Error.
- Conflict.

Local saving and cloud saving
must not be represented
as the same state.

### Connection indicator

Provide a compact,
non-disruptive indication of:

- Online state.
- Offline state.
- Pending operations.
- Synchronization problems.

The exact placement
requires visual approval.

The system bar must not
become overloaded.

### Conflict interface

Show relevant differences
between conflicting versions.

Provide safe options
appropriate to the record:

- Keep local version.
- Keep remote version.
- Merge compatible changes.
- Preserve both.
- Review later.

No destructive option
is silently preselected.

### Capacity warnings

Initial thresholds:

- 70%.
- 85%.
- 95%.

Display the relevant
capacity measurement and limit.

Do not imply that all providers
share the same storage limits.

---

## 30. Backup and Recovery UI

Backup and Recovery is a section
inside Settings.

### Overview

Display:

- Last backup date.
- Backup type.
- Backup completeness.
- Integrity verification.
- Restore test status.
- Unsynchronized data status.

### Actions

- Create backup.
- Restore from archive.
- Export data.
- Export media.
- Transfer DUAL.
- View backup history.
- Configure reminders.

### Backup selection

Support appropriate choices:

- Quick data backup.
- Full system backup.
- Media backup.
- Selected workspace.
- Selected application.

Advanced options
remain secondary.

### Restore preview

Before importing:

- Identify archive version.
- Show included data.
- Show missing components.
- Show compatibility.
- Show possible conflicts.
- Explain the selected restore mode.

Restore must not begin
with an irreversible replacement
without confirmation.

### Visual direction

Editorial utility interface.

Clear typography.

Minimal decorative elements.

Actual verification results
must remain distinguishable
from planned or unavailable checks.

The previously demonstrated
Backup and Recovery mockup
is a conceptual reference,
not final production design.

---

## 31. Lock screen

Status: Functional requirements approved.
Detailed visual concept pending.

The lock screen should develop
the existing loading screen identity.

It must not resemble
an unrelated generic login form.

### Reserved visual elements

- DUAL. identity.
- Editorial composition.
- Light or neutral surface.
- Restrained animation.
- Password entry.
- Clear unlock action.
- Optional date and clock.

The exact composition
requires separate approval.

### Privacy

Before unlocking,
do not display:

- Personal notes.
- Calendar contents.
- Orders.
- Personal photographs.
- Polaroids.
- Private application contents.
- Other sensitive records.

The lock screen must not
reveal private workspace content
through decorative previews.

### States

Provide clear handling of:

- Locked.
- Unlocking.
- Incorrect password.
- Offline unlock.
- Unprepared device.
- Recovery required.

Do not describe the client-side lock
as server authentication.

---

## 32. Loading and recovery screens

Preserve the existing
approved loading screen identity.

### Loading

Show meaningful startup states.

Avoid unnecessary technical detail
during successful initialization.

### Failure

When startup fails,
provide access to:

- Retry.
- Diagnostic information.
- Copy report.
- Independent diagnostics.
- Recovery instructions.

Failure messages must be readable
and must not expose credentials
or private record contents.

### Updates

If an update requires attention,
explain the actual state:

- Preparing update.
- Update available.
- Updating.
- Restart required.
- Update failed.

Do not report successful completion
before the new version
is ready for use.

---

## 33. Diagnostics interface

Diagnostics is accessible
from Settings.

An independent diagnostic page
must remain available
when the main application fails.

### Main controls

- Quick check.
- Full check.
- Individual test suites.
- Error history.
- Copy report.
- Version information.
- Storage status.
- Synchronization status.
- Recovery checks.

### Results

Clearly distinguish:

- Passed.
- Failed.
- Warning.
- Not run.
- Unavailable.

Previously passed tests
must not be represented
as verification of newer code.

Test data is isolated
from ordinary user records.

Diagnostic reports exclude secrets.

---

## 34. Progressive interface development

Every application has
a coherent visual structure
before advanced modules are added.

Future modules may be:

- Documented.
- Reserved in navigation.
- Hidden.
- Disabled with an explanation.
- Available in development mode.

### Ordinary user mode

Unfinished sections
should not clutter
the primary experience.

A basic application
should feel complete
within its available scope.

### Development mode

Reserved sections
may display their actual status.

Do not use fake data
as if it were real user information.

Do not simulate successful:

- Saving.
- Synchronization.
- Backup.
- Delivery.
- Publication.
- Recovery.

### Extension behavior

Adding a new section
should not require redesigning
the entire application.

Use common components
and stable navigation patterns.

Individual application identity
remains intact.

---

## 35. Interaction design

DUAL minimizes repetitive
manual interactions.

### Target interaction budget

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

### Progressive disclosure

Show the essential information first.

Detailed options remain available
without dominating the overview.

### Drafts

Preserve meaningful unfinished work.

Closing an application
must not unexpectedly erase
an important draft.

### Empty states

Empty states should be:

- Clear.
- Compact.
- Contextual.
- Visually consistent.

Do not fill empty areas
with unnecessary promotional text.

### Error states

Explain:

- What failed.
- Whether data was saved.
- What can be done next.

Avoid vague success or failure states.

---

## 36. Accessibility and interaction safety

- Keyboard-accessible controls.
- Visible focus states.
- Accessible labels.
- Sufficient text contrast.
- Touch-compatible controls.
- Reduced motion support.
- Appropriate focus management.
- Confirmation for destructive actions.
- No destructive actions
  triggered by ordinary navigation.
- No inaccessible content
  caused by decorative rotations.
- No essential information
  communicated by color alone.
- Clear disabled states.
- Clear loading states.
- Clear error states.

Animations should support
understanding and atmosphere.

They must not delay
ordinary interaction unnecessarily.

---

## 37. Persistence

Appearance and desktop settings
are workspace-specific.

Persist:

- Active theme.
- Custom themes.
- Typography.
- Desktop configuration.
- Dock configuration.
- Polaroid image.
- Polaroid caption.
- Caption mode.
- Widget preferences.
- Relevant application settings.

Use the existing common Storage layer.

Do not introduce independent
storage mechanisms
inside individual UI components.

Synchronization occurs
through confirmed storage operations.

Interactive previews
do not generate continuous cloud writes.

Changing visual presentation
must not destroy underlying data.

Private information
must not be published
through public repositories.

---

## 38. Responsive implementation rules

Initial breakpoints:

- Mobile: up to 600 px.
- Tablet: 601–1024 px.
- Desktop: from 1025 px.

CSS and Window Manager
must use compatible breakpoints.

Final behavior is verified
on real devices.

Account for:

- Small desktop windows.
- Tablet scrolling.
- Mobile Safari.
- Standalone mode.
- Safe areas.
- Dynamic viewport height.
- Touch interaction.
- Orientation changes.

Do not introduce separate
incompatible visual systems
for different devices.

---

## 39. Design Definition of Done

An interface is ready when it:

- Matches its approved visual concept.
- Uses the common design system.
- Preserves application identity.
- Works at supported viewport sizes.
- Provides readable typography.
- Has clear interaction states.
- Handles empty states.
- Handles errors.
- Protects destructive actions.
- Does not misrepresent system state.
- Preserves user data.
- Does not introduce unnecessary clutter.
- Passes relevant visual
  and functional checks.

Functional completion alone
does not imply design completion.

---

## 40. Implementation status

Updated: 2026-12-02

### Approved visual foundations

- Profile themes.
- Typography roles.
- Editorial system bar.
- Workspace selector.
- Quiet luxury heading.
- Application icons.
- Application groups.
- Light Dock.
- Calendar.
- Date ticket.
- Paper stack.
- Polaroid.
- Application windows.
- Hybrid navigation.
- Desktop layout.
- Tablet layout.
- Mobile layout.

### Previously implemented interfaces

- System bar.
- Workspace selector.
- Desktop.
- Dock.
- Command center.
- Notification center.
- Application library.
- Mobile menu.
- Window interface.
- Calendar widget.
- Ticket widget.
- Notes widget.
- Polaroid widget.
- Dynamic favicon.
- Loading and startup error screens.

These interfaces require
appropriate regression checks
after subsequent changes.

### Current visual corrections

- Mobile notification indicator.
- Equal independent desktop columns.
- Independent tablet columns.
- Hero composition.
- Application group placement.
- Mobile date and control spacing.
- Notification filters.
- Notification counters.
- Notification batch actions.

### Reserved visual concepts

- Compass.
- Calendar application.
- Settings application.
- SÓLE application.
- EXTRA application.
- General Hosting.
- Life Lab.
- Utility Lab.
- Quick Capture.
- Backup and Recovery.
- Lock screen.
- Synchronization indicators.
- Conflict resolution.
- Working date distinction.
- Advanced diagnostics.

### Pending design decisions

- Final Hero spacing.
- Working date indicator.
- Default working-day mode.
- Default working-day boundary.
- Timer variant 02 or 03.
- Final Compass identity.
- Final Life Lab identity.
- Final Utility Lab identity.
- Final application overview layouts.
- Lock screen composition.
- Synchronization indicator placement.
- Final daily focus selection size.

Reserved visual concepts
must not be treated
as approved final designs.

Interactive prototypes
are design references only.

They are not production code.

---

## 41. Permanent design rules

- Preserve the editorial identity.
- Keep the interface personal.
- Do not sacrifice design for speed.
- Do not add visual noise.
- Do not duplicate information unnecessarily.
- Do not create unnecessary forms.
- Do not display the entire backlog
  when only current actions are relevant.
- Do not confuse calendar dates
  with working dates.
- Do not confuse priority with paper color.
- Do not confuse local saving
  with cloud synchronization.
- Do not confuse copied BBCode
  with confirmed delivery.
- Do not expose private information
  before unlocking.
- Do not present reserved functions
  as working functions.
- Preserve existing approved designs
  unless a change is explicitly required.
- Extend the interface progressively.
- Preserve user control.
- Preserve user data.

Two worlds. One space.

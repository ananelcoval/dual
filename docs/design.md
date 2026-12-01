
# DUAL. — Design Specification

Version: 1.0
Status: Approved
Date: 2026-12-01

## 1. Design principles

DUAL is a modular personal workspace with two independent profiles:

- ananel.
- milena.

The interface combines desktop operating system mechanics
with light editorial aesthetics.

Principles:

- Light backgrounds and readable typography.
- Independent profile personalization.
- Consistent system components.
- Individual application identities.
- Minimal visual noise.
- Functional rather than decorative widgets.
- Responsive layouts for desktop, tablet and mobile.
- Protection against accidental destructive actions.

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

Each profile supports:

- Custom color settings.
- HEX input.
- Hue, saturation and lightness controls.
- Named custom themes.
- Theme selection, duplication and deletion.
- Default theme restoration.
- Dots, grid and plain background patterns.
- Independent typography settings.
- Independent desktop configuration.
- Independent polaroid image and caption.

Default themes are protected from deletion.

Theme colors must be consumed through CSS variables.
Do not hardcode profile colors in system components.

## 3. Typography

Typography is managed through the existing typography module.

Supported roles:

- Display.
- Heading.
- Body.
- Handwritten.
- Monospace.

Users can change font family and font size independently
for each role and profile.

Font weight, spacing and line height remain controlled
by the design system.

## 4. System bar

Approved style: Editorial Control Center.

The system bar is a floating rounded panel.

Background:

- Active profile accent color.

Left:

- DUAL. wordmark.
- Regular font weight.
- Contrasting text.
- Distinct final dot.

Center:

- Current date.
- Large day number inside a light rounded tile.
- Month in uppercase.
- Weekday in lowercase.
- Month and weekday arranged vertically.
- No clock.

Right:

- Notification bell.
- Thin vertical divider.
- Workspace selector.

Workspace selector:

- Small uppercase WORKSPACE label.
- Large lowercase profile name.
- Serif typography.
- Contrasting final dot.
- Dropdown chevron.
- No avatar or initials.

Search and settings are not placed in the system bar.

## 5. Workspace selector

Approved style: Editorial list.

Dropdown contents:

- Heading: Выберите пространство.
- ananel.
- milena.
- Checkmark for the active profile.
- Accent color for the active profile.
- Thin divider between entries.

No profile descriptions.

The dropdown uses a light surface, rounded corners
and a subtle shadow.

Switching profiles updates the entire workspace.

## 6. Main heading

Approved style: Quiet luxury.

Text:

Всё под
контролем.

Secondary handwritten text:

почти.

Rules:

- Lightweight display typography.
- Main text uses the profile primary color.
- Final dot uses the profile accent color.
- Thin horizontal line before the handwritten text.
- No additional heading above the main text.
- No workspace name or promotional tagline above it.

## 7. Application icons

Approved style: Classic apps.

Each application has:

- Rounded square icon.
- Individual background color.
- Contrasting symbol.
- Name below the icon.
- Consistent dimensions.
- Hover and focus states.

Application colors are defined by application metadata.

Initial application identity colors:

| Application | Color |
|---|---|
| Hosting | Profile primary |
| SÓLE | #5B1F1D |
| EXTRA | #634C58 |
| BBCode | Profile tertiary |
| Deliveries | Profile secondary |
| Contacts | Profile accent |

Application symbols may be refined during implementation.

## 8. Desktop application groups

Approved style: Grouped workspace.

Applications are organized into semantic groups.

Group appearance:

- Light surface.
- Rounded corners.
- Subtle border.
- Small category heading.
- Grid of application icons.

Desktop applications are configurable independently
for each profile.

### Normal mode

- Applications can be opened.
- Removal controls are hidden.
- System settings are not displayed as desktop applications.

### Edit mode

An explicit edit action enables:

- Removal crosses.
- Adding applications.
- Reordering applications.
- Organizing application groups.

Changes are staged until confirmed.

Actions:

- Done: apply changes.
- Cancel: discard changes.

Removing an icon only unpins the application.

It must never delete the application or its data.

Applications can be pinned again from the application library.

## 9. Dock

Approved style: Light editorial.

The Dock is a floating light panel with:

- Rounded corners.
- Subtle border.
- Soft shadow.

Left section:

- Pinned application icons.
- Running application indicators.
- Access to minimized windows.

Right section:

- All applications.
- Quick search.
- Settings.

A thin divider separates the two sections.

The system section is permanent.

Pinned applications are configurable per profile.

### Application library

The library provides access to all applications
available for the active profile.

It supports:

- Opening applications.
- Browsing categories.
- Searching applications.
- Pinning and unpinning desktop icons.

### Quick search

Quick search is a system-wide command center.

Supported results:

- Applications.
- Registered commands.
- Available application actions.
- Other searchable content when supported.

Keyboard shortcuts:

- Command + K on macOS.
- Control + K on Windows.
- Escape to close.

## 10. Calendar widget

Approved style: Classic editorial.

Appearance:

- Light rounded card.
- Serif month heading.
- Small year label.
- Previous and next month controls.
- Seven-column calendar grid.
- Highlighted current date.
- Colored event indicators.

The week starts on Monday.

### Interactions

Hovering over a date with events:

- Show a tooltip containing event details.

Clicking a date:

- Open the calendar application.
- Navigate to the selected month.
- Highlight the selected date.

Clicking month navigation arrows:

- Change the month inside the widget only.
- Do not open the calendar application.

Clicking the month heading:

- Return to the current month.

An explicit calendar link opens the calendar application.

On touch devices, event previews use long press
or an equivalent touch interaction.

Calendar data is shared with the upcoming event widget.

## 11. Notes widget

Approved style: Paper stack.

The widget represents a physical stack of paper.

### Appearance

- Same nominal width as the calendar on desktop.
- One physical sheet per active note.
- Alternating muted paper colors.
- Warm off-white and dusty pink by default.
- Subtle shadows.
- Slightly different rotation angles.
- Every sheet is tilted.
- A single remaining sheet is also tilted.

The visual spread must remain bounded when
the number of notes becomes large.

### Note data

Each note supports:

- Stable identifier.
- Text.
- Optional deadline.
- Priority.
- Completion status.
- Creation and modification dates.

### Automatic ordering

Active notes are ordered by:

1. Overdue deadlines.
2. Deadlines today.
3. Deadlines tomorrow.
4. Future deadlines in ascending order.
5. Notes without deadlines.

For equal deadlines, higher priority comes first.

Stable creation order resolves remaining ties.

The most urgent note appears first when the workspace opens.

### Priority indicator

Priority is represented visually, without a text label
on the note itself.

- Low: one filled bar.
- Normal: two filled bars.
- High: three filled bars.

Bars have increasing heights.

Color reinforces the priority level.

Accessible labels and tooltips explain the indicator.

### Stack navigation

Next:

- Move the top sheet to the bottom of the stack.
- Reveal the next sheet.

Previous:

- Move the bottom sheet to the top.

The stack rotates cyclically.

Manual navigation must not immediately reset
to the most urgent note.

The counter displays the current note position
relative to the total number of active notes.

Example: 1 / 4.

### Direct controls

The top sheet contains:

- Edit button.
- Delete button.
- Previous button.
- Position counter.
- Next button.
- Add button.

Deletion requires explicit confirmation.

A note can be deleted without opening the notes application.

After deletion:

- Remove the corresponding sheet.
- Update the counter.
- Reveal the next available note.

### Notes application

Clicking the note body opens the notes application
with the corresponding note selected.

The application provides:

- Active notes.
- Editing.
- Creation.
- Completion.
- Deletion.
- Archive.
- Restoration of completed notes.
- Sorting by urgency.

Completed notes are excluded from the active stack.

## 12. Upcoming event widget

Approved style: Date ticket.

Appearance:

- Ticket-shaped card.
- Colored date stub.
- Dashed perforation line.
- Small cutouts at the perforation edges.
- Large day number.
- Month label.
- Event name.
- Countdown.
- Previous and next controls.
- Position counter.

The date stub uses the profile secondary color.

Behavior:

- Show the nearest upcoming event first.
- Allow browsing upcoming events.
- Calculate countdown automatically.
- Read events directly from calendar data.
- Do not duplicate calendar records.
- Open the corresponding calendar event when clicked.

Navigation controls must not trigger event opening.

## 13. Polaroid widget

Approved style: Personal corner.

Appearance:

- White photographic frame.
- Square image area.
- Larger bottom margin.
- Handwritten caption.
- Permanent slight rotation.
- Subtle shadow.

Desktop placement:

- Below the upcoming event ticket.
- Enlarged relative to the initial concept.
- Aligned with the lower edge of the desktop composition.

### Personalization

The polaroid settings contain:

- Image upload.
- Image preview.
- Custom caption field.
- Restore default caption action.
- Image replacement.
- Image removal with confirmation.

The default caption is the current month in English,
lowercase, followed by a period.

Examples:

- december.
- january.
- february.

A custom caption is never overwritten automatically.

An intentionally empty caption is supported.

Default and custom caption modes must be distinguishable.

Image and caption settings are independent for each profile.

The existing media module handles local image storage
and image optimization.

Cloud synchronization is handled by the GitHub storage layer.

If no image exists, hide the polaroid.

## 14. Application windows

Approved style: Application identity.

Each application window has:

- Header in the application identity color.
- Application icon.
- Application title.
- Minimize control.
- Maximize or restore control.
- Close control.
- Light content area.
- Rounded corners.
- Subtle border and shadow.

Desktop behavior:

- Drag by the window header.
- Resize by edges and corners.
- Minimize to the Dock.
- Maximize and restore.
- Close.
- Focus on interaction.
- Support multiple open applications.
- Maintain window stacking order.
- Preserve profile-specific window state
  during the current session.

Windows must remain accessible within the viewport.

Window behavior is controlled by the existing
window manager.

## 15. Internal application navigation

Approved style: Hybrid navigation.

Complex applications use:

- Main sections in a left sidebar.
- Additional tabs inside the content area.
- Application identity color for active navigation.
- Consistent buttons and form components.

Simple applications do not require unnecessary navigation.

Sidebar behavior adapts to available window width.

On mobile, navigation becomes collapsible.

## 16. Desktop composition

Approved layout: Three columns.

### Left column

- Main heading.
- Handwritten secondary text.
- Application groups.

### Center column

- Upcoming event ticket.
- Large polaroid below the ticket.

### Right column

- Calendar.
- Paper stack below the calendar.

Calendar and notes have equal nominal widths.

The three columns share a common lower alignment.

Rotated paper and photo edges may extend slightly
beyond their nominal boundaries.

### Bottom

- Floating centered Dock.

### Viewport behavior

The standard desktop layout fits within one viewport
without page scrolling.

Internal application content may scroll.

Compact spacing may be used for shorter desktop screens.

Content must not become inaccessible or overlap
when the available viewport is unusually small.

## 17. Tablet layout

The tablet layout uses two columns.

Left column:

1. Main heading.
2. Application groups.
3. Upcoming event ticket.
4. Polaroid.

Right column:

1. Calendar.
2. Paper stack.

Vertical scrolling is allowed.

The tablet layout does not need to fit within one screen.

The system bar retains the workspace selector.

The Dock remains available at the bottom.

Application windows adapt to the available screen size.

## 18. Mobile layout

The mobile layout uses a single main column
with vertical scrolling.

Content order:

1. Compact system bar.
2. Main heading and small polaroid side by side.
3. Application groups.
4. Upcoming event ticket.
5. Calendar.
6. Paper stack.

### Mobile system bar

- DUAL. wordmark.
- Compact date.
- Hamburger menu.

The desktop workspace selector is replaced
by the hamburger menu.

### Mobile menu

The menu contains:

- Workspace selection.
- Pinned Dock applications.
- All applications.
- Quick search.
- Settings.
- Notifications.

There is no separate bottom Dock on mobile.

### Mobile applications

Applications open in fullscreen mode.

Disable:

- Window dragging.
- Window resizing.
- Window minimization.
- Floating window positioning.

Closing an application returns to the workspace.

Internal application content may scroll.

## 19. Accessibility and interaction safety

- Keyboard-accessible interactive controls.
- Visible focus states.
- Accessible labels for icon-only buttons.
- Sufficient text contrast.
- Touch-compatible controls.
- Reduced motion support.
- Confirmation for destructive actions.
- No destructive actions triggered by ordinary navigation.
- No inaccessible content caused by decorative rotations.

## 20. Persistence

Appearance and desktop settings are profile-specific.

Persist:

- Active theme.
- Custom themes.
- Typography.
- Desktop application configuration.
- Dock configuration.
- Polaroid image and caption.
- Widget preferences.

Use existing storage modules.

GitHub synchronization occurs through explicit
storage operations rather than continuous writes
during interactive previews.

Private information must not be stored
in a public GitHub repository.

## 21. Implementation status

All thirteen design elements are approved.

Interactive design prototypes are references only.

They are not production application code.

The production interface must use the existing
core modules, theme variables and component styles.

Implementation and integration tests are still required.

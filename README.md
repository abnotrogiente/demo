## Installation
```npm install```

## Run locally
```npm run dev```

## Table-tennis authoring
Use Extensions to create an extension by selecting a non-extension actor and a
shape (hover to preview), then configure its characteristics and confirm with
OK or discard with Cancel. Use Edit extension to change its characteristics or
transform, choose pose presets, show or hide it, or remove it. OK keeps the
changes; Cancel, closing the panel, or switching tools reverts them. OK and
Cancel both close the panel. The plane extrusion Label pose uses the Half X
plane, raised by three quarters of its original height and reduced to a quarter
of its height, with Camera Facing enabled. Other pose presets disable Camera
Facing.
Use Hide Supports to hide extension geometry while retaining visualizations;
Show Supports restores it. Separate effect-support meshes are hidden too,
including those on actors and Proxy extensions; the actors and Proxy models
remain visible. This also applies to subsequently created extensions and does
not change each extension's show/hide setting.
The Selection
button switches between clicking a visible actor and choosing from a list; the
extension list also includes hidden extensions. Referent scoring automatically
creates its own extensions and removes them when scoring is disabled, without
removing manually created extensions. Visualization selection includes
non-extensions and displayed extensions. Visualizations are configured on
the existing relationships between actors. To add one, select both actors and a
relationship, then choose a pattern and one of its visualizations. Available
choices depend on the relationship: contact offers Color and Color Temp (Glyph),
Heatmap (Decal), and Ripples and Explosion (Physics); projection offers
Instantaneous projection (Glyph) and Trace projection (Decal); metadata offers
Text and Arrow (Glyph). After choosing a metadata glyph, select the information
to display. Metadata arrows support position and speed: their direction is
projected onto the surface, and their magnitude is shown numerically (the arrow
length is capped). A dot indicates a zero or perpendicular direction.
Use Visualizations to edit or remove a relationship's settings. Removing one
restores all its relationship parameters to their defaults.
Editing lists each active visualization separately; choosing a different
visualization replaces the one being edited. Use Back to change its pattern.
Choices without additional settings remain on the pattern page and turn green.
Use Parameters on the toolbar to access video, pose, tracking, calibration,
sport, referent-scoring, and visualization settings.

Drag the video to move it, drag a corner to resize it proportionally, or click
it to toggle fullscreen. In Parameters, use Show Video to hide or restore it,
Video Interactive to enable or disable mouse interaction with it, and Video
Opacity (0 to 1) to see the scene through it. Camera FOV adjusts the Three.js
camera's vertical field of view in degrees (greater than 0 and less than 180).
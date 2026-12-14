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
Cancel both close the panel.
The Screen Space characteristic displays an extension in an orthographic overlay
independent of the main camera. Disable it to restore the extension's original
parent and transform.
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
Multiple relationships on the same surface can display their effects together.
Their traces and contact histories are independent, and multiple metadata
entries are arranged in a labelled grid. Effect textures use half-float
precision and are capped at 1024 pixels on their longest side to limit GPU
memory use; additional active relationships require additional GPU resources.
Use Visualizations to edit or remove a relationship's settings. Removing one
restores all its relationship parameters to their defaults.
Editing lists each active visualization separately; choosing a different
visualization replaces the one being edited. Use Back to change its pattern.
Choices without additional settings remain on the pattern page and turn green.
Use Parameters on the toolbar to access video, pose, tracking, calibration,
sport, referent-scoring, and visualization settings.

Drag the video to move it, drag a corner to resize it proportionally, or click
it to toggle fullscreen. Use Show Video in Parameters to hide or restore it.
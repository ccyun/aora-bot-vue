English | [简体中文](./README.zh-CN.md)

# aora-bot-vue

Vue 3 bindings for [`@aora-bot/element`](https://www.npmjs.com/package/@aora-bot/element), the procedural Aora Bot character as a Web Component.

The component renders with a render function and registers `<aora-bot>` in `setup`, so consumers do not need to configure `isCustomElement` or touch their Vite/Vue build config. On top of the element's attributes, it adds the package's default look, pointer-following gaze and head motion, localized accessible labels, hover/press interactions, and typed access to the underlying element and controller.

## Requirements

- Vue `^3.5.0`
- A modern browser with Custom Elements, Pointer Events and `requestAnimationFrame`
- SSR-safe: importing and rendering the component on the server does not touch the DOM; browser behaviours start on mount

## Installation

```bash
npm install aora-bot-vue
```

`@aora-bot/element`, `@aora-bot/engine` and `vue` are installed or provided by your project as usual.

## Quick start

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <AoraBot shape="mochi" color="blue" :size="96" label="Mochi" />
</template>
```

## Usage

### Character presets

Pass a `character` from `@aora-bot/engine` to use a named preset. It supplies `shape`, `color`, `face` and `nose` when they are not passed explicitly; explicit props still win.

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <AoraBot character="mochi" :size="120" locale="zh-CN" />
    <AoraBot character="luna" face="glossy" :size="120" />
</template>
```

### Styles, states and faces

Use `style-id` (or `styleId`) to choose the style series and `variant` for the variant within it. `style-options` accepts an object or a JSON string.

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <AoraBot style-id="vector" variant="paper" :style-options="{ paperOffset: 14, paperTilt: 8 }" :size="96" />
    <AoraBot style-id="pixel" variant="crisp" state="thinking" :size="96" />
    <AoraBot style-id="kaomoji" variant="bubble" state="happy" :size="96" />
    <AoraBot style-id="ascii" variant="crt" state="working" :size="96" />
</template>
```

### Pointer following and interaction

By default the eyes follow the pointer, the head turns slightly, hovering enlarges the eyes, and clicking or pressing Enter/Space plays a short `spin` + `burst` flourish and emits `press`. Each behaviour can be disabled independently.

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <!-- Eyes only: no head turn -->
    <AoraBot :size="96" :turn-with-pointer="false" />

    <!-- Head only: eyes keep their own gaze -->
    <AoraBot :size="96" :follow="false" />

    <!-- No pointer motion at all -->
    <AoraBot :size="96" :follow="false" :turn-with-pointer="false" />

    <!-- Read-only / display mode, no button semantics or pointer emphasis -->
    <AoraBot :size="96" :react-on-press="false" :emphasize-on-hover="false" label="Status icon" />
</template>
```

`state` is always controlled by the prop. Pressing the character does not replace `state`; it plays the element's one-shot `spin()` / `burst()` effects while the bound state remains the source of truth.

### Events

```vue
<script setup lang="ts">
import { AoraBot, type AoraBotExpose } from 'aora-bot-vue'
import { ref } from 'vue'

const bot = ref<AoraBotExpose | null>(null)
const presses = ref(0)

function onPress(): void {
    presses.value += 1
}

function onReady(): void {
    bot.value?.controller()?.update({ state: 'happy' })
}
</script>

<template>
    <AoraBot ref="bot" character="mochi" @press="onPress" @ready="onReady" />
</template>
```

- `press`: emitted when the character is clicked, or activated with Enter/Space when `reactOnPress` is enabled.
- `ready`: emitted when the element is upgraded and its `CharacterController` is available. The payload is never `null`.

### Accessing the element and controller

Use the component ref to call methods on the `<aora-bot>` element or reach the engine controller.

```vue
<script setup lang="ts">
import { AoraBot, type AoraBotExpose } from 'aora-bot-vue'
import { ref } from 'vue'

const bot = ref<AoraBotExpose | null>(null)

function celebrate(): void {
    const element = bot.value?.element()
    element?.spin(2)
    element?.burst(24)
}

function bounce(): void {
    bot.value?.element()?.bounce(0.8)
}
</script>

<template>
    <AoraBot ref="bot" character="mochi" :size="120" />
    <button type="button" @click="celebrate">Celebrate</button>
    <button type="button" @click="bounce">Bounce</button>
</template>
```

`AoraBotExpose` exposes:

- `element(): AoraBotElement | undefined` — the underlying `<aora-bot>` custom element after mount.
- `controller(): CharacterController | null | undefined` — the engine controller once the element is connected.

### Accessibility and locale

When `label` is provided it is written directly to `aria-label`. When `locale` is provided, the component resolves the cast member's localized name (for example `糯糯` / `Mochi`) or falls back to `Aora 机器人` / `Aora Bot`; changing `locale` updates the label immediately.

```vue
<template>
    <AoraBot character="mochi" locale="zh-CN" />
    <AoraBot character="mochi" locale="en-US" />
    <AoraBot character="mochi" label="Assistant" />
</template>
```

When `reactOnPress` is enabled (default), the component sets `role="button"` and `tabindex="0"` and handles Enter/Space. Otherwise it exposes `role="img"` and no tab stop.

### Static / reduced-motion behaviour

```vue
<template>
    <!-- Hold the current frame -->
    <AoraBot :paused="true" state="happy" :size="96" />

    <!-- Disable motion while keeping the state face -->
    <AoraBot :reduced-motion="true" state="celebrate" :size="96" />

    <!-- Let the element occasionally act while idle -->
    <AoraBot :antics="true" :size="96" />
</template>
```

## Props

| Prop               | Type                                | Default     | Description                                                                                                 |
| ------------------ | ----------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------- |
| `character`        | `CastId`                            | `undefined` | Named preset from `@aora-bot/engine`; supplies `shape`, `color`, `face` and `nose` when not explicitly set. |
| `shape`            | `ShapeId`                           | `'mochi'`   | Shape id.                                                                                                   |
| `color`            | `ColorId`                           | `'black'`   | Palette id.                                                                                                 |
| `face`             | `FaceStyle`                         | `'capsule'` | Face design.                                                                                                |
| `nose`             | `NoseId \| 'none'`                  | `undefined` | Nose id for the `line` face; `'none'` hides it.                                                             |
| `state`            | `CharacterState`                    | `'idle'`    | Animation/expression state.                                                                                 |
| `styleId`          | `StyleId`                           | `'vector'`  | Style series (`vector`, `pixel`, `kaomoji`, `ascii`). Named `styleId` to avoid clashing with Vue's `style`. |
| `variant`          | `StyleVariant`                      | `'soft'`    | Variant within the style series.                                                                            |
| `styleOptions`     | `string \| Record<string, unknown>` | `undefined` | Style parameters; objects are serialized to JSON.                                                           |
| `seed`             | `string`                            | `undefined` | Random phase seed; fixed after creation.                                                                    |
| `size`             | `string \| number`                  | `240`       | Side length; numbers are px, strings are CSS lengths.                                                       |
| `eyeColor`         | `string`                            | `undefined` | Overrides the eye colour chosen by the face.                                                                |
| `badgeColor`       | `string`                            | `undefined` | Corner badge colour, shown in the `notifying` state.                                                        |
| `eyeScale`         | `number`                            | `undefined` | Static eye-size multiplier.                                                                                 |
| `lineWeight`       | `number`                            | `undefined` | Shared line-weight multiplier (clamped by the engine).                                                      |
| `reducedMotion`    | `boolean`                           | `false`     | Reduce motion explicitly.                                                                                   |
| `paused`           | `boolean`                           | `false`     | Freeze the element frame loop.                                                                              |
| `antics`           | `boolean`                           | `false`     | Allow occasional idle hop/spin animations.                                                                  |
| `autoPause`        | `boolean`                           | `true`      | Pause while hidden or out of viewport.                                                                      |
| `follow`           | `boolean`                           | `true`      | Eyes follow the pointer.                                                                                    |
| `turnWithPointer`  | `boolean`                           | `true`      | Head turns slightly toward the pointer.                                                                     |
| `emphasizeOnHover` | `boolean`                           | `true`      | Enlarge eyes on hover.                                                                                      |
| `reactOnPress`     | `boolean`                           | `true`      | Clicking/keyboard activation plays `spin(1)` + `burst(20)`; adds button semantics.                          |
| `label`            | `string`                            | `undefined` | Accessible name override.                                                                                   |
| `locale`           | `string`                            | `undefined` | Locale used to resolve localized `aria-label`.                                                              |
| `turn`             | `number`                            | `-13`       | Resting horizontal turn in degrees.                                                                         |
| `tilt`             | `number \| null`                    | `null`      | Resting tilt in degrees; `null` derives `5` or `-5` from the sign of `turn`.                                |

## Events and expose

| Name                  | Payload                                    | Description                                                                      |
| --------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `press`               | none                                       | Character clicked, or activated with Enter/Space when `reactOnPress` is enabled. |
| `ready`               | `CharacterController`                      | Element upgraded and controller available.                                       |
| `expose.element()`    | `AoraBotElement \| undefined`              | Underlying custom element.                                                       |
| `expose.controller()` | `CharacterController \| null \| undefined` | Underlying engine controller.                                                    |

## Notes

- The component binds camelCase DOM properties (`styleId`, `paused`, `autoPause`, …) because the element defines reflecting accessors for them.
- Pointer listeners and the animation scheduling loop are shared through a module-level hub; the last unmounted instance unsubscribes and removes the window listeners.
- Offscreen instances skip pointer updates; `paused` and disabled follow switches reset pointer effects.
- `styleOptions` accepts either a JSON string or an object. `styleId` corresponds to the element attribute `style-id`.
- The package version tracks the `@aora-bot` release it targets.

## Local development

```bash
npm install
npm run typecheck
npm test
npm run build
npm pack --dry-run
```

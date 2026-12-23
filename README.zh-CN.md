[English](./README.md) | 简体中文

# aora-bot-vue

[`@aora-bot/element`](https://www.npmjs.com/package/@aora-bot/element) 的 Vue 3 绑定。`@aora-bot/element` 是以 Web Component 形式提供的程序化 Aora Bot 角色。

组件用渲染函数实现，并在 `setup` 里幂等注册 `<aora-bot>`，所以消费者不需要配置 `isCustomElement`，也不用改 Vite / Vue 构建配置。除了元素自身的属性，它还提供 包自带的默认视觉设定、指针跟随视线与头部微动、本地化无障碍标签、hover / 点击交互，以及带类型的元素与控制器访问。

## 环境要求

- Vue `^3.5.0`
- 支持 Custom Elements、Pointer Events 和 `requestAnimationFrame` 的现代浏览器
- SSR 安全：服务端导入和渲染组件不会访问 DOM，浏览器相关行为在挂载后启动

## 安装

```bash
npm install aora-bot-vue
```

`@aora-bot/element`、`@aora-bot/engine` 和 `vue` 会按项目依赖正常安装或由项目提供。

## 快速开始

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <AoraBot shape="mochi" color="blue" :size="96" label="Mochi" />
</template>
```

## 使用方法

### 角色预设

传入 `@aora-bot/engine` 里的 `character` 即可使用命名预设。它会在没有显式传值时补全 `shape`、`color`、`face` 和 `nose`；显式传入的 props 仍然优先。

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <AoraBot character="mochi" :size="120" locale="zh-CN" />
    <AoraBot character="luna" face="glossy" :size="120" />
</template>
```

### 画风、状态和脸型

用 `style-id`（或 `styleId`）选择画风系列，用 `variant` 选择系列内变体。`style-options` 可以传对象或 JSON 字符串。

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

### 指针跟随与交互

默认情况下，眼睛会跟随指针、头部会略微转动、hover 时眼睛会放大，点击或按 Enter / Space 会播放一次短暂的 `spin` + `burst` 并触发 `press` 事件。这些行为都可以单独关闭。

```vue
<script setup lang="ts">
import { AoraBot } from 'aora-bot-vue'
</script>

<template>
    <!-- 只跟随眼睛，不转头 -->
    <AoraBot :size="96" :turn-with-pointer="false" />

    <!-- 只转头，眼睛交回元素自己的视线 -->
    <AoraBot :size="96" :follow="false" />

    <!-- 完全关闭指针跟随 -->
    <AoraBot :size="96" :follow="false" :turn-with-pointer="false" />

    <!-- 只展示 / 只读模式：不要按钮语义，也不做 hover 强调 -->
    <AoraBot :size="96" :react-on-press="false" :emphasize-on-hover="false" label="状态图标" />
</template>
```

`state` 始终由 prop 控制。点击角色不会覆盖 `state`，只调用元素的一次性 `spin()` / `burst()` 效果，绑定的 `state` 仍然是唯一事实来源。

### 事件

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

- `press`：点击角色时触发；当 `reactOnPress` 开启时，按 Enter / Space 也会触发。
- `ready`：元素升级完成且 `CharacterController` 可用时触发，payload 始终不是 `null`。

### 访问元素与控制器

通过组件 ref 可以调用 `<aora-bot>` 元素的方法，或拿到引擎控制器。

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
    <button type="button" @click="celebrate">转两圈</button>
    <button type="button" @click="bounce">跳一下</button>
</template>
```

`AoraBotExpose` 暴露：

- `element(): AoraBotElement | undefined`：挂载后的 `<aora-bot>` 自定义元素。
- `controller(): CharacterController | null | undefined`：元素连接后的引擎控制器。

### 无障碍与多语言

传入 `label` 时会直接写入 `aria-label`。传入 `locale` 时，组件会解析角色名的本地化版本（例如 `糯糯` / `Mochi`）；没有角色时回退到 `Aora 机器人` / `Aora Bot`。`locale` 变化会立即更新标签。

```vue
<template>
    <AoraBot character="mochi" locale="zh-CN" />
    <AoraBot character="mochi" locale="en-US" />
    <AoraBot character="mochi" label="Assistant" />
</template>
```

`reactOnPress` 开启时（默认），组件会设置 `role="button"` 和 `tabindex="0"` 并处理 Enter / Space；关闭时使用 `role="img"`，不进入 Tab 键焦点顺序。

### 静态与减弱动效

```vue
<template>
    <!-- 停在当前帧 -->
    <AoraBot :paused="true" state="happy" :size="96" />

    <!-- 减弱动效，但保留状态表情 -->
    <AoraBot :reduced-motion="true" state="celebrate" :size="96" />

    <!-- 空闲时偶尔自己动一下 -->
    <AoraBot :antics="true" :size="96" />
</template>
```

## Props

| Prop               | 类型                                | 默认值      | 说明                                                                                     |
| ------------------ | ----------------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| `character`        | `CastId`                            | `undefined` | `@aora-bot/engine` 的命名角色预设；未显式传值时补全 `shape`、`color`、`face` 和 `nose`。 |
| `shape`            | `ShapeId`                           | `'mochi'`   | 形状 id。                                                                                |
| `color`            | `ColorId`                           | `'black'`   | 调色板颜色 id。                                                                          |
| `face`             | `FaceStyle`                         | `'capsule'` | 脸型。                                                                                   |
| `nose`             | `NoseId \| 'none'`                  | `undefined` | `line` 脸的鼻子；`'none'` 表示不画。                                                     |
| `state`            | `CharacterState`                    | `'idle'`    | 动画与表情状态。                                                                         |
| `styleId`          | `StyleId`                           | `'vector'`  | 画风系列（`vector`、`pixel`、`kaomoji`、`ascii`）。命名避开 Vue 内置 `style`。           |
| `variant`          | `StyleVariant`                      | `'soft'`    | 画风系列内的变体。                                                                       |
| `styleOptions`     | `string \| Record<string, unknown>` | `undefined` | 画风参数；对象会被序列化成 JSON。                                                        |
| `seed`             | `string`                            | `undefined` | 随机相位种子；创建后不可变。                                                             |
| `size`             | `string \| number`                  | `240`       | 边长；数字按 px 处理，字符串按 CSS 长度处理。                                            |
| `eyeColor`         | `string`                            | `undefined` | 覆盖脸型规则选择的眼睛颜色。                                                             |
| `badgeColor`       | `string`                            | `undefined` | 角标颜色，在 `notifying` 状态显示。                                                      |
| `eyeScale`         | `number`                            | `undefined` | 静态眼睛缩放倍数。                                                                       |
| `lineWeight`       | `number`                            | `undefined` | 共享线条粗细倍数（引擎会做范围夹取）。                                                   |
| `reducedMotion`    | `boolean`                           | `false`     | 显式减弱动效。                                                                           |
| `paused`           | `boolean`                           | `false`     | 冻结元素的帧循环。                                                                       |
| `antics`           | `boolean`                           | `false`     | 允许空闲时偶尔跳一下或转一圈。                                                           |
| `autoPause`        | `boolean`                           | `true`      | 离开视口或页面隐藏时暂停帧循环。                                                         |
| `follow`           | `boolean`                           | `true`      | 眼睛跟随指针。                                                                           |
| `turnWithPointer`  | `boolean`                           | `true`      | 头部随指针轻微转动。                                                                     |
| `emphasizeOnHover` | `boolean`                           | `true`      | hover 时放大眼睛。                                                                       |
| `reactOnPress`     | `boolean`                           | `true`      | 点击 / 键盘激活时播放 `spin(1)` + `burst(20)`，并启用按钮语义。                          |
| `label`            | `string`                            | `undefined` | 覆盖无障碍名称。                                                                         |
| `locale`           | `string`                            | `undefined` | 用于解析本地化 `aria-label` 的语言。                                                     |
| `turn`             | `number`                            | `-13`       | 静息姿态水平转角（度）。                                                                 |
| `tilt`             | `number \| null`                    | `null`      | 静息姿态歪头角度；`null` 时按 `turn` 符号推导 `5` 或 `-5`。                              |

## 事件与 expose

| 名称                  | payload                                    | 说明                                                             |
| --------------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| `press`               | 无                                         | 点击角色时触发；`reactOnPress` 开启时按 Enter / Space 也会触发。 |
| `ready`               | `CharacterController`                      | 元素升级完成且控制器可用。                                       |
| `expose.element()`    | `AoraBotElement \| undefined`              | 底层自定义元素。                                                 |
| `expose.controller()` | `CharacterController \| null \| undefined` | 底层引擎控制器。                                                 |

## 备注

- 组件按 camelCase DOM property 绑定（`styleId`、`paused`、`autoPause` 等），因为元素为这些属性定义了带反射的 accessor。
- 指针监听和动画调度通过模块级 hub 共享；最后一个实例卸载时自动退订并移除窗口监听。
- 屏幕外的实例跳过指针更新；`paused` 和关闭跟随开关时会把对应状态复位。
- `styleOptions` 支持 JSON 字符串或对象；`styleId` 对应元素的 `style-id` 属性。
- 包版本号与所适配的 `@aora-bot` 版本保持一致。

## 本地开发

```bash
npm install
npm run typecheck
npm test
npm run build
npm pack --dry-run
```

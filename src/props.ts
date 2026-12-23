import type { CastId, CharacterState, ColorId, FaceStyle, NoseId, ShapeId, StyleId, StyleVariant } from '@aora-bot/engine'
import type { PropType } from 'vue'

/**
 * `<aora-bot>` 的 Vue props。
 *
 * 默认值体现包自带的默认视觉设定（`capsule` 脸、`soft` 变体、240px 边长、脸略偏右），
 * 与元素自身出厂默认值不同的地方都以这里为准。
 */
export const aoraBotProps = {
    /** 字形来源：`@aora-bot/engine` 里预设的一个角色（会补全 shape / color / face / nose） */
    character: { type: String as PropType<CastId>, default: undefined },
    /** 库的形状 id（`mochi` / `clover` / `ghost` / `bot` / `cat` …，0.2.0 起共 71 个） */
    shape: { type: String as PropType<ShapeId>, default: 'mochi' },
    /** 预设色相之一（`cyan` / `violet` / `blue` …，0.2.0 起共 18 个），不接受任意 hex */
    color: { type: String as PropType<ColorId>, default: 'black' },
    /** 脸型，决定五官怎么画。本组件默认 `capsule`（元素自身默认是 `cute`） */
    face: { type: String as PropType<FaceStyle>, default: 'capsule' },
    /** 鼻子，只对 `line` 脸有效；`'none'` 表示不画，不传就让引擎按 `seed` 挑一个 */
    nose: { type: String as PropType<NoseId | 'none'>, default: undefined },
    /** 状态 id —— 状态机里带一整套表情（`idle` / `happy` / `thinking` / `curious` …） */
    state: { type: String as PropType<CharacterState>, default: 'idle' },
    /** 画风系列：`vector` / `pixel` / `kaomoji`。属性名不叫 `style`，因为那是 Vue 内置样式绑定 */
    styleId: { type: String as PropType<StyleId>, default: 'vector' },
    /** 系列内的变体。本组件默认 `soft`（引擎里 `vector` 的出厂默认是 `solid`） */
    variant: { type: String as PropType<StyleVariant>, default: 'soft' },
    /** 画风参数对象（会被序列化成 JSON 属性）；也可以直接传 JSON 字符串 */
    styleOptions: { type: [String, Object] as PropType<string | Record<string, unknown>>, default: undefined },
    /** 随机相位。同一个 seed 每次刷新得到同一副长相；**创建后不可变** */
    seed: { type: String, default: undefined },
    /** 边长；数字按 px 处理，字符串按 CSS 长度处理。本组件默认 240（元素自身默认 32px） */
    size: { type: [String, Number] as PropType<string | number>, default: 240 },
    /** 眼睛颜色，覆盖脸型规则选的颜色 */
    eyeColor: { type: String, default: undefined },
    /** 角标颜色（`notifying` 状态） */
    badgeColor: { type: String, default: undefined },
    /** 眼睛缩放 */
    eyeScale: { type: Number as PropType<number>, default: undefined },
    /** 线条粗细 */
    lineWeight: { type: Number as PropType<number>, default: undefined },
    /** 减弱动效（系统级偏好之外的显式开关） */
    reducedMotion: { type: Boolean, default: false },
    /** 只画一帧静态画面，不跑帧循环 */
    paused: { type: Boolean, default: false },
    /** 鬼畜彩蛋动作 */
    antics: { type: Boolean, default: false },
    /** 离开视口 / 切到后台时暂停帧循环；元素自身默认就是开的 */
    autoPause: { type: Boolean, default: true },
    /** 眼睛跟随光标 */
    follow: { type: Boolean, default: true },
    /** 整个头也跟着光标动一点，可与 `follow` 独立开关 */
    turnWithPointer: { type: Boolean, default: true },
    /** hover 时眼睛放大一点 */
    emphasizeOnHover: { type: Boolean, default: true },
    /** 点击时原地庆祝一下（转一圈、撒星星、咧嘴笑） */
    reactOnPress: { type: Boolean, default: true },
    /** 无障碍名称；不传就由元素自己生成 */
    label: { type: String, default: undefined },
    /** 无障碍名称的语言（如 `zh-CN` / `en-US`）。传了才会把角色名/兜底名本地化，并随语言切换实时更新 */
    locale: { type: String, default: undefined },
    /** 静息姿态的水平转角（度）。本组件默认 `-13`（脸偏向右侧），库出厂值是 `13` */
    turn: { type: Number, default: -13 },
    /** 静息姿态的歪头角度。不传就按 `turn` 的符号推：`13` 配 `-5`，`-13` 配 `+5` */
    tilt: { type: Number as PropType<number | null>, default: null }
}
